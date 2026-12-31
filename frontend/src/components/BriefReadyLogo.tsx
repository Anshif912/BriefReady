interface BriefReadyLogoProps {
  size?: 'sm' | 'md'
  showTagline?: boolean
  tone?: 'light' | 'dark'
}

/**
 * Original minimal geometric mark for BriefReady.
 * Combines a folded project document sheet, structured requirement lines,
 * and a verified bracket check — strictly flat ink, no gradients or sparkles.
 */
export function BriefReadyLogo({
  size = 'md',
  showTagline = false,
  tone = 'light',
}: BriefReadyLogoProps) {
  const iconSize = size === 'sm' ? 24 : 28
  const isDark = tone === 'dark'
  const sheetFill = isDark ? '#26321d' : '#FFFFFF'
  const strokeInk = isDark ? '#f4f6ee' : '#3D4B2D'
  const checkInk = isDark ? '#e3c278' : '#3D4B2D'
  const accentFill = isDark ? '#e3c278' : '#DCE5D3'

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Document outline with folded top-right corner */}
        <path
          d="M6.5 3.5H17L22.5 9V22.5C22.5 23.6046 21.6046 24.5 20.5 24.5H6.5C5.39543 24.5 4.5 23.6046 4.5 22.5V5.5C4.5 4.39543 5.39543 3.5 6.5 3.5Z"
          fill={sheetFill}
          stroke={strokeInk}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M17 3.5V9H22.5"
          stroke={strokeInk}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Verified evidence bar lines */}
        <line
          x1="8.5"
          y1="12.5"
          x2="18.5"
          y2="12.5"
          stroke={strokeInk}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <line
          x1="8.5"
          y1="16.5"
          x2="13.5"
          y2="16.5"
          stroke={strokeInk}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Subtle evidence-verified checkmark bracket */}
        <path
          d="M8.5 20.5L10.3 22L14 18.7"
          stroke={checkInk}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="15.5" y="19.5" width="3.2" height="1.8" rx="0.6" fill={accentFill} />
      </svg>
      <span className="flex flex-col leading-none">
        <span
          className={`editorial-title font-medium tracking-[-0.015em] ${
            isDark ? 'text-forest-ink' : 'text-ink'
          } ${size === 'sm' ? 'text-[17px]' : 'text-[20px]'}`}
        >
          BriefReady
        </span>
        {showTagline ? (
          <span
            className={`mt-0.5 text-[11px] font-normal ${
              isDark ? 'text-forest-muted' : 'text-ink-muted'
            }`}
          >
            by Supreme Quads
          </span>
        ) : null}
      </span>
    </span>
  )
}
