"""Stage 6 regression tests for provider-independent semantic hardening."""

import pytest

from app.intelligence.domain_rules import get_domain_config
from app.intelligence.post_extraction import (
    apply_provider_independent_validation,
    detect_derived_date_note,
)
from app.intelligence.recalculate import recalculate_analysis
from app.schemas.contract import (
    AnalysisResult,
    BriefField,
    ClarificationAnswerUpdate,
    Evidence,
    ProjectBrief,
    ProjectRequest,
    ReadinessCounts,
    ReadinessResult,
    Requirement,
)
from app.utils.text import infer_domain


def _req(
    rid: str,
    title: str,
    desc: str,
    *,
    category: str = "feature",
    status: str = "confirmed",
    quote: str | None = None,
    raw_text: str = "",
    origin: str = "source",
    excluded: bool = False,
) -> Requirement:
    ev = []
    if quote and raw_text:
        idx = raw_text.index(quote)
        ev.append(
            Evidence(
                id=f"EV-{rid}",
                quote=quote,
                startOffset=idx,
                endOffset=idx + len(quote),
                ambiguityTerms=[],
                offsetVerified=True,
                supportCheck="supported",
            )
        )
    return Requirement(
        id=rid,
        title=title,
        category=category,  # type: ignore[arg-type]
        status=status,  # type: ignore[arg-type]
        description=desc,
        evidence=ev,
        explanation="Extracted",
        origin=origin,  # type: ignore[arg-type]
        excludedFromScore=excluded,
        priorityRank=1,
        priorityTier="medium",
    )


def test_qualitative_ambiguity_downgrades_simple_interface_and_relative_timeline_but_keeps_explicit_action():
    raw = (
        "We want a simple interface. "
        "Launch within six weeks. "
        "Students can register online with a simple form."
    )
    r_simple = _req("R-01", "Simple interface", "We want a simple interface.", category="design", quote="We want a simple interface.", raw_text=raw)
    r_time = _req("R-02", "Launch timeline", "Launch within six weeks.", category="timeline", quote="Launch within six weeks.", raw_text=raw)
    r_feat = _req("R-03", "Online registration", "Students can register online with a simple form.", category="feature", quote="Students can register online with a simple form.", raw_text=raw)

    out_reqs, out_qs = apply_provider_independent_validation(
        raw_text=raw,
        requirements=[r_simple, r_time, r_feat],
        seed_questions=[],
    )
    by_id = {r.id: r for r in out_reqs}
    assert by_id["R-01"].status == "unclear"
    assert "simple" in by_id["R-01"].ambiguityFlags
    assert by_id["R-02"].status == "unclear"
    assert "relative timeline" in by_id["R-02"].ambiguityFlags
    # Explicit functional action MUST remain confirmed!
    assert by_id["R-03"].status == "confirmed"
    assert {q.requirementId for q in out_qs} >= {"R-01", "R-02"}


def test_conditional_cod_postal_codes_spawns_unresolved_configuration_requirement():
    raw = "We want Razorpay integration, but cash on delivery should only be available for selected postal codes."
    r_cod = _req(
        "R-01",
        "Razorpay and conditional COD",
        "Support Razorpay and cash on delivery for selected postal codes.",
        category="commercial",
        quote=raw,
        raw_text=raw,
    )
    out_reqs, out_qs = apply_provider_independent_validation(
        raw_text=raw,
        requirements=[r_cod],
        seed_questions=[],
    )
    # Confirmed capability stays intact
    assert out_reqs[0].status == "confirmed"
    # Companion unresolved config requirement created with exact quote
    assert len(out_reqs) == 2
    comp = out_reqs[1]
    assert comp.status == "unclear"
    assert "postal" in comp.title.lower()
    assert comp.evidence and "selected postal codes" in comp.evidence[0].quote.lower()
    assert any(q.requirementId == comp.id for q in out_qs)


def test_hospital_appointment_does_not_map_to_restaurant_booking():
    text = "We need a web-based appointment booking platform for a hospital with five departments and 25 doctors."
    assert infer_domain(text) == "general_software"
    assert get_domain_config("restaurant_booking", raw_text=text).domain_id == "general_software"
    assert get_domain_config("Healthcare and Appointment Booking", raw_text=text).domain_id == "general_software"
    # Genuine restaurant reservation still maps properly
    rest = "We need a restaurant website with table reservation booking for dine-in guests."
    assert infer_domain(rest) == "restaurant_booking"
    assert get_domain_config("restaurant_booking", raw_text=rest).domain_id == "restaurant_booking"


