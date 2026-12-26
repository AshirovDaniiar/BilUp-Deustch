// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { freshCore, type Core } from '../../src/storage/core'
import { encodeSummit } from '../../src/storage/journey'
import { canonicalJson, mergeCores } from '../../src/storage/merge'
import { seeded } from '../../src/utils/random'

const NOW = 1_760_000_000_000
const withExtras = (extras: Record<string, unknown>): Core => ({ ...freshCore(), extras })
const merge = (a: Record<string, unknown>, b: Record<string, unknown>) => mergeCores(withExtras(a), withExtras(b), NOW).extras
const mergeAll = (...xs: Record<string, unknown>[]) =>
  xs.slice(1).reduce<Record<string, unknown>>((acc, x) => merge(acc, x), withExtras(xs[0]).extras)
const sum = (ts: number) => encodeSummit(ts) as string

// The rule mergeCores used for extras before the journey keys existed. Copied here on purpose: it pins the behaviour the on-disk
// format relies on (old builds still merge like this), independently of whatever merge.ts does today.
const j = (v: unknown): string =>
  JSON.stringify(v, (_k, val) =>
    val && typeof val === 'object' && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val as Record<string, unknown>).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)))
      : val,
  )
const oldByJson = (a: unknown, b: unknown): unknown => (j(a) >= j(b) ? a : b)
function oldExtras(a: Record<string, unknown>, b: Record<string, unknown>) {
  const out: Record<string, unknown> = {}
  for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort())
    out[k] = k in a && k in b ? oldByJson(a[k], b[k]) : (a[k] ?? b[k])
  return out
}

describe('old byJson rule (pinned: the storage format depends on it)', () => {
  it('on fixed-width digit strings the larger JSON string is the larger number', () => {
    expect(oldByJson('009', '090')).toBe('090')
    expect(oldByJson('099', '100')).toBe('100')
    expect(oldByJson('000', '001')).toBe('001')
  })
  it('an inverted timestamp makes the EARLIER moment win', () => {
    expect(oldByJson(sum(1_000), sum(2_000))).toBe(sum(1_000))
  })
  it('a corrupt value can beat a valid one (why the new build must filter)', () => {
    expect(oldByJson('090', 'zzz')).toBe('zzz')
    expect(oldByJson('090', 5)).toBe(5)
    expect(oldByJson('090', null)).toBe(null)
  })
  it('keys on one side only are kept; both sides go through byJson', () => {
    expect(oldExtras({ x: 1 }, { y: 2 })).toEqual({ x: 1, y: 2 })
  })
})

