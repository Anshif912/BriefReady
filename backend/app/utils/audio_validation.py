"""Lightweight pure-Python audio upload validation & duration inspection.

Zero heavyweight ML, GPL, or ffmpeg dependencies (Render free-tier safe).
Validates file size, extension, declared MIME type, actual container magic-byte
signatures, AND server-side duration across ALL 7 advertised formats:
  - WAV   (fmt + data chunks)
  - FLAC  (STREAMINFO total_samples / sample_rate)
  - M4A/MP4 (ISO BMFF moov -> mvhd v0/v1 atom)
  - OGG   (OpusHead / vorbis header + final OggS granule_position)
  - MP3   (ID3v2 skip + MPEG Layer III CBR/VBR frame scan)
  - WebM  (EBML Info.Duration + final Cluster Timestamp fallback)

Rejects spoofed/renamed executables, HTML, text, empty files, oversized files,
and any static-container upload whose duration exceeds limits or cannot be verified.
"""

import math
import struct
from dataclasses import dataclass
from typing import Dict, Optional, Set, Tuple

SUPPORTED_EXTENSIONS: Dict[str, Set[str]] = {
    ".wav": {"audio/wav", "audio/x-wav", "audio/wave", "application/octet-stream"},
    ".mp3": {"audio/mpeg", "audio/mp3", "audio/x-mpeg", "application/octet-stream"},
    ".m4a": {"audio/mp4", "audio/x-m4a", "audio/m4a", "audio/aac", "video/mp4", "application/octet-stream"},
    ".mp4": {"audio/mp4", "video/mp4", "application/octet-stream"},
    ".webm": {"audio/webm", "video/webm", "application/octet-stream"},
    ".ogg": {"audio/ogg", "audio/oga", "application/ogg", "audio/opus", "video/ogg", "application/octet-stream"},
    ".flac": {"audio/flac", "audio/x-flac", "application/octet-stream"},
}

SAFE_MIME_BY_EXT: Dict[str, str] = {
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
    ".mp4": "audio/mp4",
    ".webm": "audio/webm",
    ".ogg": "audio/ogg",
    ".flac": "audio/flac",
}


@dataclass(frozen=True)
class ValidatedAudioInfo:
    safe_ext: str
    safe_mime: str
    size_bytes: int
    detected_format: str
    duration_seconds: Optional[float]
    duration_source: str


class AudioValidationError(ValueError):
    def __init__(self, code: str, message: str, status_code: int = 400) -> None:
        self.code = code
        self.message = message
        self.status_code = status_code
        super().__init__(message)


def _normalize_ext(filename: Optional[str]) -> str:
    if not filename:
        return ""
    base = filename.replace("\\", "/").rsplit("/", 1)[-1].strip().lower()
    if "." not in base:
        return ""
    return "." + base.rsplit(".", 1)[-1]


def _detect_container_signature(data: bytes) -> Optional[str]:
    if len(data) < 12:
        return None
    if data[:4] == b"RIFF" and data[8:12] == b"WAVE":
        return "wav"
    if data[:4] == b"fLaC":
        return "flac"
    if data[:4] == b"OggS":
        return "ogg"
    if data[:4] == b"\x1a\x45\xdf\xa3":
        return "webm"
    if data[4:8] == b"ftyp":
        return "mp4_m4a"
    if data[:3] == b"ID3":
        return "mp3"
    if data[0] == 0xFF and (data[1] & 0xE0) == 0xE0 and (data[1] & 0x06) != 0:
        return "mp3"
    return None


def _parse_wav_duration(data: bytes) -> Optional[float]:
    if len(data) < 44 or data[:4] != b"RIFF" or data[8:12] != b"WAVE":
        return None
    pos = 12
    byte_rate: Optional[int] = None
    data_size: Optional[int] = None
    limit = len(data)
    while pos + 8 <= limit:
        chunk_id = data[pos : pos + 4]
        chunk_size = struct.unpack_from("<I", data, pos + 4)[0]
        pos += 8
        if chunk_id == b"fmt " and chunk_size >= 16 and pos + 16 <= limit:
            byte_rate = struct.unpack_from("<I", data, pos + 8)[0]
        elif chunk_id == b"data":
            data_size = min(chunk_size, max(0, limit - pos))
            break
        pos += chunk_size + (chunk_size & 1)
    if byte_rate and byte_rate > 0 and data_size is not None:
        return round(data_size / byte_rate, 3)
    return None


def _parse_flac_duration(data: bytes) -> Optional[float]:
    if len(data) < 42 or data[:4] != b"fLaC":
        return None
    block_type = data[4] & 0x7F
    block_len = int.from_bytes(data[5:8], "big")
    if block_type != 0 or block_len < 34:
        return None
    streaminfo = data[8 : 8 + 34]
    bits = int.from_bytes(streaminfo[10:18], "big")
    sample_rate = (bits >> 44) & 0xFFFFF
    total_samples = bits & 0xFFFFFFFFF
    if sample_rate > 0 and total_samples > 0:
        return round(total_samples / sample_rate, 3)
    return None


