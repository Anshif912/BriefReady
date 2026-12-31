import { useEffect, useState } from 'react'

interface ReadinessGaugeProps {
  score: number | null
  maxScore?: number
  label?: string
  dark?: boolean
  size?: number
}

/**
 * Bespoke radial SVG Readiness Gauge honoring exact Slide 6 PRS value.
 * Displays the REAL exact score numeral immediately (never animates fake intermediate counts)
 * while smoothly sweeping the visual progress arc from 0 to the verified score.
 */
export function ReadinessGauge({
  score,
  maxScore = 100,
  label = 'Readiness',
  dark = false,
  size = 152,
}: ReadinessGaugeProps) {
  const clamped = score === null ? 0 : Math.max(0, Math.min(maxScore, score))
  const [drawnPct, setDrawnPct] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return clamped
    }
    return 0
  })

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setDrawnPct(clamped))
    return () => window.cancelAnimationFrame(id)
  }, [clamped])

  const stroke = 11
  const r = (size - stroke * 2) / 2
  const cx = size / 2
  const cy = size / 2
  const circumference = 2 * Math.PI * r
  // Open 240-degree instrument arc
  const arcFraction = 240 / 360
  const arcLen = circumference * arcFraction
  const progressLen = score === null ? 0 : (drawnPct / maxScore) * arcLen

  const trackColor = dark ? 'rgba(255, 255, 255, 0.14)' : '#e6eae8'
  const progressColor =
    score === null
      ? trackColor
      : score >= 90
        ? dark ? '#68d3b8' : '#0d5e43'
        : score >= 70
          ? dark ? '#7fd6be' : '#0f5c4d'
          : score >= 40
            ? dark ? '#f0b865' : '#b86f14'
            : dark ? '#f08c8f' : '#962428'

  const tickColor = dark ? 'rgba(255, 255, 255, 0.32)' : '#aeb6b2'
  const textPrimary = dark ? '#f5f7f6' : '#111315'
  const textMuted = dark ? '#b5c0bc' : '#5d666d'

  // Compute threshold tick angles along the 240-degree sweep starting at 150 deg
  const ticks = [40, 70, 90].map((val) => {
    const deg = 150 + (val / 100) * 240
    const rad = (deg * Math.PI) / 180
    const inner = r - stroke * 0.85
    const outer = r + stroke * 0.85
    return {
      val,
      x1: cx + Math.cos(rad) * inner,
      y1: cy + Math.sin(rad) * inner,
      x2: cx + Math.cos(rad) * outer,
      y2: cy + Math.sin(rad) * outer,
    }
  })

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={
        score === null
          ? 'Project Readiness Score unavailable'
          : `Project Readiness Score ${score} out of ${maxScore}`
      }
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
        {/* Background track rotated to open at bottom */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={trackColor}
          strokeWidth={stroke}
          strokeDasharray={`${arcLen} ${circumference}`}
          strokeLinecap="round"
          transform={`rotate(150 ${cx} ${cy})`}
        />
        {/* Threshold reference ticks (40, 70, 90) */}
        {ticks.map((tk) => (
          <line
            key={tk.val}
            x1={tk.x1}
            y1={tk.y1}
            x2={tk.x2}
            y2={tk.y2}
            stroke={tickColor}
            strokeWidth={1.5}
            strokeLinecap="round"
          />
        ))}
        {/* Live animated value arc */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={progressColor}
          strokeWidth={stroke}
          strokeDasharray={`${progressLen} ${circumference}`}
          strokeLinecap="round"
          transform={`rotate(150 ${cx} ${cy})`}
          style={{ transition: 'stroke-dasharray 820ms cubic-bezier(0.16, 1, 0.3, 1), stroke 300ms ease' }}
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-1">
        <span
          className="editorial-title tabular-nums font-medium leading-none"
          style={{ fontSize: Math.round(size * 0.28), color: textPrimary }}
        >
          {score === null ? '—' : score}
        </span>
        <span
          className="font-mono-data mt-1 text-[11px]"
          style={{ color: textMuted }}
        >
          {score === null ? 'N/A' : `/ ${maxScore}`}
        </span>
        <span
          className="mt-1.5 text-[10.5px] font-medium"
          style={{ color: textMuted }}
        >
          {label}
        </span>
      </div>
    </div>
  )
}
