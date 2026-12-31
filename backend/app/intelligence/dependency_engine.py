"""Dependency Intelligence Engine powered by NetworkX.

Exact edge convention from BuildWithBold.pdf Slide 6:
    A -> B  means  B depends on A  (A is a prerequisite / blocker for B).

Hardened guarantees:
- Duplicate edge prevention & bounded graph size safety (60 nodes / 120 edges).
- Edge provenance (`explicit_client`, `domain_rule`, `inferred_candidate`).
- Bounded cycle reporting (max 10 simple cycles, preventing exponential blowup
  on dense graphs) + polynomial-time strongly connected components (SCC).
- Cycles are NEVER silently deleted; conflicting directions are reported clearly.
- Inferred candidates NEVER independently mark requirements as critical blockers.
- Direct & unique transitive downstream counts (`nx.descendants`).
"""

import itertools
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Sequence, Set, Tuple

import networkx as nx

from app.intelligence.domain_rules import DomainConfig, infer_topic_key, matches_keyword
from app.schemas.contract import Dependency, DependencyProvenance, Requirement

MAX_GRAPH_NODES = 60
MAX_GRAPH_EDGES = 120
MAX_REPORTED_CYCLES = 10

_PROVENANCE_RANK: Dict[DependencyProvenance, int] = {
    "explicit_client": 3,
    "domain_rule": 2,
    "inferred_candidate": 1,
}


@dataclass(frozen=True)
class DependencyAnalysisSummary:
    edges: List[Dependency]
    is_acyclic: bool
    cycles: List[List[str]]
    strongly_connected_groups: List[List[str]]
    topological_order: Optional[List[str]]
    direct_downstream: Dict[str, int]
    transitive_downstream: Dict[str, int]
    downstream_ids: Dict[str, List[str]]
    blocked_by_unresolved: Dict[str, List[str]]
    critical_blocker_ids: List[str]
    warnings: List[str] = field(default_factory=list)


