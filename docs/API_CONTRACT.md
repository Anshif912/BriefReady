# BriefReady — Provisional API Contract

**Schema Version:** `1.0.0-provisional`  
**Status:** Frontend contract established in Stage 1 for Pydantic v2 backend parity in Stages 2–3.  
**Notice:** Exact RRPA weights, readiness score formula coefficients, and graph scoring algorithms are **not yet finalised** and will be frozen in a later specification before backend implementation.

## 1. Guiding Invariants

1. **Stable IDs:** Every requirement (`R-01`, ...), evidence span (`EV-01`, ...), dependency (`DEP-01`, ...), and clarification question (`Q-01`, ...) carries a stable string identifier scoped to the project analysis.
2. **Verbatim Offset Grounding:**
   - Offsets use **0-indexed start (inclusive) and end (exclusive)** character indices measured against `projectRequest.rawText` using JavaScript UTF-16 code-unit length (matching standard `str.slice(start, end)` on the frontend). For BMP/ASCII text this matches Python `str[start:end]`; when the backend handles non-BMP characters (e.g. supplementary Unicode symbols), the backend MUST document or normalise UTF-16 code-unit offsets so highlighting never drifts.
   - `status === "missing"` MUST have `evidence: []` (no fabricated quotations or offsets).
   - `status === "confirmed"` or `"unclear"` SHOULD include at least one `Evidence` record where `rawText.slice(startOffset, endOffset) === quote`.
3. **Honest Analysis Mode:**
   - `sample` — Demonstration dataset authored locally (`Briar & Crumb Bakery`). Never returned for custom user input.
   - `ai_assisted` — Extracted via verified LLM provider (`gemini` primary or `groq` secondary) and validated against Pydantic schema.
   - `rule_based` — Emergency deterministic Python regex/checklist fallback. UI must surface a prominent degraded-analysis banner explaining reduced coverage.
4. **No Secret Leakage:** API keys (`GEMINI_API_KEY`, `GROQ_API_KEY`) live exclusively in server-side environment variables. The contract never returns keys or raw credentials.

## 2. Enumerations

```json
{
  "RequirementStatus": ["confirmed", "unclear", "missing"],
  "RequirementCategory": [
    "deliverable",
    "feature",
    "design",
    "constraint",
    "timeline",
    "responsibility",
    "commercial",
    "operations",
    "technical"
  ],
  "AnalysisMode": ["sample", "ai_assisted", "rule_based"],
  "AIProvider": ["none_sample", "gemini", "groq", "deterministic_rules"],
  "DependencyType": ["blocks", "depends_on", "clarifies", "impacts"],
  "PriorityTier": ["critical", "high", "medium", "low"],
  "QuestionResolutionStatus": ["unanswered", "answered", "accepted_sample"]
}
```

## 3. Core Entities

### `ProjectRequest`

```json
{
  "id": "sample-bakery-001",
  "projectName": "Briar & Crumb Bakery — Online Ordering Site",
  "projectDomain": "ecommerce_food_bakery",
  "rawText": "Exact unchanged client message...",
  "characterCount": 1482,
  "submittedAt": "2026-12-31T08:00:00Z",
  "isSample": true
}
```

### `Evidence`

```json
{
  "id": "EV-01",
  "quote": "exact substring from rawText",
  "startOffset": 124,
  "endOffset": 154,
  "ambiguityTerms": ["modern", "super fast"],
  "note": "Optional explanation of why this quote supports or blurs the requirement."
}
```

### `Requirement`

```json
{
  "id": "R-01",
  "title": "Public menu catalogue with product photos",
  "category": "deliverable",
  "status": "confirmed",
  "description": "Concise normalized statement grounded in the client text.",
  "evidence": [],
  "explanation": "Why this requirement received its classification.",
  "ambiguityFlags": [],
  "relatedQuestionId": null,
  "origin": "source",
  "priorityRank": 1,
  "priorityTier": "medium",
  "rrpaScorePlaceholder": null,
  "isCriticalBlocker": false,
  "missingRuleSource": null
}
```

Notes:
- `origin`: `"source"` | `"domain_rule"` | `"user_edit"`.
- `rrpaScorePlaceholder`: `number | null` — reserved for BriefReady Resolve; left `null` or marked provisional in Stage 1. Do not treat as final validated scoring.

### `Dependency`

```json
{
  "id": "DEP-01",
  "sourceId": "R-08",
  "targetId": "R-03",
  "type": "blocks",
  "label": "Payment method defines checkout flow",
  "isCritical": true
}
```