def _parse_mp4_m4a_duration(data: bytes) -> Optional[float]:
    """Walk ISO BMFF top-level boxes -> moov -> mvhd (supports v0 32-bit and v1 64-bit)."""
    def _walk(buf: bytes, start: int, end: int) -> Optional[float]:
        pos = start
        while pos + 8 <= end:
            size = struct.unpack_from(">I", buf, pos)[0]
            box_type = buf[pos + 4 : pos + 8]
            hdr = 8
            if size == 1:
                if pos + 16 > end:
                    return None
                size = struct.unpack_from(">Q", buf, pos + 8)[0]
                hdr = 16
            elif size == 0:
                size = end - pos
            if size < hdr or pos + size > end:
                return None
            if box_type == b"moov":
                res = _walk(buf, pos + hdr, pos + size)
                if res is not None:
                    return res
            elif box_type == b"mvhd":
                body = pos + hdr
                if body + 20 > end:
                    return None
                version = buf[body]
                if version == 0 and body + 20 <= pos + size:
                    timescale, duration = struct.unpack_from(">II", buf, body + 12)
                    if timescale > 0:
                        return round(duration / timescale, 3)
                elif version == 1 and body + 32 <= pos + size:
                    timescale, duration = struct.unpack_from(">IQ", buf, body + 20)
                    if timescale > 0:
                        return round(duration / timescale, 3)
                return None
            pos += size
        return None

    return _walk(data, 0, len(data))


def _parse_ogg_duration(data: bytes) -> Optional[float]:
    """Parse OGG Opus or Vorbis sample rate from first page and granule_position from last page."""
    if len(data) < 36 or data[:4] != b"OggS":
        return None
    n_segs = data[26]
    if 27 + n_segs > len(data):
        return None
    payload_start = 27 + n_segs
    head = data[payload_start : payload_start + 32]
    sample_rate: Optional[int] = None
    pre_skip = 0
    if head.startswith(b"OpusHead") and len(head) >= 12:
        sample_rate = 48000
        pre_skip = struct.unpack_from("<H", head, 10)[0]
    elif head.startswith(b"\x01vorbis") and len(head) >= 16:
        sample_rate = struct.unpack_from("<I", head, 12)[0]
    else:
        return None
    if not sample_rate or sample_rate <= 0:
        return None

    # Scan backwards from tail (up to 64 KB) for the last valid OggS page header
    search_from = max(0, len(data) - 65536)
    pos = data.rfind(b"OggS", search_from)
    while pos >= 0:
        if pos + 27 <= len(data):
            granule = struct.unpack_from("<q", data, pos + 6)[0]
            if granule >= 0:
                samples = max(0, granule - pre_skip)
                return round(samples / sample_rate, 3)
        pos = data.rfind(b"OggS", search_from, pos) if pos > search_from else -1
    return None


# MPEG Layer III bitrates (kbps) & sample rates (Hz)
_MP3_BR_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
_MP3_BR_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
_MP3_SR = {
    3: [44100, 48000, 32000, 0],  # MPEG 1
    2: [22050, 24000, 16000, 0],  # MPEG 2
    0: [11025, 12000, 8000, 0],   # MPEG 2.5
}


def _parse_mp3_duration(data: bytes) -> Optional[float]:
    """Skip ID3v2 tag (if any) and sum MPEG Layer III frame durations (handles CBR & VBR)."""
    pos = 0
    if len(data) >= 10 and data[:3] == b"ID3":
        # Synchsafe 28-bit ID3v2 size
        sz = (
            ((data[6] & 0x7F) << 21)
            | ((data[7] & 0x7F) << 14)
            | ((data[8] & 0x7F) << 7)
            | (data[9] & 0x7F)
        )
        pos = 10 + sz

    limit = len(data)
    total_dur = 0.0
    frames = 0
    # Bound frame walk to avoid pathological scans
    while pos + 4 <= limit and frames < 50000:
        if data[pos] != 0xFF or (data[pos + 1] & 0xE0) != 0xE0:
            pos += 1
            continue
        b1, b2 = data[pos + 1], data[pos + 2]
        ver = (b1 >> 3) & 0x03
        layer = (b1 >> 1) & 0x03
        br_idx = (b2 >> 4) & 0x0F
        sr_idx = (b2 >> 2) & 0x03
        pad = (b2 >> 1) & 0x01
        if ver == 1 or layer != 1 or br_idx in (0, 15) or sr_idx == 3:
            pos += 1
            continue
        sr = _MP3_SR[ver][sr_idx]
        br = (_MP3_BR_V1_L3 if ver == 3 else _MP3_BR_V2_L3)[br_idx] * 1000
        if sr <= 0 or br <= 0:
            pos += 1
            continue
        samples = 1152 if ver == 3 else 576
        frame_len = int((samples / 8) * br / sr) + pad
        if frame_len <= 0 or pos + frame_len > limit:
            break
        total_dur += samples / sr
        frames += 1
        pos += frame_len

    return round(total_dur, 3) if frames > 0 else None


