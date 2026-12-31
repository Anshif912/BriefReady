interface BriefReadyLogoProps {
  size?: 'sm' | 'md'
  showTagline?: boolean
  tone?: 'light' | 'dark'
}

/**
 * Modern flat geometric BriefReady mark: crisp Obsidian tile with an
 * architectural folded corner and Signal Spruce verification stroke.
 */
export function BriefReadyLogo({
  size = 'md',
  showTagline = false,
  tone = 'light',
}: BriefReadyLogoProps) {
  const iconSize = size === 'sm' ? 24 : 28
  const isDark = tone === 'dark'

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
        <rect
          x="2"
          y="2"
          width="24"
          height="24"
          rx="7"
          fill={isDark ? '#FFFFFF' : '#111315'}
        />
        <path
          d="M8.5 8.5H16.5L19.5 11.5V19.5H8.5V8.5Z"
          stroke={isDark ? '#111315' : '#FFFFFF'}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M11 14.4L13.1 16.5L17 12.2"
          stroke={isDark ? '#0F5C4D' : '#68D3B8'}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="flex flex-col leading-none">
        <span
          className={`font-semibold tracking-[-0.03em] ${
            isDark ? 'text-white' : 'text-ink'
          } ${size === 'sm' ? 'text-[15.5px]' : 'text-[17px]'}`}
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
