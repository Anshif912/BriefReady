"""Analysis orchestration: extraction -> evidence grounding -> BriefReady Resolve."""

import uuid
from datetime import datetime, timezone
from typing import Dict, List, Optional, Tuple

from app.config import Settings
from app.intelligence.engine import ResolveEngine
from app.intelligence.post_extraction import (
    apply_provider_independent_validation,
    detect_derived_date_note,
)
from app.prompts.extraction_prompt import PROMPT_VERSION
from app.providers.registry import ProviderRegistry
from app.schemas.contract import (
    AnalysisMetadata,
    AnalysisResult,
    BriefField,
    BriefListItem,
    CapabilityIndicators,
    ChecklistItem,
    ClarificationQuestion,
    Dependency,
    Evidence,
    ProjectBrief,
    ProjectRequest,
    Requirement,
)
from app.schemas.voicetrace import VoiceSourceMetadata
from app.utils.evidence import locate_and_verify_quote, py_index_to_utf16_offset
from app.utils.multilingual_verify import (
    check_multilingual_consistency,
    is_cross_script_pair,
    run_batched_semantic_verification,
)
from app.utils.security import (
    detect_injection_signals,
    sanitize_client_text_for_checks,
    strip_unsafe_markup,
)


class AnalysisValidationError(ValueError):
    """Safe input validation error surfaced directly as HTTP 400."""

    def __init__(self, code: str, message: str) -> None:
        self.code = code
        self.message = message
        super().__init__(message)


