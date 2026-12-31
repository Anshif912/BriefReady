"""Deterministic Resolve Engine orchestrating all Stage 4 calculations."""

from datetime import date
from typing import Dict, List, Optional, Sequence, Set, Tuple

from app.intelligence.deduplication import deduplicate_requirements
from app.intelligence.exclusion import classify_scope_membership, is_excluded_membership
from app.intelligence.dependency_engine import analyze_dependencies
from app.intelligence.domain_rules import (
    COMMON_GENERAL_RULES,
    ConditionalGapRule,
    get_domain_config,
    infer_topic_key,
    matches_keyword,
)
from app.intelligence.financial import has_project_development_budget
from app.intelligence.importance import assess_importance
from app.intelligence.questions import generate_prioritised_questions
from app.intelligence.readiness import calculate_readiness
from app.intelligence.rrpa import compute_rrpa_for_requirements
from app.schemas.contract import (
    ClarificationQuestion,
    Dependency,
    DependencyAnalysisSummarySchema,
    Requirement,
    ReadinessResult,
)


class ResolveOutput:
    def __init__(
        self,
        *,
        requirements: List[Requirement],
        dependencies: List[Dependency],
        dependency_analysis: DependencyAnalysisSummarySchema,
        questions: List[ClarificationQuestion],
        readiness: ReadinessResult,
        warnings: List[str],
    ) -> None:
        self.requirements = requirements
        self.dependencies = dependencies
        self.dependency_analysis = dependency_analysis
        self.questions = questions
        self.readiness = readiness
        self.warnings = warnings


