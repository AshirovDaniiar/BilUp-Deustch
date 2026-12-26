// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { reconcileCore } from '../../src/app/journey-core'
import { journeyLevelSpecs } from '../../src/features/progress/stats'
import { freshCore, type Core } from '../../src/storage/core'
import { encodeSummit, readJourney } from '../../src/storage/journey'
import { seeded } from '../../src/utils/random'

const T = 1_700_000_000_000
const specs = journeyLevelSpecs()
const keysOf = (level: string, take = Infinity) =>
  specs
    .find(s => s.level === level)!
    .units.flatMap(u => (u.required ?? []).map(r => `${u.id}:${r}`))
    .slice(0, take)
const coreWith = (completed: string[], extras: Record<string, unknown> = {}): Core => {
  const c = freshCore()
  return { ...c, progress: { ...c.progress, completed }, extras }
}
const run = (c: Core, now = T) => reconcileCore(c, specs, now)

describe('journeyLevelSpecs', () => {
  it('covers every registry level that has current units, from identity and the manifest only', () => {
    const withUnits = specs.filter(s => s.units.length > 0).map(s => s.level)
    expect(withUnits).toEqual(['A1', 'A2', 'B1'])
    for (const l of withUnits)
      for (const u of specs.find(s => s.level === l)!.units) expect(u.required!.length, `${l} ${u.id}`).toBeGreaterThan(0)
  })
  it('is built once (static data)', () => {
    expect(journeyLevelSpecs()).toBe(journeyLevelSpecs())
  })
})

describe('reconcileCore', () => {
  it('an empty state returns the SAME object', () => {
    const c = freshCore()
    expect(run(c)).toBe(c)
  })
  it('partial progress raises the peak; only extras change', () => {
    const c = coreWith(keysOf('A1', 40))
    const r = run(c)
    expect(r).not.toBe(c)
    expect(readJourney(r.extras).peak.A1).toBeGreaterThan(0)
    expect(readJourney(r.extras).summit).toEqual({})
    expect({ ...r, extras: c.extras }).toEqual(c) // progress, XP, credit, activity, epoch… untouched
    expect(r.progress).toBe(c.progress)
    expect(r.credit).toBe(c.credit)
    expect(r.activity).toBe(c.activity)
  })
  it('full completion creates the summit; a second call returns the same object and keeps the timestamp', () => {
    const c = coreWith(keysOf('A1'))
    const r = run(c, T)
    expect(r.extras['journey.peak.A1']).toBe('100')
    expect(r.extras['journey.sum.A1']).toBe(encodeSummit(T))
    expect(run(r, T + 5_000)).toBe(r)
  })
  it('an older account (no journey keys, a level already finished) is bootstrapped; the summit is the discovery time', () => {
    const r = run(coreWith([...keysOf('A1'), ...keysOf('A2', 30)]), T)
    const j = readJourney(r.extras)
    expect(j.peak.A1).toBe(100)
    expect(j.summit).toEqual({ A1: T })
    expect(j.peak.A2).toBeGreaterThan(0)
    expect(j.summit.A2).toBeUndefined()
  })
  it('A2 and B1 are judged from identity alone (no level content is loaded here)', () => {
    const r = run(coreWith([...keysOf('A2'), ...keysOf('B1')]), T)
    expect(readJourney(r.extras)).toEqual({ peak: { A2: 100, B1: 100 }, summit: { A2: T, B1: T } })
  })
  it('the peak never decreases when completions disappear, and a stored summit is never moved', () => {
    const r1 = run(coreWith(keysOf('A1')), T)
    const lost = run({ ...r1, progress: { ...r1.progress, completed: [] } }, T + 9)
    expect(lost.extras).toBe(r1.extras) // same extras object: nothing changed, nothing lowered, the summit stays at T
  })
  it('corrupt journey keys are normalised away; everything else in extras is kept', () => {
    const extras = {
      'journey.peak.A1': 'zzz',
      'journey.sum.A1': 5,
      'journey.peak.A2': '000',
      'journey.peak.a1': 'x', // not a journey key
      'journey.future': { n: 1 },
      keep: [1, 2],
      __proto__x: 1,
    }
    const r = run(coreWith([], extras))
    expect(r.extras).toEqual({ 'journey.peak.a1': 'x', 'journey.future': { n: 1 }, keep: [1, 2], __proto__x: 1 })
    expect(run(r)).toBe(r)
  })
  it('a valid stored peak for an unknown level is kept', () => {
    const c = coreWith([], { 'journey.peak.C3': '040' })
    expect(run(c)).toBe(c)
  })
  it('is idempotent and monotone over random states, and never mutates its input', () => {
    const rnd = seeded('jc-rnd')
    const pool = [...keysOf('A1'), ...keysOf('A2'), ...keysOf('B1')]
    let c = freshCore()
    for (let i = 0; i < 40; i++) {
      const before = JSON.stringify(c)
      const frozen = Object.freeze({ ...c, extras: Object.freeze({ ...c.extras }) }) as Core
      const next = run({ ...frozen, progress: { ...frozen.progress, completed: pool.filter(() => rnd() < 0.5) } }, T + i)
      expect(JSON.stringify(c)).toBe(before)
      const a = readJourney(c.extras)
      const b = readJourney(next.extras)
      for (const [l, p] of Object.entries(a.peak)) expect(b.peak[l]).toBeGreaterThanOrEqual(p)
      for (const [l, ts] of Object.entries(a.summit)) expect(b.summit[l]).toBe(ts)
      expect(run(next, T + i + 100)).toBe(next)
      c = next
    }
  })
})
