// @vitest-environment node
// Imports NOTHING that registers A2 or B1: both stay unloaded, as in the entry bundle before `loadLevelContent`.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isLevelContentLoaded } from '../../src/data/catalog'
import { SECTIONS } from '../../src/data/units'
import { levelProgress, requiredSections, unitHasContent, unitProgress } from '../../src/features/progress/stats'
import { defaultProgress } from '../../src/storage/defaults'

type Fixture = Record<string, { units: Record<string, [number, number, number]> }>
const fixture = JSON.parse(readFileSync(join(__dirname, 'baselines/progress-fixture.json'), 'utf8')) as Fixture
const withCompleted = (completed: readonly string[]) => ({ ...defaultProgress(), completed: [...completed] })
const unloaded = [201, 202, 243, 11, 20, 301, 336, 21, 32]

describe('stats.ts with A2 and B1 NOT loaded: unknown is not empty', () => {
  it('the levels really are unloaded', () => {
    expect([isLevelContentLoaded('A2'), isLevelContentLoaded('B1')]).toEqual([false, false])
  })

  it('requiredSections still names the manifest sections (it does not collapse to [])', () => {
    for (const id of unloaded) expect(requiredSections(id).length, `unit ${id}`).toBeGreaterThan(0)
    expect(requiredSections(202)).toHaveLength(4)
    expect(requiredSections(301)).toHaveLength(5)
  })

  it('unitProgress of an unloaded unit equals the baseline: no false zero (0/0) and no false completion', () => {
    for (const [name, completed] of Object.entries(fixture).map(([n]) => [n, readCompleted(n)] as const)) {
      const s = withCompleted(completed)
      for (const id of unloaded) {
        const p = unitProgress(s, id)
        expect([p.done, p.total, p.pct], `${name}: unit ${id}`).toEqual(fixture[name].units[String(id)])
      }
    }
    expect(unitProgress(withCompleted([]), 202)).toEqual({ done: 0, total: 4, pct: 0 })
  })

  it('unitHasContent is false for an unloaded unit (unknown), which is not a claim that the unit is empty', () => {
    expect(unitHasContent(202)).toBe(false)
    expect(unitHasContent(1)).toBe(true) // A1 is always loaded
  })

  it('levelProgress of an unloaded level is unchanged (the level lists no units yet), and A1 is unaffected', () => {
    const s = withCompleted(SECTIONS.flatMap(sec => [201, 301, 11, 21].map(id => `${id}:${sec}`)))
    expect(levelProgress(s, 'A2')).toBe(0)
    expect(levelProgress(s, 'B1')).toBe(0)
    expect(levelProgress(withCompleted([]), 'A1')).toBe(0)
  })
})

// the seven fixture states are rebuilt from the same rules as progress-fixture.ts, without importing it (that file registers A2 and B1)
function readCompleted(name: string): string[] {
  const ids = Object.keys(fixture.empty.units).map(Number)
  const pick: Record<string, (i: number) => boolean> = {
    empty: () => false,
    all: () => true,
    'even-sections': i => i % 2 === 0,
    'odd-sections': i => i % 2 === 1,
    'all-but-test': i => SECTIONS[i] !== 'test',
    'first-three': i => i < 3,
    'vocabulary-only': i => SECTIONS[i] === 'vocabulary',
  }
  return ids.flatMap(id => SECTIONS.filter((_, i) => pick[name](i)).map(s => `${id}:${s}`))
}