def test_derived_calendar_date_flagged_in_overview():
    raw = "Event February 20, 2027 அன்று நடக்கும். Website event-க்கு இரண்டு வாரங்களுக்கு முன்னாடி ready ஆகணும்."
    overview = "Bilingual event site with delivery deadline of February 6, 2027."
    note = detect_derived_date_note(overview, raw)
    assert note is not None
    assert "February 6, 2027" in note
    assert "Calculated / inferred" in note
    # Verbatim date produces NO derived warning
    assert detect_derived_date_note("Event takes place on February 20, 2027.", raw) is None


def test_exclusions_preserved_across_recalculation_and_outside_prs():
    raw = "Build a library info website with opening hours. Do not implement payment processing or chatbot."
    r_core = _req("R-01", "Opening hours display", "Show opening hours.", category="feature", status="confirmed", quote="opening hours", raw_text=raw)
    r_gap = _req("R-02", "Hosting ownership", "Who hosts the site.", category="responsibility", status="missing", origin="ai_gap")
    r_excl = _req("R-03", "Excluded Features", "Do not implement payment processing or chatbot.", category="constraint", status="confirmed", quote="Do not implement payment processing or chatbot", raw_text=raw, excluded=True)

    ar = AnalysisResult(
        schemaVersion="1.2.0-stage4",
        analysisId="excl-test",
        mode="ai_assisted",
        provider="gemini",
        generatedAt="2026-12-31T11:00:00Z",
        projectRequest=ProjectRequest(
            id="req-1",
            projectName="Library",
            projectDomain="general_software",
            rawText=raw,
            characterCount=len(raw),
            submittedAt="2026-12-31T11:00:00Z",
            isSample=False,
        ),
        requirements=[r_core, r_gap, r_excl],
        dependencies=[],
        questions=[],
        readiness=ReadinessResult(
            score=50,
            formulaNote="Slide 6",
            counts=ReadinessCounts(confirmed=1, unclear=0, missing=1, total=2),
            criticalBlockerIds=[],
            categoryBreakdown=[],
            disclaimer="Heuristic",
        ),
        brief=ProjectBrief(
            projectTitle="Library",
            generatedAt="2026-12-31T11:00:00Z",
            analysisMode="ai_assisted",
            overview=BriefField(id="o", label="Overview", value="Library", defaultValue="Library", isConfirmed=True),
            timeline=BriefField(id="t", label="Timeline", value="To be confirmed", defaultValue="To be confirmed", isConfirmed=False),
        ),
    )

    recalced = recalculate_analysis(
        ar,
        [ClarificationAnswerUpdate(requirementId="R-02", answerText="Library IT team manages Vercel and domain renewals annually.", humanConfirmed=True)],
    )
    assert recalced.readiness.score == 100
    assert recalced.readiness.counts.total == 2  # Excluded R-03 NEVER enters PRS!
    assert len(recalced.brief.excludedScope) == 1
    assert recalced.brief.excludedScope[0].sourceRequirementIds == ["R-03"]
    assert all("R-03" not in item.sourceRequirementIds for item in recalced.brief.confirmedScope)
    assert all("R-03" not in item.sourceRequirementIds for item in recalced.brief.deliverables)
    assert all(c.requirementId != "R-03" for c in recalced.brief.deliverablesChecklist)


def test_recalc_preserves_gen_budget_weight_denominator_and_question():
    import pathlib

    prod_a_path = pathlib.Path(__file__).resolve().parents[2] / "docs" / "qa" / "production" / "prod_scenario_a.json"
    ar = AnalysisResult.model_validate_json(prod_a_path.read_text(encoding="utf-8"))
    assert ar.readiness.totalWeight == 59
    assert ar.readiness.score == 41

    recalced = recalculate_analysis(
        ar,
        [
            ClarificationAnswerUpdate(
                requirementId="R-13",
                answerText="Standard freight delivery within 7 business days across India; no pickup slots needed.",
                humanConfirmed=True,
            )
        ],
    )
    r16 = next(r for r in recalced.requirements if r.id == "R-16")
    q16 = next(q for q in recalced.questions if q.requirementId == "R-16")
    assert r16.importanceWeight == 4, f"R-16 drifted from w=4 to w={r16.importanceWeight}!"
    assert recalced.readiness.totalWeight == 59
    assert recalced.readiness.weightedConfirmed == 29
    assert recalced.readiness.score == 49  # round(100 * 29 / 59) = 49, NOT 50!
    assert "budget" in q16.question.lower()

    r13_scope = next(i for i in recalced.brief.confirmedScope if "R-13" in i.sourceRequirementIds)
    assert r13_scope.isClarified is True
    assert "are missing." not in r13_scope.detail

