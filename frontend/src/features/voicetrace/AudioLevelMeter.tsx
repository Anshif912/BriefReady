import { useEffect, useRef, useState } from 'react'

/**
 * Genuine Web Audio AnalyserNode level meter (zero fake waveforms).
 * Falls back to a static indicator when prefers-reduced-motion is enabled.
 */
export function AudioLevelMeter({
  stream,
  active,
  tone = 'light',
}: {
  stream: MediaStream | null
  active: boolean
  tone?: 'light' | 'dark'
}) {
  const [level, setLevel] = useState(0)
  const rafRef = useRef<number | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)

  useEffect(() => {
    if (!stream || !active) {
      return
    }
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reducedMotion) return

    let cancelled = false
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      audioCtxRef.current = ctx
      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      const data = new Uint8Array(analyser.frequencyBinCount)

      const tick = () => {
        if (cancelled) return
        analyser.getByteTimeDomainData(data)
        let sumSq = 0
        for (let i = 0; i < data.length; i++) {
          const v = ((data[i] ?? 128) - 128) / 128
          sumSq += v * v
        }
        const rms = Math.sqrt(sumSq / data.length)
        setLevel(Math.min(1, rms * 3.2))
        rafRef.current = window.requestAnimationFrame(tick)
      }
      tick()
    } catch {
      // Non-fatal if browser blocks AudioContext
    }

    return () => {
      cancelled = true
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current)
      const ctx = audioCtxRef.current
      audioCtxRef.current = null
      if (ctx && ctx.state !== 'closed') {
        void ctx.close().catch(() => {})
      }
    }
  }, [stream, active])

  const pct = active ? Math.round(level * 100) : 0

  return (
    <div
      role="meter"
      aria-label="Microphone input level"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={`flex h-3 w-full items-center overflow-hidden rounded-[4px] border ${
        tone === 'dark' ? 'border-forest-line bg-forest-deep' : 'border-border bg-cream'
      }`}
    >
      <div
        className={`h-full transition-[width] duration-75 ${tone === 'dark' ? 'bg-brass-bright' : 'bg-olive'}`}
        style={{ width: active ? `${Math.max(4, pct)}%` : '0%' }}
      />
    </div>
  )
}
