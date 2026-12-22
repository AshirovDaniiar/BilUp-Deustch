import { buildCurriculum } from '../curriculum'
import { currentUnitIdentitiesOf } from '../registry/selectors'
import { A2_UNITS } from './units'

/**
 * A2 curriculum v2: exactly 43 units, each with the 8 standard sections (built by the same `buildCurriculum` as A1).
 * The units, their order, ids, numbers and titles come from the canonical registry (src/data/registry); the titles below are derived from it.
 * All 43 are empty containers and the ten authored units 11–20 are kept as hidden legacy content. Lives in the lazy A2 chunk because it needs the legacy units.
 */
export const A2_CURRICULUM_TITLES: readonly string[] = currentUnitIdentitiesOf('A2').map(r => r.titleDe)

/**
 * The approved grammar topic of each new A2 unit (same order as the titles). `concept` is the id of an EXISTING legacy A2 grammar lesson that is a confirmed
 * (exact or clearly equivalent) match; it is attached to the unit by reference, once. No `concept` = no suitable lesson, only a partial match awaiting a decision, or only a
 * B1 / other-level lesson (never imported) = the Grammar section stays empty. See docs/BILUP_A2_GRAMMAR_MAPPING_REPORT.md.
 */
export const A2_GRAMMAR_TOPICS: readonly { /** id of the current unit this topic belongs to */ unit: number; topic: string; concept?: string }[] = [
  { unit: 201, topic: 'Perfekt: Vertiefung', concept: 'a2-perfekt-erfahrungen' },
  { unit: 202, topic: 'Partizip II: regelmäßige und unregelmäßige Verben' },
  { unit: 203, topic: 'Präteritum: Modalverben und häufige Verben' },
  { unit: 204, topic: 'Reflexive Verben', concept: 'a2-reflexive-verben' },
  { unit: 205, topic: 'Reflexivpronomen' },
  { unit: 206, topic: 'Verben mit Dativ' },
  { unit: 207, topic: 'Verben mit Akkusativ und Dativ' },
  { unit: 208, topic: 'Verben mit Präpositionen', concept: 'a2-verben-mit-praepositionen' },
  { unit: 209, topic: 'Futur I' },
  { unit: 210, topic: 'Satzstellung im Hauptsatz: Vertiefung' },
  { unit: 211, topic: 'Nebensätze mit weil' },
  { unit: 212, topic: 'Nebensätze mit dass' },
  { unit: 213, topic: 'Nebensätze mit wenn', concept: 'a2-wenn-saetze' },
  { unit: 214, topic: 'Temporalsätze mit als und wenn', concept: 'a2-wenn-als' },
  { unit: 215, topic: 'Indirekte Fragen', concept: 'a2-indirekte-fragen' },
  { unit: 216, topic: 'Infinitiv mit zu' },
  { unit: 217, topic: 'Satzverbindungen mit deshalb und deswegen', concept: 'a2-deshalb-darum' },
  { unit: 218, topic: 'Adjektivdeklination mit bestimmtem Artikel', concept: 'a2-adjektivendungen-definit' },
  { unit: 219, topic: 'Adjektivdeklination mit unbestimmtem Artikel', concept: 'a2-adjektivendungen-indefinit' },
  { unit: 220, topic: 'Adjektivdeklination ohne Artikel' },
  { unit: 221, topic: 'Genitiv: Grundlagen' },
  { unit: 222, topic: 'N-Deklination' },
  { unit: 223, topic: 'Personalpronomen im Akkusativ und Dativ: Vertiefung', concept: 'a2-personalpronomen-dativverben' },
  { unit: 224, topic: 'Indefinitpronomen' },
  { unit: 225, topic: 'Relativpronomen im Nominativ' },
  { unit: 226, topic: 'Relativpronomen im Akkusativ' },
  { unit: 227, topic: 'Komparativ', concept: 'a2-komparativ-superlativ' },
  { unit: 228, topic: 'Superlativ' },
  { unit: 229, topic: 'Vergleichssätze mit als und wie' },
  { unit: 230, topic: 'Adjektive als Nomen' },
  { unit: 231, topic: 'Adverbien der Zeit, des Ortes und der Art und Weise' },
  { unit: 232, topic: 'Wechselpräpositionen: Wo und Wohin?', concept: 'a2-positionsverben' },
  { unit: 233, topic: 'Pronominaladverbien: darauf, darüber, damit' },
  { unit: 234, topic: 'Präpositionen mit Genitiv: erste Einführung' },
  { unit: 235, topic: 'Konnektor: trotzdem' },
  { unit: 236, topic: 'Konnektor: deshalb und deswegen' },
  { unit: 237, topic: 'Konnektor: außerdem' },
  { unit: 238, topic: 'Konnektoren: entweder … oder' },
  { unit: 239, topic: 'Konnektoren: sowohl … als auch' },
  { unit: 240, topic: 'Konnektoren: nicht nur … sondern auch' },
  { unit: 241, topic: 'Konjunktiv II: höfliche Bitten' },
  { unit: 242, topic: 'Konjunktiv II: Wünsche' },
  { unit: 243, topic: 'Imperativ: Vertiefung', concept: 'a2-imperativ' },
]

// every topic names its unit by id, so the mapping does not depend on the order of the units
const grammarById = Object.fromEntries(A2_GRAMMAR_TOPICS.flatMap(t => (t.concept ? [[t.unit, [t.concept]] as const] : [])))

const built = buildCurriculum('A2', A2_UNITS, grammarById)
/** The 43 units a learner sees in A2. */
export const A2_VISIBLE_UNITS = built.units
/** The ten pre-v2 A2 units: hidden, untouched, addressable by id. */
export const A2_LEGACY_UNITS = built.legacyUnits
