import { A1_MERKSATZE } from '../../data/a1-merksaetze'
import { A1_GRAMMAR_TOPICS } from '../../data/a1-curriculum'
import { A1_UNIT_IDENTITIES } from '../../data/registry/units-a1'
import { readingForUnit } from '../../data/reading'
import { vocabForUnit } from '../../data/vocabulary'
import { UNIT_102_EXERCISES } from '../merksaetze-prototype/unit102-exercises'

/**
 * DESIGN PREVIEW ONLY. The facts shown by the Unit 102 design preview, READ from the existing data (nothing is copied or invented here).
 * Nothing in this module writes anything, registers anything or changes any availability; the real availability system is not used, so the
 * readiness shown here is the preview's own honest summary of what exists today, not the application's manifest.
 */

export const UNIT_ID = 102

export type AreaKey = 'vocabulary' | 'grammar' | 'merksaetze' | 'reading' | 'listening' | 'writing' | 'test'
/**
 *  present  — content exists today (existing, not newly reviewed)
 *  draft    — an isolated, machine-proposed draft exists; not approved
 *  planned  — part of the target structure, but NOT ready for this unit (no content)
 */
export type AreaState = 'present' | 'draft' | 'planned'

export interface Area {
  key: AreaKey
  /** number 1–7 in the unified structure */
  no: number
  name: string
  state: AreaState
  /** verified facts, read from the data */
  facts: string[]
  note?: string
}

const identity = A1_UNIT_IDENTITIES.find(u => u.id === UNIT_ID)
const merk = A1_MERKSATZE.find(u => u.unit === UNIT_ID)
const reading = readingForUnit(UNIT_ID)
const words = vocabForUnit(UNIT_ID)
const grammar = A1_GRAMMAR_TOPICS.find(g => g.unit === UNIT_ID)

if (!identity || !merk) throw new Error('unit102-facts: Unit 102 identity and Merksätze are required')

export const UNIT = {
  level: 'A1',
  id: UNIT_ID,
  /** number within the level, from the registry */
  number: identity.number,
  title: identity.titleDe,
  /** the topic of the unit's Merksätze in the source data (no description text was invented) */
  topic: merk.topic ?? '',
} as const

const text = reading[0]

export const AREAS: readonly Area[] = [
  { key: 'vocabulary', no: 1, name: 'Wortschatz', state: 'present', facts: [`${words.length} Wörter`], note: 'Vorhandener Inhalt' },
  {
    key: 'grammar',
    no: 2,
    name: 'Grammatik',
    state: 'planned',
    facts: ['Noch kein Lehrinhalt'],
    note: grammar ? `Geplantes Thema: ${grammar.topic}` : undefined,
  },
  {
    key: 'merksaetze',
    no: 3,
    name: 'Merksätze',
    state: 'draft',
    facts: [`${merk.sentences.length} Merksätze`, `${UNIT_102_EXERCISES.length} Aufgaben im Entwurf`],
    note: 'machine-proposed — not approved',
  },
  {
    key: 'reading',
    no: 4,
    name: 'Lesen',
    state: 'present',
    facts: [
      `${reading.length} Text${reading.length === 1 ? '' : 'e'}`,
      ...(text ? [...(text.wordCount ? [`${text.wordCount} Wörter`] : []), `${text.questions.length} Frage${text.questions.length === 1 ? '' : 'n'}`] : []),
    ],
    note: 'Vorhandener Inhalt',
  },
  { key: 'listening', no: 5, name: 'Hören', state: 'planned', facts: [], note: 'Geplant für diese Einheit' },
  { key: 'writing', no: 6, name: 'Schreiben', state: 'planned', facts: [], note: 'Geplant für diese Einheit' },
  { key: 'test', no: 7, name: 'Abschlusstest', state: 'planned', facts: [], note: 'Geplant · Bestehensgrenze 70 %' },
]

/** the one area that is deliberately not part of the seven (never counted, never shown as missing) */
export const OUTSIDE = { name: 'Sprechen', note: 'Gehört nicht zu den sieben Lernbereichen dieser Einheit.' } as const

export const READINESS = {
  present: AREAS.filter(a => a.state === 'present').length,
  draft: AREAS.filter(a => a.state === 'draft').length,
  planned: AREAS.filter(a => a.state === 'planned').length,
  total: AREAS.length,
}
