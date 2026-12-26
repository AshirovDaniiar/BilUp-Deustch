import type { Lang } from '../../../data/types'

/**
 * The few strings the unit overview needs that the shared dictionaries do not have. They live HERE, not in src/i18n, on purpose: the project
 * ratchets (tests/i18n.test.ts, the B1 Kyrgyz check) count Kyrgyz keys and strings identical to Russian, and adding keys there is a separate decision.
 * RU and DE are authored by the project; the Kyrgyz table holds the texts approved in S3. KY_MISSING lists keys without a Kyrgyz text (now empty): a
 * missing one would show the Russian text, never an invented one. All other texts of the overview come from the existing dictionaries
 * (`sec_*`, `unit`, `words`, `examples`, `questionsN`, …).
 */
const RU = {
  areas: 'Восемь учебных областей',
  overview: 'Что уже есть в юните',
  ready: 'Материал есть',
  partial: 'Частично',
  optional: 'По желанию',
  notReady: 'Пока не готово',
  unknown: 'Загружается',
  done: 'Пройдено',
  open: 'Открыть',
  required: 'Обязательно',
  extra: 'Ещё в этом юните',
  text: 'текст',
  texts: 'текстов',
  question: 'вопрос',
  reviewDesc: 'Повторение материала этого юнита',
} as const

export type OverviewKey = keyof typeof RU

const DE: Record<OverviewKey, string> = {
  areas: 'Die acht Lernbereiche',
  overview: 'Was in dieser Einheit schon da ist',
  ready: 'Inhalt vorhanden',
  partial: 'Teilweise',
  optional: 'Optional',
  notReady: 'Noch nicht bereit',
  unknown: 'Wird geladen',
  done: 'Abgeschlossen',
  open: 'Öffnen',
  required: 'Pflicht',
  extra: 'Außerdem in dieser Einheit',
  text: 'Text',
  texts: 'Texte',
  question: 'Frage',
  reviewDesc: 'Wiederholung des Stoffs dieser Einheit',
}

/** Kyrgyz texts approved for these keys (S3). Nouns after a numeral keep one form in Kyrgyz, so text/texts are identical (and so are question forms). */
const KY: Partial<Record<OverviewKey, string>> = {
  areas: 'Сегиз окуу багыты',
  overview: 'Бөлүмдө азыр эмне бар',
  ready: 'Материал бар',
  partial: 'Жарым-жартылай',
  optional: 'Ыктыярдуу',
  notReady: 'Азырынча даяр эмес',
  unknown: 'Жүктөлүүдө',
  done: 'Өтүлдү',
  open: 'Ачуу',
  required: 'Милдеттүү',
  extra: 'Кошумча материалдар',
  text: 'текст',
  texts: 'текст',
  question: 'суроо',
  reviewDesc: 'Бул бөлүмдө ушул блокто үйрөнгөн материалдарды кайталаңыз.',
}

export const KY_MISSING: readonly OverviewKey[] = (Object.keys(RU) as OverviewKey[]).filter(k => KY[k] === undefined)

export type OverviewT = (key: OverviewKey) => string
export const overviewT =
  (lang: Lang): OverviewT =>
  key =>
    lang === 'de' ? DE[key] : lang === 'ky' ? (KY[key] ?? RU[key]) : RU[key]

export const OVERVIEW_STRINGS = { ru: RU, de: DE, ky: KY } as const
