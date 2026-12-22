import type { Lang } from '../types'

/**
 * Canonical curriculum registry: TYPES (Phase 2 P1, stage S0).
 *
 * A data-layer module that imports nothing but the shared `Lang` type: no course, catalog, curriculum, A2/B1 module, React, storage or
 * progress code. It holds no unit data yet (S1) and nothing in the application reads it (S0).
 *
 * `CefrLevel` is deliberately separate from the application-wide `LanguageLevel` (A1–C1): the registry can describe the whole CEFR scale
 * while the rest of the app is unchanged. `LevelStatus` and `ExplanationLocale` repeat the vocabulary of `course.ts` (the registry may
 * not import it); a test asserts they stay identical.
 */

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
export type CefrLevel = (typeof CEFR_LEVELS)[number]

/**
 * active: reachable (a current unit is also listed; a legacy unit stays addressable but hidden).
 * planned: id reserved, no content and no content references; not offered.
 * archived: not listed or offered; its id, progress and content are retained.
 */
export const UNIT_STATUSES = ['active', 'planned', 'archived'] as const
export type UnitStatus = (typeof UNIT_STATUSES)[number]

/** current: part of the listed curriculum. legacy: earlier content, hidden from the curriculum but never deleted. */
export const CURRICULUM_TRACKS = ['current', 'legacy'] as const
export type CurriculumTrack = (typeof CURRICULUM_TRACKS)[number]

/** eager: in the entry bundle. lazy: a separate chunk loaded on demand. none: the level has no content module. */
export const LEVEL_LOADING = ['eager', 'lazy', 'none'] as const
export type LevelLoading = (typeof LEVEL_LOADING)[number]

/** Same values as `LevelStatus` in course.ts. */
export type RegistryLevelStatus = 'planned' | 'beta' | 'released'
/** Same values as `ExplanationLocale` in course.ts. */
export type RegistryLocale = Exclude<Lang, 'de'>

/** Inclusive range of unit ids. */
export type UnitIdRange = readonly [number, number]

export interface LevelRecord {
  readonly id: CefrLevel
  /** position on the CEFR scale, 0 = A1 */
  readonly order: number
  readonly status: RegistryLevelStatus
  readonly releasedLocales: readonly RegistryLocale[]
  /** Only ranges that are already established; never invented for a level that has none. */
  readonly idRanges?: readonly UnitIdRange[]
  readonly loading: LevelLoading
}

/** Explicit, non-derivable links of a unit. Content items keep their own `unit` field; ownership is not duplicated here. */
export interface UnitContentRefs {
  /** referenced grammar lesson ids, in display order (same as `LearningUnit.grammarIds`) */
  readonly grammar: readonly string[]
  /** lesson id → what a partially matching lesson really covers */
  readonly grammarPartial?: Readonly<Record<string, string>>
  /** approved grammar topic (planning metadata, not a lesson) */
  readonly grammarTopic?: string
  readonly speakingScenarioId?: string
  readonly topicTestId?: string
}

/** What a unit IS: no content references, so it can ship in the entry bundle for every level. */
export interface UnitIdentity {
  /** permanent; the key of progress (`${id}:${section}`) and routes; never reused */
  readonly id: number
  /** permanent stable identifier; survives renumbering and retitling */
  readonly key: string
  readonly level: CefrLevel
  readonly track: CurriculumTrack
  readonly status: UnitStatus
  /** number shown to learners (what `unitNumber()` returns today) */
  readonly number: number
  /** order within the current curriculum; absent for legacy units */
  readonly position?: number
  readonly titleDe: string
}

/** Identity plus explicit content references. Joined only by tests and tooling (records.ts); the app reads `UnitIdentity`. */
export interface UnitRecord extends UnitIdentity {
  readonly refs: UnitContentRefs
}