class AnalysisService:
    def __init__(self, settings: Settings, registry: ProviderRegistry) -> None:
        self._settings = settings
        self._registry = registry
        self._resolve_engine = ResolveEngine()

    async def analyze(
        self,
        project_name: str,
        raw_text: str,
        voice_source: Optional[VoiceSourceMetadata] = None,
    ) -> AnalysisResult:
        # 1. Input validation without mutating original verbatim client text
        try:
            sanitize_client_text_for_checks(raw_text)
        except ValueError as exc:
            raise AnalysisValidationError("INVALID_CHARACTERS", str(exc)) from exc

        trimmed_len = len(raw_text.strip())
        if trimmed_len == 0:
            raise AnalysisValidationError(
                "EMPTY_REQUEST",
                "Paste a client project request before running analysis.",
            )
        if trimmed_len < self._settings.min_request_chars:
            raise AnalysisValidationError(
                "REQUEST_TOO_SHORT",
                f"Provide at least {self._settings.min_request_chars} characters describing the project request.",
            )
        if len(raw_text) > self._settings.max_request_chars:
            raise AnalysisValidationError(
                "REQUEST_TOO_LARGE",
                f"Request exceeds the {self._settings.max_request_chars:,}-character safety limit. Please shorten or split the brief.",
            )

        clean_project_name = strip_unsafe_markup(project_name)[:140] or "Untitled client request"
        submitted_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        injection_signals = detect_injection_signals(raw_text)

        # 2. Multi-provider extraction (Gemini -> Groq -> Deterministic Rules)
        outcome = await self._registry.manager.extract(clean_project_name, raw_text)
        extracted = outcome.result.payload
        mode = outcome.result.mode
        provider = outcome.result.provider

        # 3. Verbatim UTF-16 evidence grounding & anti-fabrication checks
        temp_to_stable: Dict[str, str] = {}
        grounded_requirements: List[Requirement] = []
        seed_questions: List[ClarificationQuestion] = []
        used_spans: set[Tuple[int, int]] = set()
        evidence_counter = 1
        evidence_rejected = 0
        evidence_downgraded = 0
        cross_script_candidates: List[Tuple[int, str, str, str, str, str]] = []

        for idx, raw_req in enumerate(extracted.requirements, start=1):
            stable_id = f"R-{idx:02d}"
            temp_to_stable[raw_req.temp_id] = stable_id

            title = strip_unsafe_markup(raw_req.title)[:140] or f"Requirement {stable_id}"
            description = strip_unsafe_markup(raw_req.description)[:600]
            status = raw_req.proposed_status
            evidence_list: List[Evidence] = []
            origin = (
                "ai_gap"
                if (status == "missing" and provider != "deterministic_rules")
                else ("domain_rule" if status == "missing" else "source")
            )
            ambiguity_flags = [strip_unsafe_markup(t) for t in raw_req.ambiguity_terms if t.strip()]
            explanation_parts: List[str] = []

            if status == "missing":
                if raw_req.source_quote:
                    evidence_rejected += 1
                explanation_parts.append(
                    strip_unsafe_markup(raw_req.missing_rule_reason)
                    if raw_req.missing_rule_reason
                    else "Essential detail not supplied in the client request."
                )
            else:
                verified = (
                    locate_and_verify_quote(
                        raw_text=raw_text,
                        quote=raw_req.source_quote,
                        title=title,
                        description=description,
                        context_hint=raw_req.context_hint,
                        used_spans=used_spans,
                    )
                    if raw_req.source_quote
                    else None
                )

                if verified is None:
                    evidence_rejected += 1
                    if status == "confirmed":
                        status = "unclear"
                        evidence_downgraded += 1
                        explanation_parts.append(
                            "Downgraded from Confirmed because the cited quotation could not be verified verbatim in the original text."
                        )
                    else:
                        explanation_parts.append(
                            "Cited quotation could not be matched verbatim in the original text; human verification required."
                        )
                else:
                    used_spans.add((verified.py_start, verified.py_end))
                    evidence_list.append(
                        Evidence(
                            id=f"EV-{evidence_counter:02d}",
                            quote=verified.quote,
                            startOffset=verified.start_utf16,
                            endOffset=verified.end_utf16,
                            ambiguityTerms=ambiguity_flags,
                            note=verified.note,
                            offsetVerified=True,
                            supportCheck=verified.support_check,
                        )
                    )
                    evidence_counter += 1

                    if verified.support_check == "weak_lexical_match" and status == "confirmed":
                        if is_cross_script_pair(verified.quote, f"{title} {description}"):
                            layer_c = check_multilingual_consistency(verified.quote, title, description)
                            if layer_c.outcome == "negation_conflict":
                                status = "unclear"
                                evidence_downgraded += 1
                                evidence_list[-1] = evidence_list[-1].model_copy(
                                    update={
                                        "supportCheck": "contradicted",
                                        "verificationMethod": "layer_c_negation_guard",
                                        "verificationStatus": "contradicted",
                                        "verificationReason": layer_c.reason,
                                        "note": layer_c.reason,
                                    }
                                )
                                explanation_parts.append(layer_c.reason)
                            else:
                                # Defer conservative decision until batched Layer D check runs below
                                cross_script_candidates.append(
                                    (
                                        len(grounded_requirements),
                                        stable_id,
                                        verified.quote,
                                        title,
                                        description,
                                        layer_c.outcome,
                                    )
                                )
                                evidence_list[-1] = evidence_list[-1].model_copy(
                                    update={
                                        "verificationMethod": "layer_cd_pending",
                                        "verificationReason": layer_c.reason,
                                    }
                                )
                        else:
                            status = "unclear"
                            evidence_downgraded += 1
                            explanation_parts.append(
                                "Downgraded from Confirmed because the matched quotation shows limited keyword overlap with this requirement; please verify manually."
                            )
                    elif verified.support_check == "ambiguous_repeat" and status == "confirmed":
                        status = "unclear"
                        evidence_downgraded += 1
                        explanation_parts.append(
                            "Downgraded from Confirmed because this phrase repeats multiple times without disambiguating context."
                        )

                    if raw_req.ambiguity_reason:
                        explanation_parts.append(strip_unsafe_markup(raw_req.ambiguity_reason))
                    elif status == "confirmed":
                        explanation_parts.append("Grounded verbatim in the original client request.")

            if status in ("unclear", "missing") and raw_req.clarification_question:
                seed_questions.append(
                    ClarificationQuestion(
                        id=f"Q-SEED-{idx:02d}",
                        priorityRank=idx,
                        priorityTier="medium",
                        requirementId=stable_id,
                        question=strip_unsafe_markup(raw_req.clarification_question),
                        whyItMatters=strip_unsafe_markup(
                            raw_req.why_it_matters or "Clarifying this item avoids rework before development."
                        ),
                    )
                )

            grounded_requirements.append(
                Requirement(
                    id=stable_id,
                    title=title,
                    category=raw_req.category,
                    status=status,
                    description=description,
                    evidence=evidence_list,
                    explanation=" ".join(explanation_parts).strip(),
                    ambiguityFlags=ambiguity_flags,
                    relatedQuestionId=None,
                    origin=origin,  # type: ignore[arg-type]
                    priorityRank=idx,
                    priorityTier="medium",
                    rrpaScorePlaceholder=None,
                    isCriticalBlocker=False,
                    missingRuleSource=(
                        strip_unsafe_markup(raw_req.missing_rule_reason)
                        if status == "missing" and raw_req.missing_rule_reason
                        else None
                    ),
                )
            )

        # Validate candidate edges (only existing temp IDs, no self-loops)
        candidate_deps: List[Dependency] = []
        valid_req_ids = {r.id for r in grounded_requirements}
        for c_idx, cand in enumerate(extracted.dependency_candidates, start=1):
            src = temp_to_stable.get(cand.source_temp_id)
            tgt = temp_to_stable.get(cand.target_temp_id)
            if not src or not tgt or src == tgt or src not in valid_req_ids or tgt not in valid_req_ids:
                continue
            candidate_deps.append(
                Dependency(
                    id=f"DEP-CAND-{c_idx:02d}",
                    sourceId=src,
                    targetId=tgt,
                    type=cand.type,
                    label=strip_unsafe_markup(cand.label)[:140],
                    reason=f"Extracted relationship candidate ({cand.type}).",
                    provenance="inferred_candidate",
                    isCritical=False,
                    isAuthoritative=False,
                )
            )

        # 3a. Layer D+E batched cross-script semantic verification (single bounded call max!)
        if cross_script_candidates and provider != "deterministic_rules":
            batch_input = [
                {"id": sid, "quote": q, "title": t, "description": d}
                for _, sid, q, t, d, _ in cross_script_candidates
            ]
            verdicts = await run_batched_semantic_verification(batch_input, self._settings)
            for req_idx, sid, _q, _t, _d, layer_c_out in cross_script_candidates:
                req_obj = grounded_requirements[req_idx]
                ev_obj = req_obj.evidence[0]
                v_outcome, v_reason = verdicts.get(
                    sid,
                    ("verification_unavailable", "Verifier omitted item; human review required."),
                )
                if v_outcome == "supported":
                    # Layer E: promote ONLY when Layer D returned supported AND Layer C had zero negation conflict
                    new_ev = ev_obj.model_copy(
                        update={
                            "supportCheck": "supported",
                            "verificationMethod": f"layer_d_batched+{layer_c_out}",
                            "verificationStatus": "supported",
                            "verificationReason": v_reason,
                            "note": f"Cross-script verified: {v_reason}",
                        }
                    )
                    grounded_requirements[req_idx] = req_obj.model_copy(
                        update={"evidence": [new_ev]}
                    )
                elif v_outcome == "contradicted":
                    evidence_downgraded += 1
                    new_ev = ev_obj.model_copy(
                        update={
                            "supportCheck": "contradicted",
                            "verificationMethod": "layer_d_batched",
                            "verificationStatus": "contradicted",
                            "verificationReason": v_reason,
                            "note": f"Cross-script contradiction: {v_reason}",
                        }
                    )
                    grounded_requirements[req_idx] = req_obj.model_copy(
                        update={
                            "status": "unclear",
                            "evidence": [new_ev],
                            "explanation": f"Downgraded from Confirmed due to cross-script contradiction: {v_reason}".strip(),
                        }
                    )
                else:
                    evidence_downgraded += 1
                    new_ev = ev_obj.model_copy(
                        update={
                            "supportCheck": "weak_lexical_match",
                            "verificationMethod": "layer_d_batched",
                            "verificationStatus": v_outcome,
                            "verificationReason": v_reason,
                            "note": v_reason,
                        }
                    )
                    grounded_requirements[req_idx] = req_obj.model_copy(
                        update={
                            "status": "unclear",
                            "evidence": [new_ev],
                            "explanation": f"Downgraded from Confirmed pending cross-script human review ({v_reason}).".strip(),
                        }
                    )

        # 3b. Provider-independent ambiguity & conditional-config validation (shared across Gemini, Groq & rules)
        grounded_requirements, seed_questions = apply_provider_independent_validation(
            raw_text=raw_text,
            requirements=grounded_requirements,
            seed_questions=seed_questions,
        )

        # 4. Run deterministic BriefReady Resolve engine (zero extra AI calls!)
        clean_domain = strip_unsafe_markup(extracted.project_domain)[:80] or "general_software"
        resolve_out = self._resolve_engine.run(
            raw_text=raw_text,
            project_domain=clean_domain,
            requirements=grounded_requirements,
            candidate_dependencies=candidate_deps,
            existing_questions=seed_questions,
            add_domain_gaps=True,
        )

        # 5. Confirmed-only Project Brief ("To be confirmed" for unresolved items; exclusions preserved separately)
        brief = _build_project_brief(
            project_title=clean_project_name,
            generated_at=submitted_at,
            mode=mode,
            raw_text=raw_text,
            summary_confirmed_only=extracted.summary_confirmed_only,
            requirements=resolve_out.requirements,
        )

        # 6. Transparent warnings, limitations & non-sensitive metadata
        warnings: List[str] = list(
            dict.fromkeys(
                [strip_unsafe_markup(n) for n in extracted.extraction_notes if n.strip()]
                + resolve_out.warnings
            )
        )
        if injection_signals:
            warnings.append(
                f"Detected {len(injection_signals)} instruction-like pattern(s) in client text; treated strictly as untrusted data."
            )
        if evidence_rejected > 0:
            warnings.append(
                f"{evidence_rejected} cited quotation(s) failed verbatim verification and were rejected or downgraded."
            )
        if evidence_downgraded > 0:
            warnings.append(
                f"{evidence_downgraded} requirement(s) were downgraded from Confirmed for human verification."
            )

        limitations: List[str] = [
            "Readiness Score and RRPA follow the Round 1 proposal heuristics (BuildWithBold.pdf Slide 6) and are project-specific indicators, not scientifically validated predictive models.",
        ]
        if mode == "rule_based":
            limitations.append(
                "Limited deterministic rule-based extraction was used; semantic nuance, paraphrased commitments, and subtle contradictions may be missed."
            )
        else:
            limitations.append(
                "AI-assisted extraction can miss implied constraints or misclassify ambiguous wording; verify every highlighted quote against the unchanged client request."
            )

        metadata = AnalysisMetadata(
            fallbackUsed=outcome.fallback_used,
            fallbackReason=outcome.fallback_reason,
            attemptedProviders=outcome.attempts,
            processingDurationMs=outcome.total_duration_ms,
            promptVersion=PROMPT_VERSION,
            modelUsed=outcome.result.model_used,
            injectionSignalsDetected=len(injection_signals),
            evidenceRejectedCount=evidence_rejected,
            evidenceDowngradedCount=evidence_downgraded,
            capabilities=CapabilityIndicators(
                extraction="live_ai" if mode == "ai_assisted" else "rule_based",
                evidenceVerification="verified_utf16",
                readinessScoring="deterministic_prs_v1",
                dependencyIntelligence="deterministic_networkx_v1",
                rrpaRanking="deterministic_rrpa_v1",
                clarificationQuestions="prioritised_deterministic",
            ),
            limitations=limitations,
        )

        return AnalysisResult(
            schemaVersion="1.2.0-stage4",
            analysisId=f"analysis-{uuid.uuid4().hex[:12]}",
            mode=mode,
            provider=provider,
            degradedReason=outcome.degraded_reason,
            generatedAt=submitted_at,
            warnings=warnings,
            projectRequest=ProjectRequest(
                id=f"req-{uuid.uuid4().hex[:10]}",
                projectName=clean_project_name,
                projectDomain=clean_domain,
                rawText=raw_text,
                characterCount=py_index_to_utf16_offset(raw_text, len(raw_text)),
                submittedAt=submitted_at,
                isSample=False,
            ),
            requirements=resolve_out.requirements,
            dependencies=resolve_out.dependencies,
            dependencyAnalysis=resolve_out.dependency_analysis,
            questions=resolve_out.questions,
            readiness=resolve_out.readiness,
            brief=brief,
            metadata=metadata,
            voiceSource=voice_source,
        )


