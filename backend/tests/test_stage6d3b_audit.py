"""Stage 6D.3B audit tests: exhaustive planner oracle, non-additive DUC, unresolved_membership & audio bounds."""

import itertools
import math
import random
from typing import Dict, List, Set, Tuple

import pytest

from app.intelligence.engine import ResolveEngine
from app.intelligence.what_if import plan_clarifications, simulate_what_if
from app.schemas.contract import ClarificationQuestion, Dependency, Requirement
from app.utils.audio_validation import AudioValidationError, validate_audio_bytes
from tests.test_what_if import _make_analysis, _make_req


def _exhaustive_oracle(
    reqs: List[Requirement],
    deps: List[Dependency],
    qs: List[ClarificationQuestion],
    target_prs: float,
) -> Tuple[int, Set[str]]:
    """Completely independent brute-force oracle enumerating distinct question subsets."""
    active = [r for r in reqs if not r.excludedFromScore]
    total_w = sum(r.importanceWeight for r in active)
    conf_w = sum(r.importanceWeight for r in active if r.status == "confirmed")
    needed = max(0, math.ceil(target_prs * total_w / 100.0 - 1e-12) - conf_w)
    if needed == 0:
        return 0, set()

    req_by_id = {r.id: r for r in active}
    unresolved = {r.id for r in active if r.status != "confirmed"}
    blockers = {r.id for r in active if r.isCriticalBlocker and r.status != "confirmed"}

    # Build authoritative prereqs map independently
    prereqs: Dict[str, Set[str]] = {r.id: set() for r in active}
    for d in deps:
        if d.provenance != "inferred_candidate" and d.sourceId in req_by_id and d.targetId in req_by_id:
            prereqs[d.targetId].add(d.sourceId)

    eligible_qs = [q for q in qs if q.requirementId in unresolved]
    best_obj = None
    best_qids: Set[str] = set()
    for r in range(1, len(eligible_qs) + 1):
        for combo in itertools.combinations(eligible_qs, r):
            cov = {q.requirementId for q in combo}
            add_w = sum(req_by_id[rid].importanceWeight for rid in cov)
            if add_w < needed:
                continue
            blks = len(cov & blockers)
            rrpa_sum = round(sum(float(q.rrpaScore100 or 0.0) for q in combo), 4)
            # True non-additive DUC
            duc = sum(
                1 for nid, pre in prereqs.items()
                if pre.intersection(unresolved) and not pre.intersection(unresolved - cov)
            )
            obj = (len(combo), -blks, -rrpa_sum, -duc, tuple(sorted(q.id for q in combo)))
            if best_obj is None or obj < best_obj:
                best_obj = obj
                best_qids = {q.id for q in combo}
        if best_obj is not None:
            break
    return (best_obj[0] if best_obj else -1), best_qids


def test_planner_matches_exhaustive_oracle_on_15_seeded_random_fixtures():
    rng = random.Random(20261231)
    for seed_idx in range(15):
        n = rng.randint(5, 9)
        reqs = [
            _make_req(
                f"R-{i:02d}",
                f"Cap_{seed_idx}_{i}_alpha{i*7}",
                rng.randint(1, 5),
                "confirmed" if i == 1 else "unclear",
                rrpa=float(rng.randint(20, 95)),
                blocker=(rng.random() < 0.3 and i > 1),
            )
            for i in range(1, n + 1)
        ]
        deps = []
        for i in range(2, n):
            if rng.random() < 0.5:
                deps.append(
                    Dependency(
                        id=f"D-{i}",
                        sourceId=f"R-{i:02d}",
                        targetId=f"R-{i+1:02d}",
                        type="blocks",
                        label="prereq",
                        provenance="domain_rule",
                        isAuthoritative=True,
                    )
                )
        base = _make_analysis(reqs, deps)
        target = rng.choice([50.0, 65.0, 75.0, 85.0])
        oracle_cnt, oracle_qids = _exhaustive_oracle(reqs, deps, base.questions, target)
        plan = plan_clarifications(base, target_prs=target, mode="minimum_questions")
        if oracle_cnt == -1:
            assert plan.targetReachable is False
        else:
            assert plan.distinctQuestionCount == oracle_cnt, f"seed={seed_idx}: {plan.distinctQuestionCount} != {oracle_cnt}"
            assert {s.questionId for s in plan.steps} == oracle_qids


