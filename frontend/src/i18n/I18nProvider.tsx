import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { I18nContext } from './context'
import { en } from './en'
import { hi } from './hi'
import { ta } from './ta'
import type {
  InputLanguageHint,
  OutputLanguage,
  TranslationDictionary,
  UILanguage,
} from './types'

const UI_LANG_STORAGE_KEY = 'briefready_ui_lang'

const DICTIONARIES: Record<UILanguage, TranslationDictionary> = { en, hi, ta }

function withEnglishFallback(
  dict: TranslationDictionary,
  lang: UILanguage,
): TranslationDictionary {
  if (lang === 'en') return dict
  const merged = {} as Record<string, Record<string, string>>
  for (const section of Object.keys(en) as Array<keyof TranslationDictionary>) {
    const enSection = en[section] as Record<string, string>
    const targetSection = (dict[section] ?? {}) as Record<string, string>
    const out: Record<string, string> = {}
    for (const key of Object.keys(enSection)) {
      const value = targetSection[key]
      if (typeof value === 'string' && value.trim().length > 0) {
        out[key] = value
      } else {
        if (import.meta.env.DEV) {
          console.warn(`[i18n] Missing ${lang} key: ${section}.${key}; falling back to en`)
        }
        out[key] = enSection[key] ?? ''
      }
    }
    merged[section] = out
  }
  return merged as unknown as TranslationDictionary
}

function loadInitialUiLang(): UILanguage {
  if (typeof window === 'undefined') return 'en'
  try {
    const raw = window.localStorage.getItem(UI_LANG_STORAGE_KEY)
    if (raw === 'en' || raw === 'hi' || raw === 'ta') return raw
  } catch {
    // Ignore storage access errors in sandboxed/private contexts
  }
  return 'en'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [uiLang, setUiLangState] = useState<UILanguage>(loadInitialUiLang)
  const [inputLangHint, setInputLangHint] = useState<InputLanguageHint>('auto')
  const [outputLang, setOutputLang] = useState<OutputLanguage>('en')

  const setUiLang = (lang: UILanguage) => {
    setUiLangState(lang)
    try {
      window.localStorage.setItem(UI_LANG_STORAGE_KEY, lang)
    } catch {
      // Non-fatal
    }
  }

  useEffect(() => {
    document.documentElement.lang = uiLang
  }, [uiLang])

  const t = useMemo(() => withEnglishFallback(DICTIONARIES[uiLang], uiLang), [uiLang])

  const value = useMemo(
    () => ({
      uiLang,
      setUiLang,
      inputLangHint,
      setInputLangHint,
      outputLang,
      setOutputLang,
      t,
    }),
    [uiLang, inputLangHint, outputLang, t],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}
