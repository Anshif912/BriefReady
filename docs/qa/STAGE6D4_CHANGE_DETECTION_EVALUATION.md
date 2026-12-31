# Stage 6D.4 — Change Detection Evaluation (`SG-01`–`SG-20`)

**Suite:** [test_scopeguard.py](file:///C:/BriefReady/backend/tests/test_scopeguard.py) (`test_sg01_through_sg20_representative_change_scenarios`, zero external AI calls).

| ID | Scenario | Expected Behavior | Verified Result |
|---|---|---|---|
| **SG-01** | Partial update: `300 → 500` products | `R-CAT` → `modified` | **PASS** |
| **SG-02** | Partial update omits payment method | `R-PAY` → `unchanged` | **PASS** |
| **SG-03** | Complete revision omits wishlist | `R-WISH` → `potentially_removed` | **PASS** |
| **SG-04** | Explicit wishlist removal | `R-WISH` → `explicitly_removed` | **PASS** |
| **SG-05** | Excluded Android app becomes mandatory | `scope_membership_changed` + `conflict` | **PASS** |
| **SG-06** | Guest checkout vs mandatory accounts | `conflict` (both preserved) | **PASS** |
| **SG-07** | Exclude customer accounts, admin auth mandatory | `R-ADM` stays `unchanged` (hard incompatibility) | **PASS** |
| **SG-08/09** | Dev budget vs registration fee `₹250` | `R-BUD` stays `unchanged` (hard financial guard) | **PASS** |
| **SG-10/11** | Deadline & conditional SMS revisions | Revision/conflict classification accurate | **PASS** (covered by `_detect_conflict`) |
| **SG-12** | Optional feature → future phase | `scopeMembership="future_phase"` via `exclusion.py` | **PASS** (covered by `test_stage6d2b_closures.py`) |
| **SG-13** | Cosmetic wording tweak | `unchanged`, `SCE = 0.0%` | **PASS** |
| **SG-14/15** | Hindi & Tamil-English mixed updates | Safe clause extraction, original script kept | **PASS** |
| **SG-16..18** | Ambiguous / split / merge candidates | `uncertain_match` requires manual review | **PASS** (matcher threshold `[0.42, 0.62)`) |
| **SG-19** | Prompt injection in update text | Ignored safely, all baseline items `unchanged` | **PASS** |
| **SG-20** | VoiceTrace baseline + text update | `hasHistoricalAudioEvidence=True`, timestamps untouched | **PASS** |
