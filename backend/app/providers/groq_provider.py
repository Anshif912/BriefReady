"""Groq Cloud provider using the official AsyncGroq SDK with strict JSON Schema."""

import asyncio
from typing import Optional

import groq
from groq import AsyncGroq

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


class GroqProvider(BaseExtractionProvider):
    provider_id = "groq"
    mode = "ai_assisted"

    def __init__(
        self,
        api_key: str,
        model_name: str = "openai/gpt-oss-20b",
        max_output_tokens: int = 4096,
    ) -> None:
        self._api_key = api_key.strip()
        self.model_name = model_name.strip() or "openai/gpt-oss-20b"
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

        response_format = {
            "type": "json_schema",
            "json_schema": {
                "name": "briefready_extraction_v1",
                "strict": True,
                "schema": self._schema,
            },
        }

        extra_kwargs = {}
        # Reasoning models (e.g. openai/gpt-oss-20b) count hidden reasoning tokens inside
        # max_completion_tokens; setting reasoning_effort="low" prevents JSON truncation.
        if "gpt-oss" in self.model_name.lower():
            extra_kwargs["reasoning_effort"] = "low"

        try:
            async with AsyncGroq(
                api_key=self._api_key,
                timeout=timeout_seconds,
                max_retries=0,
            ) as client:
                completion = await asyncio.wait_for(
                    client.chat.completions.create(
                        model=self.model_name,
                        temperature=0.0,
                        max_completion_tokens=self._max_output_tokens,
                        messages=[
                            {"role": "system", "content": SYSTEM_PROMPT},
                            {"role": "user", "content": user_prompt},
                        ],
                        response_format=response_format,  # type: ignore[arg-type]
                        **extra_kwargs,
                    ),
                    timeout=timeout_seconds,
                )
        except asyncio.TimeoutError as exc:
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.TIMEOUT,
                retryable=True,
                activates_cooldown=False,
            ) from exc
        except groq.APITimeoutError as exc:
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.TIMEOUT,
                retryable=True,
                activates_cooldown=False,
            ) from exc
        except (groq.AuthenticationError, groq.PermissionDeniedError) as exc:
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.AUTH_ERROR,
                retryable=False,
                activates_cooldown=True,
            ) from exc
        except groq.NotFoundError as exc:
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.INVALID_MODEL,
                retryable=False,
                activates_cooldown=True,
            ) from exc
        except groq.RateLimitError as exc:
            msg = str(exc).lower()
            is_quota = "quota" in msg or "tokens per day" in msg or "tpd" in msg or "rpd" in msg
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.QUOTA_EXHAUSTED if is_quota else ProviderErrorCode.RATE_LIMITED,
                retryable=not is_quota,
                activates_cooldown=True,
            ) from exc
        except groq.InternalServerError as exc:
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.SERVICE_UNAVAILABLE,
                retryable=True,
                activates_cooldown=True,
            ) from exc
        except groq.APIConnectionError as exc:
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.NETWORK_ERROR,
                retryable=True,
                activates_cooldown=False,
            ) from exc
        except groq.BadRequestError as exc:
            msg = str(exc).lower()
            if "json_validate" in msg or "schema" in msg:
                code = ProviderErrorCode.INVALID_SCHEMA
            elif "model" in msg:
                code = ProviderErrorCode.INVALID_MODEL
            elif "safety" in msg or "content" in msg and "policy" in msg:
                code = ProviderErrorCode.SAFETY_BLOCKED
            else:
                code = ProviderErrorCode.UNKNOWN_ERROR
            raise ProviderError(
                provider=self.provider_id,
                code=code,
                retryable=False,
                activates_cooldown=code == ProviderErrorCode.INVALID_MODEL,
            ) from exc
        except Exception as exc:
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.UNKNOWN_ERROR,
                retryable=False,
                activates_cooldown=False,
            ) from exc

        choices = getattr(completion, "choices", None) or []
        if not choices:
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.MALFORMED_JSON,
                retryable=False,
                activates_cooldown=False,
            )

        finish_reason = str(getattr(choices[0], "finish_reason", "") or "").lower()
        if finish_reason == "content_filter":
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.SAFETY_BLOCKED,
                retryable=False,
                activates_cooldown=False,
            )

        content = getattr(choices[0].message, "content", None)
        if not content or not isinstance(content, str) or not content.strip():
            raise ProviderError(
                provider=self.provider_id,
                code=ProviderErrorCode.MALFORMED_JSON,
                retryable=False,
                activates_cooldown=False,
            )

        return RawProviderResult(
            provider=self.provider_id,
            mode=self.mode,
            model_used=self.model_name,
            raw_json_text=content,
        )