def _build_project_brief(
    project_title: str,
    generated_at: str,
    mode: str,
    raw_text: str,
    summary_confirmed_only: Optional[str],
    requirements: List[Requirement],
) -> ProjectBrief:
    relevant = [r for r in requirements if not r.excludedFromScore]
    excluded = [r for r in requirements if r.excludedFromScore]
    confirmed = [r for r in relevant if r.status == "confirmed"]
    unresolved = [r for r in relevant if r.status in ("unclear", "missing")]

    confirmed_timeline = [r for r in confirmed if r.category == "timeline"]
    timeline_value = (
        "; ".join(r.description.rstrip(".") for r in confirmed_timeline) + "."
        if confirmed_timeline
        else "To be confirmed"
    )

    overview_clean = strip_unsafe_markup(summary_confirmed_only or "") if summary_confirmed_only else ""
    overview_is_confirmed = bool(overview_clean and confirmed)
    overview_value = overview_clean if overview_is_confirmed else (
        f"Confirmed requirements identified: {', '.join(r.title for r in confirmed[:4])}."
        if confirmed
        else "To be confirmed"
    )
    overview_derived_note = detect_derived_date_note(overview_value, raw_text)
    if overview_derived_note:
        overview_is_confirmed = False

    def to_items(reqs: List[Requirement], prefix: str, force_unconfirmed: bool = False) -> List[BriefListItem]:
        return [
            BriefListItem(
                id=f"{prefix}-{idx}",
                label=r.title,
                detail=(
                    f"To be confirmed ({r.description})"
                    if (force_unconfirmed or r.status != "confirmed")
                    else r.description
                ),
                isConfirmed=not force_unconfirmed and r.status == "confirmed",
                isUserEdited=False,
                sourceRequirementIds=[r.id],
            )
            for idx, r in enumerate(reqs, start=1)
        ]

    deliverables = [r for r in relevant if r.category == "deliverable"]
    features = [r for r in relevant if r.category in ("feature", "technical", "design")]
    constraints = [r for r in relevant if r.category in ("constraint", "commercial", "operations")]
    responsibilities = [r for r in relevant if r.category == "responsibility"]

    checklist = [
        ChecklistItem(
            id=f"CHK-{idx:02d}",
            label=r.title if r.status == "confirmed" else f"{r.title} (pending {r.relatedQuestionId or 'review'})",
            requirementId=r.id,
            status=r.status,
            completed=False,
        )
        for idx, r in enumerate(
            [r for r in relevant if r.category in ("deliverable", "feature", "responsibility")][:12],
            start=1,
        )
    ]

    excluded_items = [
        BriefListItem(
            id=f"excl-{idx}",
            label=r.title,
            detail=r.description,
            isConfirmed=False,
            isUserEdited=False,
            sourceRequirementIds=[r.id],
        )
        for idx, r in enumerate(excluded, start=1)
    ]

    return ProjectBrief(
        projectTitle=project_title,
        generatedAt=generated_at,
        analysisMode=mode,  # type: ignore[arg-type]
        overview=BriefField(
            id="brief-overview",
            label="Project overview",
            value=overview_value,
            defaultValue=overview_value,
            isConfirmed=overview_is_confirmed,
            isUserEdited=False,
            sourceRequirementIds=[r.id for r in confirmed[:4]],
            provenanceNote=overview_derived_note,
        ),
        objectives=to_items(confirmed[:3], "obj"),
        timeline=BriefField(
            id="brief-timeline",
            label="Target launch timeline",
            value=timeline_value,
            defaultValue=timeline_value,
            isConfirmed=bool(confirmed_timeline),
            isUserEdited=False,
            sourceRequirementIds=[r.id for r in confirmed_timeline]
            or [r.id for r in unresolved if r.category == "timeline"],
        ),
        confirmedScope=to_items(confirmed, "scope"),
        deliverables=to_items(deliverables, "del"),
        functionalRequirements=to_items(features, "func"),
        constraints=to_items(constraints, "con"),
        responsibilities=to_items(responsibilities, "resp"),
        unresolvedDetails=to_items(unresolved, "unres", force_unconfirmed=True),
        excludedScope=excluded_items,
        deliverablesChecklist=checklist,
    )
