# BriefReady — Product Specification

**Tagline:** From vague requests to clear project briefs.  
**Team:** Supreme Quads  
**Hackathon Submission Deadline:** January 2, 2027, 10:00 AM IST

## 1. Problem Statement

Freelancers, small software development teams, and project managers routinely receive client requests via email, chat, or informal briefs that mix concrete deliverables with vague adjectives ("modern", "fast", "ASAP") while omitting critical operational decisions (payment gateway, delivery radius, tax rules, content ownership, hosting).

The core risk is not formatting prose — it is **committing to scope, cost, and timelines before knowing what is confirmed, what is ambiguous, and what is missing**.

## 2. Core Principles

1. **Source integrity:** The original client request always remains visible, verbatim, and unchanged.
2. **Evidence grounding:** Every `Confirmed` and `Unclear` requirement cites exact verbatim quotes and character offsets inside the original client request. `Missing` requirements never display fabricated quotes or offsets.
3. **No invented facts:** BriefReady never treats suggested features or unstated assumptions as confirmed client facts. Unresolved brief fields explicitly read **"To be confirmed"**.
4. **Honest analysis mode labelling:** The interface always distinguishes `sample` (demonstration data), `ai_assisted` (Gemini or Groq validated extraction), and `rule_based` (limited deterministic fallback). Incomplete fallback output is never presented as fully verified.
5. **No mandatory login:** Hackathon judges can explore and operate the complete workspace immediately without creating an account.

## 3. Six-Stage Workflow

| Stage | Name | Route | Core Outcome |
|---|---|---|---|
| 1 | Client Request Submission | `/request` | Capture raw text, optional project name, privacy notice, draft opt-in, validation, and sample loading. |
| 2 | Requirement Extraction | `/request` → `/review` | Transition from raw text to structured requirements via the provider-independent analysis service (`sample` in Stage 1; Gemini/Groq/fallback in Stage 2+). |
| 3 | Evidence Verification & Classification | `/review` | Split-view workspace pairing verbatim client text (left) with filterable `Confirmed` / `Unclear` / `Missing` requirements (right), ambiguity flags, and exact offset highlighting. |
| 4 | BriefReady Resolve Intelligence | `/intelligence` | Project Readiness Score, score explanation, status breakdown, critical blockers, interactive dependency graph (+ list alternative), and RRPA priority breakdown. |
| 5 | Adaptive Clarification | `/clarification` | Prioritised client questions with rationale, affected dependent requirements, editable client response fields, resolution states, and copy actions. |
| 6 | Final Editable Project Brief | `/brief` | Document-style editable brief separating confirmed source facts from user edits, "To be confirmed" placeholders, deliverables checklist, remaining questions, copy, and browser print-to-PDF. |

## 4. Target Users

- **Independent freelancers** scoping fixed-price web/app projects.
- **Small agencies and student/hackathon engineering teams** converting discovery notes into technical briefs.
- **Project managers** aligning clients on open questions before sprint commitment.

## 5. Full Feature Matrix (18 Core Requirements)

1. Accept pasted, unstructured client project request — *Implemented (Stage 1)*
2. Extract explicit deliverables, features, constraints, deadlines, and responsibilities — *Sample demo in Stage 1; live AI in Stage 2+*
3. Classify each requirement as `Confirmed`, `Unclear`, or `Missing` — *Implemented with sample + types*
4. Link `Confirmed` and `Unclear` requirements to exact supporting phrases — *Implemented with exact UTF-16 offset slicing*
5. Detect ambiguous language (e.g. modern, simple, fast, ASAP, user-friendly) — *Implemented in sample + UI*
6. Identify missing essential information using domain-aware rules — *Sample bakery e-commerce rules in Stage 1; backend engine in Stage 3*
7. Calculate explainable, weighted Project Readiness Score — *Placeholder sample score clearly marked as illustrative in Stage 1; final formula deferred*
8. Prioritise unresolved requirements via RRPA — *Reserved types, UI, and illustrative ranking in Stage 1; final weights deferred*
9. Identify requirement dependencies and critical blockers — *Interactive React Flow graph + accessible list in Stage 1; NetworkX engine deferred*
10. Generate relevant, prioritised clarification questions — *Implemented with sample data*
11. Accept client answers and update statuses, dependencies, priorities, and readiness — *Interactive answer editing & demonstration resolution toggle in Stage 1 (clearly labelled sample simulation; real engine deferred)*
12. Generate editable project brief using confirmed information only — *Implemented*
13. Mark unresolved brief fields as `"To be confirmed"` — *Implemented*
14. Generate deliverables checklist — *Implemented with interactive completion state*
15. Copy individual questions, all questions, and generated brief — *Implemented*
16. PDF export (via print stylesheet) and opt-in browser draft persistence — *Implemented*
17. Clear loading, empty, success, error, and degraded-analysis states — *Implemented across workflow*
18. No mandatory authentication — *Implemented*

## 6. Stage 1 Sample Case Study

The demonstration project is **Briar & Crumb Bakery — Online Ordering Site** (`sample-bakery-001`): a realistic, intentionally incomplete client email requesting a local bakery ordering website with explicit items (menu catalogue, pre-order pickup, contact page, Instagram feed link), ambiguous terms (*modern*, *warm*, *simple*, *super fast*, *ASAP*, *affordable*), an unclear deadline (*"ideally before the holiday rush, maybe in a few weeks"*), and missing essentials (payment gateway, delivery vs. pickup fulfilment rules, allergen/nutrition disclosure, order notifications, tax/invoicing, domain & hosting ownership, photography/copy ownership).

Custom requests submitted by users in Stage 1 do **not** return bakery data; they display a clear, honest Stage 1 notice explaining that live AI extraction will connect in Stage 2+.

## 7. Non-Goals (Stage 1)

- Live Gemini or Groq API calls
- Backend FastAPI server or database
- Authentication or user accounts
- Real-time collaborative editing
- Finalised mathematical weights for RRPA or Project Readiness Score
