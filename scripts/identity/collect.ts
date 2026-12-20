/**
 * Every content id that stored progress can refer to, with the description the ledger records for it.
 * A new LEVEL needs nothing here beyond registering its lazy module below (a test fails until it is); a new KIND of content needs a line.
 */
import { A2_CONTENT } from '../../src/data/a2/a2-content'
import { B1_CONTENT } from '../../src/data/b1/b1-content'
import * as catalog from '../../src/data/catalog'
import { unitNumber } from '../../src/data/curriculum'
import { LEGACY_READING } from '../../src/data/reading'
import { REAL_LIFE } from '../../src/data/reallife'
import type { Item } from './ledger'

catalog.registerLevelContent('A2', A2_CONTENT)
catalog.registerLevelContent('B1', B1_CONTENT)

export const KINDS = [
  'units',
  'lessons',
  'reading',
  'listening',
  'writing',
  'speaking',
  'vocabulary',
  'exercises',
  'questions',
  'tests',
  'real-life',
] as const
export type Kind = (typeof KINDS)[number]

const item = (id: string | number, ...parts: unknown[]): Item => ({ id: String(id), meaning: parts.map(p => p ?? '').join('|') })

export function collect(): Record<Kind, Item[]> {
  const all = <T>(of: (level: (typeof catalog.CONTENT_LEVELS)[number]) => readonly T[]): T[] =>
    catalog.CONTENT_LEVELS.flatMap(level => [...of(level)])
  const reading = [...all(catalog.readingOf), ...LEGACY_READING]
  const listening = all(catalog.listeningOf)
  const assessments = catalog.CONTENT_LEVELS.flatMap(level => catalog.levelAssessmentOf(level)?.questions ?? [])
  const authored = [...all(catalog.finalTestsOf).flatMap(t => t.questions), ...all(catalog.placementOf), ...assessments]
  return {
    units: catalog.allUnits.map(u => item(u.id, u.level, unitNumber(u), u.title)),
    lessons: all(catalog.grammarOf).map(g => item(g.id, g.unit, g.category, g.title.de ?? g.title.ru)),
    reading: reading.map(r => item(r.id, r.unit, r.title)),
    listening: listening.map(l => item(l.id, l.unit, l.title)),
    writing: all(catalog.writingOf).map(w => item(w.id, w.unit, w.title)),
    speaking: all(catalog.speakingOf).map(s => item(s.id, s.title)),
    vocabulary: all(catalog.vocabularyOf).map(v => item(v.id, v.unit, v.article, v.de, v.pos)),
    exercises: all(catalog.exercisesOf).map(e => item(e.id, e.unit, e.type, e.prompt, e.answer)),
    // quiz question ids earn XP on their own (`q:<id>`); those of a text or dialogue are its id plus a position
    questions: [
      ...authored.map(q => item(q.id, q.prompt, q.answer)),
      ...reading.flatMap(r => r.questions.map((q, i) => item(`rq-${r.id}-${i}`, q.q, q.options[q.answer]))),
      ...listening.flatMap(l => l.questions.map((q, i) => item(`lq-${l.id}-${i}`, q.q, q.options[q.answer]))),
    ],
    tests: all(catalog.testsOf).map(t => item(t.id, t.level, t.kind, t.unit)),
    'real-life': REAL_LIFE.map(r => item(r.id, r.title)),
  }
}
