"""Structured multilingual translation service (EN / HI / TA).

Keeps translated content strictly separate from canonical requirement IDs,
evidence quotes, weights, statuses, dependencies, PRS, and RRPA scores.
Preserves numbers, dates, currency values, exclusions, and uncertainty.
"""

import asyncio
import json
from typing import List, Literal, Optional

from google import genai
from google.genai import types
from groq import AsyncGroq
from pydantic import BaseModel, ConfigDict, Field

from app.config import Settings

TargetLang = Literal["en", "hi", "ta"]


class TranslatableReq(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(..., max_length=24)
    title: str = Field(..., max_length=240)
    description: str = Field(..., max_length=900)
    explanation: str = Field(default="", max_length=600)


class TranslatableQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(..., max_length=32)
    question: str = Field(..., max_length=500)
    whyItMatters: str = Field(default="", max_length=400)


class TranslatableSimpleItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(..., max_length=32)
    label: str = Field(..., max_length=240)
    detail: str = Field(default="", max_length=900)


class TranslateRequestPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    targetLanguage: TargetLang
    projectTitle: str = Field(..., max_length=200)
    overview: str = Field(default="", max_length=1500)
    timeline: str = Field(default="", max_length=500)
    requirements: List[TranslatableReq] = Field(default_factory=list, max_length=45)
    questions: List[TranslatableQuestion] = Field(default_factory=list, max_length=35)
    excludedItems: List[TranslatableSimpleItem] = Field(default_factory=list, max_length=20)


class TranslatedContentOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    projectTitle: str
    overview: str
    timeline: str
    requirements: List[TranslatableReq]
    questions: List[TranslatableQuestion]
    excludedItems: List[TranslatableSimpleItem]


class TranslateResponsePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    targetLanguage: TargetLang
    provider: str
    modelUsed: Optional[str] = None
    isFallback: bool = False
    notice: Optional[str] = None
    projectTitle: str
    overview: str
    timeline: str
    requirements: List[TranslatableReq]
    questions: List[TranslatableQuestion]
    excludedItems: List[TranslatableSimpleItem]


_LANG_NAMES = {"en": "English", "hi": "Hindi (Devanagari script)", "ta": "Tamil script"}

UNCERTAINTY_PREFIXES: dict[TargetLang, str] = {
    "en": "To be confirmed",
    "hi": "पुष्टि शेष",
    "ta": "உறுதிப்படுத்தப்பட வேண்டும்",
}

_TRANSLATION_SYSTEM_PROMPT = """You are BriefReady's faithful technical translator.
Translate the provided structured JSON fields into the requested target language.

STRICT FIDELITY RULES:
- Return ONLY valid JSON matching the exact input schema and keeping EVERY `id` unchanged.
- Preserve ALL numbers, dates, currency symbols (₹, $, €, £), proper nouns (Razorpay, Vercel, Render, API, SMS, QR, PDF, CSV), and acronyms verbatim.
- Translate the status phrase "To be confirmed" strictly as:
  - Hindi (hi): "पुष्टि शेष"
  - Tamil (ta): "உறுதிப்படுத்தப்பட வேண்டும்"
  - English (en): "To be confirmed"
- Preserve ALL exclusions, negations, conditions, and uncertainty — NEVER convert an unclear or missing item into a confirmed commitment.
- Do NOT add new requirements, explanations, or invented details.
- Output plain text only — no HTML tags or markdown fences.
"""


def _enforce_localized_uncertainty(resp: TranslateResponsePayload, target_lang: TargetLang) -> TranslateResponsePayload:
    """Deterministically localize any leftover English 'To be confirmed' labels."""
    prefix = UNCERTAINTY_PREFIXES[target_lang]
    if target_lang == "en":
        return resp

    def _fix(txt: str) -> str:
        s = txt.strip()
        if s.lower() == "to be confirmed":
            return prefix
        if s.lower().startswith("to be confirmed"):
            return prefix + s[len("to be confirmed") :]
        return txt

    return resp.model_copy(update={"timeline": _fix(resp.timeline)})


def _passthrough_response(payload: TranslateRequestPayload, notice: str) -> TranslateResponsePayload:
    return TranslateResponsePayload(
        targetLanguage=payload.targetLanguage,
        provider="none_fallback",
        modelUsed=None,
        isFallback=True,
        notice=notice,
        projectTitle=payload.projectTitle,
        overview=payload.overview,
        timeline=payload.timeline,
        requirements=payload.requirements,
        questions=payload.questions,
        excludedItems=payload.excludedItems,
    )


async def translate_brief_content(
    payload: TranslateRequestPayload,
    settings: Settings,
) -> TranslateResponsePayload:
    """Translate structured project brief content safely with fallback."""
    source_obj = {
        "projectTitle": payload.projectTitle,
        "overview": payload.overview,
        "timeline": payload.timeline,
        "requirements": [r.model_dump() for r in payload.requirements],
        "questions": [q.model_dump() for q in payload.questions],
        "excludedItems": [e.model_dump() for e in payload.excludedItems],
    }
    user_prompt = (
        f"Target language: {_LANG_NAMES[payload.targetLanguage]} ({payload.targetLanguage}).\n"
        "Translate every human-readable text field inside the JSON below while keeping all `id` values identical:\n\n"
        f"{json.dumps(source_obj, ensure_ascii=False)}"
    )

    # 1. Task-specific Gemini translation credentials (falls back to primary Gemini key)
    gemini_key = settings.gemini_translation_key_value or settings.gemini_key_value
    gemini_model = settings.gemini_translation_model.strip() or settings.gemini_model
    if gemini_key:
        client = None
        try:
            client = genai.Client(api_key=gemini_key)
            resp = await asyncio.wait_for(
                client.aio.models.generate_content(
                    model=gemini_model,
                    contents=user_prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=_TRANSLATION_SYSTEM_PROMPT,
                        temperature=0.0,
                        max_output_tokens=settings.ai_max_output_tokens,
                        response_mime_type="application/json",
                    ),
                ),
                timeout=min(25.0, settings.ai_request_timeout_seconds + 7.0),
            )
            txt = (resp.text or "").strip()
            parsed = TranslatedContentOutput.model_validate_json(txt)
            if len(parsed.requirements) == len(payload.requirements) and len(parsed.questions) == len(payload.questions):
                return _enforce_localized_uncertainty(
                    TranslateResponsePayload(
                        targetLanguage=payload.targetLanguage,
                        provider="gemini",
                        modelUsed=gemini_model,
                        isFallback=False,
                        notice=f"Translated to {_LANG_NAMES[payload.targetLanguage]}. Canonical requirement IDs, evidence quotes, weights, and scores remain unchanged.",
                        projectTitle=parsed.projectTitle,
                        overview=parsed.overview,
                        timeline=parsed.timeline,
                        requirements=parsed.requirements,
                        questions=parsed.questions,
                        excludedItems=parsed.excludedItems,
                    ),
                    payload.targetLanguage,
                )
        except Exception:
            pass
        finally:
            if client is not None:
                aclose = getattr(client.aio, "aclose", None)
                if callable(aclose):
                    try:
                        await aclose()
                    except Exception:
                        pass

    # 2. Secondary fallback: Groq
    if settings.has_groq_key:
        try:
            extra = {"reasoning_effort": "low"} if "gpt-oss" in settings.groq_model.lower() else {}
            async with AsyncGroq(api_key=settings.groq_key_value, timeout=20.0, max_retries=0) as gclient:
                comp = await asyncio.wait_for(
                    gclient.chat.completions.create(
                        model=settings.groq_model,
                        temperature=0.0,
                        max_completion_tokens=settings.ai_max_output_tokens,
                        messages=[
                            {"role": "system", "content": _TRANSLATION_SYSTEM_PROMPT},
                            {"role": "user", "content": user_prompt},
                        ],
                        response_format={"type": "json_object"},
                        **extra,
                    ),
                    timeout=20.0,
                )
            content = (comp.choices[0].message.content or "").strip()
            parsed = TranslatedContentOutput.model_validate_json(content)
            if len(parsed.requirements) == len(payload.requirements) and len(parsed.questions) == len(payload.questions):
                return _enforce_localized_uncertainty(
                    TranslateResponsePayload(
                        targetLanguage=payload.targetLanguage,
                        provider="groq",
                        modelUsed=settings.groq_model,
                        isFallback=False,
                        notice=f"Translated to {_LANG_NAMES[payload.targetLanguage]} via secondary provider. Canonical data unchanged.",
                        projectTitle=parsed.projectTitle,
                        overview=parsed.overview,
                        timeline=parsed.timeline,
                        requirements=parsed.requirements,
                        questions=parsed.questions,
                        excludedItems=parsed.excludedItems,
                    ),
                    payload.targetLanguage,
                )
        except Exception:
            pass

    # 3. Graceful untranslated fallback
    return _passthrough_response(
        payload,
        "Translation service was temporarily unavailable; displaying original canonical text unchanged.",
    )
