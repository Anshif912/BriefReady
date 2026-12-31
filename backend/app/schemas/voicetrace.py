"""Pydantic v2 API schemas for BriefReady VoiceTrace (Stage 6D.1)."""

from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

TimestampGranularity = Literal["segment", "word", "none"]

AudioAlignmentStatus = Literal[
    "exact_segment_alignment",
    "unchanged_span_alignment",
    "reviewer_edited",
    "ambiguous_alignment",
    "timestamp_unavailable",
    "audio_deleted",
]


class TranscriptSegment(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    startSeconds: float = Field(..., ge=0.0)
    endSeconds: float = Field(..., ge=0.0)
    text: str
    startUtf16: int = Field(..., ge=0)
    endUtf16: int = Field(..., ge=0)
    avgLogProb: Optional[float] = None
    noSpeechProb: Optional[float] = None

    @model_validator(mode="after")
    def validate_bounds(self) -> "TranscriptSegment":
        if self.endSeconds <= self.startSeconds:
            raise ValueError("endSeconds must be greater than startSeconds")
        if self.endUtf16 < self.startUtf16:
            raise ValueError("endUtf16 must be >= startUtf16")
        return self


class TranscriptReviewHighlight(BaseModel):
    """Deterministic review aid highlighting consequential passages (NOT error proof)."""

    model_config = ConfigDict(extra="forbid")

    kind: Literal[
        "currency",
        "number",
        "date_deadline",
        "technical_product",
        "negation_exclusion",
        "conditional_optional",
    ]
    text: str
    startUtf16: int = Field(..., ge=0)
    endUtf16: int = Field(..., ge=0)
    reason: str


class TranscriptionResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    transcriptionId: str
    language: Literal["en"] = "en"
    provider: str
    model: str
    processingDurationMs: int = Field(..., ge=0)
    timestampGranularity: TimestampGranularity
    audioDurationSeconds: Optional[float] = Field(default=None, ge=0.0)
    transcript: str
    segments: List[TranscriptSegment] = Field(default_factory=list)
    reviewHighlights: List[TranscriptReviewHighlight] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)


class AudioEvidenceRange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    segmentIds: List[str] = Field(default_factory=list)
    startSeconds: float = Field(..., ge=0.0)
    endSeconds: float = Field(..., ge=0.0)
    originalStartUtf16: Optional[int] = Field(default=None, ge=0)
    originalEndUtf16: Optional[int] = Field(default=None, ge=0)


class RequirementAudioEvidence(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requirementId: str
    evidenceId: str
    quote: str
    reviewedStartUtf16: int = Field(..., ge=0)
    reviewedEndUtf16: int = Field(..., ge=0)
    originalStartUtf16: Optional[int] = Field(default=None, ge=0)
    originalEndUtf16: Optional[int] = Field(default=None, ge=0)
    ranges: List[AudioEvidenceRange] = Field(default_factory=list)
    segmentIds: List[str] = Field(default_factory=list)
    alignmentStatus: AudioAlignmentStatus
    granularity: TimestampGranularity
    reason: str


class AlignmentEvidenceItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requirementId: str
    evidenceId: str
    status: Literal["confirmed", "unclear", "missing"]
    quote: str
    startOffset: int = Field(..., ge=0)
    endOffset: int = Field(..., ge=0)


class AudioAlignmentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    originalTranscript: str = Field(..., max_length=50000)
    reviewedTranscript: str = Field(..., max_length=50000)
    transcriptRevisionId: str = Field(default="rev-1", max_length=40)
    segments: List[TranscriptSegment] = Field(default_factory=list, max_length=2000)
    audioDurationSeconds: Optional[float] = Field(default=None, ge=0.0)
    timestampGranularity: TimestampGranularity = "segment"
    audioDeleted: bool = False
    evidenceItems: List[AlignmentEvidenceItem] = Field(default_factory=list, max_length=200)


class AudioAlignmentResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    transcriptRevisionId: str
    alignments: List[RequirementAudioEvidence] = Field(default_factory=list)
    exactCount: int = Field(..., ge=0)
    unchangedSpanCount: int = Field(..., ge=0)
    reviewerEditedCount: int = Field(..., ge=0)
    ambiguousCount: int = Field(..., ge=0)
    unavailableCount: int = Field(..., ge=0)


class VoiceSourceMetadata(BaseModel):
    """Non-secret provenance attached when a project comes from VoiceTrace."""

    model_config = ConfigDict(extra="forbid")

    transcriptionId: str
    provider: str
    model: str
    language: Literal["en"] = "en"
    audioDurationSeconds: Optional[float] = None
    timestampGranularity: TimestampGranularity = "segment"
    transcriptRevisionId: str = "rev-1"
    wasEditedByReviewer: bool = False
    reviewerApprovedAt: Optional[str] = None
    originalTranscriptHash: Optional[str] = None
    audioDeleted: bool = False
