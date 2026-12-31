import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { buildMockAnalysis } from './helpers/mockAnalysis'

function buildTinyWavBuffer(durationSec = 1): Buffer {
  const sampleRate = 8000
  const numSamples = sampleRate * durationSec
  const buf = Buffer.alloc(44 + numSamples * 2)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + numSamples * 2, 4)
  buf.write('WAVE', 8)
  buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(sampleRate, 24)
  buf.writeUInt32LE(sampleRate * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(numSamples * 2, 40)
  return buf
}

const SAMPLE_TX =
  'We need an online store with guest checkout and Razorpay payments. Do not build a mobile app.'

function makeMockTranscription() {
  return {
    transcriptionId: 'TR-E2E01',
    language: 'en',
    provider: 'groq',
    model: 'whisper-large-v3-turbo',
    processingDurationMs: 420,
    timestampGranularity: 'segment',
    audioDurationSeconds: 8.5,
    transcript: SAMPLE_TX,
    segments: [
      {
        id: 'SEG-001',
        startSeconds: 0.0,
        endSeconds: 4.5,
        text: 'We need an online store with guest checkout and Razorpay payments.',
        startUtf16: 0,
        endUtf16: 66,
      },
      {
        id: 'SEG-002',
        startSeconds: 4.8,
        endSeconds: 8.2,
        text: 'Do not build a mobile app.',
        startUtf16: 67,
        endUtf16: 93,
      },
    ],
    reviewHighlights: [
      {
        kind: 'technical_product',
        text: 'Razorpay',
        startUtf16: SAMPLE_TX.indexOf('Razorpay'),
        endUtf16: SAMPLE_TX.indexOf('Razorpay') + 8,
        reason: 'Confirm spelling.',
      },
      {
        kind: 'negation_exclusion',
        text: 'Do not',
        startUtf16: SAMPLE_TX.indexOf('Do not'),
        endUtf16: SAMPLE_TX.indexOf('Do not') + 6,
        reason: 'Confirm negation.',
      },
    ],
    warnings: [],
  }
}

