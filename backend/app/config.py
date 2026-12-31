"""Validated server-side configuration using Pydantic Settings."""

from functools import lru_cache
from typing import List

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or backend/.env.

    Never expose SecretStr values in responses, logs, or error messages.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Server & CORS
    host: str = "0.0.0.0"
    port: int = 8000
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Primary AI Provider: Google Gemini (official google-genai SDK)
    gemini_api_key: SecretStr = Field(default=SecretStr(""))
    gemini_model: str = "gemini-3.5-flash-lite"

    # Secondary AI Provider: Groq Cloud (official groq SDK)
    groq_api_key: SecretStr = Field(default=SecretStr(""))
    groq_model: str = "openai/gpt-oss-20b"

    # Optional Task-Specific AI Gateway Credentials (never rotate accounts to bypass quotas)
    gemini_translation_api_key: SecretStr = Field(default=SecretStr(""))
    gemini_translation_model: str = ""
    gemini_verification_api_key: SecretStr = Field(default=SecretStr(""))
    gemini_verification_model: str = ""

    # VoiceTrace English Speech-to-Text (Stage 6D.1 / 6D.1B)
    voicetrace_enabled: bool = True
    groq_stt_api_key: SecretStr = Field(default=SecretStr(""))
    groq_stt_model: str = "whisper-large-v3-turbo"
    stt_allow_key_inheritance: bool = True
    stt_language: str = "en"
    stt_max_audio_duration_seconds: float = Field(default=120.0, ge=5.0, le=600.0)
    stt_max_upload_bytes: int = Field(default=10_485_760, ge=65_536, le=26_214_400)
    stt_request_timeout_seconds: float = Field(default=30.0, ge=5.0, le=120.0)
    stt_max_retries: int = Field(default=1, ge=0, le=2)
    stt_max_concurrent_requests: int = Field(default=2, ge=1, le=8)

    # BriefReady Recommend configuration (used in Phase D once gate opens)
    recommend_enabled: bool = True
    groq_recommendation_api_key: SecretStr = Field(default=SecretStr(""))
    groq_recommendation_model: str = "openai/gpt-oss-20b"
    recommend_allow_key_inheritance: bool = True
    recommend_max_candidates: int = Field(default=10, ge=1, le=20)
    recommend_max_results: int = Field(default=6, ge=1, le=12)
    recommend_request_timeout_seconds: float = Field(default=25.0, ge=5.0, le=90.0)
    recommend_total_timeout_seconds: float = Field(default=40.0, ge=5.0, le=120.0)
    recommend_max_retries: int = Field(default=1, ge=0, le=2)
    recommend_max_concurrent_requests: int = Field(default=2, ge=1, le=8)

    # Reliability, timeouts, retries & quota management
    ai_request_timeout_seconds: float = Field(default=18.0, ge=1.0, le=120.0)
    ai_total_timeout_seconds: float = Field(default=35.0, ge=2.0, le=180.0)
    ai_max_retries: int = Field(default=1, ge=0, le=3)
    ai_provider_cooldown_seconds: float = Field(default=60.0, ge=5.0, le=3600.0)
    ai_max_concurrent_requests: int = Field(default=4, ge=1, le=32)
    ai_max_output_tokens: int = Field(default=8192, ge=256, le=16384)
    ai_fallback_enabled: bool = True

    # Public abuse protection
    min_request_chars: int = Field(default=20, ge=1, le=500)
    max_request_chars: int = Field(default=12000, ge=200, le=50000)
    rate_limit_requests_per_minute: int = Field(default=12, ge=1, le=300)
    # Enable ONLY behind a trusted single-hop reverse proxy (e.g., Render).
    # Never blindly trust arbitrary client-supplied X-Forwarded-For headers.
    trust_proxy_headers: bool = False

    @field_validator("gemini_model", "groq_model")
    @classmethod
    def strip_model_name(cls, value: str) -> str:
        return value.strip()

    @property
    def cors_origins(self) -> List[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]

    @property
    def gemini_key_value(self) -> str:
        return self.gemini_api_key.get_secret_value().strip()

    @property
    def groq_key_value(self) -> str:
        return self.groq_api_key.get_secret_value().strip()

    @property
    def gemini_translation_key_value(self) -> str:
        return self.gemini_translation_api_key.get_secret_value().strip()

    @property
    def gemini_verification_key_value(self) -> str:
        return self.gemini_verification_api_key.get_secret_value().strip()

    @property
    def groq_stt_dedicated_key_value(self) -> str:
        return self.groq_stt_api_key.get_secret_value().strip()

    @property
    def groq_stt_key_value(self) -> str:
        """Prefer dedicated GROQ_STT_API_KEY; inherit GROQ_API_KEY only when allowed."""
        dedicated = self.groq_stt_dedicated_key_value
        if dedicated:
            return dedicated
        return self.groq_key_value if self.stt_allow_key_inheritance else ""

    @property
    def groq_stt_credential_source(self) -> str:
        if self.groq_stt_dedicated_key_value:
            return "dedicated_task_credential"
        if self.stt_allow_key_inheritance and self.groq_key_value:
            return "inherited_provider_credential"
        return "unavailable"

    @property
    def groq_recommendation_dedicated_key_value(self) -> str:
        return self.groq_recommendation_api_key.get_secret_value().strip()

    @property
    def groq_recommendation_key_value(self) -> str:
        """Prefer dedicated GROQ_RECOMMENDATION_API_KEY; inherit GROQ_API_KEY only when allowed."""
        dedicated = self.groq_recommendation_dedicated_key_value
        if dedicated:
            return dedicated
        return self.groq_key_value if self.recommend_allow_key_inheritance else ""

    @property
    def groq_recommendation_credential_source(self) -> str:
        if self.groq_recommendation_dedicated_key_value:
            return "dedicated_task_credential"
        if self.recommend_allow_key_inheritance and self.groq_key_value:
            return "inherited_provider_credential"
        return "unavailable"

    @property
    def effective_groq_stt_model(self) -> str:
        return self.groq_stt_model.strip() or "whisper-large-v3-turbo"

    @property
    def effective_groq_recommendation_model(self) -> str:
        return self.groq_recommendation_model.strip() or self.groq_model

    @property
    def has_stt_key(self) -> bool:
        return bool(self.groq_stt_key_value)

    @property
    def has_recommendation_key(self) -> bool:
        return bool(self.groq_recommendation_key_value)

    @property
    def has_gemini_key(self) -> bool:
        return bool(self.gemini_key_value)

    @property
    def has_groq_key(self) -> bool:
        return bool(self.groq_key_value)

    def secret_values(self) -> List[str]:
        """Return non-empty secret strings solely for redaction guards."""
        return [
            val
            for val in (
                self.gemini_key_value,
                self.groq_key_value,
                self.gemini_translation_key_value,
                self.gemini_verification_key_value,
                self.groq_stt_dedicated_key_value,
                self.groq_recommendation_dedicated_key_value,
            )
            if val
        ]


@lru_cache
def get_settings() -> Settings:
    return Settings()
