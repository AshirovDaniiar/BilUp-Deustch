import type { LearningUnit } from './types'
import { buildCurriculum, unitNumber } from './curriculum'
import { currentUnitIdentitiesOf } from './registry/selectors'
import { UNITS } from './units'

/**
 * A1 curriculum v2: exactly 38 units, each with the 8 standard sections (`SECTIONS` in ./units).
 * The units, their order, ids, numbers and titles come from the canonical registry (src/data/registry); the titles below are derived from it.
 * A current unit that already exists as a legacy unit (unit 1) REUSES that unit (same id, content, progress keys); every other one is an empty
 * container. The legacy `UNITS` module is untouched.
 */
export const A1_CURRICULUM_TITLES: readonly string[] = currentUnitIdentitiesOf('A1').map(r => r.titleDe)

/**
 * The approved grammar topic of each new A1 unit (same order as the titles). `concept` is the id of an EXISTING legacy A1 grammar lesson that
 * is a confirmed (exact or clearly equivalent) match; it is attached to the unit by reference. No `concept` = no existing lesson (or only a partial
 * match awaiting manual review) = the Grammar section stays empty. See docs/BILUP_A1_GRAMMAR_MAPPING_REPORT.md.
 */
export const A1_GRAMMAR_TOPICS: readonly { /** id of the current unit this topic belongs to */ unit: number; topic: string; concept?: string; /** the existing lesson covers the topic only in part: what it does cover */ partial?: string }[] = [
  { unit: 1, topic: 'Alphabet und Aussprache' },
  { unit: 102, topic: 'Personalpronomen im Nominativ' },
  { unit: 103, topic: 'Konjugation im Präsens', concept: 'regular-verbs' },
  { unit: 104, topic: 'Sein und haben', concept: 'sein-haben' },
  { unit: 105, topic: 'Aussagesätze' },
  { unit: 106, topic: 'Satzstellung: Verbposition 2', concept: 'verb-position' },
  { unit: 107, topic: 'Ja-/Nein-Fragen' },
  { unit: 108, topic: 'W-Fragen' },
  { unit: 109, topic: 'Verben mit Vokalwechsel' },
  { unit: 110, topic: 'Genus der Nomen', concept: 'articles' },
  { unit: 111, topic: 'Bestimmte Artikel' },
  { unit: 112, topic: 'Unbestimmte Artikel' },
  { unit: 113, topic: 'Nullartikel' },
  { unit: 114, topic: 'Plural der Nomen', concept: 'plural' },
  { unit: 115, topic: 'Komposita' },
  { unit: 116, topic: 'Possessivartikel', concept: 'possessive' },
  { unit: 117, topic: 'Interrogativartikel' },
  { unit: 118, topic: 'Demonstrativartikel' },
  { unit: 119, topic: 'Negation mit nicht' },
  { unit: 120, topic: 'Negation mit kein' },
  { unit: 121, topic: 'Nominativ', concept: 'nominativ' },
  { unit: 122, topic: 'Akkusativ', concept: 'akkusativ' },
  { unit: 123, topic: 'Personalpronomen im Akkusativ' },
  { unit: 124, topic: 'Dativ', concept: 'dativ' },
  { unit: 125, topic: 'Personalpronomen im Dativ' },
  { unit: 126, topic: 'Personalpronomen im Akkusativ und Dativ' },
  // PARTIAL (approved): the existing lesson teaches möchte, kann, muss — not wollen, not dürfen
  { unit: 127, topic: 'Modalverben: können, müssen, wollen, dürfen', concept: 'modal', partial: 'möchte, kann, muss' },
  { unit: 128, topic: 'Gebrauch der Modalverben' },
  { unit: 129, topic: 'Trennbare Verben', concept: 'separable' },
  { unit: 130, topic: 'Imperativ' },
  { unit: 131, topic: 'Hauptsätze verbinden: und, aber, oder, denn' },
  { unit: 132, topic: 'Temporale Präpositionen', concept: 'time-order' },
  { unit: 133, topic: 'Präpositionen mit Akkusativ', concept: 'akk-prep' },
  { unit: 134, topic: 'Präpositionen mit Dativ', concept: 'dativ-prep' },
  { unit: 135, topic: 'Wechselpräpositionen: Wo?', concept: 'wechsel' },
  { unit: 136, topic: 'Präteritum: sein und haben' },
  { unit: 137, topic: 'Perfekt mit haben und sein', concept: 'perfekt' },
  { unit: 138, topic: 'Zusammengesetzte Verben' },
]

// every topic names its unit by id, so the mapping does not depend on the order of the units
const grammarById = Object.fromEntries(A1_GRAMMAR_TOPICS.flatMap(t => (t.concept ? [[t.unit, [t.concept]] as const] : [])))
const partialById = Object.fromEntries(A1_GRAMMAR_TOPICS.flatMap(t => (t.concept && t.partial ? [[t.unit, { [t.concept]: t.partial }] as const] : [])))
const built = buildCurriculum('A1', UNITS, grammarById, partialById)

/** The 38 units a learner sees in A1, in curriculum order. */
export const A1_UNITS: LearningUnit[] = built.units

/** Pre-v2 A1 units that match no new title: kept untouched (content, ids, progress keys) and addressable by id, but not listed. */
export const A1_LEGACY_UNITS: LearningUnit[] = built.legacyUnits

export { unitNumber }
