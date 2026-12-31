"""Unified Task-Based AI Gateway (completed Stage 6D.1B).

Decouples capability-specific routing across:
- requirement_extraction (Gemini -> Groq -> deterministic rules)
- speech_to_text (Groq Whisper whisper-large-v3-turbo, English only)
- content_translation (Gemini Translation/Primary -> Groq -> passthrough)
- semantic_evidence_verification (Gemini Verification/Primary -> conservative unclear)
- requirement_recommendation (Groq dedicated credential -> configured fallback)
- scope_change_interpretation (Gemini -> Groq -> deterministic parser; explicit trigger only)

Key guarantees:
- NEVER forces audio into a text-generation interface.
- NEVER silently switches away from an invalid dedicated credential to hide misconfiguration.
- NEVER exposes secret key values or account identifiers in capability responses or logs.
- Shares upstream cooldown visibility transparently while avoiding blocking unrelated tasks.
"""

import asyncio
from dataclasses import dataclass
import random
from typing import Any, Dict, Literal, Optional

from app.config import Settings
from app.providers.base import ProviderError, ProviderErrorCode
from app.providers.registry import ProviderRegistry
from app.providers.stt_provider import BaseSTTProvider, GroqSTTProvider, STTTranscriptionResult

TaskId = Literal[
    "requirement_extraction",
    "speech_to_text",
    "content_translation",
    "semantic_evidence_verification",
    "requirement_recommendation",
    "scope_change_interpretation",
]

CredentialSource = Literal[
    "dedicated_task_credential",
    "inherited_provider_credential",
    "unavailable",
]


@dataclass(frozen=True)
class TaskConfig:
    task_id: TaskId
    provider: str
    model: str
    credential_source: CredentialSource
    enabled: bool
    request_timeout_seconds: float
    total_timeout_seconds: float
    max_retries: int
    max_concurrent_requests: int
    fallback_policy: str
    verification_status: Literal["configured", "verified_live", "unavailable", "disabled", "planned"]


