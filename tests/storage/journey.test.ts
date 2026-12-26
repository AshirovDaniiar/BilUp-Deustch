// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  decodePeak,
  decodeSummit,
  encodePeak,
  encodeSummit,
  isJourneyKey,
  joinJourney,
  journeyToExtras,
  mergeJourneyExtras,
  normalizeJourneyExtras,
  parseJourneyKey,
  peakKey,
  readJourney,
  summitKey,
  SUMMIT_TS_MAX,
  type Extras,
  type JourneyState,
} from '../../src/storage/journey'
import { seeded } from '../../src/utils/random'

const T = 1_700_000_000_000 // a plausible summit time (ms)
/** A record in the canonical key order, as the module writes it. */
const sorted = (o: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)))
const state = (peak: Record<string, number>, summit: Record<string, number> = {}): JourneyState => ({ peak, summit })
const ex = (peak: Record<string, number>, summit: Record<string, number> = {}): Extras => journeyToExtras(state(peak, summit))
/**
 * The rule mergeCores used for extras BEFORE the journey keys (what any older build still does). Copied on purpose: mergeCores itself
 * now delegates journey.* keys to mergeJourneyExtras, so it can no longer serve as the old reference (same copy as in merge-journey.test.ts).
 */
const jsonSorted = (v: unknown): string =>
  JSON.stringify(v, (_k, val) =>
    val && typeof val === 'object' && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val as Record<string, unknown>).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)))
      : val,
  )
const oldMerge = (a: Extras, b: Extras): Record<string, unknown> => {
  const out: Record<string, unknown> = {}
  for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort())
    out[k] = k in a && k in b ? (jsonSorted(a[k]) >= jsonSorted(b[k]) ? a[k] : b[k]) : (a[k] ?? b[k])
  return out
}
const canon = (e: Extras) => JSON.stringify(sorted(e as Record<string, unknown>))

describe('peak codec', () => {
  it.each([
    [0, '000'],
    [1, '001'],
    [90, '090'],
    [99, '099'],
    [100, '100'],
  ])('%i ⇄ %s', (n, s) => {
    expect(encodePeak(n)).toBe(s)
    expect(decodePeak(s)).toBe(n)
  })
  it('rejects values it cannot represent, without throwing or rounding', () => {
    for (const n of [-1, 101, 1000, 0.5, 89.9, NaN, Infinity, -Infinity]) expect(encodePeak(n)).toBeNull()
  })
  it.each(['', '0', '00', '9', '90', '0090', '1000', '101', '999', ' 90', '90 ', '09O', 'abc', '-10', '1e2', '+10', '١٠٠'])(
    'decodePeak rejects malformed %j',
    s => expect(decodePeak(s)).toBeNull(),
  )
  it('decodePeak rejects non-strings', () => {
    for (const v of [90, 100, null, undefined, true, {}, [], ['090']]) expect(decodePeak(v)).toBeNull()
  })
  it('fixed width: the lexicographic order of the strings is the numeric order (the old byJson rule picks the larger peak)', () => {
    for (let a = 0; a <= 100; a++) for (let b = 0; b <= 100; b++) expect(encodePeak(a)! >= encodePeak(b)!).toBe(a >= b)
  })
})

describe('summit codec', () => {
  it('has 13 digits and inverts the timestamp', () => {
    expect(encodeSummit(T)).toBe(String(SUMMIT_TS_MAX - T).padStart(13, '0'))
    expect(encodeSummit(T)).toHaveLength(13)
    expect(decodeSummit(encodeSummit(T))).toBe(T)
  })
  it('boundaries: 1 and the maximum are valid, 0 / below / above / fractions are not', () => {
    expect(encodeSummit(1)).toBe('9999999999998')
    expect(decodeSummit('9999999999998')).toBe(1)
    expect(encodeSummit(SUMMIT_TS_MAX)).toBe('0000000000000')
    expect(decodeSummit('0000000000000')).toBe(SUMMIT_TS_MAX)
    for (const ts of [0, -1, SUMMIT_TS_MAX + 1, 1.5, NaN, Infinity]) expect(encodeSummit(ts)).toBeNull()
  })
  it('the string meaning "ts 0" (all nines) is not a valid summit', () => {
    expect(decodeSummit('9999999999999')).toBeNull()
  })
  it('a timestamp round-trips everywhere in the range', () => {
    for (const ts of [1, 2, 999, 1_000_000_000_000, T, 9_999_999_999_998, SUMMIT_TS_MAX]) expect(decodeSummit(encodeSummit(ts))).toBe(ts)
  })
  it.each([
    '',
    '123',
    '123456789012',
    '12345678901234',
    '12345678901a3',
    ' 1234567890123',
    '1234567890123 ',
    '-123456789012',
    '1.234567890123',
    '１２３４５６７８９０１２３',
  ])('decodeSummit rejects malformed %j', s => expect(decodeSummit(s)).toBeNull())
  it('decodeSummit rejects non-strings (a number is never trusted)', () => {
    for (const v of [T, 123, null, undefined, true, {}, []]) expect(decodeSummit(v)).toBeNull()
  })
  it('inverted: the lexicographic MAXIMUM of the strings is the EARLIEST time (the old byJson rule picks the earlier summit)', () => {
    const times = [1, 5, 10, 999_999, T - 1, T, T + 1, 2_000_000_000_000, SUMMIT_TS_MAX]
    for (const a of times) for (const b of times) expect(encodeSummit(a)! >= encodeSummit(b)!).toBe(a <= b)
  })
})