class ResolveEngine:
    """Pure deterministic requirement intelligence engine (zero external AI calls)."""

    def run(
        self,
        *,
        raw_text: str,
        project_domain: str,
        requirements: Sequence[Requirement],
        candidate_dependencies: Sequence[Dependency] = (),
        existing_questions: Sequence[ClarificationQuestion] = (),
        follow_up_notes_by_req: Optional[Dict[str, str]] = None,
        add_domain_gaps: bool = True,
        preserve_existing_weights: bool = False,
        reference_date: Optional[date] = None,
    ) -> ResolveOutput:
        domain_cfg = get_domain_config(project_domain, raw_text=raw_text)
        warnings: List[str] = []
        working_reqs: List[Requirement] = [r.model_copy(deep=True) for r in requirements]
        matched_rules_by_id: Dict[str, ConditionalGapRule] = {}
        critical_gate_ids: Set[str] = set()

        # Track existing text corpus for conditional activation & coverage checks
        existing_lower = raw_text.lower()
        existing_req_corpus = " ".join(
            f"{r.title} {r.description} {r.clarificationAnswer.text if r.clarificationAnswer else ''}"
            for r in working_reqs
        ).lower()
        combined_coverage = f"{existing_lower} {existing_req_corpus}"

        # 1. Conditional domain-aware gap detection (never fabricate quotes on missing items!)
        if add_domain_gaps:
            applicable_rules: List[ConditionalGapRule] = list(domain_cfg.gap_rules)
            if domain_cfg.domain_id != "general_software":
                applicable_rules.extend(COMMON_GENERAL_RULES)
            else:
                applicable_rules.extend(COMMON_GENERAL_RULES)

            next_idx = len(working_reqs) + 1
            for rule in applicable_rules:
                # Conditional activation check: only activate when context exists!
                if rule.activation_keywords and not any(
                    matches_keyword(existing_lower, kw) for kw in rule.activation_keywords
                ):
                    continue

                # Skip if already covered by existing requirement topic/keywords or client text.
                # Financial intelligence guard: registration fees (e.g. ₹100) NEVER satisfy GEN-BUDGET!
                already_covered = False
                if rule.rule_id == "GEN-BUDGET":
                    if has_project_development_budget(raw_text) or any(
                        has_project_development_budget(
                            f"{r.title} {r.description} {r.clarificationAnswer.text if r.clarificationAnswer else ''}"
                        )
                        for r in working_reqs
                    ):
                        already_covered = True
                else:
                    for r in working_reqs:
                        r_topic = infer_topic_key(
                            f"{r.title} {r.description}",
                            category=r.category,
                            domain_id=domain_cfg.domain_id,
                        )
                        if r_topic == rule.topic_key:
                            already_covered = True
                            matched_rules_by_id.setdefault(r.id, rule)
                            if rule.is_critical_gate:
                                critical_gate_ids.add(r.id)
                            break

                if already_covered:
                    continue

                if rule.rule_id != "GEN-BUDGET" and any(
                    matches_keyword(combined_coverage, kw) for kw in rule.covered_keywords
                ):
                    continue

                # Check if an existing missing item with very similar phrasing already exists
                new_id = f"R-{next_idx:02d}"
                next_idx += 1
                matched_rules_by_id[new_id] = rule
                if rule.is_critical_gate:
                    critical_gate_ids.add(new_id)

                working_reqs.append(
                    Requirement(
                        id=new_id,
                        title=rule.title,
                        category=rule.category,
                        status="missing",
                        description=rule.description,
                        evidence=[],  # Missing items NEVER carry fabricated quotations
                        explanation=rule.weight_reason,
                        ambiguityFlags=[],
                        relatedQuestionId=None,
                        origin="domain_rule",
                        priorityRank=next_idx,
                        priorityTier="high" if rule.is_critical_gate else "medium",
                        rrpaScorePlaceholder=None,
                        isCriticalBlocker=False,
                        missingRuleSource=f"{domain_cfg.display_name} Rule ({rule.rule_id})",
                    )
                )
        else:
            # During recalculation, pin existing domain_rule items by their exact rule ID
            # in missingRuleSource first (prevents e.g. GEN-BUDGET drifting to GEN-HOSTING).
            all_rules = list(domain_cfg.gap_rules) + list(COMMON_GENERAL_RULES)
            rules_by_id = {rule.rule_id: rule for rule in all_rules}
            import re as _re

            for r in working_reqs:
                pinned_rule: Optional[ConditionalGapRule] = None
                if r.missingRuleSource:
                    m_id = _re.search(r"\(([A-Z]+-[A-Z0-9-]+)\)", r.missingRuleSource)
                    if m_id and m_id.group(1) in rules_by_id:
                        pinned_rule = rules_by_id[m_id.group(1)]
                if pinned_rule is not None:
                    matched_rules_by_id[r.id] = pinned_rule
                    if pinned_rule.is_critical_gate:
                        critical_gate_ids.add(r.id)
                    continue
                r_topic = infer_topic_key(
                    f"{r.title} {r.description}",
                    category=r.category,
                    domain_id=domain_cfg.domain_id,
                )
                for rule in all_rules:
                    if r_topic == rule.topic_key:
                        matched_rules_by_id.setdefault(r.id, rule)
                        if rule.is_critical_gate:
                            critical_gate_ids.add(r.id)
                        break

        # 2. Deduplicate overlapping requirements & separate optional suggestions
        deduped_reqs, dedup_notes = deduplicate_requirements(working_reqs)
        warnings.extend(dedup_notes)

        # Re-normalize stable IDs while remapping candidate edges & rule matches cleanly
        old_to_new: Dict[str, str] = {}
        normalized_reqs: List[Requirement] = []
        new_matched_rules: Dict[str, ConditionalGapRule] = {}
        new_critical_gates: Set[str] = set()
        excluded_count = len(working_reqs) - len(deduped_reqs)

        for idx, req in enumerate(deduped_reqs, start=1):
            # Preserve existing R-xx IDs when recalculating (add_domain_gaps=False) so user answers stay pinned
            assigned_id = req.id if not add_domain_gaps else f"R-{idx:02d}"
            old_to_new[req.id] = assigned_id
            if req.id in matched_rules_by_id:
                new_matched_rules[assigned_id] = matched_rules_by_id[req.id]
            if req.id in critical_gate_ids:
                new_critical_gates.add(assigned_id)

            if preserve_existing_weights:
                membership = req.scopeMembership
                excluded = req.excludedFromScore
            else:
                membership, _mem_reason = classify_scope_membership(req)
                excluded = is_excluded_membership(membership)
            if excluded:
                excluded_count += 1
            # Conservative unresolved_membership policy: uncertain membership stays
            # outside confirmed scope (status capped to 'unclear') pending human review.
            eff_status = (
                "unclear"
                if (membership == "unresolved_membership" and req.status == "confirmed")
                else req.status
            )
            normalized_reqs.append(
                req.model_copy(
                    update={
                        "id": assigned_id,
                        "status": eff_status,
                        "scopeMembership": membership,
                        "excludedFromScore": excluded,
                    }
                )
            )

        # Remap candidate dependency IDs cleanly
        remapped_candidates: List[Dependency] = []
        for dep in candidate_dependencies:
            src = old_to_new.get(dep.sourceId, dep.sourceId)
            tgt = old_to_new.get(dep.targetId, dep.targetId)
            remapped_candidates.append(dep.model_copy(update={"sourceId": src, "targetId": tgt}))

        # Only relevant (non-optional) requirements enter scoring, graph weights & RRPA
        relevant_reqs = [r for r in normalized_reqs if not r.excludedFromScore]

        # 3. Deterministic importance weights (1..5)
        weights_by_id: Dict[str, int] = {}
        weight_reasons_by_id: Dict[str, str] = {}
        for r in normalized_reqs:
            if preserve_existing_weights and r.importanceWeight in (1, 2, 3, 4, 5):
                weights_by_id[r.id] = r.importanceWeight
                weight_reasons_by_id[r.id] = r.weightReason or "Preserved existing requirement weight."
                continue
            rule = new_matched_rules.get(r.id)
            assessment = assess_importance(
                title=r.title,
                description=r.description,
                category=r.category,
                domain_id=domain_cfg.domain_id,
                rule_weight=rule.importance_weight if rule else None,
                rule_reason=rule.weight_reason if rule else None,
                is_critical_gate=r.id in new_critical_gates,
            )
            weights_by_id[r.id] = assessment.weight
            weight_reasons_by_id[r.id] = assessment.reason

        # 4. Dependency graph construction, cycle detection & critical blocker identification
        dep_summary = analyze_dependencies(
            requirements=relevant_reqs,
            candidate_edges=remapped_candidates,
            domain_config=domain_cfg,
            weights_by_id=weights_by_id,
            critical_gate_ids=new_critical_gates,
        )
        warnings.extend(dep_summary.warnings)

        # 5. Weighted Project Readiness Score (exact Slide 6 formula!)
        readiness = calculate_readiness(
            relevant_requirements=relevant_reqs,
            weights_by_id=weights_by_id,
            critical_blocker_ids=dep_summary.critical_blocker_ids,
            excluded_count=excluded_count,
        )

        # 6. RRPA (exact Slide 6 formula: P = 0.4C + 0.35D + 0.25R)
        rrpa_by_id, ordered_unresolved_ids = compute_rrpa_for_requirements(
            requirements=relevant_reqs,
            weights_by_id=weights_by_id,
            transitive_downstream=dep_summary.transitive_downstream,
            critical_blocker_ids=dep_summary.critical_blocker_ids,
            raw_text=raw_text,
            reference_date=reference_date,
        )

        # 7. Remap existing questions by new requirement ID and generate prioritised list
        existing_q_map: Dict[str, ClarificationQuestion] = {}
        for q in existing_questions:
            mapped_req = old_to_new.get(q.requirementId, q.requirementId)
            existing_q_map[mapped_req] = q

        remapped_follow_ups: Dict[str, str] = {}
        if follow_up_notes_by_req:
            for old_rid, note in follow_up_notes_by_req.items():
                remapped_follow_ups[old_to_new.get(old_rid, old_rid)] = note

        questions = generate_prioritised_questions(
            requirements=relevant_reqs,
            ordered_unresolved_ids=ordered_unresolved_ids,
            rrpa_by_id=rrpa_by_id,
            downstream_ids=dep_summary.downstream_ids,
            matched_rules_by_id=new_matched_rules,
            existing_questions_by_req=existing_q_map,
            follow_up_notes_by_req=remapped_follow_ups,
        )
        question_by_req = {q.requirementId: q for q in questions}

        # 8. Finalize enriched Requirement objects with deterministic ranks & explanations
        rank_map: Dict[str, int] = {rid: idx for idx, rid in enumerate(ordered_unresolved_ids, start=1)}
        confirmed_rank_cursor = len(ordered_unresolved_ids) + 1
        blocker_set = set(dep_summary.critical_blocker_ids)

        enriched_reqs: List[Requirement] = []
        for r in normalized_reqs:
            if r.excludedFromScore:
                enriched_reqs.append(
                    r.model_copy(
                        update={
                            "importanceWeight": weights_by_id.get(r.id, 1),
                            "weightReason": (
                                "Excluded from readiness score as explicitly excluded scope."
                                if r.scopeMembership == "excluded"
                                else (
                                    "Excluded from readiness score as future-phase scope."
                                    if r.scopeMembership == "future_phase"
                                    else "Excluded from readiness score as optional or unapproved scope."
                                )
                            ),
                            "priorityRank": confirmed_rank_cursor,
                            "priorityTier": "low",
                            "isCriticalBlocker": False,
                            "relatedQuestionId": None,
                        }
                    )
                )
                confirmed_rank_cursor += 1
                continue

            rrpa = rrpa_by_id[r.id]
            if r.id in rank_map:
                prank = rank_map[r.id]
            else:
                prank = confirmed_rank_cursor
                confirmed_rank_cursor += 1

            q_obj = question_by_req.get(r.id)
            enriched_reqs.append(
                r.model_copy(
                    update={
                        "importanceWeight": weights_by_id[r.id],
                        "weightReason": weight_reasons_by_id[r.id],
                        "priorityRank": prank,
                        "priorityTier": rrpa.tier,
                        "rrpaScorePlaceholder": rrpa.score100,
                        "rrpa": rrpa,
                        "isCriticalBlocker": r.id in blocker_set,
                        "directDownstreamCount": dep_summary.direct_downstream.get(r.id, 0),
                        "transitiveDownstreamCount": dep_summary.transitive_downstream.get(r.id, 0),
                        "blockedByIds": dep_summary.blocked_by_unresolved.get(r.id, []),
                        "relatedQuestionId": q_obj.id if q_obj else None,
                    }
                )
            )

        enriched_reqs.sort(key=lambda item: (item.priorityRank, item.id))

        dep_schema = DependencyAnalysisSummarySchema(
            nodeCount=len(relevant_reqs),
            edgeCount=len(dep_summary.edges),
            isAcyclic=dep_summary.is_acyclic,
            cycles=dep_summary.cycles,
            stronglyConnectedGroups=dep_summary.strongly_connected_groups,
            topologicalOrder=dep_summary.topological_order,
            criticalBlockerIds=dep_summary.critical_blocker_ids,
        )

        return ResolveOutput(
            requirements=enriched_reqs,
            dependencies=dep_summary.edges,
            dependency_analysis=dep_schema,
            questions=questions,
            readiness=readiness,
            warnings=warnings,
        )


def run_resolve_intelligence(
    *,
    raw_text: str,
    project_domain: str,
    requirements: Sequence[Requirement],
    candidate_dependencies: Sequence[Dependency] = (),
    existing_questions: Sequence[ClarificationQuestion] = (),
    follow_up_notes_by_req: Optional[Dict[str, str]] = None,
    add_domain_gaps: bool = True,
    reference_date: Optional[date] = None,
) -> ResolveOutput:
    return ResolveEngine().run(
        raw_text=raw_text,
        project_domain=project_domain,
        requirements=requirements,
        candidate_dependencies=candidate_dependencies,
        existing_questions=existing_questions,
        follow_up_notes_by_req=follow_up_notes_by_req,
        add_domain_gaps=add_domain_gaps,
        reference_date=reference_date,
    )
