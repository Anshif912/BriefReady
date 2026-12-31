# BriefReady VoiceTrace — Architecture (Stage 6D.1)

**Branch:** `develop/v2`  
**Scope:** English spoken requests **only** (`en`). Real human Indian English accent evaluation (`BLK-01`) is **deferred — human validation pending**. Multilingual text input (`en`, `hi`, `ta`, `hi-en`, `ta-en`), UI localization (`en`, `hi`, `ta`), and brief output translation remain independent and fully intact.

## 1. End-to-End Traceability Chain

```
[1. Original Audio (in-memory browser Blob only)]
      ├── Record voice (MediaRecorder + genuine AnalyserNode level meter)
      └── Upload audio (WAV, MP3, M4A, MP4, WebM, OGG, FLAC ≤ 10 MB, ≤ 120s)
          │  (Explicit consent + English-only notice)
          ▼
[2. POST /api/v1/transcribe]  (FastAPI → TaskGateway → GroqSTTProvider)
      ├── Bounded streaming read + pure-Python magic-byte & duration validation
      ├── whisper-large-v3-turbo (verbose_json, segment timestamps, temp=0.0)
      └── Canonical transcript constructed strictly from validated segments (exact UTF-16)
          │
          ▼
[3. Mandatory Transcript Review Workspace]  (NO auto-analysis!)
      ├── Immutable original machine transcript (segment-level play preview)
      ├── Separate editable reviewed transcript revision (+ Restore original)
      ├── Deterministic review highlights (currency, dates, negations, tech, conditionals)
      └── Explicit local reviewer approval checkbox (NOT authenticated client sign-off)
          │
          ▼
[4. POST /api/v1/analyze]  (Approved transcript → Gemini → Groq → Rules → Resolve)
      └── Exact Slide 6 PRS (s_i ∈ {1,0}) & RRPA (P = 0.4C + 0.35D + 0.25R) unchanged
          │
          ▼
[5. POST /api/v1/voicetrace/align]  (0 AI calls — custom deterministic engine)
      ├── Half-open UTF-16 interval lookup + SequenceMatcher revision diff
      └── RequirementCard renders AudioEvidencePlayer (single active playback coordinator)
          │
          ▼
[6. Editable Brief & A4 PDF Export]
      └── VoiceTrace source provenance + textual timestamps (NO audio embedded in PDF)
```

## 2. Key Files

- **Backend:**
  - [stt_provider.py](file:///C:/BriefReady/backend/app/providers/stt_provider.py)
  - [ai_gateway.py](file:///C:/BriefReady/backend/app/providers/ai_gateway.py)
  - [audio_validation.py](file:///C:/BriefReady/backend/app/utils/audio_validation.py)
  - [audio_evidence_alignment.py](file:///C:/BriefReady/backend/app/intelligence/audio_evidence_alignment.py)
  - [voicetrace.py](file:///C:/BriefReady/backend/app/schemas/voicetrace.py)
  - [wer.py](file:///C:/BriefReady/backend/app/utils/wer.py)
  - [routes.py](file:///C:/BriefReady/backend/app/api/routes.py)
- **Frontend:**
  - [voiceTraceService.ts](file:///C:/BriefReady/frontend/src/services/voiceTraceService.ts)
  - [voicetrace.ts](file:///C:/BriefReady/frontend/src/types/voicetrace.ts)
  - [audioPlaybackCoordinator.ts](file:///C:/BriefReady/frontend/src/features/voicetrace/audioPlaybackCoordinator.ts)
  - [AudioLevelMeter.tsx](file:///C:/BriefReady/frontend/src/features/voicetrace/AudioLevelMeter.tsx)
  - [VoiceRecorderPanel.tsx](file:///C:/BriefReady/frontend/src/features/voicetrace/VoiceRecorderPanel.tsx)
  - [AudioUploadPanel.tsx](file:///C:/BriefReady/frontend/src/features/voicetrace/AudioUploadPanel.tsx)
  - [TranscriptReviewWorkspace.tsx](file:///C:/BriefReady/frontend/src/features/voicetrace/TranscriptReviewWorkspace.tsx)
  - [AudioEvidencePlayer.tsx](file:///C:/BriefReady/frontend/src/features/voicetrace/AudioEvidencePlayer.tsx)
  - [RequestPage.tsx](file:///C:/BriefReady/frontend/src/pages/RequestPage.tsx), [ReviewPage.tsx](file:///C:/BriefReady/frontend/src/pages/ReviewPage.tsx), [RequirementCard.tsx](file:///C:/BriefReady/frontend/src/features/review/RequirementCard.tsx), [BriefPage.tsx](file:///C:/BriefReady/frontend/src/pages/BriefPage.tsx)

## 3. Feature Flag & Render Free-Tier Compatibility

- `VOICETRACE_ENABLED=false` cleanly disables `/api/v1/transcribe` (`HTTP 503 VOICETRACE_DISABLED`) and hides Record/Upload tabs without breaking typed text analysis.
- **Zero heavyweight ML dependencies** — no PyTorch, CUDA, local Whisper weights, or `ffmpeg`. Only `python-multipart==0.0.31` was pinned in `backend/requirements.txt`.
- Server reads uploads with a bounded streaming cap (`stt_max_upload_bytes + 1`) and holds **zero** audio files on disk.
