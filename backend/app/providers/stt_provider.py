"""Capability-specific English Speech-to-Text provider adapter (Groq Whisper).

Never forces audio through an LLM text-generation interface.
Preserves genuine provider segment timestamps only — NEVER fabricates word timings.
"""

from abc import ABC, abstractmethod
import asyncio
from dataclasses import dataclass
import math
import time
from typing import Any, List, Optional

import groq
from groq import AsyncGroq

from app.providers.base import ProviderError, ProviderErrorCode
from app.schemas.voicetrace import TimestampGranularity, TranscriptSegment
from app.utils.evidence import py_index_to_utf16_offset


@dataclass(frozen=True)
class STTTranscriptionResult:
    provider: str
    model: str
    language: str
    transcript: str
    segments: List[TranscriptSegment]
    timestamp_granularity: TimestampGranularity
    audio_duration_seconds: Optional[float]
    processing_duration_ms: int
    warnings: List[str]


class BaseSTTProvider(ABC):
    """Capability-specific STT interface independent of LLM extraction."""

    provider_id: str
    model_name: str

    @abstractmethod
    def is_configured(self) -> bool:
        """Return True if credentials are configured on the server."""

    @abstractmethod
    async def transcribe(
        self,
        *,
        audio_bytes: bytes,
        safe_ext: str,
        safe_mime: str,
        language: str,
        timeout_seconds: float,
        max_duration_seconds: float,
        known_duration_seconds: Optional[float] = None,
    ) -> STTTranscriptionResult:
        """Transcribe English audio into a validated transcript + genuine segments."""


def _as_dict(obj: Any) -> dict:
    if isinstance(obj, dict):
        return obj
    if hasattr(obj, "model_dump"):
        return obj.model_dump()
    return dict(getattr(obj, "__dict__", {}))


def _build_canonical_segments(
    raw_segments: Any,
    fallback_text: str,
    audio_duration_seconds: Optional[float],
) -> tuple[str, List[TranscriptSegment], TimestampGranularity, List[str]]:
    """Build transcript deterministically so every segment UTF-16 offset matches verbatim."""
    warnings: List[str] = []
    if not isinstance(raw_segments, list) or len(raw_segments) == 0:
        clean_text = (fallback_text or "").strip()
        if not clean_text:
            return "", [], "none", ["Transcription returned empty text."]
        warnings.append(
            "Provider returned a transcript without timestamped segments; audio-evidence playback is unavailable."
        )
        return clean_text, [], "none", warnings

    valid_parts: List[tuple[float, float, str, Optional[float], Optional[float]]] = []
    skipped_invalid = 0
    for item in raw_segments:
        d = _as_dict(item)
        txt = str(d.get("text") or "").strip()
        if not txt:
            continue
        try:
            start = float(d.get("start"))
            end = float(d.get("end"))
        except (TypeError, ValueError):
            skipped_invalid += 1
            continue
        if not (math.isfinite(start) and math.isfinite(end)):
            skipped_invalid += 1
            continue
        if start < 0.0 or end <= start:
            skipped_invalid += 1
            continue
        if audio_duration_seconds is not None and math.isfinite(audio_duration_seconds):
            # Allow modest rounding tolerance (<= 0.75s) only
            if start > audio_duration_seconds + 0.75:
                skipped_invalid += 1
                continue
            end = min(end, max(start + 0.01, audio_duration_seconds + 0.5))

        avg_lp = d.get("avg_logprob")
        no_sp = d.get("no_speech_prob")
        valid_parts.append(
            (
                round(start, 3),
                round(end, 3),
                txt,
                round(float(avg_lp), 4) if isinstance(avg_lp, (int, float)) and math.isfinite(avg_lp) else None,
                round(float(no_sp), 4) if isinstance(no_sp, (int, float)) and math.isfinite(no_sp) else None,
            )
        )

    if skipped_invalid:
        warnings.append(f"Skipped {skipped_invalid} segment(s) with invalid or out-of-bounds timestamps.")

    if not valid_parts:
        clean_text = (fallback_text or "").strip()
        if not clean_text:
            return "", [], "none", warnings + ["Transcription returned no valid speech segments."]
        warnings.append(
            "Provider timestamps failed validation; showing transcript text without audio alignment."
        )
        return clean_text, [], "none", warnings

    # Enforce monotonic order deterministically
    valid_parts.sort(key=lambda p: (p[0], p[1]))

    # Construct canonical transcript strictly from the ordered segment texts so offsets are exact
    pieces: List[str] = []
    segments: List[TranscriptSegment] = []
    cursor_py = 0
    for idx, (start, end, txt, avg_lp, no_sp) in enumerate(valid_parts, start=1):
        if pieces:
            pieces.append(" ")
            cursor_py += 1
        seg_start_py = cursor_py
        pieces.append(txt)
        cursor_py += len(txt)
        full_so_far = "".join(pieces)
        start_u16 = py_index_to_utf16_offset(full_so_far, seg_start_py)
        end_u16 = py_index_to_utf16_offset(full_so_far, cursor_py)
        segments.append(
            TranscriptSegment(
                id=f"SEG-{idx:03d}",
                startSeconds=start,
                endSeconds=end,
                text=txt,
                startUtf16=start_u16,
                endUtf16=end_u16,
                avgLogProb=avg_lp,
                noSpeechProb=no_sp,
            )
        )

    transcript = "".join(pieces)
    return transcript, segments, "segment", warnings


