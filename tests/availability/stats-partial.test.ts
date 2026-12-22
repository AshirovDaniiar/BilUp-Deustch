// @vitest-environment node
// A manifest that EXPECTS more merksätze than unit 202 has: its merksätze section is partial.
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../src/data/availability/manifest', async importOriginal => {
  const original = await importOriginal<typeof import('../../src/data/availability/manifest')>()
  return { UNIT_MANIFEST: { ...original.UNIT_MANIFEST, 202: { ...original.UNIT_MANIFEST[202], expected: { merksaetze: 99 } } } }
})

import './progress-fixture' // registers A2 and B1
import { levelProgress, unitProgress } from '../../src/features/progress/stats'
import { sectionStatus } from '../../src/data/availability'
import { SECTIONS } from '../../src/data/units'
import { defaultProgress } from '../../src/storage/defaults'

const withCompleted = (completed: readonly string[]) => ({ ...defaultProgress(), completed: [...completed] })

describe('stats.ts with a partial required section', () => {
  it('the section is partial, reachable content stays, and its stored key does not count: the unit cannot reach 100 %', () => {
    expect(sectionStatus(202, 'merksaetze')).toBe('partial')
    expect(sectionStatus(202, 'vocabulary')).toBe('ready')
    const all = withCompleted(SECTIONS.map(s => `202:${s}`))
    expect(unitProgress(all, 202)).toEqual({ done: 3, total: 4, pct: 75 })
  })

  it('the denominator does not change, other units are unaffected, and the level is lower than with a ready section', () => {
    expect(unitProgress(withCompleted([]), 202).total).toBe(4)
    expect(unitProgress(withCompleted(SECTIONS.map(s => `203:${s}`)), 203).pct).toBe(100)
    expect(levelProgress(withCompleted(SECTIONS.flatMap(s => Array.from({ length: 43 }, (_, i) => `${201 + i}:${s}`))), 'A2')).toBeLessThan(
      100,
    )
  })

  it('completion keys are not rewritten: the key of the partial section is simply not counted', () => {
    const s = withCompleted(['202:merksaetze'])
    expect(unitProgress(s, 202).done).toBe(0)
    expect(s.completed).toEqual(['202:merksaetze'])
  })
})