test('VoiceTrace upload flow: validation, consent gate, 429 retry, mandatory review, edited warning, audio delete, and PDF', async ({
  page,
}) => {
  let transcribeCount = 0
  await page.route('**/api/v1/health', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'ok',
        capabilities: {
          speechToText: {
            enabled: true,
            provider: 'groq',
            model: 'whisper-large-v3-turbo',
            configured: true,
            language: 'en',
            timestampGranularity: 'segment',
            maxDurationSeconds: 120,
            maxUploadBytes: 10_485_760,
            acceptedFormats: ['wav', 'mp3', 'm4a', 'mp4', 'webm', 'ogg', 'flac'],
          },
        },
      }),
    }),
  )
  await page.route('**/api/v1/transcribe', async (route) => {
    transcribeCount += 1
    if (transcribeCount === 1) {
      await route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Rate limited — retry shortly.' } }),
      })
      return
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(makeMockTranscription()),
    })
  })

  const editedTx = SAMPLE_TX.replace('Razorpay', 'Stripe')
  const mockAnalysis = buildMockAnalysis({
    projectRequest: {
      id: 'req-vt',
      projectName: 'VoiceTrace E2E Store',
      projectDomain: 'ecommerce',
      rawText: editedTx,
      characterCount: editedTx.length,
      submittedAt: '2026-12-31T13:00:00Z',
      isSample: false,
    },
    requirements: [
      {
        ...buildMockAnalysis().requirements[0]!,
        id: 'R-01',
        title: 'Guest checkout flow',
        evidence: [
          {
            id: 'EV-01',
            quote: 'guest checkout',
            startOffset: editedTx.indexOf('guest checkout'),
            endOffset: editedTx.indexOf('guest checkout') + 'guest checkout'.length,
            ambiguityTerms: [],
            offsetVerified: true,
            supportCheck: 'supported',
          },
        ],
      },
      {
        ...buildMockAnalysis().requirements[1]!,
        id: 'R-02',
        title: 'Stripe payment integration',
        status: 'unclear',
        evidence: [
          {
            id: 'EV-02',
            quote: 'Stripe payments',
            startOffset: editedTx.indexOf('Stripe payments'),
            endOffset: editedTx.indexOf('Stripe payments') + 'Stripe payments'.length,
            ambiguityTerms: [],
            offsetVerified: true,
            supportCheck: 'supported',
          },
        ],
      },
      {
        ...buildMockAnalysis().requirements[2]!,
        id: 'R-03',
        title: 'Missing budget',
        status: 'missing',
        evidence: [],
      },
    ],
  })

  await page.route('**/api/v1/analyze', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockAnalysis) }),
  )
  await page.route('**/api/v1/voicetrace/align', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        transcriptRevisionId: 'rev-2',
        exactCount: 0,
        unchangedSpanCount: 1,
        reviewerEditedCount: 1,
        ambiguousCount: 0,
        unavailableCount: 0,
        alignments: [
          {
            requirementId: 'R-01',
            evidenceId: 'EV-01',
            quote: 'guest checkout',
            reviewedStartUtf16: editedTx.indexOf('guest checkout'),
            reviewedEndUtf16: editedTx.indexOf('guest checkout') + 'guest checkout'.length,
            ranges: [{ segmentIds: ['SEG-001'], startSeconds: 0.0, endSeconds: 4.5 }],
            segmentIds: ['SEG-001'],
            alignmentStatus: 'unchanged_span_alignment',
            granularity: 'segment',
            reason: 'Unchanged span.',
          },
          {
            requirementId: 'R-02',
            evidenceId: 'EV-02',
            quote: 'Stripe payments',
            reviewedStartUtf16: editedTx.indexOf('Stripe payments'),
            reviewedEndUtf16: editedTx.indexOf('Stripe payments') + 'Stripe payments'.length,
            ranges: [],
            segmentIds: [],
            alignmentStatus: 'reviewer_edited',
            granularity: 'segment',
            reason: 'Reviewer-edited transcript — automatic audio alignment unavailable.',
          },
        ],
      }),
    }),
  )

  await page.goto('/request')
  await page.getByRole('tab', { name: 'Upload audio' }).click()
  await expect(page.getByText(/English speech only/i)).toBeVisible()

  // Invalid file rejection
  await page.locator('#voicetrace-file-input').setInputFiles({
    name: 'bad.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('not audio'),
  })
  await expect(page.getByText('Unsupported file format')).toBeVisible()

  // Valid WAV upload -> consent gate keeps button disabled until checked
  await page.locator('#voicetrace-file-input').setInputFiles({
    name: 'client_note.wav',
    mimeType: 'audio/wav',
    buffer: buildTinyWavBuffer(1),
  })
  const txBtn = page.getByRole('button', { name: 'Transcribe English audio' })
  await expect(txBtn).toBeDisabled()
  await page.getByLabel(/permission to record and consent/i).check()
  await expect(txBtn).toBeEnabled()

  // First call 429 -> recording preserved -> retry succeeds
  await txBtn.click()
  await expect(page.getByText('Rate limited — retry shortly.')).toBeVisible()
  await expect(txBtn).toBeVisible()
  await txBtn.click()

  // Mandatory transcript review workspace appears (zero auto-analysis!)
  await expect(page.getByText('Review voice transcript')).toBeVisible()
  const analyzeBtn = page.getByRole('button', { name: 'Confirm transcript and analyze' })
  await expect(analyzeBtn).toBeDisabled()

  // Edit transcript -> Restore button appears; approve edited transcript
  const editor = page.locator('#voicetrace-reviewed-transcript')
  await editor.fill(editedTx)
  await expect(page.getByRole('button', { name: 'Restore original' })).toBeVisible()
  await page.locator('#voicetrace-approve-checkbox').check()
  await expect(analyzeBtn).toBeEnabled()
  await analyzeBtn.click()

  await expect(page).toHaveURL(/\/review/)
  await expect(page.getByText('Voice-derived reviewed transcript (English)')).toBeVisible()
  await expect(page.getByRole('button', { name: /Play evidence.*0:00\.0/i })).toBeVisible()
  await expect(page.getByText(/Reviewer-edited transcript — automatic audio alignment unavailable/i)).toBeVisible()

  // Delete recording invalidates Play button while preserving text!
  await page.getByRole('button', { name: 'Delete recording' }).click()
  await expect(page.getByRole('button', { name: /Play evidence/i })).toHaveCount(0)
  await expect(page.getByText(/Original recording deleted; textual evidence remains preserved/i).first()).toBeVisible()

  // Brief shows VoiceTrace provenance section + PDF non-empty
  await page.locator('header nav a[href="/brief"]').first().click()
  await expect(page).toHaveURL(/\/brief/)
  await expect(page.getByText('VoiceTrace source provenance')).toBeVisible()
  await expect(page.getByText(/Audio is not embedded or playable inside this PDF/i)).toBeVisible()
  const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCssPageSize: true })
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF')
})

test('VoiceTrace localizes EN/HI/TA English-only notice, checks mic error state, overflow, and axe', async ({
  page,
}) => {
  await page.route('**/api/v1/health', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'ok',
        capabilities: {
          speechToText: {
            enabled: true,
            provider: 'groq',
            model: 'whisper-large-v3-turbo',
            configured: true,
            language: 'en',
            timestampGranularity: 'segment',
            maxDurationSeconds: 120,
            maxUploadBytes: 10_485_760,
            acceptedFormats: ['wav', 'mp3', 'm4a', 'mp4', 'webm', 'ogg', 'flac'],
          },
        },
      }),
    }),
  )

  await page.goto('/request')
  await page.getByRole('tab', { name: 'Record voice' }).click()

  // axe-core audit on Record voice view
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  const serious = axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
  expect(serious).toEqual([])

  // Simulate microphone permission denied cleanly
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: () => Promise.reject(new DOMException('Denied', 'NotAllowedError')),
      },
    })
  })
  await page.getByRole('button', { name: 'Start recording' }).click()
  await expect(page.getByText(/permission was denied/i)).toBeVisible()

  // Hindi & Tamil UI clearly keep English-only speech notice
  for (const [lang, expected] of [
    ['hi', 'केवल अंग्रेज़ी'],
    ['ta', 'ஆங்கிலப் பேச்சிற்கு மட்டுமே'],
  ] as const) {
    await page.locator('header button[aria-haspopup="dialog"]:visible').first().click()
    await page.locator('#lang-ui-select').selectOption(lang)
    await page.keyboard.press('Escape')
    await expect(page.getByText(expected)).toBeVisible()
  }

  // Overflow check at 320px narrow mobile in Tamil
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForTimeout(80)
  const { sw, iw } = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth,
  }))
  expect(sw).toBeLessThanOrEqual(iw + 1)
})