class GroqSTTProvider(BaseSTTProvider):
    provider_id = "groq"

    def __init__(self, api_key: str, model_name: str = "whisper-large-v3-turbo") -> None:
        self._api_key = api_key.strip()
        self.model_name = model_name.strip() or "whisper-large-v3-turbo"

    def is_configured(self) -> bool:
        return bool(self._api_key)

    async def transcribe(
        self,
        *,
        audio_bytes: bytes,
        safe_ext: str,
        safe_mime: str,
        language: str,
        timeout_seconds: float,
        max_duration_seconds: float,
        known_duration_seconds: Optional[float] = None,
    ) -> STTTranscriptionResult:
        if not self.is_configured():
            raise ProviderError("groq", ProviderErrorCode.MISSING_CREDENTIALS)

        started = time.monotonic()
        # Safe synthetic upload filename — NEVER uses the user's original filename
        upload_tuple = (f"voicetrace_audio{safe_ext}", audio_bytes, safe_mime)

        try:
            async with AsyncGroq(
                api_key=self._api_key,
                timeout=timeout_seconds,
                max_retries=0,
            ) as client:
                raw_response = await asyncio.wait_for(
                    client.audio.transcriptions.create(
                        model=self.model_name,
                        file=upload_tuple,
                        language=language,
                        response_format="verbose_json",
                        timestamp_granularities=["segment"],
                        temperature=0.0,
                    ),
                    timeout=timeout_seconds,
                )
        except asyncio.TimeoutError as exc:
            raise ProviderError("groq", ProviderErrorCode.TIMEOUT, retryable=True) from exc
        except groq.AuthenticationError as exc:
            raise ProviderError("groq", ProviderErrorCode.AUTH_ERROR, activates_cooldown=True) from exc
        except groq.NotFoundError as exc:
            raise ProviderError("groq", ProviderErrorCode.INVALID_MODEL, activates_cooldown=True) from exc
        except groq.RateLimitError as exc:
            retry_after: Optional[str] = None
            resp = getattr(exc, "response", None)
            if resp is not None:
                retry_after = resp.headers.get("retry-after")
            raise ProviderError(
                "groq",
                ProviderErrorCode.RATE_LIMITED,
                retryable=True,
                activates_cooldown=True,
                detail=f"retry_after={retry_after}" if retry_after else None,
            ) from exc
        except groq.BadRequestError as exc:
            raise ProviderError(
                "groq",
                ProviderErrorCode.INVALID_SCHEMA,
                retryable=False,
                detail=f"http_400_bad_audio",
            ) from exc
        except groq.APITimeoutError as exc:
            raise ProviderError("groq", ProviderErrorCode.TIMEOUT, retryable=True) from exc
        except groq.APIConnectionError as exc:
            raise ProviderError("groq", ProviderErrorCode.NETWORK_ERROR, retryable=True) from exc
        except groq.APIStatusError as exc:
            status = getattr(exc, "status_code", 500)
            if status in (500, 502, 503, 504):
                raise ProviderError("groq", ProviderErrorCode.SERVICE_UNAVAILABLE, retryable=True) from exc
            raise ProviderError("groq", ProviderErrorCode.UNKNOWN_ERROR, detail=f"status={status}") from exc
        except Exception as exc:
            raise ProviderError("groq", ProviderErrorCode.UNKNOWN_ERROR, detail=type(exc).__name__) from exc

        payload = _as_dict(raw_response)
        raw_text = str(payload.get("text") or "").strip()
        raw_dur = payload.get("duration")
        provider_duration: Optional[float] = (
            round(float(raw_dur), 3)
            if isinstance(raw_dur, (int, float)) and math.isfinite(raw_dur) and raw_dur >= 0
            else None
        )
        # Use the maximum of container-declared and provider-reported duration so a spoofed
        # short streaming WebM Cluster timestamp cannot bypass max_duration_seconds.
        if known_duration_seconds is not None and provider_duration is not None:
            duration = max(known_duration_seconds, provider_duration)
        else:
            duration = known_duration_seconds if known_duration_seconds is not None else provider_duration

        if duration is not None and duration > max_duration_seconds + 1.5:
            raise ProviderError(
                "groq",
                ProviderErrorCode.INVALID_SCHEMA,
                retryable=False,
                detail=f"audio_duration_exceeded:{duration:.1f}s",
            )

        transcript, segments, granularity, warnings = _build_canonical_segments(
            payload.get("segments"),
            raw_text,
            duration,
        )
        if not transcript:
            raise ProviderError(
                "groq",
                ProviderErrorCode.MALFORMED_JSON,
                retryable=False,
                detail="empty_transcription",
            )

        return STTTranscriptionResult(
            provider="groq",
            model=self.model_name,
            language="en",
            transcript=transcript,
            segments=segments,
            timestamp_granularity=granularity,
            audio_duration_seconds=duration,
            processing_duration_ms=int((time.monotonic() - started) * 1000),
            warnings=warnings,
        )
