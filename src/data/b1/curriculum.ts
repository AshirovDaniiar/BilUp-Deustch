import { buildCurriculum } from '../curriculum'
import { currentUnitIdentitiesOf } from '../registry/selectors'
import { B1_V2_LESSON_BY_UNIT_ID } from './grammar-v2'
import { UNIT_21 } from './unit21/unit'
import { UNIT_22 } from './unit22/unit'
import { UNIT_23 } from './unit23/unit'
import { UNIT_24 } from './unit24/unit'
import { UNIT_25 } from './unit25/unit'
import { UNIT_26 } from './unit26/unit'
import { UNIT_27 } from './unit27/unit'
import { UNIT_28 } from './unit28/unit'
import { UNIT_29 } from './unit29/unit'
import { UNIT_30 } from './unit30/unit'
import { UNIT_31 } from './unit31/unit'
import { UNIT_32 } from './unit32/unit'

/**
 * B1 curriculum v2: exactly 36 units, each with the 8 standard sections (built by the same `buildCurriculum` as A1 and A2).
 * The units, their order, ids, numbers and titles come from the canonical registry (src/data/registry); the titles below are derived from it.
 * STRUCTURE ONLY: all 36 are empty containers (ids 301–336) and the twelve authored units 21–32 are kept
 * as hidden legacy content (untouched, addressable by id). Nothing is mapped or migrated here. Lives in the lazy B1 chunk because it needs the legacy units.
 */
/** The approved grammar topic of each current B1 unit, by unit id (planning metadata only, never a lesson). */
export const B1_GRAMMAR_TOPICS: Readonly<Record<number, string>> = {
  301: 'Präteritum: regelmäßige und unregelmäßige Verben',
  302: 'Plusquamperfekt',
  303: 'Zeitformen im Vergleich',
  304: 'Futur I: Vermutungen und Prognosen',
  305: 'Verben mit Präpositionen: Vertiefung',
  306: 'Funktionsverbgefüge: Grundlagen',
  307: 'Temporalsätze mit bevor und nachdem',
  308: 'Nebensätze mit obwohl',
  309: 'Nebensätze mit während',
  310: 'Nebensätze mit seitdem und bis',
  311: 'Infinitivkonstruktionen mit zu',
  312: 'Um … zu und damit',
  313: 'Zweiteilige Konnektoren',
  314: 'Erweiterte Satzverbindungen',
  315: 'Relativsätze im Dativ',
  316: 'Relativsätze mit Präpositionen',
  317: 'Relativsätze mit was und wo',
  318: 'Passiv Präsens',
  319: 'Passiv Präteritum',
  320: 'Zustandspassiv',
  321: 'Konjunktiv II: Wünsche und irreale Situationen',
  322: 'Konjunktiv II: Ratschläge und Bedingungen',
  323: 'Indirekte Rede: Grundlagen',
  324: 'Konjunktiv I: Einführung',
  325: 'Genitiv und Genitivpräpositionen',
  326: 'Adjektivdeklination: Vertiefung',
  327: 'N-Deklination: Vertiefung',
  328: 'Partizip I und II als Adjektive',
  329: 'Wortstellung im Mittelfeld',
  330: 'Nominalisierung: Grundlagen',
  331: 'Verbalstil und Nominalstil: Einführung',
  332: 'Konzessive Konnektoren',
  333: 'Konsekutive Konnektoren',
  334: 'Finale Konnektoren',
  335: 'Präpositionen mit Genitiv',
  336: 'Präpositionaladverbien: Vertiefung',
}

export const B1_CURRICULUM: readonly { title: string; grammarTopic: string }[] = currentUnitIdentitiesOf('B1').map(r => ({
  title: r.titleDe,
  grammarTopic: B1_GRAMMAR_TOPICS[r.id],
}))

/** The twelve pre-v2 B1 units (ids 21–32), exactly as before. */
export const B1_LEGACY_SOURCE = [UNIT_21, UNIT_22, UNIT_23, UNIT_24, UNIT_25, UNIT_26, UNIT_27, UNIT_28, UNIT_29, UNIT_30, UNIT_31, UNIT_32]

export const B1_CURRICULUM_TITLES: readonly string[] = B1_CURRICULUM.map(u => u.title)

// every new unit references its own grammar lesson (authored for curriculum v2, one per unit, by unit id); the other seven sections stay empty
const grammarById = Object.fromEntries(Object.entries(B1_V2_LESSON_BY_UNIT_ID).map(([id, lesson]) => [id, [lesson]]))
const built = buildCurriculum('B1', B1_LEGACY_SOURCE, grammarById, {}, B1_GRAMMAR_TOPICS)
/** The 36 units a learner sees in B1. */
export const B1_VISIBLE_UNITS = built.units
/** The twelve pre-v2 B1 units: hidden, untouched, addressable by id. */
export const B1_LEGACY_UNITS = built.legacyUnits
