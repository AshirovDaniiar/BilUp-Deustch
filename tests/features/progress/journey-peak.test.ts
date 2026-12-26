// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { UNIT_MANIFEST } from '../../../src/data/availability/manifest'
import { unitIdentitiesOf } from '../../../src/data/registry'
import { countLevel, reconcileJourney, strictPercent, type JourneyLevelSpec } from '../../../src/features/progress/journey-peak'
import { levelProgress } from '../../../src/features/progress/stats'
import { freshCore } from '../../../src/storage/core'
import { readJourney, journeyToExtras, type JourneyState } from '../../../src/storage/journey'
import { seeded } from '../../../src/utils/random'

const T = 1_700_000_000_000
const EMPTY: JourneyState = { peak: {}, summit: {} }

/** What a caller (the store, in Phase 4) builds: REAL registry identities and the REAL manifest, no content module involved. */
const specOf = (level: 'A1' | 'A2' | 'B1'): JourneyLevelSpec => ({
  level,
  units: unitIdentitiesOf(level, 'current').map(u => ({ id: u.id, required: UNIT_MANIFEST[u.id]?.required ?? null })),
})
const SPECS = [specOf('A1'), specOf('A2'), specOf('B1')]
const keysOf = (level: 'A1' | 'A2' | 'B1', take = Infinity) =>
  specOf(level)
    .units.flatMap(u => (u.required ?? []).map(s => `${u.id}:${s}`))
    .slice(0, take)
const all = (level: 'A1' | 'A2' | 'B1') => keysOf(level)
const run = (state: JourneyState, completed: readonly string[], now = T, specs = SPECS) => reconcileJourney(state, specs, completed, now)

describe('real registry identities and manifest', () => {
  it('every current unit of A1, A2 and B1 has a manifest entry with required sections', () => {
    for (const l of ['A1', 'A2', 'B1'] as const) {
      const s = specOf(l)
      expect(s.units.length, l).toBeGreaterThan(0)
      for (const u of s.units) expect(u.required, `${l} unit ${u.id}`).not.toBeNull()
      expect(countLevel(s.units, []).total, l).toBeGreaterThan(0)
    }
  })
  it('the counts equal the app’s own level counts (A1 is eager: levelProgress can be compared)', () => {
    const rnd = seeded('jp-compare')
    const keys = all('A1')
    for (let i = 0; i < 40; i++) {
      const completed = keys.filter(() => rnd() < i / 40)
      const { done, total } = countLevel(specOf('A1').units, completed)
      const app = levelProgress({ ...freshCore().progress, completed }, 'A1')
      expect(Math.round((done / total) * 100)).toBe(app)
      expect(strictPercent(done, total)).toBeLessThanOrEqual(app)
    }
  })
})

describe('peak formula', () => {
  it('zero progress: nothing is recorded', () => {
    expect(run(EMPTY, [])).toEqual(EMPTY)
  })
  it('partial progress gives floor(100·done/total) as the peak', () => {
    const { total } = countLevel(specOf('A1').units, [])
    const done = Math.floor(total / 2)
    const r = run(EMPTY, keysOf('A1', done))
    expect(r.peak.A1).toBe(Math.floor((done * 100) / total))
    expect(r.summit).toEqual({})
  })
  it('the peak grows with progress and never decreases when completions disappear', () => {
    const half = run(EMPTY, keysOf('A1', 40))
    const more = run(half, keysOf('A1', 80))
    expect(more.peak.A1).toBeGreaterThan(half.peak.A1)
    expect(run(more, keysOf('A1', 5)).peak.A1).toBe(more.peak.A1)
    expect(run(more, []).peak.A1).toBe(more.peak.A1)
  })
  it('a stored peak above the real progress is kept', () => {
    expect(run({ peak: { A1: 90 }, summit: {} }, []).peak.A1).toBe(90)
  })
  it('strict 100: one missing required section keeps the level at 99, even where rounding would say 100', () => {
    // a level with 250 required sections: 249/250 = 99.6 % rounds to 100, but the level is not complete
    const sections = Array.from({ length: 250 }, (_, i) => `s${i}`)
    const spec: JourneyLevelSpec = { level: 'A1', units: [{ id: 1, required: sections }] }
    const keys = sections.map(s => `1:${s}`)
    const r = run(EMPTY, keys.slice(0, 249), T, [spec])
    expect(Math.round((249 / 250) * 100)).toBe(100)
    expect(r.peak.A1).toBe(99)
    expect(r.summit.A1).toBeUndefined()
    expect(run(EMPTY, keys, T, [spec]).peak.A1).toBe(100)
    expect(strictPercent(249, 250)).toBe(99)
    expect(strictPercent(250, 250)).toBe(100)
    expect(strictPercent(0, 0)).toBe(0)
    expect(strictPercent(5, 0)).toBe(0)
  })
})

