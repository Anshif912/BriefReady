# BriefReady Stage 6D.1 — Human Voice Evaluation Protocol & Status

**Status:** **`HUMAN RECORDING VALIDATION PENDING`**  
**Team:** Supreme Quads (`Anshif H`, `Dhanuja V`, `Jeevanraj S S`, `Gayathri P`)  
**Protocol Fixture:** [voicetrace_eval_protocol.json](file:///C:/BriefReady/backend/tests/fixtures/voicetrace_eval_protocol.json)  
**WER Evaluator:** [wer.py](file:///C:/BriefReady/backend/app/utils/wer.py)

## 1. Honest Status Disclosure

No real human voice recordings from the four team members have been captured inside this automated session yet. In accordance with Stage 6D.1 requirements:

- **Synthetic TTS speech (`vt01_synthetic_tts.wav`) is NOT counted as real human accent validation.**
- VoiceTrace must **not** be advertised as universally validated across Indian English accents until the 12-recording protocol below is completed and scored.

## 2. Recording Protocol (Target: 12 Recordings, 3 per Member)

| Member | Assigned Scenarios (Suggested) |
|---|---|
| Anshif H | `VT-01` (e-commerce), `VT-06` (technical terms), `VT-10` (contradiction) |
| Dhanuja V | `VT-02` (healthcare booking), `VT-05` (conditional COD), `VT-11` (spoken prompt injection) |
| Jeevanraj S S | `VT-03` (financial distinction), `VT-07` (dates/deadlines), `VT-09` (indoor background noise) |
| Gayathri P | `VT-04` (explicit negation), `VT-08` (conversational w/ self-correction), `VT-12` (optional/phase 2) |

### Collection & Scoring Rules
1. Obtain explicit speaker permission before recording or uploading to Groq Cloud Whisper.
2. Keep personal recordings **outside** the public GitHub repository (store locally or in private Drive).
3. Transcribe a **manually reviewed ground-truth reference** of what the speaker *actually said* (not the planned script if they improvised).
4. Compute exact `WER = (S + D + I) / N` using `app.utils.wer.compute_wer()` (documenting word-vs-numeral normalization).
5. Evaluate downstream metrics separately: numeric preservation, currency preservation, date preservation, negation preservation, requirement extraction correctness, exact UTF-16 evidence, and audio alignment correctness.

## 3. Pending Results Table

| Scenario | Speaker | Duration (s) | Raw WER | Post-Review WER | Numerals/Dates/Negations | Extraction & Alignment Notes |
|---|---|---|---|---|---|---|
| `VT-01`–`VT-12` | Pending | — | Pending | Pending | Pending | Awaiting team recordings |