def _read_ebml_vint(data: bytes, pos: int, mask_length_bit: bool) -> Optional[Tuple[int, int]]:
    if pos >= len(data):
        return None
    first = data[pos]
    if first == 0:
        return None
    length = 1
    mask = 0x80
    while length <= 8 and not (first & mask):
        mask >>= 1
        length += 1
    if length > 8 or pos + length > len(data):
        return None
    val = (first & (mask - 1)) if mask_length_bit else first
    for i in range(1, length):
        val = (val << 8) | data[pos + i]
    return val, pos + length


def _parse_webm_duration(data: bytes) -> Optional[float]:
    """Read WebM Info.Duration * TimestampScale, or last Cluster Timestamp for streaming blobs."""
    if len(data) < 16 or data[:4] != b"\x1a\x45\xdf\xa3":
        return None
    ts_scale_ns = 1_000_000
    duration_raw: Optional[float] = None
    last_cluster_ts: Optional[int] = None

    pos = 0
    limit = min(len(data), 10_485_760)
    # Locate Info element (0x1549A966) first
    info_pos = data.find(b"\x15\x49\xa9\x66", 0, min(limit, 65536))
    if info_pos >= 0:
        sz_info = _read_ebml_vint(data, info_pos + 4, True)
        if sz_info is not None:
            info_len, p = sz_info
            info_end = min(limit, p + info_len)
            while p < info_end:
                el = _read_ebml_vint(data, p, False)
                if el is None:
                    break
                eid, p = el
                esz = _read_ebml_vint(data, p, True)
                if esz is None:
                    break
                elen, p = esz
                if p + elen > info_end:
                    break
                if eid == 0x2AD7B1 and 1 <= elen <= 8:
                    parsed_scale = int.from_bytes(data[p : p + elen], "big")
                    if parsed_scale > 0:
                        ts_scale_ns = parsed_scale
                elif eid == 0x4489:
                    if elen == 4:
                        val = struct.unpack_from(">f", data, p)[0]
                        if math.isfinite(val) and val > 0:
                            duration_raw = float(val)
                    elif elen == 8:
                        val = struct.unpack_from(">d", data, p)[0]
                        if math.isfinite(val) and val > 0:
                            duration_raw = float(val)
                p += elen

    if duration_raw is not None:
        return round(duration_raw * ts_scale_ns / 1_000_000_000.0, 3)

    # Fallback for streaming MediaRecorder WebM blobs lacking Info.Duration: find last Cluster Timestamp
    cluster_id = b"\x1f\x43\xb6\x75"
    pos = data.rfind(cluster_id, 0, limit)
    if pos >= 0:
        csz = _read_ebml_vint(data, pos + 4, True)
        if csz is not None:
            _, cp = csz
            el = _read_ebml_vint(data, cp, False)
            if el is not None and el[0] == 0xE7:  # Cluster Timestamp
                tsz = _read_ebml_vint(data, el[1], True)
                if tsz is not None and 1 <= tsz[0] <= 8 and tsz[1] + tsz[0] <= limit:
                    last_cluster_ts = int.from_bytes(data[tsz[1] : tsz[1] + tsz[0]], "big")
    if last_cluster_ts is not None and last_cluster_ts >= 0:
        return round(last_cluster_ts * ts_scale_ns / 1_000_000_000.0, 3)
    return None


_FORMAT_COMPAT: Dict[str, Tuple[str, ...]] = {
    ".wav": ("wav",),
    ".flac": ("flac",),
    ".ogg": ("ogg",),
    ".webm": ("webm",),
    ".mp3": ("mp3",),
    ".m4a": ("mp4_m4a",),
    ".mp4": ("mp4_m4a",),
}


def inspect_audio_duration(data: bytes, detected_format: str) -> Tuple[Optional[float], str]:
    """Return (duration_seconds, source_label) for every supported container format."""
    if detected_format == "wav":
        return _parse_wav_duration(data), "wav_header"
    if detected_format == "flac":
        return _parse_flac_duration(data), "flac_streaminfo"
    if detected_format == "mp4_m4a":
        return _parse_mp4_m4a_duration(data), "mp4_mvhd"
    if detected_format == "ogg":
        return _parse_ogg_duration(data), "ogg_granule"
    if detected_format == "mp3":
        return _parse_mp3_duration(data), "mp3_frames"
    if detected_format == "webm":
        return _parse_webm_duration(data), "webm_ebml"
    return None, "unknown"