describe('summit', () => {
  it('is stamped at the first full completion, with peak 100', () => {
    const r = run(EMPTY, all('A1'), T)
    expect(r.peak.A1).toBe(100)
    expect(r.summit.A1).toBe(T)
  })
  it('keeps its first timestamp on later calls', () => {
    const first = run(EMPTY, all('A1'), T)
    expect(run(first, all('A1'), T + 99_999).summit.A1).toBe(T)
    expect(run(first, [], T + 99_999).summit.A1).toBe(T) // and is not removed when completions disappear
  })
  it('peak=100 without a summit does not invent one', () => {
    const r = run({ peak: { A1: 100 }, summit: {} }, keysOf('A1', 10))
    expect(r.peak.A1).toBe(100)
    expect(r.summit.A1).toBeUndefined()
  })
  it('a summit without a peak raises the peak to 100', () => {
    expect(run({ peak: {}, summit: { A1: T } }, []).peak.A1).toBe(100)
  })
  it('a time that cannot be stored stamps nothing but still reports peak 100', () => {
    for (const bad of [0, -1, 1.5, NaN, Infinity, 10 ** 14]) {
      const r = run(EMPTY, all('A1'), bad)
      expect(r.summit.A1, String(bad)).toBeUndefined()
      expect(r.peak.A1).toBe(100)
    }
  })
  it('is stamped for several levels completed together, each with the same given time', () => {
    const r = run(EMPTY, [...all('A1'), ...all('A2')], T)
    expect(r.summit).toEqual({ A1: T, A2: T })
    expect(r.peak.B1).toBeUndefined()
  })
})

describe('unknown and empty data', () => {
  const unit = (id: number, required: readonly string[] | null) => ({ id, required })
  it('a unit with unknown required sections blocks the whole level: no summit, no change', () => {
    const spec: JourneyLevelSpec = { level: 'A1', units: [unit(1, ['vocabulary']), unit(2, null)] }
    const r = run({ peak: { A1: 30 }, summit: {} }, ['1:vocabulary'], T, [spec])
    expect(r).toEqual({ peak: { A1: 30 }, summit: {} })
    expect(countLevel(spec.units, ['1:vocabulary']).known).toBe(false)
  })
  it('an empty level (no units, or only units with no required sections) never gets a peak or a summit', () => {
    expect(run(EMPTY, ['1:vocabulary'], T, [{ level: 'B2', units: [] }])).toEqual(EMPTY)
    expect(run(EMPTY, [], T, [{ level: 'B2', units: [unit(900, [])] }])).toEqual(EMPTY)
  })
  it('unknown completion keys are ignored: they add nothing and remove nothing', () => {
    const spec: JourneyLevelSpec = { level: 'A1', units: [unit(1, ['vocabulary', 'grammar'])] }
    const r = run(EMPTY, ['1:vocabulary', '1:nonsense', '999:vocabulary', 'topic:x', ''], T, [spec])
    expect(r.peak.A1).toBe(50)
  })
  it('duplicate units and sections count once', () => {
    const spec: JourneyLevelSpec = { level: 'A1', units: [unit(1, ['vocabulary', 'vocabulary']), unit(1, ['vocabulary'])] }
    expect(countLevel(spec.units, ['1:vocabulary'])).toEqual({ done: 1, total: 1, known: true })
  })
  it('a level token that is not a journey level is skipped', () => {
    expect(run(EMPTY, ['1:vocabulary'], T, [{ level: 'a1', units: [unit(1, ['vocabulary'])] }])).toEqual(EMPTY)
  })
  it('levels not named in the specs keep their stored values', () => {
    const state: JourneyState = { peak: { C3: 40, B2: 100 }, summit: { B2: T } }
    expect(run(state, all('A1'), T + 1).peak).toMatchObject({ C3: 40, B2: 100, A1: 100 })
  })
})

