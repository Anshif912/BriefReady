export type UILanguage = 'en' | 'hi' | 'ta'
export type InputLanguageHint = 'auto' | 'en' | 'hi' | 'ta' | 'hi-en' | 'ta-en'
export type OutputLanguage = 'en' | 'hi' | 'ta'

export const UI_LANGUAGE_OPTIONS: ReadonlyArray<{ code: UILanguage; label: string; native: string }> = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
]

export const INPUT_LANGUAGE_OPTIONS: ReadonlyArray<{ code: InputLanguageHint; label: string }> = [
  { code: 'auto', label: 'Auto-detect' },
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
  { code: 'hi-en', label: 'Hinglish (HI + EN)' },
  { code: 'ta', label: 'தமிழ் (Tamil)' },
  { code: 'ta-en', label: 'Tanglish (TA + EN)' },
]

export const OUTPUT_LANGUAGE_OPTIONS: ReadonlyArray<{ code: OutputLanguage; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
  { code: 'ta', label: 'தமிழ் (Tamil)' },
]

export interface TranslationDictionary {
  app: {
    tagline: string
    skipToMain: string
    noLogin: string
    intelligenceLabel: string
    openMenu: string
    closeMenu: string
    overviewNav: string
    languageButton: string
    uiLangLabel: string
    inputLangLabel: string
    outputLangLabel: string
    langNote: string
  }
  nav: {
    request: string
    review: string
    resolve: string
    clarify: string
    brief: string
    reviewRequestCta: string
    editRequestCta: string
    draftSavedCta: string
    publicProduct: string
    publicIntelligence: string
    publicHowItWorks: string
    lockedRequiresProject: string
    lockedFeatureDisabled: string
    stageCompleted: string
    stageCurrent: string
    stageAvailable: string
    stagePending: string
  }
  stages: {
    s1: string
    s2: string
    s3: string
    s4: string
    s5: string
    s6: string
  }
  status: {
    confirmed: string
    unclear: string
    missing: string
    critical: string
    high: string
    medium: string
    low: string
    modeSample: string
    modeAi: string
    modeRule: string
  }
  landing: {
    heroTitle: string
    heroBody: string
    primaryCta: string
    secondaryCta: string
    trustNoAccount: string
    trustUnchanged: string
    trustFallback: string
    sectionTitle: string
    sectionBody: string
    cap1Title: string
    cap1Body: string
    cap2Title: string
    cap2Body: string
    cap3Title: string
    cap3Body: string
    modulesTitle: string
    modulesBody: string
    modResolveTitle: string
    modResolveBody: string
    modVoiceTitle: string
    modVoiceBody: string
    modRecommendTitle: string
    modRecommendBody: string
    modWhatIfTitle: string
    modWhatIfBody: string
    modScopeGuardTitle: string
    modScopeGuardBody: string
    workflowTitle: string
    workflowBody: string
    workflowCta: string
  }
  request: {
    title: string
    subtitle: string
    projectNameLabel: string
    requestLabel: string
    charCounterSuffix: string
    minHint: string
    instructions: string
    loadSample: string
    clearRequest: string
    analyseBtn: string
    analysingBtn: string
    cancelBtn: string
    retryBtn: string
    errorHeading: string
    goToField: string
    analyzingStatus: string
    coldStartHint: string
    privacyTitle: string
    privacyBody1: string
    privacyBody2: string
    privacyWarn: string
    draftTitle: string
    optIn: string
    draftBody: string
    saveLocalLabel: string
    saveNow: string
    removeDraft: string
    confirmDelete: string
    cancel: string
    sampleCardTitle: string
    sampleCardBody: string
    inputLangRow: string
  }
  review: {
    title: string
    subtitle: string
    openResolve: string
    originalHeading: string
    unchanged: string
    filterAll: string
    filterAllCategories: string
    supportingPhrase: string
    noEvidenceMissing: string
    aiGapNote: string
    domainRuleNote: string
    clientClarificationTitle: string
    verified: string
    pendingConfirmation: string
    ambiguousWording: string
    reviewNote: string
    highlightAction: string
    highlightedState: string
    selectedNoQuote: string
    inspectAction: string
    relatedQuestion: string
    noQuestion: string
    emptyTitle: string
    emptyBody: string
    extractionNotes: string
  }
  intelligence: {
    title: string
    subtitle: string
    resolveQuestionsCta: string
    prsTitle: string
    confirmedLabel: string
    unclearLabel: string
    missingLabel: string
    categoryTitle: string
    graphTitle: string
    graphConvention: string
    prerequisiteLabel: string
    dependentLabel: string
    blockerLabel: string
    blockedByLabel: string
    potentialDep: string
    confirmedDep: string
    graphView: string
    listView: string
    blockersTitle: string
    noBlockers: string
    rrpaTitle: string
    emptyTitle: string
    emptyBody: string
  }
  clarification: {
    title: string
    subtitle: string
    copyAll: string
    openBrief: string
    recalculate: string
    recalculating: string
    filterAll: string
    filterUnanswered: string
    filterRecorded: string
    whyMatters: string
    relatedReq: string
    blockedDependents: string
    noDependents: string
    answerLabel: string
    answerPlaceholder: string
    confirmCheck: string
    nonAuthDisclaimer: string
    copyQuestion: string
    answeredBadge: string
    unansweredBadge: string
    emptyTitle: string
    emptyBody: string
    noRemaining: string
  }
  brief: {
    title: string
    subtitle: string
    copyBrief: string
    printPdf: string
    folioHeader: string
    docTitleLabel: string
    overviewHeading: string
    objectivesHeading: string
    confirmedScope: string
    deliverables: string
    functionalReqs: string
    constraints: string
    timeline: string
    responsibilities: string
    unresolvedDetails: string
    excludedHeading: string
    excludedNote: string
    originalAppendixHeading: string
    includeAppendixLabel: string
    checklistHeading: string
    remainingQuestionsHeading: string
    toBeConfirmed: string
    confirmedSource: string
    clientClarified: string
    userEdited: string
    calculatedInferred: string
    excludedBadge: string
    resetToSource: string
    outputLangLabel: string
    translateBtn: string
    translatingBtn: string
    originalEnglishBtn: string
    translationNoticePrefix: string
    emptyTitle: string
    emptyBody: string
  }
  voice: {
    modeType: string
    modeRecord: string
    modeUpload: string
    englishOnlyNotice: string
    disabledNotice: string
    consentLabel: string
    consentDisclosure: string
    startRecord: string
    pauseRecord: string
    resumeRecord: string
    stopRecord: string
    discardRecord: string
    recordAgain: string
    transcribeBtn: string
    transcribingBtn: string
    cancelTranscribe: string
    deleteAudio: string
    uploadPrompt: string
    uploadFormats: string
    chooseFile: string
    reviewTitle: string
    reviewSubtitle: string
    originalTranscriptLabel: string
    reviewedTranscriptLabel: string
    restoreOriginal: string
    approveCheckbox: string
    approveDisclaimer: string
    confirmAnalyzeBtn: string
    highlightsHeading: string
    playEvidence: string
    stopEvidence: string
    editedWarning: string
    ambiguousWarning: string
    deletedNotice: string
    unavailableNotice: string
    switchConfirm: string
    pdfProvenanceHeading: string
    pdfNoAudioEmbedded: string
  }
  recommend: {
    navLabel: string
    title: string
    subtitle: string
    generateBtn: string
    generatingBtn: string
    acceptBtn: string
    deferBtn: string
    rejectBtn: string
    undoBtn: string
    withdrawBtn: string
    previewBtn: string
    applyBtn: string
    proposedHeading: string
    unchangedPrsNote: string
    approvalCheckbox: string
    clientAuthCheckbox: string
    approvalDisclaimer: string
    emptyTitle: string
    emptyBody: string
    noResults: string
    pdfSuggestedHeading: string
    approvedBadge: string
    contextOnlyNote: string
  }
  whatIf: {
    navLabel: string
    title: string
    subtitle: string
    simulationBadge: string
    actualPrsLabel: string
    simulatedPrsLabel: string
    deltaLabel: string
    maxFixedLabel: string
    maxReachableLabel: string
    selectorHeading: string
    selectorNote: string
    excludedHeading: string
    plannerHeading: string
    targetLabel: string
    modeMinQuestions: string
    modeBlockerFirst: string
    generatePlanBtn: string
    simulatePlanBtn: string
    copyPlanBtn: string
    recImpactHeading: string
    recImpactNote: string
    dependencyHeading: string
    scenariosHeading: string
    saveScenarioBtn: string
    resetBtn: string
    emptyTitle: string
    emptyBody: string
    staleScenarioLabel: string
    reportHeading: string
  }
  scopeGuard: {
    navLabel: string
    title: string
    subtitle: string
    modePartialTitle: string
    modePartialDesc: string
    modeCompleteTitle: string
    modeCompleteDesc: string
    updatePlaceholder: string
    analyzeBtn: string
    analyzingBtn: string
    previewBtn: string
    applyBtn: string
    approvalCheckbox: string
    retainConflictsCheckbox: string
    timelineHeading: string
    restoreBtn: string
    copyReportBtn: string
    emptyTitle: string
    emptyBody: string
    aiDisclosure: string
    proposedHeading: string
  }
}
