"""Task-based AI Gateway (minimal Stage 6D.0 prerequisite implemented inside 6D.1).

Decouples capabilities cleanly so audio, translation, and requirement extraction
share bounded cooldowns/settings without forcing audio into text LLM interfaces
or rotating multiple accounts.
"""

import asyncio
from typing import Any, Dict, Optional

from app.config import Settings
from app.providers.base import ProviderError, ProviderErrorCode
from app.providers.registry import ProviderRegistry
from app.providers.stt_provider import BaseSTTProvider, GroqSTTProvider, STTTranscriptionResult


class TaskGateway:
    """Routes extraction, translation, and speech-to-text tasks safely."""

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

    def capability_summary(self) -> Dict[str, Any]:
        """Safe non-secret capability metadata for /api/v1/health and /api/v1/providers."""
        return {
            "extraction": {
                "primary": "gemini",
                "secondary": "groq",
                "fallback": "deterministic_rules",
            },
            "translation": {
                "primary": "gemini",
                "model": self.settings.gemini_translation_model.strip() or self.settings.gemini_model,
                "secondary": "groq",
                "fallback": "passthrough_original",
                "languages": ["en", "hi", "ta"],
            },
            "speechToText": {
                "enabled": self.settings.voicetrace_enabled,
                "provider": self.stt.provider_id,
                "model": self.stt.model_name,
                "configured": self.stt.is_configured(),
                "language": "en",
                "timestampGranularity": "segment",
                "maxDurationSeconds": self.settings.stt_max_audio_duration_seconds,
                "maxUploadBytes": self.settings.stt_max_upload_bytes,
                "acceptedFormats": ["wav", "mp3", "m4a", "mp4", "webm", "ogg", "flac"],
            },
        }

    async def transcribe_english_audio(
        self,
        *,
        audio_bytes: bytes,
        safe_ext: str,
        safe_mime: str,
        known_duration_seconds: Optional[float] = None,
    ) -> STTTranscriptionResult:
        """Execute bounded English STT transcription with retry-after/backoff & cooldown guard."""
        if not self.settings.voicetrace_enabled:
            raise ProviderError(
                "groq",
                ProviderErrorCode.SERVICE_UNAVAILABLE,
                detail="voicetrace_disabled",
            )
        if not self.stt.is_configured():
            raise ProviderError("groq", ProviderErrorCode.MISSING_CREDENTIALS)

        cooldown_tracker = self.registry.cooldown_tracker
        if cooldown_tracker.is_cooling_down("groq"):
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
                        cooldown_tracker.trip("groq")
                    if err.retryable and attempt < max_attempts - 1 and not err.activates_cooldown:
                        await asyncio.sleep(0.6)
                        continue
                    raise
            assert last_err is not None
            raise last_err
