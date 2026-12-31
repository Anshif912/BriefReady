"""Stage 6D.1B hardening tests: AI Gateway credential routing, all-7-format audio
duration enforcement, cross-script Layer C/D/E verification, uncertainty localization,
and alignment trust boundaries.
"""

import io
import struct
import wave
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.providers.ai_gateway import TaskGateway
from app.providers.registry import ProviderRegistry
from app.services.translation_service import (
    TranslateRequestPayload,
    TranslateResponsePayload,
    _enforce_localized_uncertainty,
)
from app.utils.audio_validation import AudioValidationError, inspect_audio_duration, validate_audio_bytes
from app.utils.multilingual_verify import check_multilingual_consistency, is_cross_script_pair


# ---------------------------------------------------------------------------
# 1. Unified AI Gateway & Dedicated Credential Routing
# ---------------------------------------------------------------------------

def test_dedicated_and_inherited_credential_routing():
    # Dedicated keys win cleanly without leaking values
    s_ded = Settings(
        _env_file=None,
        gemini_api_key="gem-primary-secret",
        groq_api_key="groq-primary-secret",
        groq_stt_api_key="groq-stt-dedicated-secret",
        groq_recommendation_api_key="groq-rec-dedicated-secret",
    )
    assert s_ded.groq_stt_key_value == "groq-stt-dedicated-secret"
    assert s_ded.groq_stt_credential_source == "dedicated_task_credential"
    assert s_ded.groq_recommendation_key_value == "groq-rec-dedicated-secret"
    assert s_ded.groq_recommendation_credential_source == "dedicated_task_credential"

    gw = TaskGateway(s_ded, ProviderRegistry(s_ded))
    cap = gw.capability_summary()
    assert cap["speechToText"]["credentialSource"] == "dedicated_task_credential"
    assert cap["recommendation"]["credentialSource"] == "dedicated_task_credential"
    assert cap["semanticEvidenceVerification"]["status"] == "configured"
    assert "dedicated-secret" not in str(cap)
    assert "primary-secret" not in str(cap)

    # Inheritance when dedicated blank & allowed
    s_inh = Settings(_env_file=None, groq_api_key="groq-shared", groq_stt_api_key="", stt_allow_key_inheritance=True)
    assert s_inh.groq_stt_key_value == "groq-shared"
    assert s_inh.groq_stt_credential_source == "inherited_provider_credential"

    # Unavailable when inheritance disabled & dedicated blank
    s_no_inh = Settings(_env_file=None, groq_api_key="groq-shared", groq_stt_api_key="", stt_allow_key_inheritance=False)
    assert s_no_inh.groq_stt_key_value == ""
    assert s_no_inh.groq_stt_credential_source == "unavailable"


def test_health_exposes_safe_gateway_capabilities():
    s = Settings(_env_file=None, gemini_api_key="k1", groq_api_key="k2", groq_stt_api_key="k3", groq_recommendation_api_key="k4")
    client = TestClient(create_app(s))
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    caps = r.json()["capabilities"]
    assert set(["extraction", "translation", "semanticEvidenceVerification", "speechToText", "recommendation"]) <= set(caps.keys())
    body = r.text
    for secret in ("k1", "k2", "k3", "k4"):
        assert f'"{secret}"' not in body


# ---------------------------------------------------------------------------
# 2. Pure-Python Duration Validation Across ALL 7 Advertised Formats
# ---------------------------------------------------------------------------

def _make_wav(dur: float) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(8000)
        wf.writeframes(b"\x00\x00" * int(dur * 8000))
    return buf.getvalue()


def _make_flac(sample_rate: int, total_samples: int) -> bytes:
    # fLaC + STREAMINFO block (type=0, len=34)
    bits = (sample_rate << 44) | (0 << 41) | (15 << 36) | total_samples
    streaminfo = b"\x00" * 10 + bits.to_bytes(8, "big") + b"\x00" * 16
    return b"fLaC" + bytes([0x80, 0x00, 0x00, 34]) + streaminfo


def _make_mp4_m4a(timescale: int, duration_units: int) -> bytes:
    ftyp = struct.pack(">I4s4sI", 16, b"ftyp", b"M4A ", 0)
    mvhd_body = struct.pack(">IIII", 0, 0, 0, timescale) + struct.pack(">I", duration_units) + b"\x00" * 80
    mvhd = struct.pack(">I4s", 8 + len(mvhd_body), b"mvhd") + mvhd_body
    moov = struct.pack(">I4s", 8 + len(mvhd), b"moov") + mvhd
    return ftyp + moov


