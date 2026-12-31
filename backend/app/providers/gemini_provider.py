"""Google Gemini provider using the official async google-genai SDK."""

import asyncio
from typing import Optional

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.prompts.extraction_prompt import (
    SYSTEM_PROMPT,
    build_repair_prompt,
    build_user_prompt,
)
from app.providers.base import (
    BaseExtractionProvider,
    ProviderError,
    ProviderErrorCode,
    RawProviderResult,
)
from app.schemas.extraction import build_strict_json_schema


class GeminiProvider(BaseExtractionProvider):
    provider_id = "gemini"
    mode = "ai_assisted"

    def __init__(
        self,
        api_key: str,
        model_name: str = "gemini-3.5-flash-lite",
        max_output_tokens: int = 4096,
    ) -> None:
        self._api_key = api_key.strip()
        self.model_name = model_name.strip() or "gemini-3.5-flash-lite"
        self._max_output_tokens = max_output_tokens
        self._schema = build_strict_json_schema()

    def is_configured(self) -> bool:
        return bool(self._api_key)

    async def extract_raw(
        self,
        project_name: str,
        raw_text: str,
        timeout_seconds: float,
        repair_feedback: Optional[str] = None,
    ) -> RawProviderResult:
        if not self.is_configured():
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.MISSING_CREDENTIALS,
                retryable=False,
                activates_cooldown=False,
            )

        user_prompt = (
            build_repair_prompt(project_name, raw_text, repair_feedback)
            if repair_feedback
            else build_user_prompt(project_name, raw_text)
        )

        config = types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            temperature=0.0,
            max_output_tokens=self._max_output_tokens,
            response_mime_type="application/json",
            response_json_schema=self._schema,
        )

        client = None
        try:
            client = genai.Client(api_key=self._api_key)
            response = await asyncio.wait_for(
                client.aio.models.generate_content(
                    model=self.model_name,
                    contents=user_prompt,
                    config=config,
                ),
                timeout=timeout_seconds,
            )
        except asyncio.TimeoutError as exc:
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.TIMEOUT,
                retryable=True,
                activates_cooldown=False,
                detail="asyncio timeout",
            ) from exc
        except genai_errors.ClientError as exc:
            raise _map_gemini_client_error(self.provider_id, exc) from exc
        except genai_errors.ServerError as exc:
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.SERVICE_UNAVAILABLE,
                retryable=True,
                activates_cooldown=True,
                detail=f"http_{getattr(exc, 'code', '5xx')}",
            ) from exc
        except Exception as exc:
            err_name = type(exc).__name__.lower()
            if "timeout" in err_name:
                code = ProviderErrorCode.TIMEOUT
                retryable = True
            elif "connect" in err_name or "network" in err_name or "httpx" in err_name:
                code = ProviderErrorCode.NETWORK_ERROR
                retryable = True
            else:
                code = ProviderErrorCode.UNKNOWN_ERROR
                retryable = False
            raise ProviderError(
                provider=self.provider_id,
                code=code,
                retryable=retryable,
                activates_cooldown=False,
            ) from exc
        finally:
            if client is not None:
                aclose = getattr(client.aio, "aclose", None)
                if callable(aclose):
                    try:
                        await aclose()
                    except Exception:
                        pass

        # Detect safety blocks explicitly — callers MUST NOT forward blocked content to another provider.
        if _is_gemini_safety_blocked(response):
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.SAFETY_BLOCKED,
                retryable=False,
                activates_cooldown=False,
            )

        text = getattr(response, "text", None)
        if not text or not isinstance(text, str) or not text.strip():
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.MALFORMED_JSON,
                retryable=False,
                activates_cooldown=False,
                detail="empty response text",
            )

        return RawProviderResult(
            provider=self.provider_id,
            mode=self.mode,
            model_used=self.model_name,
            raw_json_text=text,
        )


def _map_gemini_client_error(provider_id: str, exc: genai_errors.ClientError) -> ProviderError:
    status_code = getattr(exc, "code", None)
    message_lower = str(getattr(exc, "message", "") or "").lower()

    if status_code in (401, 403) or "api key" in message_lower or "unauthenticated" in message_lower:
        return ProviderError(
            provider=provider_id,  # type: ignore[arg-type]
            code=ProviderErrorCode.AUTH_ERROR,
            retryable=False,
            activates_cooldown=True,
        )
    if status_code == 404 or "model" in message_lower and "not found" in message_lower:
        return ProviderError(
            provider=provider_id,  # type: ignore[arg-type]
            code=ProviderErrorCode.INVALID_MODEL,
            retryable=False,
            activates_cooldown=True,
        )
    if status_code == 429 or "resource_exhausted" in message_lower or "quota" in message_lower:
        is_quota = "quota" in message_lower or "per day" in message_lower or "daily" in message_lower
        return ProviderError(
            provider=provider_id,  # type: ignore[arg-type]
            code=ProviderErrorCode.QUOTA_EXHAUSTED if is_quota else ProviderErrorCode.RATE_LIMITED,
            retryable=not is_quota,
            activates_cooldown=True,
        )
    if "safety" in message_lower or "blocked" in message_lower:
        return ProviderError(
            provider=provider_id,  # type: ignore[arg-type]
            code=ProviderErrorCode.SAFETY_BLOCKED,
            retryable=False,
            activates_cooldown=False,
        )
    return ProviderError(
        provider=provider_id,  # type: ignore[arg-type]
        code=ProviderErrorCode.UNKNOWN_ERROR,
        retryable=False,
        activates_cooldown=False,
    )


def _is_gemini_safety_blocked(response: object) -> bool:
    prompt_feedback = getattr(response, "prompt_feedback", None)
    block_reason = getattr(prompt_feedback, "block_reason", None)
    if block_reason is not None and str(block_reason).upper() not in ("", "NONE", "BLOCK_REASON_UNSPECIFIED"):
        return True
    candidates = getattr(response, "candidates", None) or []
    if candidates:
        finish_reason = getattr(candidates[0], "finish_reason", None)
        if finish_reason is not None and str(finish_reason).upper() in (
            "SAFETY",
            "PROHIBITED_CONTENT",
            "SPII",
            "BLOCKLIST",
        ):
            return True
    return False
