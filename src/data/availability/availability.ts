import {
  grammarIndex,
  isLevelContentLoaded,
  levelOfUnit,
  listeningForUnit,
  merksaetzeForUnit,
  readingForUnit,
  speakingForUnit,
  topicTestOfUnit,
  unitById,
  vocabularyForUnit,
  writingForUnit,
} from '../catalog'
import { UNIT_IDENTITIES } from '../registry/selectors'
import { SECTIONS, type SectionId } from '../units'
import { CURRENT_CONCEPT_IDS } from './current-concepts'
import { deriveProgress, deriveSection } from './derive'
import { UNIT_MANIFEST } from './manifest'
import type { SectionProgress, SectionState, SectionStatus, UnitManifestEntry } from './types'

/**
 * Centralized content availability (S4.2, step 2). NOT wired into any screen or `stats.ts` yet.
 *
 * What is REQUIRED comes from the manifest alone (so it never depends on which level is loaded); what EXISTS comes from the catalog's per-unit
 * selectors. Shared lessons are available to every unit that lists them in `grammarIds`; this module never decides which unit a finished
 * lesson completes (that stays `unitForConcept` / `?unit=`), reads no storage and writes nothing.
 */

/** The manifest entry of a unit; undefined for an id that is not registered. */
export const unitManifest = (unit: number): UnitManifestEntry | undefined => UNIT_MANIFEST[unit]

/** Required sections of a unit, in `SECTIONS` order: the completion denominator. Independent of loaded content. */
export const requiredSectionsOf = (unit: number): readonly SectionId[] => UNIT_MANIFEST[unit]?.required ?? []

/** False while the unit's level content is not loaded (a lazy level before `loadLevelContent`); also false for an unregistered id. */
export const isUnitKnown = (unit: number): boolean => {
  const level = levelOfUnit(unit)
  return level !== undefined && isLevelContentLoaded(level)
}

// Items the unit owns (by the item's own `unit`) or explicitly references. Grammar counts the lessons its `grammarIds` name that exist,
// whoever owns them; speaking and test are the registry's references, found through the catalog.
const COUNT: Record<SectionId, (unit: number) => number> = {
  vocabulary: u => vocabularyForUnit(u).length,
  grammar: u => unitById(u)?.grammarIds.filter(id => grammarIndex.has(id)).length ?? 0,
  merksaetze: u => merksaetzeForUnit(u).length,
  listening: u => listeningForUnit(u).length,
  reading: u => readingForUnit(u).length,
  speaking: u => (speakingForUnit(u) !== undefined ? 1 : 0),
  writing: u => writingForUnit(u).length,
  review: u => vocabularyForUnit(u).length, // the review drills the unit's words
  test: u => (topicTestOfUnit(u) !== undefined ? 1 : 0),
}

/** Items found for a section, or undefined when the unit's level is not loaded. An unregistered id has no content: 0. */
export const sectionCount = (unit: number, section: SectionId): number | undefined => {
  const level = levelOfUnit(unit)
  if (level === undefined) return 0
  return isLevelContentLoaded(level) ? COUNT[section](unit) : undefined
}

export const sectionState = (unit: number, section: SectionId): SectionState =>
  deriveSection(UNIT_MANIFEST[unit], section, sectionCount(unit, section))

export const sectionStatus = (unit: number, section: SectionId): SectionStatus => sectionState(unit, section).status

/** True when the section may be opened: ready, partial or optional. Empty and unknown sections are never offered as an action. */
export const isSectionAvailable = (unit: number, section: SectionId): boolean => {
  const status = sectionStatus(unit, section)
  return status === 'ready' || status === 'partial' || status === 'optional'
}

/** Sections a learner may open: ready, partial or optional, in `SECTIONS` order. Unknown and empty sections are not offered. */
export const availableSections = (unit: number): SectionId[] => SECTIONS.filter(section => isSectionAvailable(unit, section))

/**
 * True when the unit offers authored content in at least one section other than the (always separate) test. False while its level is not
 * loaded: use `isUnitKnown` to tell "no content" from "not loaded".
 */
export const unitHasContent = (unit: number): boolean => availableSections(unit).some(section => section !== 'test')

/** Section-level progress from stored completion keys; see `deriveProgress` for how partial and unknown sections are treated. */
export const unitSectionProgress = (unit: number, completed: ReadonlySet<string> | readonly string[]): SectionProgress =>
  deriveProgress(unit, UNIT_MANIFEST[unit], completed, section => sectionState(unit, section))

// ───────────── current curriculum (S4.2 step 6): what badges and recommendations may count ─────────────

/**
 * Ids of the CURRENT units (registry track `current`), in registry order. Identity only: it needs no loaded content, so a learner's
 * progress in a level that has not been loaded yet is still judged. Legacy units are never in this list.
 */
export const currentUnitIds = (): readonly number[] => UNIT_IDENTITIES.filter(u => u.track === 'current').map(u => u.id)

const CURRENT_CONCEPTS: ReadonlySet<string> = new Set(CURRENT_CONCEPT_IDS)

/**
 * Grammar lessons that at least one CURRENT unit references (whoever owns the lesson, so a lesson shared with other units, or owned by a legacy
 * unit but referenced by a current one, is included). A fixed, generated list (current-concepts.ts), NOT derived from the loaded units: the answer is
 * the same whether or not A2 or B1 has been loaded, in any navigation order. `availability:check` proves it equals the units' `grammarIds`.
 * Reads nothing stored and changes no ownership.
 */
export const currentConceptIds = (): ReadonlySet<string> => CURRENT_CONCEPTS

/** True when a current unit references the lesson. A lesson only legacy units use (or an id that resolves to nothing) is not current. */
export const isConceptCurrent = (conceptId: string): boolean => CURRENT_CONCEPTS.has(conceptId)
