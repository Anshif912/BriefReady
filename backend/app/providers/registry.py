"""Provider registry constructing providers and exposing non-secret status."""

from typing import Any, Dict, List

from app.config import Settings
from app.providers.gemini_provider import GeminiProvider
from app.providers.groq_provider import GroqProvider
from app.providers.manager import ProviderCooldownTracker, ProviderManager
from app.providers.rule_based_provider import RuleBasedProvider


class ProviderRegistry:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.cooldown_tracker = ProviderCooldownTracker(settings.ai_provider_cooldown_seconds)
        self.gemini = GeminiProvider(
            api_key=settings.gemini_key_value,
            model_name=settings.gemini_model,
            max_output_tokens=settings.ai_max_output_tokens,
        )
        self.groq = GroqProvider(
            api_key=settings.groq_key_value,
            model_name=settings.groq_model,
            max_output_tokens=settings.ai_max_output_tokens,
        )
        self.rule_based = RuleBasedProvider()
        self.manager = ProviderManager(
            settings=settings,
            primary=self.gemini,
            secondary=self.groq,
            fallback=self.rule_based,
            cooldown_tracker=self.cooldown_tracker,
        )

    def status_summary(self) -> List[Dict[str, Any]]:
        """Non-secret configuration and health summary safe for public GET endpoints."""
        return [
            {
                "provider": "gemini",
                "role": "primary",
                "configured": self.gemini.is_configured(),
                "model": self.gemini.model_name,
                "cooldownActive": self.cooldown_tracker.is_cooling_down("gemini"),
                "cooldownRemainingSeconds": round(self.cooldown_tracker.remaining_seconds("gemini"), 1),
            },
            {
                "provider": "groq",
                "role": "secondary",
                "configured": self.groq.is_configured(),
                "model": self.groq.model_name,
                "cooldownActive": self.cooldown_tracker.is_cooling_down("groq"),
                "cooldownRemainingSeconds": round(self.cooldown_tracker.remaining_seconds("groq"), 1),
            },
            {
                "provider": "deterministic_rules",
                "role": "emergency_fallback",
                "configured": self.settings.ai_fallback_enabled,
                "model": self.rule_based.model_name,
                "cooldownActive": False,
                "cooldownRemainingSeconds": 0.0,
            },
        ]