class TaskGateway:
    """Central typed task router sharing cooldowns safely without multi-account rotation."""

    def __init__(
        self,
        settings: Settings,
        registry: ProviderRegistry,
        stt_provider: Optional[BaseSTTProvider] = None,
    ) -> None:
        self.settings = settings
        self.registry = registry
        self.stt: BaseSTTProvider = stt_provider or GroqSTTProvider(
            api_key=settings.groq_stt_key_value,
            model_name=settings.effective_groq_stt_model,
        )
        self._stt_semaphore = asyncio.Semaphore(settings.stt_max_concurrent_requests)
        self._verify_semaphore = asyncio.Semaphore(2)
        self._recommend_semaphore = asyncio.Semaphore(settings.recommend_max_concurrent_requests)

    def task_configs(self) -> Dict[TaskId, TaskConfig]:
        s = self.settings
        trans_source: CredentialSource = (
            "dedicated_task_credential"
            if s.gemini_translation_key_value
            else ("inherited_provider_credential" if s.gemini_key_value else "unavailable")
        )
        verif_source: CredentialSource = (
            "dedicated_task_credential"
            if s.gemini_verification_key_value
            else ("inherited_provider_credential" if s.gemini_key_value else "unavailable")
        )
        stt_src = s.groq_stt_credential_source  # type: ignore[assignment]
        rec_src = s.groq_recommendation_credential_source  # type: ignore[assignment]

        return {
            "requirement_extraction": TaskConfig(
                task_id="requirement_extraction",
                provider="gemini" if s.has_gemini_key else ("groq" if s.has_groq_key else "deterministic_rules"),
                model=s.gemini_model if s.has_gemini_key else (s.groq_model if s.has_groq_key else "deterministic-rules-v1"),
                credential_source="dedicated_task_credential" if s.has_gemini_key else ("inherited_provider_credential" if s.has_groq_key else "unavailable"),
                enabled=True,
                request_timeout_seconds=s.ai_request_timeout_seconds,
                total_timeout_seconds=s.ai_total_timeout_seconds,
                max_retries=s.ai_max_retries,
                max_concurrent_requests=s.ai_max_concurrent_requests,
                fallback_policy="gemini -> groq -> deterministic_rules",
                verification_status="configured" if (s.has_gemini_key or s.has_groq_key) else "unavailable",
            ),
            "speech_to_text": TaskConfig(
                task_id="speech_to_text",
                provider=self.stt.provider_id,
                model=self.stt.model_name,
                credential_source=stt_src,
                enabled=s.voicetrace_enabled,
                request_timeout_seconds=s.stt_request_timeout_seconds,
                total_timeout_seconds=s.stt_request_timeout_seconds * (1 + s.stt_max_retries),
                max_retries=s.stt_max_retries,
                max_concurrent_requests=s.stt_max_concurrent_requests,
                fallback_policy="preserve_local_audio_offer_manual_text",
                verification_status=(
                    "disabled" if not s.voicetrace_enabled else ("configured" if self.stt.is_configured() else "unavailable")
                ),
            ),
            "content_translation": TaskConfig(
                task_id="content_translation",
                provider="gemini" if trans_source != "unavailable" else ("groq" if s.has_groq_key else "none_fallback"),
                model=s.gemini_translation_model.strip() or s.gemini_model,
                credential_source=trans_source,
                enabled=True,
                request_timeout_seconds=min(25.0, s.ai_request_timeout_seconds + 7.0),
                total_timeout_seconds=35.0,
                max_retries=0,
                max_concurrent_requests=2,
                fallback_policy="gemini_translation -> groq -> passthrough_original",
                verification_status="configured" if (trans_source != "unavailable" or s.has_groq_key) else "unavailable",
            ),
            "semantic_evidence_verification": TaskConfig(
                task_id="semantic_evidence_verification",
                provider="gemini" if verif_source != "unavailable" else "none",
                model=s.gemini_verification_model.strip() or s.gemini_model,
                credential_source=verif_source,
                enabled=verif_source != "unavailable",
                request_timeout_seconds=12.0,
                total_timeout_seconds=14.0,
                max_retries=0,
                max_concurrent_requests=2,
                fallback_policy="keep_unclear_for_human_review",
                verification_status="configured" if verif_source != "unavailable" else "unavailable",
            ),
            "requirement_recommendation": TaskConfig(
                task_id="requirement_recommendation",
                provider="groq" if rec_src != "unavailable" else ("gemini" if s.has_gemini_key else "deterministic_rules"),
                model=s.effective_groq_recommendation_model,
                credential_source=rec_src,
                enabled=s.recommend_enabled,
                request_timeout_seconds=s.recommend_request_timeout_seconds,
                total_timeout_seconds=s.recommend_total_timeout_seconds,
                max_retries=s.recommend_max_retries,
                max_concurrent_requests=s.recommend_max_concurrent_requests,
                fallback_policy="groq_recommend -> deterministic_domain_suggestions",
                verification_status=(
                    "disabled" if not s.recommend_enabled else ("configured" if rec_src != "unavailable" else "unavailable")
                ),
            ),
            "scope_change_interpretation": TaskConfig(
                task_id="scope_change_interpretation",
                provider="gemini" if s.has_gemini_key else ("groq" if s.has_groq_key else "deterministic_rules"),
                model=s.gemini_model if s.has_gemini_key else (s.groq_model if s.has_groq_key else "scopeguard-rules-v1"),
                credential_source="inherited_provider_credential" if (s.has_gemini_key or s.has_groq_key) else "unavailable",
                enabled=True,
                request_timeout_seconds=min(20.0, s.ai_request_timeout_seconds),
                total_timeout_seconds=min(35.0, s.ai_total_timeout_seconds),
                max_retries=0,
                max_concurrent_requests=2,
                fallback_policy="gemini -> groq -> deterministic_scopeguard_rules",
                verification_status="configured" if (s.has_gemini_key or s.has_groq_key) else "unavailable",
            ),
        }

    def capability_summary(self) -> Dict[str, Any]:
        """Safe non-secret capability metadata for /api/v1/health and /api/v1/providers.

        Never triggers live quota-consuming provider calls during health checks.
        """
        cfgs = self.task_configs()
        stt_cfg = cfgs["speech_to_text"]
        rec_cfg = cfgs["requirement_recommendation"]
        ver_cfg = cfgs["semantic_evidence_verification"]
        tr_cfg = cfgs["content_translation"]

        return {
            "extraction": {
                "primary": "gemini",
                "secondary": "groq",
                "fallback": "deterministic_rules",
                "status": cfgs["requirement_extraction"].verification_status,
                "credentialSource": cfgs["requirement_extraction"].credential_source,
            },
            "translation": {
                "primary": tr_cfg.provider,
                "model": tr_cfg.model,
                "secondary": "groq",
                "fallback": "passthrough_original",
                "languages": ["en", "hi", "ta"],
                "status": tr_cfg.verification_status,
                "credentialSource": tr_cfg.credential_source,
            },
            "semanticEvidenceVerification": {
                "enabled": ver_cfg.enabled,
                "provider": ver_cfg.provider,
                "model": ver_cfg.model,
                "status": ver_cfg.verification_status,
                "credentialSource": ver_cfg.credential_source,
                "fallback": "keep_unclear_for_human_review",
            },
            "speechToText": {
                "enabled": stt_cfg.enabled,
                "provider": stt_cfg.provider,
                "model": stt_cfg.model,
                "configured": self.stt.is_configured(),
                "status": stt_cfg.verification_status,
                "credentialSource": stt_cfg.credential_source,
                "language": "en",
                "timestampGranularity": "segment",
                "maxDurationSeconds": self.settings.stt_max_audio_duration_seconds,
                "maxUploadBytes": self.settings.stt_max_upload_bytes,
                "acceptedFormats": ["wav", "mp3", "m4a", "mp4", "webm", "ogg", "flac"],
            },
            "recommendation": {
                "enabled": rec_cfg.enabled,
                "provider": rec_cfg.provider,
                "model": rec_cfg.model,
                "status": rec_cfg.verification_status,
                "credentialSource": rec_cfg.credential_source,
                "maxResults": self.settings.recommend_max_results,
            },
            "scopeGuard": {
                "enabled": cfgs["scope_change_interpretation"].enabled,
                "provider": cfgs["scope_change_interpretation"].provider,
                "model": cfgs["scope_change_interpretation"].model,
                "status": cfgs["scope_change_interpretation"].verification_status,
                "credentialSource": cfgs["scope_change_interpretation"].credential_source,
                "maxVersions": 10,
            },
        }

    def _cooldown_bucket(self, task_id: TaskId, credential_source: CredentialSource) -> str:
        # Dedicated task keys get their own cooldown bucket so an STT 429 doesn't freeze text extraction
        # when credentials are distinct (still respects upstream limits transparently).
        if task_id == "speech_to_text" and credential_source == "dedicated_task_credential":
            return "groq_stt"
        if task_id == "requirement_recommendation" and credential_source == "dedicated_task_credential":
            return "groq_recommend"
        return "groq"

    async def transcribe_english_audio(
        self,
        *,
        audio_bytes: bytes,
        safe_ext: str,
        safe_mime: str,
        known_duration_seconds: Optional[float] = None,
    ) -> STTTranscriptionResult:
        """Execute bounded English STT transcription using dedicated GROQ_STT_API_KEY first.

        Does NOT silently switch away from an invalid dedicated key to hide config errors.
        """
        if not self.settings.voicetrace_enabled:
            raise ProviderError(
                "groq",
                ProviderErrorCode.SERVICE_UNAVAILABLE,
                detail="voicetrace_disabled",
            )
        if not self.stt.is_configured():
            raise ProviderError("groq", ProviderErrorCode.MISSING_CREDENTIALS)

        bucket = self._cooldown_bucket("speech_to_text", self.settings.groq_stt_credential_source)  # type: ignore[arg-type]
        cooldown_tracker = self.registry.cooldown_tracker
        if cooldown_tracker.is_cooling_down(bucket):  # type: ignore[arg-type]
            raise ProviderError("groq", ProviderErrorCode.COOLDOWN_ACTIVE)

        max_attempts = 1 + self.settings.stt_max_retries
        async with self._stt_semaphore:
            last_err: Optional[ProviderError] = None
            for attempt in range(max_attempts):
                try:
                    return await self.stt.transcribe(
                        audio_bytes=audio_bytes,
                        safe_ext=safe_ext,
                        safe_mime=safe_mime,
                        language="en",
                        timeout_seconds=self.settings.stt_request_timeout_seconds,
                        max_duration_seconds=self.settings.stt_max_audio_duration_seconds,
                        known_duration_seconds=known_duration_seconds,
                    )
                except ProviderError as err:
                    last_err = err
                    if err.activates_cooldown:
                        cooldown_tracker.trip(bucket)  # type: ignore[arg-type]
                    # Never retry auth/invalid-model/cooldown errors
                    if err.retryable and attempt < max_attempts - 1 and not err.activates_cooldown:
                        await asyncio.sleep(0.35 * (2**attempt) + random.uniform(0.05, 0.2))
                        continue
                    raise
            assert last_err is not None
            raise last_err
