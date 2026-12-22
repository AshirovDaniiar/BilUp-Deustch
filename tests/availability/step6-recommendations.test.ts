// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { currentConceptIds, isConceptCurrent } from '../../src/data/availability'
import { grammarIndex, grammarOf, levelOfUnit } from '../../src/data/catalog'
import type { LanguageLevel, Mistake, UserProgress } from '../../src/data/types'
import { recommendations, weakConcepts } from '../../src/features/progress/stats'
import { defaultProgress } from '../../src/storage/defaults'
import './progress-fixture' // registers A2 and B1

const state = (mistakes: Mistake[]): UserProgress => ({ ...defaultProgress(), mistakes })
const mistakes = (concept: string, n: number, from = 1): Mistake[] =>
  Array.from({ length: n }, (_, i) => ({ at: from + i, kind: 'grammar', ref: 'x', concept }))
const weakIds = (s: UserProgress, level: LanguageLevel) =>
  recommendations(s, level)
    .filter(r => r.id.startsWith('weak-'))
    .map(r => r.id)

const levelLessons = (level: LanguageLevel) => grammarOf(level).map(g => g.id)
const current = (level: LanguageLevel) => levelLessons(level).filter(isConceptCurrent)
const legacyOnly = (level: LanguageLevel) => levelLessons(level).filter(id => !isConceptCurrent(id))

describe('weak-concept recommendations: lessons of the current curriculum only', () => {
  it('there are legacy-only lessons in every level to test with', () => {
    for (const l of ['A1', 'A2', 'B1'] as const) expect(legacyOnly(l).length, l).toBeGreaterThan(0)
  })

  it('a weak LEGACY-ONLY lesson is not recommended, in A1, A2 and B1', () => {
    for (const level of ['A1', 'A2', 'B1'] as const) {
      const id = legacyOnly(level)[0]
      const s = state(mistakes(id, 3))
      expect(levelOfUnit(grammarIndex.get(id)!.unit)).toBe(level)
      expect(weakConcepts(s, 2, level)).toEqual([{ id, n: 3 }]) // the evidence is still there ...
      expect(weakIds(s, level), level).toEqual([]) // ... but it is not offered
    }
  })

  it('a weak CURRENT lesson is still recommended, with the same id, key, argument and route as before', () => {
    for (const level of ['A1', 'A2', 'B1'] as const) {
      const id = current(level)[0]
      const c = grammarIndex.get(id)!
      const rec = recommendations(state(mistakes(id, 3)), level).find(r => r.id === `weak-${id}`)
      expect(rec, level).toEqual({
        id: `weak-${id}`,
        icon: '🧪',
        key: 'rec_practice',
        arg: c.title.de ?? c.title.ru,
        to: `/learn/topic/${id}`,
      })
    }
  })

  it('a SHARED lesson (several current units) and a legacy-owned lesson referenced by a current unit are still recommended', () => {
    expect(weakIds(state(mistakes('articles', 2)), 'A1')).toEqual(['weak-articles'])
    expect(grammarIndex.get('regular-verbs')!.unit).toBeLessThan(100) // owned by a legacy unit
    expect(weakIds(state(mistakes('regular-verbs', 2)), 'A1')).toEqual(['weak-regular-verbs'])
  })

  it('ordering and scoring of the eligible lessons are those of weakConcepts: most mistakes first, at most two', () => {
    const [legacy] = legacyOnly('A1')
    const [x, y, z] = current('A1')
    const s = state([...mistakes(z, 2, 1), ...mistakes(y, 3, 10), ...mistakes(x, 4, 20), ...mistakes(legacy, 5, 30)])
    expect(weakConcepts(s, 2, 'A1').map(w => w.id)).toEqual([legacy, x, y, z]) // legacy has the most mistakes
    // the legacy-only lesson is skipped; the next two weak current lessons take the places, in weakConcepts order
    expect(weakIds(s, 'A1')).toEqual([`weak-${x}`, `weak-${y}`])
  })

  it('when every weak lesson is eligible the result equals the original rule (first two of weakConcepts)', () => {
    const [a, b, c] = current('B1')
    const s = state([...mistakes(a, 2, 1), ...mistakes(b, 4, 10), ...mistakes(c, 3, 20)])
    const old = weakConcepts(s, 2, 'B1')
      .slice(0, 2)
      .map(w => `weak-${w.id}`)
    expect(weakIds(s, 'B1')).toEqual(old)
    expect(old).toEqual([`weak-${b}`, `weak-${c}`])
  })

  it('every other recommendation is unchanged (article drill, due words, listening), and their order stays', () => {
    const arts = Array.from({ length: 4 }, (_, i) => ({ at: 100 + i, kind: 'article' as const, ref: `art-v1-${i}` }))
    const [legacy] = legacyOnly('A1')
    const [x] = current('A1')
    const s = state([...arts, ...mistakes(legacy, 3, 1), ...mistakes(x, 2, 10)])
    const ids = recommendations(s, 'A1').map(r => r.id)
    expect(ids[0]).toBe('articles')
    expect(ids).toContain(`weak-${x}`)
    expect(ids.some(id => id === `weak-${legacy}`)).toBe(false)
  })

  it('reads only: the mistake list and the completion keys are not changed', () => {
    const [legacy] = legacyOnly('A1')
    const s = { ...state(mistakes(legacy, 3)), completed: [`topic:${legacy}`, '1:vocabulary'], xp: 42 }
    const before = JSON.stringify(s)
    recommendations(s, 'A1')
    expect(JSON.stringify(s)).toBe(before)
  })

  it('weakConcepts itself is unchanged (the progress page still lists every weak concept, legacy-only included)', () => {
    const [legacy] = legacyOnly('A1')
    expect(weakConcepts(state(mistakes(legacy, 2)), 2, 'A1')).toEqual([{ id: legacy, n: 2 }])
    expect(currentConceptIds().has(legacy)).toBe(false)
  })
})
