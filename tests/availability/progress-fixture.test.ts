// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  FIXTURE_COMPLETIONS,
  FIXTURE_LEVELS,
  FIXTURE_UNIT_IDS,
  progressSnapshot,
  serialiseSnapshot,
  type FixtureSnapshot,
} from './progress-fixture'
import { UNIT_IDENTITIES } from '../../src/data/registry/selectors'

const file = join(__dirname, 'baselines/progress-fixture.json')
// the committed file is LF; a Windows checkout (core.autocrlf) delivers CRLF, which is not a change (same approach as the P0 snapshot tests)
const committed = readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const baseline = JSON.parse(committed) as Record<string, FixtureSnapshot>

describe('progress fixture (S4.2 step 0: unitProgress / levelProgress baseline)', () => {
  it('covers all 148 registered units, current and legacy, in every fixture state', () => {
    expect(FIXTURE_UNIT_IDS).toHaveLength(148)
    expect(new Set(FIXTURE_UNIT_IDS).size).toBe(148)
    expect(UNIT_IDENTITIES.filter(u => u.track === 'current')).toHaveLength(117)
    expect(UNIT_IDENTITIES.filter(u => u.track === 'legacy')).toHaveLength(31)
    expect(Object.keys(baseline).sort()).toEqual(Object.keys(FIXTURE_COMPLETIONS).sort())
    for (const snap of Object.values(baseline)) {
      expect(
        Object.keys(snap.units)
          .map(Number)
          .sort((a, b) => a - b),
      ).toEqual([...FIXTURE_UNIT_IDS])
      expect(Object.keys(snap.levels)).toEqual([...FIXTURE_LEVELS])
    }
  })

  it('the live unitProgress and levelProgress answer EXACTLY what the committed baseline recorded', () => {
    const live = progressSnapshot()
    for (const name of Object.keys(baseline)) {
      expect(live[name].levels, `${name}: levelProgress`).toEqual(baseline[name].levels)
      for (const id of Object.keys(baseline[name].units))
        expect(live[name].units[id], `${name}: unit ${id}`).toEqual(baseline[name].units[id])
    }
  })

  it('the snapshot is stable: computing it twice gives identical bytes, and they equal the committed file', () => {
    const a = serialiseSnapshot(progressSnapshot())
    const b = serialiseSnapshot(progressSnapshot())
    expect(a).toBe(b)
    expect(a).toBe(committed)
  })

  it('the fixture is a meaningful oracle: it has empty, full and partial outcomes, and every unit has a positive denominator', () => {
    for (const [id, [, total]] of Object.entries(baseline.empty.units)) expect(total, `unit ${id}`).toBeGreaterThan(0)
    for (const [id, [done, total, pct]] of Object.entries(baseline.all.units)) expect([done, pct], `unit ${id}`).toEqual([total, 100])
    for (const [, [done, , pct]] of Object.entries(baseline.empty.units)) expect([done, pct]).toEqual([0, 0])
    const partial = FIXTURE_UNIT_IDS.filter(id => {
      const pct = baseline['even-sections'].units[String(id)][2]
      return pct > 0 && pct < 100
    })
    expect(partial.length).toBeGreaterThan(100)
  })

  it('fixtures contain only section completion keys (no topic/other keys), so they cannot depend on unrelated state', () => {
    for (const completed of Object.values(FIXTURE_COMPLETIONS)) for (const key of completed) expect(key).toMatch(/^\d+:[a-z]+$/)
  })
})
