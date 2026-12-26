import type { L10n } from '../../data/types'
import type { SectionId } from '../../data/units'

/**
 * Universal unit view model (S1). Plain data describing ONE unit for the new unit UI: no React, no storage, no router, no strings of any
 * interface language (labels are i18n KEYS; titles that exist in the source data are returned as L10n so the UI picks the language and
 * decides what to do when a translation is missing — nothing is translated or invented here).
 */

/** The eight core learning areas of the new structure, in display order (Review is the seventh); `speaking` is not part of it. */
export type CoreAreaKey = 'vocabulary' | 'grammar' | 'merksaetze' | 'reading' | 'listening' | 'writing' | 'review' | 'test'

/**
 * What the availability module says about the area (its `SectionStatus`, with `empty` named for what the learner sees):
 *   ready     required and present            partial   present but fewer items than the manifest expects (never counts as done)
 *   optional  present, not required           notReady  no content (UI text: "Noch nicht bereit")
 *   unknown   the unit's level content is not loaded yet — NOT the same as notReady
 */
export type AreaState = 'ready' | 'partial' | 'optional' | 'notReady' | 'unknown'

/** Structured, verified facts read from the unit's own content. Never prose; the UI formats them. */
export type AreaFact =
  | { kind: 'words'; n: number }
  | { kind: 'sentences'; n: number }
  | { kind: 'texts'; n: number }
  | { kind: 'textWords'; n: number }
  | { kind: 'questions'; n: number }
  | { kind: 'lesson'; id: string; title: L10n; /** the lesson covers the topic only in part: what it does cover */ partial?: string }
  | { kind: 'exercise'; title: string }
  | { kind: 'task'; title: string; minWords: number }

export interface AreaView {
  key: CoreAreaKey
  /** 1–7 in the unified structure */
  no: number
  /** the section id the application uses for this area (completion keys are `<unit>:<section>`) */
  section: SectionId
  /** existing i18n key of the area name (`sec_*`) */
  labelKey: string
  state: AreaState
  /** the manifest requires it for completion */
  required: boolean
  /** items found by the availability module; undefined while the unit's level is not loaded */
  count: number | undefined
  facts: AreaFact[]
  /** where the existing application opens this area; absent for a notReady area (nothing to open) */
  target?: string
  /** stored completion key present (never for a partial area) — the same rule as the existing unit screen */
  done: boolean
}

/**
 * A section row outside the seven core areas: the existing review function (drills the unit's words; kept as is) or a section the manifest
 * requires / the unit offers that the new structure does not list as an area (today: Sprechen of Unit 1).
 */
export interface SectionRow {
  section: SectionId
  labelKey: string
  state: AreaState
  required: boolean
  count: number | undefined
  target?: string
  done: boolean
}

export interface UnitView {
  id: number
  key: string
  level: string
  track: 'current' | 'legacy'
  /** display number within the level (registry) */
  number: number
  titleDe: string
  /** the unit's own subtitle from the curriculum (often empty for current A1 units) */
  subtitle: L10n
  /** a description taken from existing source data (the unit's Merksätze topic) — undefined when the data has none */
  description?: string
  areas: AreaView[]
  /**
   * Sections outside the seven areas and review that the unit REQUIRES (they are in the progress denominator) or offers. Shown as extra rows, so
   * the visible rows and the real denominator never disagree. Empty for almost every unit (only Unit 1 today: Sprechen).
   */
  extras: SectionRow[]
  /** from the availability module (manifest + stored completion keys) */
  progress: { done: number; total: number; pct: number; known: boolean }
  /** how many of the seven areas are in each state */
  readiness: Record<AreaState, number> & { total: number }
}

/** The status vocabulary of the availability module, repeated structurally so this feature does not import that module. */
export type PortStatus = 'ready' | 'partial' | 'empty' | 'optional' | 'unknown'

/**
 * What the view model needs from the central availability module. Injected (not imported): the architecture guards allow only an approved
 * list of production files to import `data/availability`, so the real adapter is wired by an approved consumer (see the S1 report).
 */
export interface AvailabilityPort {
  status(unit: number, section: SectionId): PortStatus
  count(unit: number, section: SectionId): number | undefined
  progress(unit: number, completed: readonly string[]): { done: number; total: number; pct: number; known: boolean }
  required(unit: number): readonly SectionId[]
}
