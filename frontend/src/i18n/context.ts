import { createContext } from 'react'
import type {
  InputLanguageHint,
  OutputLanguage,
  TranslationDictionary,
  UILanguage,
} from './types'

export interface I18nContextValue {
  uiLang: UILanguage
  setUiLang: (lang: UILanguage) => void
  inputLangHint: InputLanguageHint
  setInputLangHint: (lang: InputLanguageHint) => void
  outputLang: OutputLanguage
  setOutputLang: (lang: OutputLanguage) => void
  t: TranslationDictionary
}

export const I18nContext = createContext<I18nContextValue | null>(null)