describe('keys', () => {
  it('parses exactly the two families with a well-formed level token', () => {
    expect(parseJourneyKey('journey.peak.A1')).toEqual({ family: 'peak', level: 'A1' })
    expect(parseJourneyKey('journey.sum.C2')).toEqual({ family: 'summit', level: 'C2' })
    expect(parseJourneyKey('journey.peak.C3')).toEqual({ family: 'peak', level: 'C3' }) // a future level is still a component
    expect(parseJourneyKey('journey.peak.A10')).toEqual({ family: 'peak', level: 'A10' })
    expect(peakKey('B1')).toBe('journey.peak.B1')
    expect(summitKey('B1')).toBe('journey.sum.B1')
  })
  it.each([
    'journey.peak.',
    'journey.peak.a1',
    'journey.peak.A',
    'journey.peak.A100',
    'journey.peak.A1.x',
    'journey.sum.',
    'journey.sum.1A',
    'journey.foo.A1',
    'journey',
    'journey.',
    'journey.peak',
    'xjourney.peak.A1',
    'peak.A1',
    '',
  ])('%j is not a journey key (it stays opaque)', k => {
    expect(parseJourneyKey(k)).toBeNull()
    expect(isJourneyKey(k)).toBe(false)
  })
})

describe('readJourney (normalised view)', () => {
  it('reads valid components, sparse and sorted', () => {
    const s = readJourney({ 'journey.peak.B1': '020', 'journey.peak.A1': '090' })
    expect(s).toEqual({ peak: { A1: 90, B1: 20 }, summit: {} })
    expect(Object.keys(s.peak)).toEqual(['A1', 'B1'])
  })
  it('a zero peak is the same as no peak', () => {
    expect(readJourney({ 'journey.peak.A1': '000' })).toEqual({ peak: {}, summit: {} })
  })
  it('unknown levels are components too', () => {
    expect(readJourney({ 'journey.peak.C3': '040', 'journey.sum.D9': encodeSummit(T) })).toEqual({
      peak: { C3: 40, D9: 100 },
      summit: { D9: T },
    })
  })
  it('summit without peak: the peak is raised to 100 (the summit is the authoritative evidence)', () => {
    expect(readJourney({ 'journey.sum.A1': encodeSummit(T) })).toEqual({ peak: { A1: 100 }, summit: { A1: T } })
  })
  it('summit with a lower peak: the peak is raised to 100', () => {
    expect(readJourney({ 'journey.peak.A1': '060', 'journey.sum.A1': encodeSummit(T) })).toEqual({ peak: { A1: 100 }, summit: { A1: T } })
  })
  it('peak 100 without a summit stays exactly that: no achievement is invented', () => {
    expect(readJourney({ 'journey.peak.A1': '100' })).toEqual({ peak: { A1: 100 }, summit: {} })
  })
  it('an invalid summit does not raise the peak', () => {
    expect(readJourney({ 'journey.peak.A1': '060', 'journey.sum.A1': '9999999999999' })).toEqual({ peak: { A1: 60 }, summit: {} })
  })
  it('ignores garbage values and opaque keys, never throws', () => {
    const garbage: Record<string, unknown> = {
      'journey.peak.A1': 90, // a number is not a peak
      'journey.peak.A2': '9',
      'journey.peak.B1': '0100',
      'journey.peak.B2': '1e2',
      'journey.peak.C1': 'abc',
      'journey.peak.C2': null,
      'journey.sum.A1': 1_700_000_000_000,
      'journey.sum.A2': '123',
      'journey.sum.B1': { a: 1 },
      'journey.peak.a1': '090',
      other: 'x',
    }
    expect(readJourney(garbage)).toEqual({ peak: {}, summit: {} })
    expect(readJourney({})).toEqual({ peak: {}, summit: {} })
    expect(readJourney(null)).toEqual({ peak: {}, summit: {} })
    expect(readJourney(undefined)).toEqual({ peak: {}, summit: {} })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(readJourney('journey.peak.A1' as any)).toEqual({ peak: {}, summit: {} })
  })
})

