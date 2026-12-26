import { reconcileJourney, type JourneyLevelSpec } from '../features/progress/journey-peak'
import { isJourneyKey, journeyToExtras, readJourney } from '../storage/journey'
import type { Core } from '../storage/core'

/**
 * Core adapter of the Journey Map (Phase 4): brings the stored journey keys (`journey.peak.<L>`, `journey.sum.<L>` in `core.extras`) up to
 * date with the learner's real completion keys.
 *
 * Pure: the clock is a PARAMETER (callers read it outside any React state updater), nothing is mutated, and ONLY `extras` can change.
 * Progress, XP, the credit ledger, activity, epochs and every other field of the Core are returned exactly as they came.
 * When nothing would change the SAME Core object is returned, so the store neither re-renders nor writes.
 *
 * What it does to `extras`: every key that is not a journey key is kept untouched (unknown extensions are never lost); the journey keys are
 * replaced by the canonical encoding of `reconcileJourney(readJourney(extras), …)`. A corrupt journey value is therefore dropped, a missing
 * journey is bootstrapped from the completion keys (a level already completed gets the summit time `now`: the moment it was DISCOVERED, not
 * the date it was really finished), and a stored peak or summit is never lowered or moved.
 */
export function reconcileCore(core: Core, specs: readonly JourneyLevelSpec[], now: number): Core {
  const completed = new Set(core.progress.completed)
  const next = reconcileJourney(readJourney(core.extras), specs, completed, now)
  const entries: [string, unknown][] = []
  for (const k of Object.keys(core.extras)) if (!isJourneyKey(k)) entries.push([k, core.extras[k]])
  for (const [k, v] of Object.entries(journeyToExtras(next))) entries.push([k, v])
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  if (sameEntries(core.extras, entries)) return core
  return { ...core, extras: Object.fromEntries(entries) }
}

/** Same keys with the same values (order of keys is irrelevant). Values are compared by identity, then structurally. */
function sameEntries(current: Record<string, unknown>, next: readonly (readonly [string, unknown])[]): boolean {
  const keys = Object.keys(current)
  if (keys.length !== next.length) return false
  for (const [k, v] of next) {
    if (!Object.prototype.hasOwnProperty.call(current, k)) return false
    const c = current[k]
    if (!Object.is(c, v) && JSON.stringify(c) !== JSON.stringify(v)) return false
  }
  return true
}
