/**
 * Journey Position storage format (Journey Map, Phase 1). PURE: no storage access, no manifest, no catalog, no clock.
 *
 * The journey is kept as FLAT keys inside `core.extras` (never a nested object), one key per component:
 *
 *   journey.peak.<LEVEL>  "000".."100"       highest share of the level reached (integer percent), only ever grows
 *   journey.sum.<LEVEL>   13 digits          the FIRST time the level's summit was reached, stored INVERTED: MAX_TS - ts
 *
 * Why flat, fixed-width strings: builds that predate the journey merge `extras` with `byJson` (merge.ts: the lexicographically larger
 * JSON string wins when a key exists on both sides, a key on one side is kept). For fixed-width digit strings that rule IS the component-wise
 * maximum, and because the summit is inverted the lexicographic maximum is the EARLIEST time. So an old build that merges these keys can never
 * lower a peak or move a summit later, and a key it does not know is never dropped by a merge. (A replacing write — Reset, Restore, start
 * fresh — still replaces everything; that is deliberate and outside any merge.)
 *
 * Levels are not restricted to the ones the app knows: any well-formed level token is a component, preserved and merged like the others.
 * Every other key (anything that is not a well-formed journey key) is OPAQUE here: it is carried through and merged exactly as merge.ts does.
 *
 * Semantics of a state (what `readJourney` returns):
 *   - a value that is not exactly well-formed is garbage and is IGNORED (never trusted, never allowed to win a merge);
 *   - a peak of 0 is the same as no peak (so it is not stored);
 *   - a summit is the evidence of Historical Achievement and is authoritative: a level with a valid summit has peak 100
 *     (a missing or lower peak is raised). A peak of 100 WITHOUT a summit is left as it is: no achievement is invented from it.
 *
 * The merge is the component-wise join of two such states (max peak, earliest summit): commutative, associative and idempotent on normalised
 * states, and `merge(a, a)` equals `normalizeJourneyExtras(a)`.
 */

export const JOURNEY_PEAK_PREFIX = 'journey.peak.'
export const JOURNEY_SUMMIT_PREFIX = 'journey.sum.'

/** Largest representable summit timestamp (ms): 13 digits, year 2286. The stored value is `SUMMIT_TS_MAX - ts`. */
export const SUMMIT_TS_MAX = 9_999_999_999_999
export const PEAK_MAX = 100

const LEVEL_TOKEN = /^[A-Z][0-9]{1,2}$/
const PEAK_VALUE = /^[0-9]{3}$/
const SUMMIT_VALUE = /^[0-9]{13}$/

export type Extras = Readonly<Record<string, unknown>>

/** The decoded components of a journey. Sparse: a level is present only when it has a (valid, non-zero) peak / a (valid) summit. */
export interface JourneyState {
  /** level → integer percent 1..100 */
  readonly peak: Readonly<Record<string, number>>
  /** level → time (ms since epoch) the summit was FIRST reached */
  readonly summit: Readonly<Record<string, number>>
}

const hasOwn = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k)
const sortedKeys = (o: object): string[] => Object.keys(o).sort()
/** Own-property object from entries (safe for keys such as `__proto__`, which plain assignment would turn into a prototype change). */
const fromEntries = <T>(entries: Iterable<readonly [string, T]>): Record<string, T> => Object.fromEntries(entries)

export const isJourneyLevel = (level: string): boolean => LEVEL_TOKEN.test(level)

export const peakKey = (level: string): string => `${JOURNEY_PEAK_PREFIX}${level}`
export const summitKey = (level: string): string => `${JOURNEY_SUMMIT_PREFIX}${level}`

// ───────────── value codecs ─────────────

/** "000".."100" for an integer 0..100; null for anything else (never throws, never rounds). */
export function encodePeak(percent: number): string | null {
  if (!Number.isInteger(percent) || percent < 0 || percent > PEAK_MAX) return null
  return String(percent).padStart(3, '0')
}