Direction convention: `sourceId` **blocks / feeds into / impacts** `targetId`.

### `ClarificationQuestion`

```json
{
  "id": "Q-01",
  "priorityRank": 1,
  "priorityTier": "critical",
  "requirementId": "R-08",
  "question": "Which payment methods must be supported at launch (e.g., card gateway, UPI, cash on pickup)?",
  "whyItMatters": "Checkout UI, gateway fees, compliance scope, and refund flows depend on this choice.",
  "affectedRequirementIds": ["R-03", "R-12", "R-13"],
  "resolutionStatus": "unanswered",
  "clientAnswer": "",
  "updatedAt": null,
  "suggestedResolutionNote": "Optional hint describing how answering unlocks dependent requirements."
}
```

### `ReadinessResult`

```json
{
  "score": 41,
  "maxScore": 100,
  "isProvisional": true,
  "formulaNote": "Provisional Stage 1 illustrative score. Final weighted formula will be implemented in BriefReady Resolve (backend Stage 3).",
  "counts": {
    "confirmed": 5,
    "unclear": 4,
    "missing": 5,
    "total": 14
  },
  "criticalBlockerIds": ["R-08", "R-09", "R-10"],
  "categoryBreakdown": [
    {
      "category": "deliverable",
      "confirmed": 3,
      "unclear": 1,
      "missing": 0
    }
  ],
  "disclaimer": "Readiness score reflects requirement clarity only and does not guarantee project delivery or commercial success."
}
```

### `ProjectBrief`

```json
{
  "projectTitle": "Briar & Crumb Bakery — Online Ordering Site",
  "generatedAt": "2026-12-31T08:00:00Z",
  "analysisMode": "sample",
  "overview": {
    "value": "Confirmed summary text or 'To be confirmed'",
    "isConfirmed": true,
    "isUserEdited": false,
    "sourceRequirementIds": ["R-01"]
  },
  "confirmedScope": [],
  "deliverables": [],
  "functionalRequirements": [],
  "constraints": [],
  "timeline": {
    "value": "To be confirmed",
    "isConfirmed": false,
    "isUserEdited": false,
    "sourceRequirementIds": ["R-06"]
  },
  "responsibilities": [],
  "unresolvedDetails": [],
  "deliverablesChecklist": [
    {
      "id": "CHK-01",
      "label": "Menu catalogue page",
      "requirementId": "R-01",
      "status": "confirmed",
      "completed": false
    }
  ]
}
```

### `AnalysisResult`

```json
{
  "schemaVersion": "1.0.0-provisional",
  "analysisId": "analysis-sample-bakery-001",
  "mode": "sample",
  "provider": "none_sample",
  "degradedReason": null,
  "generatedAt": "2026-12-31T08:00:00Z",
  "warnings": [
    "Demonstration data only. Live AI extraction and finalised BriefReady Resolve algorithms are not connected in Stage 1."
  ],
  "projectRequest": {},
  "requirements": [],
  "dependencies": [],
  "questions": [],
  "readiness": {},
  "brief": {}
}
```

## 4. Backend Endpoints (Stage 4 Live)

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/health` | Service health, non-secret provider availability, and active Resolve formulas (`1.2.0-stage4`). |
| `GET` | `/api/v1/providers` | Configured model IDs, cooldown state, and fallback sequence. |
| `POST` | `/api/v1/analyze` | Accept `{ projectName?, rawText }`; run Gemini → Groq → deterministic fallback, UTF-16 evidence verification, and full BriefReady Resolve engine (`PRS`, `RRPA`, `NetworkX` dependency analysis, prioritised questions). |
| `POST` | `/api/v1/resolve/recalculate` | Accept `{ analysis, answerUpdates }`; ignore client-supplied scores/edges and recompute statuses, readiness, blockers, RRPA, and follow-up questions deterministically (zero AI calls). |

## 5. Error Response Shape (Planned)

```json
{
  "error": {
    "code": "REQUEST_TOO_SHORT",
    "message": "Provide at least 40 characters describing the project request.",
    "recoverable": true
  }
}
```

## 6. Frontend Service Abstraction

`frontend/src/services/analysisService.ts` defines the `AnalysisService` interface (`analyzeRequest`, `loadSampleProject`, `recalculateWithAnswers`). Switching from Stage 1's `sampleAnalysisService` to Stage 2's `httpAnalysisService` requires changing only the provider factory — zero UI component rewrites.
