import type { SectionId } from '../units'

/**
 * Availability of ONE section of ONE unit (S4.2), derived from the manifest and the content that exists:
 *   ready     required, content present (and at least `expected` items when the manifest declares a threshold)
 *   partial   content present but fewer items than the manifest's `expected`; still reachable, never counts as completed
 *   empty     no content, or content nobody has classified yet (see `classified`); never offered to the learner
 *   optional  content present in a section the manifest lists as optional: reachable, never part of the completion denominator
 *   unknown   the unit's level content is not loaded yet: nothing can be said (NEVER the same as empty)
 */
export type SectionStatus = 'ready' | 'partial' | 'empty' | 'optional' | 'unknown'

/**
 * What the curriculum REQUIRES of one unit. A unit's completion denominator is `required.length` and nothing else, so adding content can
 * never change it: a section becomes required only by a reviewed edit of this manifest.
 */
export interface UnitManifestEntry {
  /** sections that count toward the unit's and the level's completion, in `SECTIONS` order */
  readonly required: readonly SectionId[]
  /** sections that may be offered but never count toward completion, in `SECTIONS` order */
  readonly optional?: readonly SectionId[]
  /**
   * Items a section needs to be `ready` (a positive integer, only for a required or optional section). Absent = one item is enough.
   * This is the ONLY way a section becomes `partial`; the content alone never decides it.
   */
  readonly expected?: Readonly<Partial<Record<SectionId, number>>>
}

export interface SectionState {
  readonly status: SectionStatus
  /** items found in the unit's own content; 0 when `unknown` */
  readonly count: number
  /** the manifest's threshold, when it declares one for this section */
  readonly expected?: number
  /** false when the manifest lists the section neither as required nor optional (content there is not yet classified) */
  readonly classified: boolean
}

/** Section-level progress of a unit. `known` is false when a section with a declared threshold cannot be judged because its level is not loaded. */
export interface SectionProgress {
  readonly done: number
  readonly total: number
  readonly pct: number
  readonly known: boolean
}