def test_planner_handles_non_additive_duc_tie_break_and_duplicate_blocker_questions():
    # Equal weight (4), equal RRPA (60), equal blockers (0):
    # Resolving A + B unlocks C (true DUC=1)! Picking A + X yields DUC=0!
    reqs = [
        _make_req("A", "Auth provider choice", 4, "unclear", rrpa=60.0),
        _make_req("B", "Storage bucket choice", 4, "unclear", rrpa=60.0),
        _make_req("C", "Document upload flow", 2, "unclear", rrpa=20.0),
        _make_req("X", "Footer links styling", 4, "unclear", rrpa=60.0),
        _make_req("K", "Existing home page", 2, "confirmed"),
    ]
    deps = [
        Dependency(id="d1", sourceId="A", targetId="C", type="blocks", label="p1", provenance="domain_rule", isAuthoritative=True),
        Dependency(id="d2", sourceId="B", targetId="C", type="blocks", label="p2", provenance="domain_rule", isAuthoritative=True),
    ]
    qs = [
        ClarificationQuestion(id="Q-A", priorityRank=1, priorityTier="medium", requirementId="A", question="A?", whyItMatters="m", rrpaScore100=60.0),
        ClarificationQuestion(id="Q-B", priorityRank=2, priorityTier="medium", requirementId="B", question="B?", whyItMatters="m", rrpaScore100=60.0),
        ClarificationQuestion(id="Q-X", priorityRank=3, priorityTier="medium", requirementId="X", question="X?", whyItMatters="m", rrpaScore100=60.0),
        # Duplicate question covering SAME requirement A — MUST NOT be double-selected in blocker_first or min_q!
        ClarificationQuestion(id="Q-A-DUP", priorityRank=4, priorityTier="medium", requirementId="A", question="A dup?", whyItMatters="m", rrpaScore100=55.0),
    ]
    base = _make_analysis(reqs, deps, qs)
    # Target 60% on W=16, C=2 -> ceil(9.6)=10 -> need +8 (2 questions)
    # True union DUC picks {Q-A, Q-B} (DUC=1), NOT {Q-A, Q-X} (DUC=0)!
    plan = plan_clarifications(base, target_prs=60.0, mode="minimum_questions")
    assert {s.questionId for s in plan.steps} == {"Q-A", "Q-B"}

    # Duplicate blocker question deduplication in blocker_first
    reqs[0] = reqs[0].model_copy(update={"isCriticalBlocker": True})
    bf_base = _make_analysis(reqs, deps, qs, critical_blockers=["A"])
    bf_plan = plan_clarifications(bf_base, target_prs=50.0, mode="blocker_first")
    assert sum(1 for s in bf_plan.steps if "A" in s.coveredRequirementIds) == 1


def test_unresolved_membership_policy_caps_confirmed_to_unclear():
    r = _make_req("R-01", "Possible newsletter signup", 3, "confirmed", membership="unresolved_membership")
    out = ResolveEngine().run(
        raw_text="Maybe add newsletter signup later.",
        project_domain="general_software",
        requirements=[r],
        add_domain_gaps=False,
        preserve_existing_weights=True,
    )
    assert out.requirements[0].status == "unclear"
    assert out.readiness.weightedConfirmed == 0


@pytest.mark.parametrize(
    "name,mime,payload",
    [
        ("trunc.wav", "audio/wav", b"RIFF\x10\x00\x00\x00WAVEfmt "),
        ("trunc.flac", "audio/flac", b"fLaC\x00\x00\x00\x22" + b"\x00" * 10),
        ("bad.mp4", "audio/mp4", b"\x00\x00\x00\x14ftypisom\x00\x00\x02\x00isom"),
        ("bad.ogg", "audio/ogg", b"OggS" + b"\x00" * 30),
        ("bad.mp3", "audio/mpeg", b"ID3\x04\x00\x00\x00\x00\x00\x10junkdata"),
        ("bad.webm", "audio/webm", b"\x1a\x45\xdf\xa3" + b"\x00" * 20),
        ("fake.wav", "audio/wav", b"<html><script>alert(1)</script></html>"),
    ],
)
def test_audio_validation_rejects_truncated_and_malformed_containers(name, mime, payload):
    with pytest.raises(AudioValidationError):
        validate_audio_bytes(
            data=payload,
            filename=name,
            declared_mime=mime,
            max_bytes=10_485_760,
            max_duration_seconds=120.0,
        )
