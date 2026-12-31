"""Canonical provider-agnostic LLM extraction schema.

Both GeminiProvider and GroqProvider MUST produce output validating against
`RawExtractionPayload`. Notice the AI does NOT compute final Readiness Score,
RRPA numeric scores, or authoritative dependency priority rankings — those belong
to the custom deterministic BriefReady Resolve engine (Stage 4).
"""

from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.contract import DependencyType, RequirementCategory, RequirementStatus


class RawExtractedRequirement(BaseModel):
    model_config = ConfigDict(extra="forbid")

    temp_id: str = Field(..., min_length=1, max_length=24)
    title: str = Field(..., min_length=2, max_length=140)
    description: str = Field(..., min_length=4, max_length=900)
    category: RequirementCategory
    proposed_status: RequirementStatus
    source_quote: Optional[str] = Field(default=None, max_length=800)
    context_hint: Optional[str] = Field(default=None, max_length=200)
    ambiguity_terms: List[str] = Field(default_factory=list, max_length=16)
    ambiguity_reason: Optional[str] = Field(default=None, max_length=600)
    clarification_question: Optional[str] = Field(default=None, max_length=400)
    why_it_matters: Optional[str] = Field(default=None, max_length=400)
    missing_rule_reason: Optional[str] = Field(default=None, max_length=320)


class RawDependencyCandidate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    source_temp_id: str = Field(..., min_length=1, max_length=24)
    target_temp_id: str = Field(..., min_length=1, max_length=24)
    type: DependencyType
    label: str = Field(..., min_length=2, max_length=140)


class RawExtractionPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project_domain: str = Field(default="general_software", min_length=2, max_length=80)
    detected_language: str = Field(default="en", min_length=2, max_length=40)
    summary_confirmed_only: Optional[str] = Field(default=None, max_length=1200)
    requirements: List[RawExtractedRequirement] = Field(default_factory=list, max_length=40)
    dependency_candidates: List[RawDependencyCandidate] = Field(default_factory=list, max_length=40)
    extraction_notes: List[str] = Field(default_factory=list, max_length=16)

    @field_validator("summary_confirmed_only", mode="before")
    @classmethod
    def clamp_verbose_summary(cls, value: Any) -> Any:
        # Safely cap trailing prose summary only — NEVER alter source_quote, status, or requirements.
        if isinstance(value, str) and len(value) > 1200:
            return value[:1197].rstrip() + "..."
        return value

    @field_validator("extraction_notes", mode="before")
    @classmethod
    def clamp_notes_count(cls, value: Any) -> Any:
        if isinstance(value, list) and len(value) > 16:
            return value[:16]
        return value


def build_strict_json_schema() -> Dict[str, Any]:
    """Build a strict JSON Schema accepted by BOTH Gemini response_json_schema
    and Groq structured outputs (`strict: true`, all properties required,
    `additionalProperties: false` on every object).
    """
    return {
        "type": "object",
        "additionalProperties": False,
        "required": [
            "project_domain",
            "detected_language",
            "summary_confirmed_only",
            "requirements",
            "dependency_candidates",
            "extraction_notes",
        ],
        "properties": {
            "project_domain": {"type": "string"},
            "detected_language": {"type": "string"},
            "summary_confirmed_only": {"type": ["string", "null"]},
            "requirements": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": [
                        "temp_id",
                        "title",
                        "description",
                        "category",
                        "proposed_status",
                        "source_quote",
                        "context_hint",
                        "ambiguity_terms",
                        "ambiguity_reason",
                        "clarification_question",
                        "why_it_matters",
                        "missing_rule_reason",
                    ],
                    "properties": {
                        "temp_id": {"type": "string"},
                        "title": {"type": "string"},
                        "description": {"type": "string"},
                        "category": {
                            "type": "string",
                            "enum": [
                                "deliverable",
                                "feature",
                                "design",
                                "constraint",
                                "timeline",
                                "responsibility",
                                "commercial",
                                "operations",
                                "technical",
                            ],
                        },
                        "proposed_status": {
                            "type": "string",
                            "enum": ["confirmed", "unclear", "missing"],
                        },
                        "source_quote": {"type": ["string", "null"]},
                        "context_hint": {"type": ["string", "null"]},
                        "ambiguity_terms": {"type": "array", "items": {"type": "string"}},
                        "ambiguity_reason": {"type": ["string", "null"]},
                        "clarification_question": {"type": ["string", "null"]},
                        "why_it_matters": {"type": ["string", "null"]},
                        "missing_rule_reason": {"type": ["string", "null"]},
                    },
                },
            },
            "dependency_candidates": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["source_temp_id", "target_temp_id", "type", "label"],
                    "properties": {
                        "source_temp_id": {"type": "string"},
                        "target_temp_id": {"type": "string"},
                        "type": {
                            "type": "string",
                            "enum": ["blocks", "depends_on", "clarifies", "impacts"],
                        },
                        "label": {"type": "string"},
                    },
                },
            },
            "extraction_notes": {"type": "array", "items": {"type": "string"}},
        },
    }
