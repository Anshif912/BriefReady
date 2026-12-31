import {
  ANALYSIS_MODE_LABELS,
  PRIORITY_LABELS,
  type AnalysisResult,
  type ClarificationQuestion,
  type Requirement,
} from '../types/briefready'

export function formatQuestionForCopy(
  question: ClarificationQuestion,
  requirement?: Requirement,
): string {
  const lines = [
    `${question.id} (${PRIORITY_LABELS[question.priorityTier]} priority)${requirement ? ` — ${requirement.id}: ${requirement.title}` : ''}`,
    `Question: ${question.question}`,
    `Why it matters: ${question.whyItMatters}`,
  ]
  if (question.clientAnswer.trim().length > 0) {
    lines.push(`Client response: ${question.clientAnswer.trim()}`)
  }
  return lines.join('\n')
}

export function formatAllQuestionsForCopy(
  questions: ClarificationQuestion[],
  requirements: Requirement[],
): string {
  const reqMap = new Map(requirements.map((r) => [r.id, r]))
  const header = [
    'BriefReady — Client Clarification Questions',
    `Items: ${questions.length}`,
    '',
  ].join('\n')

  const body = questions
    .map((q) => formatQuestionForCopy(q, reqMap.get(q.requirementId)))
    .join('\n\n')

  return `${header}${body}`
}

export function formatProjectBriefForCopy(
  analysis: AnalysisResult,
  options: {
    projectTitle: string
    overview: string
    timeline: string
    checklistState: Record<string, boolean>
    answers: Record<string, { text: string }>
  },
): string {
  const { brief, questions, mode } = analysis

  const formatList = (items: typeof brief.deliverables) =>
    items.length > 0
      ? items
          .map((item) => {
            const flag = item.isConfirmed ? '' : ' [To be confirmed]'
            const refs =
              item.sourceRequirementIds.length > 0
                ? ` (${item.sourceRequirementIds.join(', ')})`
                : ''
            return `- ${item.label}${flag}: ${item.detail}${refs}`
          })
          .join('\n')
      : '- To be confirmed'

  const checklistText = brief.deliverablesChecklist
    .map((item) => {
      const done = options.checklistState[item.id] ?? item.completed
      const suffix = item.status === 'confirmed' ? '' : ` [${item.status}]`
      return `- [${done ? 'x' : ' '}] ${item.label}${suffix} (${item.requirementId})`
    })
    .join('\n')

  const remainingQuestions = questions.filter((q) => {
    const draftAnswer = options.answers[q.id]?.text ?? q.clientAnswer
    return draftAnswer.trim().length === 0
  })

  const questionsText =
    remainingQuestions.length > 0
      ? remainingQuestions
          .map((q) => `- ${q.id} (${PRIORITY_LABELS[q.priorityTier]}): ${q.question}`)
          .join('\n')
      : '- No unanswered clarification questions recorded.'

  const excludedText =
    brief.excludedScope && brief.excludedScope.length > 0
      ? brief.excludedScope
          .map(
            (item) =>
              `- ${item.label} [Excluded / Optional]: ${item.detail}${
                item.sourceRequirementIds.length > 0
                  ? ` (${item.sourceRequirementIds.join(', ')})`
                  : ''
              }`,
          )
          .join('\n')
      : ''

  return [
    options.projectTitle,
    `Analysis mode: ${ANALYSIS_MODE_LABELS[mode]}`,
    '',
    '1. Project Overview',
    options.overview.trim() || 'To be confirmed',
    ...(brief.overview.provenanceNote ? [`Note: ${brief.overview.provenanceNote}`] : []),
    '',
    '2. Confirmed Scope',
    formatList(brief.confirmedScope),
    '',
    '3. Deliverables',
    formatList(brief.deliverables),
    '',
    '4. Functional Requirements',
    formatList(brief.functionalRequirements),
    '',
    '5. Constraints',
    formatList(brief.constraints),
    '',
    '6. Timeline',
    options.timeline.trim() || 'To be confirmed',
    '',
    '7. Responsibilities',
    formatList(brief.responsibilities),
    '',
    '8. Unresolved Details',
    formatList(brief.unresolvedDetails),
    ...(excludedText ? ['', 'Out of Scope & Excluded Items', excludedText] : []),
    '',
    '9. Deliverables Checklist',
    checklistText,
    '',
    '10. Remaining Client Clarification Questions',
    questionsText,
  ].join('\n')
}