def analyze_dependencies(
    *,
    requirements: Sequence[Requirement],
    candidate_edges: Sequence[Dependency],
    domain_config: DomainConfig,
    weights_by_id: Dict[str, int],
    critical_gate_ids: Set[str],
) -> DependencyAnalysisSummary:
    reqs = list(requirements)[:MAX_GRAPH_NODES]
    valid_ids = {r.id for r in reqs}
    req_by_id = {r.id: r for r in reqs}
    warnings: List[str] = []

    if len(requirements) > MAX_GRAPH_NODES:
        warnings.append(
            f"Dependency graph bounded to the first {MAX_GRAPH_NODES} requirements for safety."
        )

    edge_map: Dict[Tuple[str, str], Dependency] = {}

    def register_edge(dep: Dependency) -> None:
        if dep.sourceId == dep.targetId:
            warnings.append(f"Ignored self-referencing dependency on {dep.sourceId}.")
            return
        if dep.sourceId not in valid_ids or dep.targetId not in valid_ids:
            return
        key = (dep.sourceId, dep.targetId)
        existing = edge_map.get(key)
        if existing is None:
            if len(edge_map) >= MAX_GRAPH_EDGES:
                return
            edge_map[key] = dep
            return
        if _PROVENANCE_RANK[dep.provenance] > _PROVENANCE_RANK[existing.provenance]:
            edge_map[key] = dep

    # 1. Validated explicit / AI candidate edges
    for edge in candidate_edges:
        prov: DependencyProvenance = (
            edge.provenance if edge.provenance in _PROVENANCE_RANK else "inferred_candidate"
        )
        register_edge(
            Dependency(
                id=edge.id,
                sourceId=edge.sourceId,
                targetId=edge.targetId,
                type=edge.type,
                label=edge.label,
                reason=edge.reason or f"Candidate relationship: {edge.label}",
                provenance=prov,
                isCritical=False,
                isAuthoritative=prov != "inferred_candidate",
            )
        )

    # 2. Deterministic domain-specific dependency rules
    topic_to_reqs: Dict[str, List[Requirement]] = {}
    for r in reqs:
        topic = infer_topic_key(f"{r.title} {r.description}")
        if topic:
            topic_to_reqs.setdefault(topic, []).append(r)

    for rule in domain_config.dependency_rules:
        sources = topic_to_reqs.get(rule.source_topic, [])
        if not sources:
            continue
        sources_sorted = sorted(
            sources,
            key=lambda r: (0 if r.status == "missing" else (1 if r.status == "unclear" else 2), r.id),
        )
        source_req = sources_sorted[0]
        for target_req in reqs:
            if target_req.id == source_req.id:
                continue
            target_text = f"{target_req.title} {target_req.description}".lower()
            if any(matches_keyword(target_text, kw) for kw in rule.target_keywords):
                if infer_topic_key(target_text) == rule.source_topic:
                    continue
                register_edge(
                    Dependency(
                        id=f"DEP-RULE-{rule.rule_id}",
                        sourceId=source_req.id,
                        targetId=target_req.id,
                        type=rule.dep_type,  # type: ignore[arg-type]
                        label=rule.label,
                        reason=rule.reason,
                        provenance="domain_rule",
                        isCritical=False,
                        isAuthoritative=True,
                    )
                )

    # Flag opposing edge pairs where an unverified inferred edge reverses an authoritative edge
    for (src, tgt), dep in list(edge_map.items()):
        reverse = edge_map.get((tgt, src))
        if reverse and dep.provenance == "domain_rule" and reverse.provenance == "inferred_candidate":
            warnings.append(
                f"Contradictory inferred direction ({tgt} → {src}) conflicts with domain rule ({src} → {tgt}); both preserved for human review."
            )

    # Build full graph (preserves ALL edges including conflicts) + authoritative graph for blocker checks
    graph = nx.DiGraph()
    auth_graph = nx.DiGraph()
    for r in reqs:
        graph.add_node(r.id)
        auth_graph.add_node(r.id)
    for (src, tgt), dep in edge_map.items():
        graph.add_edge(src, tgt)
        if dep.provenance != "inferred_candidate":
            auth_graph.add_edge(src, tgt)

    # Polynomial SCC analysis + strictly bounded simple cycle reporting
    sccs = [sorted(comp) for comp in nx.strongly_connected_components(graph) if len(comp) > 1]
    sccs.sort()
    is_acyclic = len(sccs) == 0

    reported_cycles: List[List[str]] = []
    if not is_acyclic:
        for cyc in itertools.islice(nx.simple_cycles(graph), MAX_REPORTED_CYCLES):
            reported_cycles.append(sorted(cyc))
        reported_cycles.sort()
        cycle_preview = "; ".join(" → ".join(c + [c[0]]) for c in reported_cycles[:3])
        extra = " (additional cycles omitted)" if len(reported_cycles) >= MAX_REPORTED_CYCLES else ""
        warnings.append(
            f"Dependency conflict detected (cycle): {cycle_preview}{extra}. Edges were preserved; clarify prerequisite order with the client."
        )

    topo_order: Optional[List[str]] = None
    if is_acyclic:
        topo_order = list(nx.topological_sort(graph))

    direct_downstream: Dict[str, int] = {}
    transitive_downstream: Dict[str, int] = {}
    downstream_ids: Dict[str, List[str]] = {}
    auth_downstream_count: Dict[str, int] = {}
    blocked_by_unresolved: Dict[str, List[str]] = {r.id: [] for r in reqs}

    for r in reqs:
        direct_downstream[r.id] = int(graph.out_degree(r.id))
        desc = sorted(nx.descendants(graph, r.id))
        transitive_downstream[r.id] = len(desc)
        downstream_ids[r.id] = desc
        auth_downstream_count[r.id] = len(nx.descendants(auth_graph, r.id))

    for r in reqs:
        if r.status in ("missing", "unclear"):
            for target_id in downstream_ids[r.id]:
                if r.id not in blocked_by_unresolved[target_id]:
                    blocked_by_unresolved[target_id].append(r.id)
    for rid in blocked_by_unresolved:
        blocked_by_unresolved[rid].sort()

    # Critical unresolved blockers: ONLY missing critical domain gates OR weight-5 unresolved items
    # with at least 1 AUTHORITATIVE (non-inferred) downstream edge (prevents cycle/inferred inflation).
    critical_blocker_ids: List[str] = []
    for r in reqs:
        if r.status not in ("missing", "unclear"):
            continue
        w = weights_by_id.get(r.id, 3)
        if (w >= 5 and (auth_downstream_count[r.id] >= 1 or r.id in critical_gate_ids)) or (
            r.status == "missing" and r.id in critical_gate_ids
        ):
            critical_blocker_ids.append(r.id)
    critical_blocker_ids.sort()
    blocker_set = set(critical_blocker_ids)

    final_edges: List[Dependency] = []
    for idx, (_, dep) in enumerate(sorted(edge_map.items()), start=1):
        src_req = req_by_id[dep.sourceId]
        is_crit = (
            dep.sourceId in blocker_set
            and src_req.status in ("missing", "unclear")
            and dep.provenance != "inferred_candidate"
        )
        final_edges.append(
            dep.model_copy(
                update={
                    "id": f"DEP-{idx:02d}",
                    "isCritical": is_crit,
                }
            )
        )

    return DependencyAnalysisSummary(
        edges=final_edges,
        is_acyclic=is_acyclic,
        cycles=reported_cycles,
        strongly_connected_groups=sccs,
        topological_order=topo_order,
        direct_downstream=direct_downstream,
        transitive_downstream=transitive_downstream,
        downstream_ids=downstream_ids,
        blocked_by_unresolved=blocked_by_unresolved,
        critical_blocker_ids=critical_blocker_ids,
        warnings=warnings,
    )
