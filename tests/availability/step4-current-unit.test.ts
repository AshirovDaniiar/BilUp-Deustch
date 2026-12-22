// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isCurrentUnitId, isLegacyUnitId, unitsOfLevel, vocabularyForUnit } from '../../src/data/catalog'
import type { LanguageLevel } from '../../src/data/types'
import { SECTIONS } from '../../src/data/units'
import { currentUnit, unitProgress } from '../../src/features/progress/stats'
import { defaultProgress } from '../../src/storage/defaults'
import { FIXTURE_COMPLETIONS } from './progress-fixture' // registers A2 and B1

const LEVELS: LanguageLevel[] = ['A1', 'A2', 'B1']
const baseline = JSON.parse(readFileSync(join(__dirname, 'baselines/home-learn.json'), 'utf8')) as Record<string, unknown>
const stateOf = (completed: readonly string[]) => ({ ...defaultProgress(), completed: [...completed] })

/** The selection rule BEFORE step 4, written out independently: content-based vocabulary check instead of the availability module. */
function oldCurrentUnit(completed: readonly string[], level: LanguageLevel) {
  const s = stateOf(completed)
  const authored = unitsOfLevel(level).filter(u => vocabularyForUnit(u.id).length > 0)
  return authored.find(u => unitProgress(s, u.id).pct < 100) ?? authored[authored.length - 1]
}

const states = (level: LanguageLevel): Record<string, readonly string[]> => {
  const units = unitsOfLevel(level)
  const done = (n: number) => units.slice(0, n).flatMap(u => SECTIONS.map(s => `${u.id}:${s}`))
  return {
    ...FIXTURE_COMPLETIONS,
    'first-1': done(1),
    'first-5': done(5),
    'first-20': done(20),
    'all-but-last': done(units.length - 1),
    everything: done(units.length),
  }
}

describe('currentUnit over the availability module (S4.2 step 4)', () => {
  it('returns the same unit as the old content-based rule for every level and every fixture / progression state', () => {
    for (const level of LEVELS)
      for (const [name, completed] of Object.entries(states(level))) {
        expect(currentUnit(stateOf(completed), level)?.id, `${level} ${name}`).toBe(oldCurrentUnit(completed, level)?.id)
      }
  })

  it('equals what the recorded pre-change baseline says, for all 3 levels × 12 states', () => {
    for (const level of LEVELS)
      for (const name of Object.keys(states(level)).filter(n => `currentUnit ${level} ${n}` in baseline))
        expect(currentUnit(stateOf(states(level)[name]), level)?.id, `${level} ${name}`).toBe(baseline[`currentUnit ${level} ${name}`])
    expect(Object.keys(baseline).filter(k => k.startsWith('currentUnit '))).toHaveLength(36)
  })

  it('selection order: the first unfinished unit of the current curriculum, else the last one', () => {
    for (const level of LEVELS) {
      const order = unitsOfLevel(level).map(u => u.id)
      expect(currentUnit(stateOf([]), level)?.id).toBe(order[0])
      expect(currentUnit(stateOf(states(level)['first-5']), level)?.id).toBe(order[5])
      expect(currentUnit(stateOf(states(level).everything), level)?.id).toBe(order[order.length - 1])
    }
  })

  it('only CURRENT units are ever selected: no legacy unit, whatever is completed', () => {
    for (const level of LEVELS)
      for (const [name, completed] of Object.entries(states(level))) {
        const id = currentUnit(stateOf(completed), level)?.id
        expect(id !== undefined && isCurrentUnitId(id) && !isLegacyUnitId(id), `${level} ${name}: ${id}`).toBe(true)
      }
    // legacy progress alone moves nothing
    const legacyDone = Array.from({ length: 31 }, (_, i) => i + 2).flatMap(id => SECTIONS.map(s => `${id}:${s}`))
    expect(currentUnit(stateOf(legacyDone), 'A1')?.id).toBe(1)
  })

  it('the legacy one-argument form still means A1 and always returns a unit', () => {
    expect(currentUnit(stateOf([])).id).toBe(1)
  })
})

describe('legacy content does not leak into the current learning path (recorded Home and Learn output)', () => {
  const unitIdOf = (where: string) => Number(/Юнит (\d+)/.exec(where)?.[1])

  it('the Home resume card always names a current unit, in every level and state', () => {
    const homes = Object.entries(baseline).filter(([k]) => k.startsWith('home '))
    expect(homes).toHaveLength(36)
    for (const [key, v] of homes) {
      const id = unitIdOf((v as { where: string[] }).where[0])
      expect(isCurrentUnitId(id), `${key}: unit ${id}`).toBe(true)
    }
  })

  it('every resume link points at the unit shown, or at a lab / lesson, never at a legacy unit page', () => {
    for (const [key, v] of Object.entries(baseline).filter(([k]) => k.startsWith('home '))) {
      const href = (v as { href: string }).href
      const m = /\/learn\/unit\/(\d+)/.exec(href) ?? /unit=(\d+)/.exec(href)
      if (m) expect(isCurrentUnitId(Number(m[1])), `${key}: ${href}`).toBe(true)
    }
  })

  it('the Learn lists hold exactly the current curriculum of each level, in order (38 / 43 / 36), never a legacy unit', () => {
    const expected: Record<string, number> = { A1: 38, A2: 43, B1: 36 }
    for (const [key, v] of Object.entries(baseline).filter(([k]) => k.startsWith('learn '))) {
      const level = key.split(' ')[1] as LanguageLevel
      const hrefs = (v as { href: string }[]).map(c => Number(c.href.split('/').pop()))
      expect(hrefs, key).toEqual(unitsOfLevel(level).map(u => u.id))
      expect(hrefs).toHaveLength(expected[level])
      expect(hrefs.some(isLegacyUnitId), key).toBe(false)
    }
  })
})