describe('journeyToExtras', () => {
  it('writes the fixed-width strings, sorted, and always pairs a summit with peak 100', () => {
    expect(journeyToExtras(state({ A1: 60, B1: 5 }, { A2: T }))).toEqual({
      'journey.peak.A1': '060',
      'journey.peak.A2': '100',
      'journey.peak.B1': '005',
      'journey.sum.A2': encodeSummit(T),
    })
    expect(Object.keys(journeyToExtras(state({ B1: 5, A1: 60 })))).toEqual(['journey.peak.A1', 'journey.peak.B1'])
  })
  it('skips what cannot be represented', () => {
    expect(journeyToExtras(state({ A1: 0, A2: 101, B1: 5.5, a1: 50, X: 10 }, { A1: 0, A2: -3, B2: 1.5, c1: T }))).toEqual({})
  })
  it('round-trips through readJourney', () => {
    const s = state({ A1: 100, A2: 33, C3: 7 }, { A1: T, C3: T + 5 })
    expect(readJourney(journeyToExtras(s))).toEqual({ peak: { A1: 100, A2: 33, C3: 100 }, summit: { A1: T, C3: T + 5 } })
  })
})

describe('normalizeJourneyExtras', () => {
  const dirty: Extras = {
    zeta: { keep: [1, 2] },
    'journey.sum.A1': encodeSummit(T),
    'journey.peak.A1': '040',
    'journey.peak.A2': '000',
    'journey.peak.B1': 'oops',
    'journey.sum.B1': 12345,
    'journey.peak.C3': '050',
    'journey.unknown.thing': 'keep me',
    'journey.peak.a1': 'lowercase level is an opaque key',
  }
  it('cleans the journey keys and keeps every other key as it was', () => {
    expect(normalizeJourneyExtras(dirty)).toEqual({
      zeta: { keep: [1, 2] },
      'journey.peak.A1': '100',
      'journey.sum.A1': encodeSummit(T),
      'journey.peak.C3': '050',
      'journey.unknown.thing': 'keep me',
      'journey.peak.a1': 'lowercase level is an opaque key',
    })
  })
  it('is idempotent and returns the very same object once canonical', () => {
    const once = normalizeJourneyExtras(dirty)
    const twice = normalizeJourneyExtras(once)
    expect(twice).toBe(once)
    expect(twice).toEqual(once)
    const clean = ex({ A1: 40 }, { A2: T })
    expect(normalizeJourneyExtras(clean)).toBe(clean)
    const empty = {}
    expect(normalizeJourneyExtras(empty)).toBe(empty)
  })
  it('does not mutate its input', () => {
    const copy = JSON.parse(JSON.stringify(dirty))
    normalizeJourneyExtras(dirty)
    expect(JSON.parse(JSON.stringify(dirty))).toEqual(copy)
  })
  it('keeps a peak of 100 without a summit, and a key named __proto__ stays an own key', () => {
    const e = JSON.parse('{"journey.peak.A1":"100","__proto__":{"x":1}}') as Extras
    const n = normalizeJourneyExtras(e)
    expect(n['journey.peak.A1']).toBe('100')
    expect(Object.prototype.hasOwnProperty.call(n, '__proto__')).toBe(true)
    expect(({} as Record<string, unknown>).x).toBeUndefined()
  })
})