/** The integer 0..100 of a well-formed peak string; null for anything else (wrong width, characters, type, range). */
export function decodePeak(value: unknown): number | null {
  if (typeof value !== 'string' || !PEAK_VALUE.test(value)) return null
  const n = Number(value)
  return n <= PEAK_MAX ? n : null
}

/** 13 digits of `SUMMIT_TS_MAX - ts` for an integer ts in 1..SUMMIT_TS_MAX; null for anything else. */
export function encodeSummit(ts: number): string | null {
  if (!Number.isInteger(ts) || ts < 1 || ts > SUMMIT_TS_MAX) return null
  return String(SUMMIT_TS_MAX - ts).padStart(13, '0')
}

/** The timestamp of a well-formed summit string; null for anything else (wrong width, characters, type, or the value that would mean ts 0). */
export function decodeSummit(value: unknown): number | null {
  if (typeof value !== 'string' || !SUMMIT_VALUE.test(value)) return null
  const ts = SUMMIT_TS_MAX - Number(value)
  return ts >= 1 ? ts : null
}

// ───────────── keys ─────────────

export type JourneyKeyInfo = { family: 'peak' | 'summit'; level: string }

/** Parses a journey key; null when it is not exactly `journey.peak.<LEVEL>` / `journey.sum.<LEVEL>` with a well-formed level token (such a key is opaque). */
export function parseJourneyKey(key: string): JourneyKeyInfo | null {
  if (key.startsWith(JOURNEY_PEAK_PREFIX)) {
    const level = key.slice(JOURNEY_PEAK_PREFIX.length)
    return isJourneyLevel(level) ? { family: 'peak', level } : null
  }
  if (key.startsWith(JOURNEY_SUMMIT_PREFIX)) {
    const level = key.slice(JOURNEY_SUMMIT_PREFIX.length)
    return isJourneyLevel(level) ? { family: 'summit', level } : null
  }
  return null
}

export const isJourneyKey = (key: string): boolean => parseJourneyKey(key) !== null

// ───────────── read / write ─────────────

/**
 * The normalised journey held by an extras record. Garbage values are ignored, a zero peak is dropped, and a valid summit forces its level's
 * peak to 100. Opaque keys are not part of the state. Total: never throws, whatever the record contains.
 */
export function readJourney(extras: Extras | null | undefined): JourneyState {
  const peak: Record<string, number> = {}
  const summit: Record<string, number> = {}
  if (extras !== null && typeof extras === 'object') {
    for (const key of sortedKeys(extras)) {
      const info = parseJourneyKey(key)
      if (!info) continue
      const value = (extras as Record<string, unknown>)[key]
      if (info.family === 'peak') {
        const n = decodePeak(value)
        if (n !== null && n > 0) peak[info.level] = n
      } else {
        const ts = decodeSummit(value)
        if (ts !== null) summit[info.level] = ts
      }
    }
  }
  for (const level of Object.keys(summit)) peak[level] = PEAK_MAX
  return {
    peak: fromEntries(sortedKeys(peak).map(k => [k, peak[k]] as const)),
    summit: fromEntries(sortedKeys(summit).map(k => [k, summit[k]] as const)),
  }
}

/** The flat extras keys that represent a state (sorted). A summit is always accompanied by its level's peak 100. */
export function journeyToExtras(state: JourneyState): Record<string, string> {
  const out: Record<string, string> = {}
  const peak: Record<string, number> = { ...state.peak }
  const summit: Record<string, string> = {}
  for (const level of sortedKeys(state.summit)) {
    const value = isJourneyLevel(level) ? encodeSummit(state.summit[level]) : null
    if (value === null) continue // an unrepresentable summit is not written and proves nothing: it must not raise the peak either
    summit[level] = value
    peak[level] = PEAK_MAX
  }
  for (const level of sortedKeys(peak)) {
    const value = peak[level] > 0 && isJourneyLevel(level) ? encodePeak(peak[level]) : null
    if (value !== null) out[peakKey(level)] = value
  }
  for (const level of Object.keys(summit)) out[summitKey(level)] = summit[level]
  return fromEntries(sortedKeys(out).map(k => [k, out[k]] as const))
}