describe('mergeCores — journey extras', () => {
  it('two different peaks for one level: the higher wins', () => {
    expect(merge({ 'journey.peak.A1': '040' }, { 'journey.peak.A1': '090' })).toEqual({ 'journey.peak.A1': '090' })
  })
  it('different levels in the two states are both kept', () => {
    expect(merge({ 'journey.peak.A1': '100', [`journey.sum.A1`]: sum(5) }, { 'journey.peak.A2': '030' })).toEqual({
      'journey.peak.A1': '100',
      'journey.peak.A2': '030',
      'journey.sum.A1': sum(5),
    })
  })
  it('early and late summit: the earlier one wins, in both argument orders', () => {
    const early = { 'journey.peak.A1': '100', 'journey.sum.A1': sum(1_000) }
    const late = { 'journey.peak.A1': '100', 'journey.sum.A1': sum(9_000) }
    expect(merge(early, late)['journey.sum.A1']).toBe(sum(1_000))
    expect(merge(late, early)['journey.sum.A1']).toBe(sum(1_000))
  })
  it('summit without peak raises the peak to 100', () => {
    expect(merge({ 'journey.sum.B1': sum(7) }, {})).toEqual({ 'journey.peak.B1': '100', 'journey.sum.B1': sum(7) })
  })
  it('peak=100 without summit stays a peak and invents no summit', () => {
    expect(merge({ 'journey.peak.A1': '100' }, { 'journey.peak.A1': '050' })).toEqual({ 'journey.peak.A1': '100' })
  })
  it('a corrupt value never beats a valid one, whichever side it is on', () => {
    for (const bad of ['zzz', 5, null, '9', '1000', { a: 1 }, true]) {
      expect(merge({ 'journey.peak.A1': '040' }, { 'journey.peak.A1': bad })).toEqual({ 'journey.peak.A1': '040' })
      expect(merge({ 'journey.peak.A1': bad }, { 'journey.peak.A1': '040' })).toEqual({ 'journey.peak.A1': '040' })
      expect(merge({ 'journey.sum.A1': bad }, { 'journey.sum.A1': sum(3) })['journey.sum.A1']).toBe(sum(3))
    }
  })
  it('one-sided journey keys survive', () => {
    expect(merge({ 'journey.peak.A1': '012' }, {})).toEqual({ 'journey.peak.A1': '012' })
    expect(merge({}, { 'journey.peak.A1': '012' })).toEqual({ 'journey.peak.A1': '012' })
  })
  it('unknown levels and unrelated extras are preserved', () => {
    const a = { 'journey.peak.C3': '020', theme: { x: 1 }, only_a: [1], 'journey.future': 'v1', 'journey.peak.a1': 'lower' }
    const b = { 'journey.peak.C3': '060', theme: { x: 2 }, only_b: 'b', 'journey.future': 'v2', 'journey.peak.a1': 'lowerz' }
    const m = merge(a, b)
    expect(m['journey.peak.C3']).toBe('060')
    expect(m.only_a).toEqual([1])
    expect(m.only_b).toBe('b')
    // everything that is not a well-formed journey key follows the old rule exactly
    for (const k of ['theme', 'journey.future', 'journey.peak.a1']) expect(m[k]).toEqual(oldExtras(a, b)[k])
  })
  it('non-journey extras merge exactly as before, for random inputs', () => {
    const rnd = seeded('mj-plain')
    const vals = [1, 2, 'a', 'b', null, true, [1], { k: 1 }, { k: 2 }]
    for (let i = 0; i < 200; i++) {
      const mk = () => {
        const o: Record<string, unknown> = {}
        for (const k of ['p', 'q', 'r', 's', 'journey.x']) if (rnd() < 0.6) o[k] = vals[Math.floor(rnd() * vals.length)]
        return o
      }
      const a = mk()
      const b = mk()
      expect(merge(a, b)).toEqual(oldExtras(a, b))
    }
  })
  it('canonical journey records merge exactly as the old rule did', () => {
    const rnd = seeded('mj-canon')
    const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'X7']
    const mk = () => {
      const o: Record<string, unknown> = {}
      for (const l of levels) {
        if (rnd() < 0.5) {
          const done = rnd() < 0.3
          o[`journey.peak.${l}`] = done ? '100' : String(1 + Math.floor(rnd() * 99)).padStart(3, '0')
          if (done) o[`journey.sum.${l}`] = sum(1 + Math.floor(rnd() * 1e12))
        }
      }
      return o
    }
    for (let i = 0; i < 300; i++) {
      const a = mk()
      const b = mk()
      expect(merge(a, b)).toEqual(oldExtras(a, b))
    }
  })
  it('is commutative, associative and idempotent (real mergeCores), including dirty values', () => {
    const rnd = seeded('mj-alg')
    const junk = ['zzz', 5, null, '9', '1000', 'x']
    const mk = () => {
      const o: Record<string, unknown> = {}
      for (const l of ['A1', 'A2', 'B1', 'Q9']) {
        if (rnd() < 0.5)
          o[`journey.peak.${l}`] = rnd() < 0.2 ? junk[Math.floor(rnd() * junk.length)] : String(Math.floor(rnd() * 101)).padStart(3, '0')
        if (rnd() < 0.3) o[`journey.sum.${l}`] = rnd() < 0.2 ? junk[Math.floor(rnd() * junk.length)] : sum(1 + Math.floor(rnd() * 1e12))
      }
      if (rnd() < 0.5) o.other = [1, 2, 3][Math.floor(rnd() * 3)]
      return o
    }
    for (let i = 0; i < 300; i++) {
      const [a, b, c] = [mk(), mk(), mk()]
      expect(merge(a, b)).toEqual(merge(b, a))
      expect(merge(merge(a, b), c)).toEqual(merge(a, merge(b, c)))
      const m = merge(a, b)
      expect(merge(m, m)).toEqual(m)
      expect(merge(m, a)).toEqual(m)
    }
  })
  it('a chain of four merges loses no component, in any order', () => {
    const states = [
      { 'journey.peak.A1': '030' },
      { 'journey.peak.A1': '070', 'journey.peak.A2': '010' },
      { 'journey.peak.A2': '055', 'journey.sum.B1': sum(900) },
      { 'journey.sum.B1': sum(100), 'journey.peak.A1': '020' },
    ]
    const want = { 'journey.peak.A1': '070', 'journey.peak.A2': '055', 'journey.peak.B1': '100', 'journey.sum.B1': sum(100) }
    expect(mergeAll(...states)).toEqual(want)
    expect(mergeAll(...[...states].reverse())).toEqual(want)
    expect(mergeAll(states[2], states[0], states[3], states[1])).toEqual(want)
  })
  it('canonicalJson stays stable and the rest of the core is untouched', () => {
    const a = { ...withExtras({ 'journey.peak.A1': '040' }) }
    const b = { ...withExtras({ 'journey.peak.A1': '090' }) }
    const m = mergeCores(a, b, NOW)
    expect(m.progress).toEqual(mergeCores({ ...a, extras: {} }, { ...b, extras: {} }, NOW).progress)
    expect(canonicalJson(m, NOW)).toBe(canonicalJson(mergeCores(m, m, NOW), NOW))
  })
  it('a deliberate replacement (higher epoch) still replaces extras wholesale', () => {
    const old = { ...withExtras({ 'journey.peak.A1': '090' }), epoch: 1 }
    const reset = { ...withExtras({}), epoch: 2 }
    expect(mergeCores(old, reset, NOW).extras).toEqual({})
    expect(mergeCores(reset, old, NOW).extras).toEqual({})
  })
})
