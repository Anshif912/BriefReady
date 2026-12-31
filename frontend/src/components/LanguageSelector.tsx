import { useEffect, useRef, useState } from 'react'
import { Globe } from 'lucide-react'
import { useI18n } from '../i18n/useI18n'
import {
  INPUT_LANGUAGE_OPTIONS,
  OUTPUT_LANGUAGE_OPTIONS,
  UI_LANGUAGE_OPTIONS,
  type InputLanguageHint,
  type OutputLanguage,
  type UILanguage,
} from '../i18n/types'

/**
 * Compact header language controls covering three independent settings:
 * 1. Interface language (EN / HI / TA static dictionary — never triggers AI)
 * 2. Input language hint (passed to extraction without altering original text)
 * 3. Brief output language (used on Brief page when user explicitly translates)
 */
export function LanguageSelector({
  compact = false,
  tone = 'light',
}: {
  compact?: boolean
  tone?: 'light' | 'dark'
}) {
  const {
    uiLang,
    setUiLang,
    inputLangHint,
    setInputLangHint,
    outputLang,
    setOutputLang,
    t,
  } = useI18n()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const isDark = tone === 'dark'

  useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [open])

  const currentShort = uiLang.toUpperCase()

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`${t.app.languageButton}: ${currentShort}`}
        className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border text-[13px] font-medium transition-colors duration-150 ${
          isDark
            ? 'border-forest-line bg-forest-elevated text-forest-ink hover:border-brass-bright/65 hover:bg-forest-line'
            : 'border-border-strong bg-white text-ink shadow-[var(--shadow-sheet)] hover:bg-sage-soft'
        } ${compact ? 'px-2.5' : 'px-3.5'}`}
      >
        <Globe
          className={`h-3.5 w-3.5 ${isDark ? 'text-forest-muted' : 'text-ink-secondary'}`}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span className={compact ? 'text-[12px]' : ''}>{currentShort}</span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={t.app.languageButton}
          className="popover-enter absolute right-0 z-50 mt-2 w-[272px] rounded-[12px] border border-border-strong bg-surface p-4 text-left"
          style={{ boxShadow: 'var(--shadow-popover)' }}
        >
          <div className="space-y-3.5">
            <div>
              <label
                htmlFor="lang-ui-select"
                className="mb-1 block text-[12px] font-semibold text-ink"
              >
                {t.app.uiLangLabel}
              </label>
              <select
                id="lang-ui-select"
                value={uiLang}
                onChange={(e) => setUiLang(e.target.value as UILanguage)}
                className="h-9 w-full rounded-[8px] border border-border-strong bg-cream px-2.5 text-[13px] text-ink focus:border-olive"
              >
                {UI_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.native} ({opt.label})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="lang-input-select"
                className="mb-1 block text-[12px] font-semibold text-ink"
              >
                {t.app.inputLangLabel}
              </label>
              <select
                id="lang-input-select"
                value={inputLangHint}
                onChange={(e) => setInputLangHint(e.target.value as InputLanguageHint)}
                className="h-9 w-full rounded-[8px] border border-border-strong bg-cream px-2.5 text-[13px] text-ink focus:border-olive"
              >
                {INPUT_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="lang-output-select"
                className="mb-1 block text-[12px] font-semibold text-ink"
              >
                {t.app.outputLangLabel}
              </label>
              <select
                id="lang-output-select"
                value={outputLang}
                onChange={(e) => setOutputLang(e.target.value as OutputLanguage)}
                className="h-9 w-full rounded-[8px] border border-border-strong bg-cream px-2.5 text-[13px] text-ink focus:border-olive"
              >
                {OUTPUT_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <p className="border-t border-border pt-2.5 text-[11px] leading-[1.45] text-ink-muted">
              {t.app.langNote}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  )
}