const sameRecord = (a: Extras, b: Extras): boolean => {
  const ka = Object.keys(a)
  if (ka.length !== Object.keys(b).length) return false
  return ka.every(k => hasOwn(b, k) && Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

/**
 * The extras record with its journey keys put into canonical form: garbage and zero peaks removed, a summit's peak raised to 100, keys sorted.
 * Opaque keys (everything that is not a well-formed journey key) are carried through untouched. Idempotent. Returns the SAME object when the
 * record is already canonical, so a caller can tell "nothing changed" by identity.
 */
export function normalizeJourneyExtras(extras: Extras): Extras {
  const entries: [string, unknown][] = []
  for (const key of sortedKeys(extras)) if (!isJourneyKey(key)) entries.push([key, (extras as Record<string, unknown>)[key]])
  const journey = journeyToExtras(readJourney(extras))
  for (const key of Object.keys(journey)) entries.push([key, journey[key]])
  entries.sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))
  const out = fromEntries(entries)
  // identity: equal content AND equal key order (a canonical record is key-sorted, so an unsorted input is rewritten once)
  const sameOrder = Object.keys(extras).every((k, i) => k === entries[i]?.[0])
  return sameRecord(extras, out) && sameOrder ? extras : out
}

// ───────────── merge ─────────────

/** JSON with object keys sorted — a verbatim copy of the comparison form in merge.ts, so opaque keys are decided exactly as the app decides them today. */
const j = (v: unknown): string =>
  JSON.stringify(v, (_k, val) =>
    val && typeof val === 'object' && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val as Record<string, unknown>).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)))
      : val,
  )
const byJson = <T>(a: T, b: T): T => (j(a) >= j(b) ? a : b)

/** The component-wise join of two states: the larger peak, the EARLIER summit, per level. */
export function joinJourney(a: JourneyState, b: JourneyState): JourneyState {
  const peak: Record<string, number> = {}
  for (const level of new Set([...Object.keys(a.peak), ...Object.keys(b.peak)]))
    peak[level] = Math.max(a.peak[level] ?? 0, b.peak[level] ?? 0)
  const summit: Record<string, number> = {}
  for (const level of new Set([...Object.keys(a.summit), ...Object.keys(b.summit)])) {
    const x = a.summit[level]
    const y = b.summit[level]
    summit[level] = x === undefined ? y : y === undefined ? x : Math.min(x, y)
  }
  return {
    peak: fromEntries(sortedKeys(peak).map(k => [k, peak[k]] as const)),
    summit: fromEntries(sortedKeys(summit).map(k => [k, summit[k]] as const)),
  }
}

/**
 * Merges two extras records (the `extras` rule of mergeCores, extended for the journey):
 *   - journey keys: component-wise join of the two NORMALISED states (garbage on either side is ignored and cannot win, a one-sided component is kept);
 *   - every other key: exactly merge.ts — present on both sides → the larger JSON, on one side → kept, never dropped.
 * Commutative and associative; `mergeJourneyExtras(a, a)` equals `normalizeJourneyExtras(a)` (so it is idempotent on canonical records).
 * Pure: returns a new record, never mutates an input.
 */
export function mergeJourneyExtras(a: Extras, b: Extras): Extras {
  const ra = a as Record<string, unknown>
  const rb = b as Record<string, unknown>
  const entries: [string, unknown][] = []
  const opaque = new Set<string>()
  for (const k of [...Object.keys(a), ...Object.keys(b)]) if (!isJourneyKey(k)) opaque.add(k)
  for (const k of [...opaque].sort()) entries.push([k, hasOwn(a, k) && hasOwn(b, k) ? byJson(ra[k], rb[k]) : (ra[k] ?? rb[k])])
  const journey = journeyToExtras(joinJourney(readJourney(a), readJourney(b)))
  for (const k of Object.keys(journey)) entries.push([k, journey[k]])
  entries.sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))
  return fromEntries(entries)
}
