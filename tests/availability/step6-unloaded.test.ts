// @vitest-environment node
// Imports NOTHING that registers A2 or B1: both levels stay unloaded, as in the entry bundle before `loadLevelContent`.
import { describe, expect, it } from 'vitest'
import { currentConceptIds, currentUnitIds, isConceptCurrent } from '../../src/data/availability'
import { UNIT_RECORDS } from '../../src/data/registry/records'
import { currentConceptsFromRecords } from '../../scripts/availability/concepts-source'
import { isLevelContentLoaded } from '../../src/data/catalog'
import { badges, completedCurrentTopics, completedTopics, requiredSections } from '../../src/features/progress/stats'
import { defaultProgress } from '../../src/storage/defaults'

const earned = (completed: string[], id: string) => badges({ ...defaultProgress(), completed }).find(b => b.id === id)!.earned
const keys = (id: number) => requiredSections(id).map(s => `${id}:${s}`)

describe('badges with A2 and B1 NOT loaded: unknown is not "no progress"', () => {
  it('the levels really are unloaded', () => {
    expect([isLevelContentLoaded('A2'), isLevelContentLoaded('B1')]).toEqual([false, false])
  })

  it('the unit badge is judged from the manifest, so a finished A2 or B1 current unit earns it without any loaded content', () => {
    expect(currentUnitIds()).toHaveLength(117)
    expect(earned(keys(202), 'unit')).toBe(true)
    expect(earned(keys(301), 'unit')).toBe(true)
    expect(earned(keys(202).slice(1), 'unit')).toBe(false)
  })

  it('a finished legacy A2 / B1 unit does not earn it, loaded or not', () => {
    expect(earned(keys(11), 'unit')).toBe(false)
    expect(earned(keys(21), 'unit')).toBe(false)
  })

  it('A1 behaves exactly as when everything is loaded', () => {
    expect(earned(keys(1), 'unit')).toBe(true)
    expect(earned(keys(3), 'unit')).toBe(false) // legacy A1
  })

  it('the current lesson set is the same with A2 and B1 unloaded as with everything loaded (it is generated, not derived from loaded units)', () => {
    const current = currentConceptIds()
    expect(current).toEqual(new Set(currentConceptsFromRecords(UNIT_RECORDS)))
    expect(current.size).toBe(66)
    for (const id of ['articles', 'a2-perfekt-erfahrungen', 'b1-praeteritum-regelmaessig-unregelmaessig'])
      expect(isConceptCurrent(id), id).toBe(true)
    expect(isConceptCurrent('a2-perfekt-erfahrungen')).toBe(true) // a2 lesson, level not loaded
  })

  it('the Grammar badge counts finished A2 and B1 current lessons although neither level is loaded; the global total is unaffected', () => {
    const lessons = ['a2-perfekt-erfahrungen', 'a2-reflexive-verben', 'b1-praeteritum-regelmaessig-unregelmaessig', 'articles', 'nominativ']
    const s = { ...defaultProgress(), completed: lessons.map(l => `topic:${l}`) }
    expect(completedTopics(s)).toBe(5)
    expect(completedCurrentTopics(s)).toBe(5)
    expect(earned(s.completed, 'grammar5')).toBe(true)
    expect(earned(s.completed.slice(1), 'grammar5')).toBe(false) // four are not enough: the threshold is unchanged
  })

  it('legacy-only A2 lessons still do not count while their level is unloaded', () => {
    const legacyOnly = ['a2-sollen-duerfen', 'a2-hoefliche-bitten', 'a2-ordinalzahlen-datum']
    const s = { ...defaultProgress(), completed: legacyOnly.map(l => `topic:${l}`) }
    for (const l of legacyOnly) expect(isConceptCurrent(l), l).toBe(false)
    expect(completedCurrentTopics(s)).toBe(0)
  })
})