describe('mergeJourneyExtras — what the old rule gets right and what it cannot', () => {
  it('each peak is its own component: the larger one wins PER LEVEL, never the larger object', () => {
    const a = ex({ A1: 90, A2: 10 })
    const b = ex({ A1: 80, A2: 100 })
    expect(readJourney(mergeJourneyExtras(a, b))).toEqual({ peak: { A1: 90, A2: 100 }, summit: {} })
  })
  it('each summit is its own component: the EARLIER one wins per level and survives next to a higher peak elsewhere', () => {
    const a = ex({ A1: 100, A2: 20 }, { A1: T })
    const b = ex({ A1: 90, A2: 100 }, { A2: T + 5 })
    expect(readJourney(mergeJourneyExtras(a, b))).toEqual({ peak: { A1: 100, A2: 100 }, summit: { A1: T, A2: T + 5 } })
    const c = ex({ A1: 100 }, { A1: T + 50 })
    const d = ex({ A1: 100 }, { A1: T })
    expect(readJourney(mergeJourneyExtras(c, d)).summit).toEqual({ A1: T })
  })
  it('a one-sided component is kept, a level that is not known to the app is kept', () => {
    const a = ex({ A1: 50, C3: 40 })
    const b = ex({ A1: 70 })
    expect(readJourney(mergeJourneyExtras(a, b))).toEqual({ peak: { A1: 70, C3: 40 }, summit: {} })
  })
  it('the merge of two canonical records equals what the pre-journey rule gives (old builds are not worse)', () => {
    const rnd = seeded('journey-a')
    for (let i = 0; i < 300; i++) {
      const a = randomExtras(rnd, false)
      const b = randomExtras(rnd, false)
      expect(canon(mergeJourneyExtras(a, b))).toBe(canon(oldMerge(a, b)))
    }
  })
  it('three or more merges through the old rule keep every component', () => {
    const rnd = seeded('journey-b')
    for (let i = 0; i < 200; i++) {
      const xs = [randomExtras(rnd, false), randomExtras(rnd, false), randomExtras(rnd, false), randomExtras(rnd, false)]
      const viaOld = xs.reduce((acc, x) => oldMerge(acc, x) as Extras)
      const ideal = xs.map(x => readJourney(x)).reduce(joinJourney)
      expect(readJourney(viaOld)).toEqual(ideal)
    }
  })
  it('a corrupted value does NOT beat a valid one in the new merge (the old rule would pick the corrupt one)', () => {
    const good = { 'journey.peak.A1': '090', 'journey.sum.A1': encodeSummit(T) }
    for (const bad of ['zzz', 5, null, '9', '0900', { a: 1 }, ['090'], true]) {
      const corrupt = { 'journey.peak.A1': bad, 'journey.sum.A1': bad }
      expect(readJourney(mergeJourneyExtras(good, corrupt))).toEqual({ peak: { A1: 100 }, summit: { A1: T } })
      expect(readJourney(mergeJourneyExtras(corrupt, good))).toEqual({ peak: { A1: 100 }, summit: { A1: T } })
      expect(mergeJourneyExtras(corrupt, corrupt)).toEqual({}) // nothing valid on either side → nothing kept
    }
    // contrast, to show what the new validation is for: the unchanged rule lets the corrupt value win
    expect(oldMerge({ 'journey.peak.A1': '090' }, { 'journey.peak.A1': 'zzz' })['journey.peak.A1']).toBe('zzz')
  })
  it('unknown extras keys are preserved and merged exactly as the old rule does', () => {
    const a = { keep: 'a', both: 'x', onlyA: { n: 1 }, nul: null, __proto__: undefined } as Extras
    const b = { keep: 'a', both: 'y', onlyB: [1], nul: 'filled' } as Extras
    const m = mergeJourneyExtras(a, b) as Record<string, unknown>
    expect(canon(m)).toBe(canon(oldMerge(a, b)))
    expect(m.onlyA).toEqual({ n: 1 })
    expect(m.onlyB).toEqual([1])
    expect(m.both).toBe('y')
    expect(Object.keys(m)).toEqual([...Object.keys(m)].sort())
  })
  it('unknown journey.* keys (not a journey component) are opaque: carried through, never dropped', () => {
    const a = { 'journey.v': 'future', 'journey.peak.a1': 'x' } as Extras
    const b = { 'journey.peak.A1': '010' } as Extras
    expect(mergeJourneyExtras(a, b)).toEqual({ 'journey.v': 'future', 'journey.peak.a1': 'x', 'journey.peak.A1': '010' })
  })
  it('does not mutate its inputs', () => {
    const a = ex({ A1: 90 }, { A1: T })
    const b = { ...ex({ A2: 5 }), junk: 1 }
    const sa = JSON.stringify(a)
    const sb = JSON.stringify(b)
    mergeJourneyExtras(a, b)
    expect(JSON.stringify(a)).toBe(sa)
    expect(JSON.stringify(b)).toBe(sb)
  })
})