describe('lazy loading independence', () => {
  it('the module imports no catalog, content, availability or level data', () => {
    const text = readFileSync(join(__dirname, '../../../src/features/progress/journey-peak.ts'), 'utf8')
    const imports = [...text.matchAll(/from\s+'([^']+)'/g)].map(m => m[1])
    expect(imports).toEqual(['../../storage/journey'])
  })
  it('the result is the same for the same specs and keys regardless of anything loaded: A2 and B1 are judged from identity alone', () => {
    // nothing here loads A2/B1 content; their full completion is still recognised
    const r = run(EMPTY, [...all('A2'), ...all('B1')], T)
    expect(r.peak).toMatchObject({ A2: 100, B1: 100 })
    expect(r.summit).toEqual({ A2: T, B1: T })
  })
})

describe('purity and algebra', () => {
  it('does not mutate its inputs', () => {
    const state: JourneyState = { peak: { A1: 10 }, summit: {} }
    const completed = Object.freeze([...keysOf('A1', 50)])
    const specs = SPECS.map(s => ({ ...s, units: Object.freeze([...s.units]) }))
    const before = JSON.stringify([state, completed, specs])
    Object.freeze(state.peak)
    Object.freeze(state.summit)
    const r = run(state, completed, T, specs)
    expect(JSON.stringify([state, completed, specs])).toBe(before)
    expect(r).not.toBe(state)
    expect(r.peak).not.toBe(state.peak)
  })
  it('accepts a Set of keys and an array alike', () => {
    const keys = keysOf('A1', 30)
    expect(reconcileJourney(EMPTY, SPECS, new Set(keys), T)).toEqual(reconcileJourney(EMPTY, SPECS, keys, T))
  })
  it('is idempotent and its output is canonical (survives a storage round trip unchanged)', () => {
    const rnd = seeded('jp-idem')
    const pool = [...all('A1'), ...all('A2'), ...all('B1')]
    for (let i = 0; i < 60; i++) {
      const completed = pool.filter(() => rnd() < i / 60)
      const start: JourneyState = rnd() < 0.5 ? EMPTY : { peak: { A1: Math.floor(rnd() * 100) + 1 }, summit: {} }
      const once = run(start, completed, T)
      expect(run(once, completed, T)).toEqual(once)
      expect(run(once, completed, T + 5)).toEqual(once)
      expect(readJourney(journeyToExtras(once))).toEqual(once)
    }
  })
  it('levels are independent: progress in one never changes another', () => {
    const onlyA1 = run(EMPTY, keysOf('A1', 60))
    const both = run(EMPTY, [...keysOf('A1', 60), ...keysOf('B1', 30)])
    expect(both.peak.A1).toBe(onlyA1.peak.A1)
    expect(onlyA1.peak.A2).toBeUndefined()
    expect(onlyA1.peak.B1).toBeUndefined()
    expect(both.peak.B1).toBeGreaterThan(0)
  })
  it('is monotone: more completions never lower any peak, and the result only grows over a sequence of calls', () => {
    const rnd = seeded('jp-mono')
    const pool = [...all('A1'), ...all('A2'), ...all('B1')]
    let state = EMPTY
    for (let i = 0; i < 40; i++) {
      const next = run(
        state,
        pool.filter(() => rnd() < 0.5),
        T + i,
      )
      for (const [l, p] of Object.entries(state.peak)) expect(next.peak[l]).toBeGreaterThanOrEqual(p)
      for (const [l, ts] of Object.entries(state.summit)) expect(next.summit[l]).toBe(ts)
      state = next
    }
  })
})
