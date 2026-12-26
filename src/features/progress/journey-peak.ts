import { PEAK_MAX, encodeSummit, isJourneyLevel, journeyToExtras, readJourney, type JourneyState } from '../../storage/journey'

/**
 * Journey Peak reconciliation (Journey Map, Phase 3): a PURE function that raises the stored historical position (peak per level) and
 * records the first full completion of a level (summit) from the learner's real completion keys.
 *
 * It reads nothing by itself: no storage, no clock, no catalog, no loaded level content, no manifest import. The caller passes
 *   - the current units of each level (identity: the registry's `unitIdentitiesOf(level, 'current')`),
 *   - what each unit REQUIRES (the availability manifest's `required` list; `null` when the manifest has no entry for the unit),
 *   - the stored completion keys (`<unit>:<section>`),
 *   - the time to stamp a first summit with.
 * Because the units and their required sections come from identity-sized data and not from `contentOf(level).units`, the result is the same
 * whether A1, A2 or B1 content has been loaded or not.
 *
 * Formula, per level:   total = Σ over current units of |required sections|
 *                       done  = number of those (unit, section) pairs whose key `<unit>:<section>` is stored
 *                       pct   = floor(100·done / total)         → 100 only when done === total (integer arithmetic, no rounding up)
 *                       peak' = max(peak, pct)                  → never decreases
 *                       summit is stamped once, when total > 0, done === total and the level's data is fully known.
 * Not reconciled (the level is left exactly as it was): a level with no spec, an unknown level token, a unit whose required sections
 * are unknown (`null`), or total === 0. Unknown completion keys are ignored: they can neither add nor remove anything.
 */

/** One current unit of a level. `required` is null when the unit's required sections are not known (it has no manifest entry). */
export interface JourneyUnitSpec {
  readonly id: number
  readonly required: readonly string[] | null
}

export interface JourneyLevelSpec {
  /** a journey level token such as 'A1' (see `isJourneyLevel`) */
  readonly level: string
  readonly units: readonly JourneyUnitSpec[]
}

export interface LevelCount {
  readonly done: number
  readonly total: number
  /** false when some unit's required sections are unknown: the counts then say nothing reliable about the level */
  readonly known: boolean
}

/** Required sections done / total for one level. Pure; each unit and each section counts once. */
export function countLevel(units: readonly JourneyUnitSpec[], completed: ReadonlySet<string> | readonly string[]): LevelCount {
  const has = (key: string) =>
    Array.isArray(completed) ? (completed as readonly string[]).includes(key) : (completed as ReadonlySet<string>).has(key)
  const seen = new Set<number>()
  let done = 0
  let total = 0
  let known = true
  for (const u of units) {
    if (seen.has(u.id)) continue
    seen.add(u.id)
    if (u.required === null) {
      known = false
      continue
    }
    for (const section of new Set(u.required)) {
      total++
      if (has(`${u.id}:${section}`)) done++
    }
  }
  return { done, total, known }
}

/** Integer percentage, 0..100; 100 only when done === total (and total > 0). Never rounds up. */
export const strictPercent = (done: number, total: number): number =>
  total <= 0 || done <= 0 ? 0 : done >= total ? PEAK_MAX : Math.min(PEAK_MAX - 1, Math.floor((done * PEAK_MAX) / total))

/**
 * The new journey state. Does not mutate its inputs; calling it again with the result and the same data returns an equal state
 * (an existing summit keeps its first time, so `now` never changes anything that is already recorded).
 */
export function reconcileJourney(
  state: JourneyState,
  levels: readonly JourneyLevelSpec[],
  completed: ReadonlySet<string> | readonly string[],
  now: number,
): JourneyState {
  // canonical copy of the input: invalid entries dropped, a summit implies peak 100, nothing is shared with the caller's objects
  const current = readJourney(journeyToExtras(state))
  const peak: Record<string, number> = { ...current.peak }
  const summit: Record<string, number> = { ...current.summit }
  const stamp = encodeSummit(now) === null ? null : now
  const handled = new Set<string>()
  for (const spec of levels) {
    if (!isJourneyLevel(spec.level) || handled.has(spec.level)) continue
    handled.add(spec.level)
    const { done, total, known } = countLevel(spec.units, completed)
    if (!known || total === 0) continue
    const pct = strictPercent(done, total)
    if (pct > (peak[spec.level] ?? 0)) peak[spec.level] = pct
    if (done === total && stamp !== null && summit[spec.level] === undefined) summit[spec.level] = stamp
  }
  return readJourney(journeyToExtras({ peak, summit }))
}