def _make_ogg_opus(granule_pos: int, pre_skip: int = 312) -> bytes:
    opus_head = b"OpusHead" + struct.pack("<BBHIhB", 1, 1, pre_skip, 48000, 0, 0)
    p1 = b"OggS" + struct.pack("<BBQIIIB", 0, 2, 0, 1, 0, 0, 1) + bytes([len(opus_head)]) + opus_head
    p2 = b"OggS" + struct.pack("<BBQIIIB", 0, 4, granule_pos, 1, 1, 0, 1) + b"\x01\x00"
    return p1 + p2


def _make_mp3(num_frames: int) -> bytes:
    # MPEG1 Layer III, 128 kbps (br_idx=9), 44100 Hz (sr_idx=0), no padding => frame_len = 417 bytes, 1152/44100s per frame
    hdr = bytes([0xFF, 0xFB, 0x90, 0x00])
    frame = hdr + b"\x00" * (417 - 4)
    return frame * num_frames


def _make_webm_with_duration(duration_ms: float) -> bytes:
    ebml_hdr = b"\x1a\x45\xdf\xa3\x84\x42\x86\x81\x01"
    # Info element 0x1549A966 containing TimestampScale=1_000_000 (0x2AD7B1) and Duration float64 (0x4489)
    ts_el = b"\x2a\xd7\xb1\x83" + (1_000_000).to_bytes(3, "big")
    dur_el = b"\x44\x89\x88" + struct.pack(">d", duration_ms)
    body = ts_el + dur_el
    info = b"\x15\x49\xa9\x66" + bytes([0x80 | len(body)]) + body
    return ebml_hdr + info


def test_duration_validation_all_7_formats():
    # Valid short durations pass
    assert validate_audio_bytes(_make_wav(1.5), "a.wav", "audio/wav", 10_485_760, 120.0).duration_seconds == pytest.approx(1.5, abs=0.05)
    assert validate_audio_bytes(_make_flac(16000, 32000), "a.flac", "audio/flac", 10_485_760, 120.0).duration_seconds == pytest.approx(2.0, abs=0.01)
    assert validate_audio_bytes(_make_mp4_m4a(1000, 5000), "a.m4a", "audio/mp4", 10_485_760, 120.0).duration_seconds == pytest.approx(5.0, abs=0.01)
    assert validate_audio_bytes(_make_mp4_m4a(1000, 5000), "a.mp4", "video/mp4", 10_485_760, 120.0).duration_seconds == pytest.approx(5.0, abs=0.01)
    assert validate_audio_bytes(_make_ogg_opus(48000 * 3 + 312), "a.ogg", "audio/ogg", 10_485_760, 120.0).duration_seconds == pytest.approx(3.0, abs=0.01)
    assert validate_audio_bytes(_make_mp3(100), "a.mp3", "audio/mpeg", 10_485_760, 120.0).duration_seconds == pytest.approx(100 * 1152 / 44100, abs=0.02)
    assert validate_audio_bytes(_make_webm_with_duration(4500.0), "a.webm", "audio/webm", 10_485_760, 120.0).duration_seconds == pytest.approx(4.5, abs=0.01)

    # Oversized durations (>120s) REJECTED across every single format!
    for label, blob, fname, mime in [
        ("wav", _make_wav(125.0), "long.wav", "audio/wav"),
        ("flac", _make_flac(16000, 16000 * 130), "long.flac", "audio/flac"),
        ("m4a", _make_mp4_m4a(1000, 130_000), "long.m4a", "audio/mp4"),
        ("ogg", _make_ogg_opus(48000 * 130 + 312), "long.ogg", "audio/ogg"),
        ("mp3", _make_mp3(5000), "long.mp3", "audio/mpeg"),  # ~130.6s
        ("webm", _make_webm_with_duration(130_000.0), "long.webm", "audio/webm"),
    ]:
        with pytest.raises(AudioValidationError) as exc:
            validate_audio_bytes(blob, fname, mime, 10_485_760, 120.0)
        assert exc.value.code == "AUDIO_TOO_LONG", f"{label} should have been rejected as too long"

    # Unverifiable static header rejected safely (no silent bypass!)
    with pytest.raises(AudioValidationError) as exc:
        validate_audio_bytes(b"fLaC" + b"\x00" * 40, "corrupt.flac", "audio/flac", 10_485_760, 120.0)
    assert exc.value.code == "UNVERIFIABLE_AUDIO_DURATION"


