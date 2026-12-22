import type { SectionId } from '../units'
import type { SectionProgress, SectionState, UnitManifestEntry } from './types'

/**
 * Pure derivation of availability (S4.2): no catalog, no content, no storage. The caller supplies what it found:
 * `count` is the number of items the unit owns/references for the section, or `undefined` when the unit's level content is NOT loaded.
 *
 *   undefined count                          → unknown   (never empty: an unloaded level says nothing about its units)
 *   section neither required nor optional    → empty     (`classified: false`: content there is not part of the curriculum until the manifest says so)
 *   no items                                 → empty
 *   fewer items than the manifest's expected → partial
 *   otherwise                                → ready (required) / optional (optional)
 */
export function deriveSection(entry: UnitManifestEntry | undefined, section: SectionId, count: number | undefined): SectionState {
  const required = entry?.required.includes(section) ?? false
  const optional = entry?.optional?.includes(section) ?? false
  const classified = required || optional
  const expected = classified ? entry?.expected?.[section] : undefined
  const base = expected === undefined ? { classified } : { classified, expected }
  if (count === undefined) return { status: 'unknown', count: 0, ...base }
  if (!classified || count === 0) return { status: 'empty', count, ...base }
  if (expected !== undefined && count < expected) return { status: 'partial', count, ...base }
  return { status: required ? 'ready' : 'optional', count, ...base }
}

/**
 * Section-level progress of one unit from the manifest and the stored completion keys (`<unit>:<section>`).
 *
 * The denominator is the manifest's required sections only. A required section counts as done when its key is stored, EXCEPT:
 *   partial  never counts (an incomplete section cannot complete a unit);
 *   unknown  with a declared threshold cannot be judged, so it does not count and `known` is false.
 * An unknown section WITHOUT a threshold (every section today) counts by its key exactly as before, so an unloaded level never changes a baseline percentage.
 * No item-level progress exists: only the section key is ever read.
 */
export function deriveProgress(
  unit: number,
  entry: UnitManifestEntry | undefined,
  completed: ReadonlySet<string> | readonly string[],
  stateOf: (section: SectionId) => SectionState,
): SectionProgress {
  // an array is searched in place: the stored list can be long and this runs for every unit, so no Set is built per call
  const has = (key: string) =>
    Array.isArray(completed) ? (completed as readonly string[]).includes(key) : (completed as ReadonlySet<string>).has(key)
  const required = entry?.required ?? []
  let done = 0
  let known = true
  for (const section of required) {
    const state = stateOf(section)
    if (state.status === 'partial') continue
    if (state.status === 'unknown' && state.expected !== undefined) {
      known = false
      continue
    }
    if (has(`${unit}:${section}`)) done++
  }
  const total = required.length
  return { done, total, pct: total === 0 ? 0 : Math.round((done / total) * 100), known }
}