def validate_audio_bytes(
    data: bytes,
    filename: Optional[str],
    declared_mime: Optional[str],
    max_bytes: int,
    max_duration_seconds: float,
) -> ValidatedAudioInfo:
    """Validate uploaded audio strictly on the server before calling STT."""
    if not data or len(data) == 0:
        raise AudioValidationError("EMPTY_AUDIO", "Audio file is empty. Record or upload a valid English audio clip.", 400)

    if len(data) > max_bytes:
        mb = round(max_bytes / (1024 * 1024), 1)
        raise AudioValidationError(
            "AUDIO_TOO_LARGE",
            f"Audio exceeds the {mb} MB upload limit. Trim or compress the recording and try again.",
            413,
        )

    ext = _normalize_ext(filename)
    clean_mime = (declared_mime or "").split(";", 1)[0].strip().lower()

    detected = _detect_container_signature(data)
    if detected is None:
        raise AudioValidationError(
            "INVALID_AUDIO_SIGNATURE",
            "Uploaded file does not match a supported audio container (WAV, MP3, M4A, WebM, OGG, or FLAC).",
            400,
        )

    if not ext:
        ext_map = {"wav": ".wav", "mp3": ".mp3", "mp4_m4a": ".m4a", "webm": ".webm", "ogg": ".ogg", "flac": ".flac"}
        ext = ext_map[detected]
    elif ext not in SUPPORTED_EXTENSIONS:
        raise AudioValidationError(
            "UNSUPPORTED_AUDIO_FORMAT",
            "Unsupported audio extension. Accepted formats: WAV, MP3, M4A, WebM, OGG, FLAC.",
            400,
        )
    elif detected not in _FORMAT_COMPAT[ext]:
        raise AudioValidationError(
            "AUDIO_SIGNATURE_MISMATCH",
            "File contents do not match its declared audio extension. Upload a genuine audio file.",
            400,
        )

    if clean_mime and clean_mime not in SUPPORTED_EXTENSIONS[ext]:
        raise AudioValidationError(
            "UNSUPPORTED_AUDIO_MIME",
            f"Unsupported audio MIME type ({clean_mime}). Accepted formats: WAV, MP3, M4A, WebM, OGG, FLAC.",
            400,
        )

    duration, duration_source = inspect_audio_duration(data, detected)

    if duration is None:
        # Static containers MUST carry parseable duration so compressed bombs cannot bypass limits.
        if detected != "webm":
            raise AudioValidationError(
                "UNVERIFIABLE_AUDIO_DURATION",
                f"Could not verify duration from the uploaded {detected.upper()} container header. Re-export or use WAV/MP3/WebM.",
                400,
            )
        # Allow streaming WebM without Info.Duration ONLY if genuine EBML DocType (when present)
        # matches webm/matroska AND Matroska Segment + Cluster elements exist. Duration is then
        # strictly enforced post-STT against max(container_duration, provider_duration).
        if b"\x42\x82" in data[:128]:
            dt_pos = data.find(b"\x42\x82", 0, 128)
            dt_sz = _read_ebml_vint(data, dt_pos + 2, True)
            if dt_sz is not None and dt_sz[1] + dt_sz[0] <= 256:
                doc_type = data[dt_sz[1] : dt_sz[1] + dt_sz[0]].rstrip(b"\x00").lower()
                if doc_type not in (b"webm", b"matroska"):
                    raise AudioValidationError(
                        "INVALID_WEBM_CONTAINER",
                        "Uploaded EBML file is not a valid WebM or Matroska audio container.",
                        400,
                    )
        if b"\x18\x53\x80\x67" not in data or b"\x1f\x43\xb6\x75" not in data:
            raise AudioValidationError(
                "INVALID_WEBM_CONTAINER",
                "Uploaded WebM file is truncated or missing required audio segments.",
                400,
            )
        # Streaming WebM without Info.Duration or Cluster timestamp must still obey strict post-STT duration checks
        duration_source = "deferred_to_provider_duration"
    else:
        if duration < 0.05 and detected != "webm":
            raise AudioValidationError(
                "AUDIO_TOO_SHORT",
                "Audio recording is too short to transcribe. Record at least one spoken phrase.",
                400,
            )
        if duration > max_duration_seconds + 1.0:
            raise AudioValidationError(
                "AUDIO_TOO_LONG",
                f"Audio duration ({duration:.1f}s) exceeds the {int(max_duration_seconds)}s limit.",
                413,
            )

    return ValidatedAudioInfo(
        safe_ext=ext,
        safe_mime=SAFE_MIME_BY_EXT[ext],
        size_bytes=len(data),
        detected_format=detected,
        duration_seconds=duration,
        duration_source=duration_source,
    )
