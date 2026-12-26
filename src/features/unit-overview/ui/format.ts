import type { AreaFact, AreaState } from '../types'
import type { Lang } from '../../../data/types'
import type { TFn } from '../../../i18n'
import type { OverviewKey, OverviewT } from './strings'
import { ruPlural, tr } from '../../../utils/text'

/**
 * Turns the view model's structured facts into text in the interface language, using EXISTING dictionary keys wherever one exists
 * (`words`, `examples`, `questionsN`, `grammarPartial`) exactly as the unit screen does, plus the few feature-local strings of strings.ts. Nothing is translated here:
 * a Kyrgyz text that does not exist falls back to Russian through the dictionary, never to an invented string.
 */
const RU = {
  words: ['слово', 'слова', 'слов'],
  examples: ['пример', 'примера', 'примеров'],
  questionsN: ['вопрос', 'вопроса', 'вопросов'],
  texts: ['текст', 'текста', 'текстов'],
} as const

const count = (n: number, key: keyof typeof RU, lang: Lang, word: string) => `${n} ${lang === 'ru' ? ruPlural(n, RU[key]) : word}`

export interface FactText {
  text: string
  /** language of the text when it differs from the interface language (source titles) */
  lang?: string
}

export function factText(f: AreaFact, lang: Lang, t: TFn, u: OverviewT): FactText {
  switch (f.kind) {
    case 'words':
      return { text: count(f.n, 'words', lang, t('words')) }
    case 'sentences':
      return { text: count(f.n, 'examples', lang, t('examples')) }
    case 'texts':
      return { text: count(f.n, 'texts', lang, f.n === 1 || lang === 'ky' ? u('text') : u('texts')) }
    case 'textWords':
      return { text: count(f.n, 'words', lang, t('words')) }
    case 'questions':
      return { text: count(f.n, 'questionsN', lang, f.n === 1 || lang === 'ky' ? u('question') : t('questionsN')) }
    case 'lesson': {
      const own = f.title[lang]
      const title = tr(f.title, lang)
      return { text: title + (f.partial ? ` · ${t('grammarPartial')}: ${f.partial}` : ''), lang: own ? lang : 'ru' }
    }
    case 'exercise':
      return { text: f.title, lang: 'de' }
    case 'task':
      return { text: f.title, lang: 'de' }
  }
}

export const STATE_KEY: Record<AreaState, OverviewKey> = {
  ready: 'ready',
  partial: 'partial',
  optional: 'optional',
  notReady: 'notReady',
  unknown: 'unknown',
}
export const STATE_GLYPH: Record<AreaState, string> = { ready: '✓', partial: '◐', optional: '◇', notReady: '○', unknown: '…' }
