import type { Evidence, Requirement, RequirementStatus } from '../types/briefready'

export interface HighlightSegment {
  key: string
  text: string
  startOffset: number
  endOffset: number
  evidenceId: string | null
  requirementId: string | null
  status: RequirementStatus | null
  isActive: boolean
}

/**
 * Splits unchanged raw client text into non-overlapping safe text segments
 * aligned to documented UTF-16 character offsets. Never emits raw HTML.
 */
export function buildTextSegments(
  rawText: string,
  requirements: Requirement[],
  activeRequirementId: string | null,
): HighlightSegment[] {
  const candidates: Array<{
    evidence: Evidence
    requirementId: string
    status: RequirementStatus
  }> = []

  for (const req of requirements) {
    if (req.status === 'missing') continue
    for (const ev of req.evidence) {
      if (
        ev.startOffset >= 0 &&
        ev.endOffset > ev.startOffset &&
        ev.endOffset <= rawText.length &&
        rawText.slice(ev.startOffset, ev.endOffset) === ev.quote
      ) {
        candidates.push({ evidence: ev, requirementId: req.id, status: req.status })
      }
    }
  }

  // Sort by start ascending; prioritize active requirement if spans overlap
  candidates.sort((a, b) => {
    if (a.evidence.startOffset !== b.evidence.startOffset) {
      return a.evidence.startOffset - b.evidence.startOffset
    }
    const aActive = a.requirementId === activeRequirementId ? 0 : 1
    const bActive = b.requirementId === activeRequirementId ? 0 : 1
    return aActive - bActive
  })

  const nonOverlapping: typeof candidates = []
  let cursor = 0
  for (const item of candidates) {
    if (item.evidence.startOffset >= cursor) {
      nonOverlapping.push(item)
      cursor = item.evidence.endOffset
    }
  }

  const segments: HighlightSegment[] = []
  let pos = 0

  for (const item of nonOverlapping) {
    if (item.evidence.startOffset > pos) {
      segments.push({
        key: `plain-${pos}-${item.evidence.startOffset}`,
        text: rawText.slice(pos, item.evidence.startOffset),
        startOffset: pos,
        endOffset: item.evidence.startOffset,
        evidenceId: null,
        requirementId: null,
        status: null,
        isActive: false,
      })
    }

    segments.push({
      key: `ev-${item.requirementId}-${item.evidence.id}`,
      text: rawText.slice(item.evidence.startOffset, item.evidence.endOffset),
      startOffset: item.evidence.startOffset,
      endOffset: item.evidence.endOffset,
      evidenceId: item.evidence.id,
      requirementId: item.requirementId,
      status: item.status,
      isActive: item.requirementId === activeRequirementId,
    })

    pos = item.evidence.endOffset
  }

  if (pos < rawText.length) {
    segments.push({
      key: `plain-${pos}-${rawText.length}`,
      text: rawText.slice(pos),
      startOffset: pos,
      endOffset: rawText.length,
      evidenceId: null,
      requirementId: null,
      status: null,
      isActive: false,
    })
  }

  return segments
}

export function locateExactOffset(
  rawText: string,
  quote: string,
): { startOffset: number; endOffset: number } | null {
  const index = rawText.indexOf(quote)
  if (index === -1) return null
  return { startOffset: index, endOffset: index + quote.length }
}
