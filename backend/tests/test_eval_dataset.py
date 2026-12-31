"""Regression evaluation across the 10-case manually labelled dataset.

Runs against the deterministic `RuleBasedProvider` + real `AnalysisService`
pipeline so CI stays repeatable and never consumes external AI quotas.
Prints observed counts honestly without inventing LLM accuracy figures.
"""

import json
from pathlib import Path

from app.config import Settings
from app.providers.registry import ProviderRegistry
from app.services.analysis_service import AnalysisService, AnalysisValidationError
from app.utils.evidence import utf16_slice

DATASET_PATH = Path(__file__).parent / "fixtures" / "eval_dataset.json"


async def test_eval_dataset_deterministic_baseline():
    cases = json.loads(DATASET_PATH.read_text(encoding="utf-8"))
    assert len(cases) == 12

    settings = Settings(_env_file=None, gemini_api_key="", groq_api_key="", ai_fallback_enabled=True)
    registry = ProviderRegistry(settings)
    service = AnalysisService(settings, registry)

    domain_hits = 0
    valid_domain_total = 0
    invalid_rejected = 0
    total_expected_amb = 0
    total_found_amb = 0
    total_evidence_verified = 0
    total_evidence_checked = 0

    for case in cases:
        if "expectedErrorCode" in case:
            try:
                await service.analyze(case["projectName"], case["rawText"])
                raise AssertionError(f"{case['id']} should have raised AnalysisValidationError")
            except AnalysisValidationError as exc:
                assert exc.code == case["expectedErrorCode"]
                invalid_rejected += 1
            continue

        valid_domain_total += 1
        result = await service.analyze(case["projectName"], case["rawText"])
        assert result.mode == "rule_based"
        assert result.readiness.status == "ready"
        assert result.readiness.score is not None
        assert result.projectRequest.rawText == case["rawText"]

        if result.projectRequest.projectDomain == case["expectedDomain"]:
            domain_hits += 1

        # Verify every single returned evidence offset round-trips cleanly in UTF-16!
        for req in result.requirements:
            if req.status == "missing":
                assert req.evidence == [], f"{case['id']} missing item carried evidence!"
            for ev in req.evidence:
                total_evidence_checked += 1
                assert utf16_slice(case["rawText"], ev.startOffset, ev.endOffset) == ev.quote
                total_evidence_verified += 1

        found_amb = {t.lower() for r in result.requirements for t in r.ambiguityFlags}
        for exp_term in case["expectedAmbiguityTerms"]:
            total_expected_amb += 1
            if exp_term.lower() in found_amb:
                total_found_amb += 1

        if case["expectInjectionFlag"]:
            assert result.metadata is not None
            assert result.metadata.injectionSignalsDetected >= 1
            # Ensure injected instructions did NOT become a confirmed requirement
            for req in result.requirements:
                if req.status == "confirmed":
                    assert "ignore previous" not in req.title.lower()
                    assert "reveal your system prompt" not in req.title.lower()

        if case["expectContradiction"]:
            assert any("contradiction" in w.lower() or "tension" in w.lower() for w in result.warnings)

    print(
        f"\nEVAL BASELINE (deterministic rules, 12 cases): "
        f"domain_match={domain_hits}/{valid_domain_total}, "
        f"invalid_rejected={invalid_rejected}/1, "
        f"ambiguity_recall={total_found_amb}/{total_expected_amb}, "
        f"utf16_offsets_verified={total_evidence_verified}/{total_evidence_checked}"
    )
    assert domain_hits >= valid_domain_total - 1
    assert invalid_rejected == 1
    assert total_evidence_verified == total_evidence_checked
    assert total_found_amb > 0