# ---------------------------------------------------------------------------
# 3. Cross-Script Negation & Concept Guards (Layer C) + Uncertainty Localization
# ---------------------------------------------------------------------------

def test_cross_script_negation_conflicts_hindi_and_tamil():
    # Hindi positive vs negative
    assert is_cross_script_pair("हमें मोबाइल ऐप नहीं चाहिए।", "Mobile app required") is True
    hi_conflict = check_multilingual_consistency("हमें मोबाइल ऐप नहीं चाहिए।", "Mobile app required", "Build an Android mobile app.")
    assert hi_conflict.outcome == "negation_conflict"

    hi_ok_excl = check_multilingual_consistency("हमें मोबाइल ऐप नहीं चाहिए।", "Mobile app excluded", "No mobile app required.")
    assert hi_ok_excl.outcome == "supported_concept"

    # Tamil positive vs negative
    ta_conflict = check_multilingual_consistency("மொபைல் செயலி தேவையில்லை.", "Mobile app required", "Build a mobile application.")
    assert ta_conflict.outcome == "negation_conflict"

    ta_ok_excl = check_multilingual_consistency("மொபைல் செயலி தேவையில்லை.", "Mobile app excluded", "No mobile app.")
    assert ta_ok_excl.outcome == "supported_concept"

    # Positive Devanagari quote matches positive English summary cleanly
    hi_pos = check_multilingual_consistency("हमें ऑनलाइन स्टोर चाहिए।", "Online store", "Build an online storefront.")
    assert hi_pos.outcome == "supported_concept"

    # Guest checkout description ("without creating an account") MUST NOT false-flag negation conflict!
    guest_chk = check_multilingual_consistency("गेस्ट चेकआउट", "Guest checkout", "Customers complete purchases without creating an account.")
    assert guest_chk.outcome == "supported_concept"


def test_uncertainty_prefix_localized_deterministically():
    en_resp = TranslateResponsePayload(
        targetLanguage="hi",
        provider="gemini",
        projectTitle="Store",
        overview="Demo",
        timeline="To be confirmed",
        requirements=[],
        questions=[],
        excludedItems=[],
    )
    assert _enforce_localized_uncertainty(en_resp, "hi").timeline == "पुष्टि शेष"
    assert _enforce_localized_uncertainty(en_resp, "ta").timeline == "உறுதிப்படுத்தப்பட வேண்டும்"
    assert _enforce_localized_uncertainty(en_resp, "en").timeline == "To be confirmed"


# ---------------------------------------------------------------------------
# 4. Alignment Trust-Boundary Validation
# ---------------------------------------------------------------------------

def test_alignment_endpoint_rejects_duplicate_segment_ids_and_evidence_pairs():
    client = TestClient(create_app(Settings(_env_file=None, gemini_api_key="", groq_api_key="")))
    r_dup_seg = client.post(
        "/api/v1/voicetrace/align",
        json={
            "originalTranscript": "We need Razorpay.",
            "reviewedTranscript": "We need Razorpay.",
            "segments": [
                {"id": "SEG-001", "startSeconds": 0.0, "endSeconds": 1.0, "text": "We need", "startUtf16": 0, "endUtf16": 7},
                {"id": "SEG-001", "startSeconds": 1.1, "endSeconds": 2.0, "text": "Razorpay.", "startUtf16": 8, "endUtf16": 17},
            ],
            "evidenceItems": [],
        },
    )
    assert r_dup_seg.status_code == 400
    assert r_dup_seg.json()["error"]["code"] == "INVALID_ALIGNMENT_PAYLOAD"

    r_dup_ev = client.post(
        "/api/v1/voicetrace/align",
        json={
            "originalTranscript": "We need Razorpay.",
            "reviewedTranscript": "We need Razorpay.",
            "segments": [
                {"id": "SEG-001", "startSeconds": 0.0, "endSeconds": 2.0, "text": "We need Razorpay.", "startUtf16": 0, "endUtf16": 17},
            ],
            "evidenceItems": [
                {"requirementId": "R-01", "evidenceId": "EV-01", "status": "confirmed", "quote": "Razorpay", "startOffset": 8, "endOffset": 16},
                {"requirementId": "R-01", "evidenceId": "EV-01", "status": "confirmed", "quote": "Razorpay", "startOffset": 8, "endOffset": 16},
            ],
        },
    )
    assert r_dup_ev.status_code == 400
    assert r_dup_ev.json()["error"]["code"] == "INVALID_ALIGNMENT_PAYLOAD"
