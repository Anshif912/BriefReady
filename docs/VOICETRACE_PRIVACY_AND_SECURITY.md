# BriefReady VoiceTrace — Privacy and Security Controls

## 1. Consent & Audio Lifecycle

- **Zero automatic microphone access:** `getUserMedia()` runs solely after an explicit click on **Start recording**.
- **Explicit transmission consent:** Audio is **never** sent to the backend or Groq Whisper until the user checks the consent disclosure box confirming permission to record and third-party STT processing.
- **Session-only browser storage:** Audio `Blob`s and `URL.createObjectURL()` links live **only in React memory** — never persisted to `localStorage` or `IndexedDB`.
- **Clean release & deletion:**
  - All `MediaStream` tracks and `AudioContext` instances are stopped/closed on Stop, Discard, unmount, and navigation.
  - Clicking **Delete recording** revokes the object URL, stops playback, clears the `Blob`, removes all **Play evidence** buttons, and marks evidence `audio_deleted` while preserving unrelated requirement text.
  - Starting a new project (`clearRequest()` / new typed analysis) clears the entire `voiceSession` to eliminate cross-project audio leakage.
- **Third-party disclosure:** Users are warned that Groq Cloud processes uploaded audio under Groq's applicable policies; BriefReady makes no unverified claim of zero external retention and never logs raw audio or transcripts on its backend.

## 2. Backend Upload & API Security

- **Bounded streaming read:** `_read_bounded_upload()` reads in `64 KB` chunks and stops at `stt_max_upload_bytes + 1` (`10 MB` default → HTTP `413`).
- **Magic-byte container validation** ([audio_validation.py](file:///C:/BriefReady/backend/app/utils/audio_validation.py)): verifies actual container signatures for WAV (`RIFF...WAVE`), FLAC (`fLaC`), OGG (`OggS`), WebM (`\x1A\x45\xDF\xA3`), MP4/M4A (`ftyp`), and MP3 (`ID3`/frame sync), rejecting empty files, mismatched extensions/MIME types, renamed executables/HTML/text files, and invalid WAV/FLAC durations (`> 120s`).
- **No disk persistence or path traversal:** User filenames are stripped and never used on disk; synthetic `voicetrace_audio<safe_ext>` is passed directly to the Groq SDK in memory.
- **No arbitrary URL ingestion / SSRF:** `/api/v1/transcribe` accepts direct multipart audio bytes only — never external URLs.
- **Server-enforced language & model:** Clients cannot override STT model IDs or bypass the English-only check (`language != "en"` → HTTP `400 UNSUPPORTED_VOICE_LANGUAGE`).
- **Spoken prompt injection resistance:** Transcribed text flows into the same delimited extraction prompt and regex/validation defenses as typed text (verified by unit test `test_wer_calculation_and_spoken_prompt_injection_resistance`).
- **No secret leakage:** All provider credentials stay in server-side `SecretStr` config, never exposed in frontend code, `VITE_*` variables, API responses, or logs.

## 3. Honest Provenance Boundaries

- Local reviewer approval of a transcript is explicitly labelled *"not cryptographically authenticated client sign-off or legal agreement."*
- Exported PDFs display textual provenance and timestamp references only — never imply embedded playable audio.
