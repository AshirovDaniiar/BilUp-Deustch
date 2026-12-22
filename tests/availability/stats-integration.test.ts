// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { grammarIndex, unitById } from '../../src/data/catalog'
import { UNIT_IDENTITIES } from '../../src/data/registry/selectors'
import { SECTIONS } from '../../src/data/units'
import { levelProgress, requiredSections, unitHasContent, unitProgress } from '../../src/features/progress/stats'
import { defaultProgress } from '../../src/storage/defaults'
import { FIXTURE_COMPLETIONS, FIXTURE_UNIT_IDS, type FixtureSnapshot } from './progress-fixture' // registers A2 and B1

const fixture = JSON.parse(readFileSync(join(__dirname, 'baselines/progress-fixture.json'), 'utf8')) as Record<string, FixtureSnapshot>
const baselineSections = new Map(
  ['A1', 'A2', 'B1'].flatMap(l =>
    (
      JSON.parse(readFileSync(join(__dirname, `../identity/baselines/curriculum-${l}.json`), 'utf8')) as {
        units: { id: number; sections: string }[]
      }
    ).units.map(u => [u.id, u.sections] as const),
  ),
)
const withCompleted = (completed: readonly string[]) => ({ ...defaultProgress(), completed: [...completed] })

describe('stats.ts over the availability module (S4.2 step 3)', () => {
  it('requiredSections equals the original P0 baseline for all 148 units', () => {
    expect(FIXTURE_UNIT_IDS).toHaveLength(148)
    for (const id of FIXTURE_UNIT_IDS) expect(requiredSections(id).join(' '), `unit ${id}`).toBe(baselineSections.get(id))
  })

  it('requiredSections returns a fresh array each time, so callers cannot change the manifest', () => {
    const a = requiredSections(1)
    a.pop()
    expect(requiredSections(1)).toHaveLength(9)
    expect(requiredSections(1)).toEqual([...SECTIONS])
  })

  it('unitProgress keeps its exact shape { done, total, pct } and answers the stored fixture for every unit and state', () => {
    for (const [name, completed] of Object.entries(FIXTURE_COMPLETIONS)) {
      const s = withCompleted(completed)
      for (const id of FIXTURE_UNIT_IDS) {
        const p = unitProgress(s, id)
        expect(Object.keys(p).sort()).toEqual(['done', 'pct', 'total'])
        expect([p.done, p.total, p.pct], `${name}: unit ${id}`).toEqual(fixture[name].units[String(id)])
      }
      for (const level of ['A1', 'A2', 'B1'] as const)
        expect(levelProgress(s, level), `${name}: ${level}`).toBe(fixture[name].levels[level])
    }
  })

  it('unitHasContent is true for all 148 loaded units', () => {
    for (const id of FIXTURE_UNIT_IDS) expect(unitHasContent(id), `unit ${id}`).toBe(true)
  })

  it('unit 127 is unchanged: its grammarPartial metadata does not lower its progress', () => {
    expect(Object.keys(unitById(127)!.grammarPartial ?? {}).length).toBeGreaterThan(0)
    const all = SECTIONS.map(s => `127:${s}`)
    expect(unitProgress(withCompleted(all), 127)).toEqual({ done: 5, total: 5, pct: 100 })
    expect(unitProgress(withCompleted(['127:grammar']), 127)).toEqual({ done: 1, total: 5, pct: 20 })
    expect(unitProgress(withCompleted([]), 127)).toEqual({ done: 0, total: 5, pct: 0 })
    expect([unitProgress(withCompleted(all), 127).done, unitProgress(withCompleted(all), 127).total]).toEqual(
      fixture.all.units['127'].slice(0, 2),
    )
  })

  it("shared grammar attribution is unchanged: a lesson, a topic key or another unit's key never completes this unit", () => {
    for (const [lesson, other] of [
      ['articles', 110],
      ['sein-haben', 104],
      ['nominativ', 121],
    ] as const) {
      expect(grammarIndex.get(lesson)!.unit).toBe(1)
      const s = withCompleted([`topic:${lesson}`, '1:grammar'])
      expect(unitProgress(s, other).done).toBe(0)
      expect(unitProgress(s, 1).done).toBe(1)
      expect(unitProgress(withCompleted([`${other}:grammar`]), 1).done).toBe(0)
      expect(unitProgress(withCompleted([`${other}:grammar`]), other).done).toBe(1)
    }
  })

  it('legacy units keep their own progress and stay out of every level percentage', () => {
    const legacy = UNIT_IDENTITIES.filter(u => u.track === 'legacy').map(u => u.id)
    expect(legacy).toHaveLength(31)
    const only = withCompleted(legacy.flatMap(id => SECTIONS.map(s => `${id}:${s}`)))
    for (const id of legacy) expect(unitProgress(only, id).pct, `legacy unit ${id}`).toBe(100)
    for (const level of ['A1', 'A2', 'B1'] as const) expect(levelProgress(only, level), level).toBe(0)
  })

  it('completion keys, XP and storage are only read, never written: the state object is not changed', () => {
    const s = withCompleted(FIXTURE_COMPLETIONS.all)
    const before = JSON.stringify(s)
    for (const id of FIXTURE_UNIT_IDS) unitProgress(s, id)
    levelProgress(s, 'A1')
    expect(JSON.stringify(s)).toBe(before)
  })
})