/** A random record: some canonical journey components, plus (when `dirty`) garbage, opaque keys and unnormalised pairs. */
function randomExtras(rnd: () => number, dirty: boolean): Extras {
  const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'C3']
  const out: Record<string, unknown> = {}
  for (const l of levels) {
    if (rnd() < 0.6) {
      const peak = dirty ? Math.floor(rnd() * 101) : 1 + Math.floor(rnd() * 100) // a canonical record never stores a zero peak
      out[peakKey(l)] = encodePeak(peak)
      if (peak === 100 && rnd() < 0.7) out[summitKey(l)] = encodeSummit(T + Math.floor(rnd() * 1e9))
    }
    if (dirty) {
      if (rnd() < 0.15) out[summitKey(l)] = encodeSummit(T + Math.floor(rnd() * 1e9)) // summit without / below its peak
      if (rnd() < 0.15) out[peakKey(l)] = ['zzz', 5, null, '9', '1000', 'abc', '0x5'][Math.floor(rnd() * 7)]
      if (rnd() < 0.1) out[summitKey(l)] = ['123', 7, '9999999999999', null][Math.floor(rnd() * 4)]
    }
  }
  if (dirty && rnd() < 0.5) out.other = rnd() < 0.5 ? 'a' : { n: Math.floor(rnd() * 3) }
  if (dirty && rnd() < 0.3) out['journey.unknown'] = rnd() < 0.5 ? 'p' : 'q'
  return sorted(out)
}

describe('mergeJourneyExtras — algebra', () => {
  const N = 600
  const rnd = seeded('journey-c')
  const samples = Array.from({ length: N }, () => [randomExtras(rnd, true), randomExtras(rnd, true), randomExtras(rnd, true)] as const)
  const m = mergeJourneyExtras

  it('commutative (garbage and opaque keys included)', () => {
    for (const [a, b] of samples) expect(canon(m(a, b))).toBe(canon(m(b, a)))
  })
  it('associative (garbage and opaque keys included)', () => {
    for (const [a, b, c] of samples) expect(canon(m(m(a, b), c))).toBe(canon(m(a, m(b, c))))
  })
  it('idempotent: merge(a, a) is the normalised a, and merging a canonical record with itself changes nothing', () => {
    for (const [a] of samples) {
      const n = normalizeJourneyExtras(a)
      expect(canon(m(a, a))).toBe(canon(n))
      expect(canon(m(n, n))).toBe(canon(n))
      expect(canon(m(m(a, a), a))).toBe(canon(n))
    }
  })
  it('the result is always canonical (normalising it again is a no-op)', () => {
    for (const [a, b] of samples) {
      const r = m(a, b)
      expect(normalizeJourneyExtras(r)).toBe(r)
    }
  })
  it('normalisation is idempotent on arbitrary records', () => {
    for (const [a] of samples) {
      const once = normalizeJourneyExtras(a)
      expect(canon(normalizeJourneyExtras(once))).toBe(canon(once))
      expect(readJourney(once)).toEqual(readJourney(a))
    }
  })
  it('monotone: no peak goes down and no summit moves later, in either argument', () => {
    for (const [a, b] of samples) {
      const r = readJourney(m(a, b))
      for (const side of [readJourney(a), readJourney(b)]) {
        for (const [l, p] of Object.entries(side.peak)) expect(r.peak[l]).toBeGreaterThanOrEqual(p)
        for (const [l, t] of Object.entries(side.summit)) expect(r.summit[l]).toBeLessThanOrEqual(t)
      }
    }
  })
  it('every level is an independent component: the result of a level depends on that level only', () => {
    for (const [a, b] of samples) {
      const full = readJourney(m(a, b))
      for (const level of ['A1', 'B1', 'C3']) {
        const only = (e: Extras) => Object.fromEntries(Object.entries(e).filter(([k]) => parseJourneyKey(k)?.level === level))
        const part = readJourney(m(only(a), only(b)))
        expect(part.peak[level]).toBe(full.peak[level])
        expect(part.summit[level]).toBe(full.summit[level])
      }
    }
  })
  it('summit without peak and peak 100 without summit survive a merge as specified', () => {
    const summitOnly = { 'journey.sum.A1': encodeSummit(T) }
    const peakOnly = { 'journey.peak.A2': '100' }
    expect(readJourney(m(summitOnly, peakOnly))).toEqual({ peak: { A1: 100, A2: 100 }, summit: { A1: T } })
    expect(m(summitOnly, {})).toEqual({ 'journey.peak.A1': '100', 'journey.sum.A1': encodeSummit(T) })
  })
})
