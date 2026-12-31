"""Lightweight pure-Python audio upload validation & duration inspection.

Zero heavyweight ML or ffmpeg dependencies (Render free-tier safe).
Validates file size, extension, declared MIME type, and actual container
magic-byte signatures so renamed executables/HTML/text files are rejected.
"""

import struct
from dataclasses import dataclass
from typing import Dict, Optional, Set, Tuple

SUPPORTED_EXTENSIONS: Dict[str, Set[str]] = {
    ".wav": {"audio/wav", "audio/x-wav", "audio/wave", "application/octet-stream"},
    ".mp3": {"audio/mpeg", "audio/mp3", "audio/x-mpeg", "application/octet-stream"},
    ".m4a": {"audio/mp4", "audio/x-m4a", "audio/m4a", "audio/aac", "video/mp4", "application/octet-stream"},
    ".mp4": {"audio/mp4", "video/mp4", "application/octet-stream"},
    ".webm": {"audio/webm", "video/webm", "application/octet-stream"},
    ".ogg": {"audio/ogg", "application/ogg", "audio/opus", "video/ogg", "application/octet-stream"},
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


class AudioValidationError(ValueError):
    def __init__(self, code: str, message: str, status_code: int = 400) -> None:
        self.code = code
        self.message = message
        self.status_code = status_code
        super().__init__(message)


def _normalize_ext(filename: Optional[str]) -> str:
    if not filename:
        return ""
    # Strip any path separators defensively; never reuse filename as a disk path.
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
    # Raw MPEG ADTS / MP3 frame sync (11 bits set, valid version & layer)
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
            # Clamp to actual buffer length in case of streaming header placeholder (0xFFFFFFFF)
            data_size = min(chunk_size, max(0, limit - pos))
            break
        # RIFF chunks are padded to even byte boundaries
        pos += chunk_size + (chunk_size & 1)
    if byte_rate and byte_rate > 0 and data_size is not None:
        return round(data_size / byte_rate, 3)
    return None


def _parse_flac_duration(data: bytes) -> Optional[float]:
    if len(data) < 42 or data[:4] != b"fLaC":
        return None
    block_header = data[4]
    block_type = block_header & 0x7F
    block_len = int.from_bytes(data[5:8], "big")
    if block_type != 0 or block_len < 34:
        return None
    streaminfo = data[8 : 8 + 34]
    # Bytes 10..17 contain 20-bit sample rate, 3-bit channels, 5-bit bps, 36-bit total samples
    bits = int.from_bytes(streaminfo[10:18], "big")
    sample_rate = (bits >> 44) & 0xFFFFF
    total_samples = bits & 0xFFFFFFFFF
    if sample_rate > 0 and total_samples > 0:
        return round(total_samples / sample_rate, 3)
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

    # Infer safe extension from MIME/signature if browser Blob omitted a filename extension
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
        # Allow browsers reporting video/webm for audio-only MediaRecorder WebM blobs (already listed)
        raise AudioValidationError(
            "UNSUPPORTED_AUDIO_MIME",
            f"Unsupported audio MIME type ({clean_mime}). Accepted formats: WAV, MP3, M4A, WebM, OGG, FLAC.",
            400,
        )

    duration: Optional[float] = None
    if detected == "wav":
        duration = _parse_wav_duration(data)
    elif detected == "flac":
        duration = _parse_flac_duration(data)

    if duration is not None:
        if duration < 0.05:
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
    )
