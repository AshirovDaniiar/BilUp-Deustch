// @vitest-environment node
// Deliberately imports NOTHING that registers A2 or B1 content: the levels stay unloaded, exactly like the entry bundle before `loadLevelContent`.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  availableSections,
  isUnitKnown,
  requiredSectionsOf,
  sectionState,
  sectionStatus,
  unitHasContent,
  unitSectionProgress,
} from '../../src/data/availability'
import { UNIT_MANIFEST } from '../../src/data/availability/manifest'
import { isLevelContentLoaded, registerLevelContent, unitById } from '../../src/data/catalog'
import { SECTIONS } from '../../src/data/units'

type Fixture = Record<string, { units: Record<string, [number, number, number]> }>
const fixture = JSON.parse(readFileSync(join(__dirname, 'baselines/progress-fixture.json'), 'utf8')) as Fixture
const a2 = [201, 202, 243, 11, 20] // current and legacy A2
const b1 = [301, 336, 21, 32] // current and legacy B1

describe('an unloaded level is UNKNOWN, never empty (lazy loading preserved)', () => {
  it('starts with only A1 loaded', () => {
    expect([isLevelContentLoaded('A1'), isLevelContentLoaded('A2'), isLevelContentLoaded('B1')]).toEqual([true, false, false])
    expect(unitById(202)).toBeUndefined() // nothing of A2 is in the catalog yet
  })

  it('A1 is known and answers normally', () => {
    expect(isUnitKnown(1)).toBe(true)
    expect(sectionStatus(1, 'vocabulary')).toBe('ready')
    expect(unitHasContent(102)).toBe(true)
  })

  it('every section of an unloaded A2/B1 unit is unknown with count 0, required or not', () => {
    for (const id of [...a2, ...b1]) {
      expect(isUnitKnown(id), `unit ${id}`).toBe(false)
      for (const s of SECTIONS) expect(sectionState(id, s), `unit ${id}/${s}`).toMatchObject({ status: 'unknown', count: 0 })
      expect(availableSections(id)).toEqual([]) // nothing is offered from data we do not have
      expect(unitHasContent(id)).toBe(false)
    }
  })

  it('what a unit REQUIRES does not depend on loading: the manifest answers for unloaded levels', () => {
    for (const id of [...a2, ...b1]) expect(requiredSectionsOf(id)).toEqual(UNIT_MANIFEST[id].required)
    expect(requiredSectionsOf(202)).toHaveLength(4)
    expect(requiredSectionsOf(301)).toHaveLength(5)
  })

  it('progress of an unloaded unit equals the baseline fixture (the denominator is the manifest; no threshold, so nothing is judged)', () => {
    const all = new Set(SECTIONS.flatMap(s => [...a2, ...b1].map(id => `${id}:${s}`)))
    for (const id of [...a2, ...b1]) {
      const p = unitSectionProgress(id, all)
      expect([p.done, p.total, p.pct], `unit ${id}`).toEqual(fixture.all.units[String(id)])
      expect(p.known).toBe(true)
      expect(unitSectionProgress(id, new Set()).pct).toBe(0)
    }
  })

  it('a unit with a threshold that is unloaded is not counted as completed, and the result says it does not know', () => {
    // simulate a manifest with a threshold (the real one has none): derive through the pure functions
    const entry = { required: ['vocabulary', 'listening'] as const, expected: { listening: 2 } }
    return import('../../src/data/availability/derive').then(({ deriveProgress, deriveSection }) => {
      const p = deriveProgress(202, entry, new Set(['202:vocabulary', '202:listening']), s => deriveSection(entry, s, undefined))
      expect(p).toMatchObject({ done: 1, total: 2, known: false })
    })
  })

  it('an unregistered id is not "unknown": it has no content and requires nothing', () => {
    expect(requiredSectionsOf(999999)).toEqual([])
    expect(sectionState(999999, 'vocabulary')).toMatchObject({ status: 'empty', count: 0 })
  })

  it('once the level is loaded the same units become known and ready, without any change to what they require', async () => {
    const before = requiredSectionsOf(202)
    registerLevelContent('A2', (await import('../../src/data/a2/a2-content')).A2_CONTENT)
    expect(isUnitKnown(202)).toBe(true)
    expect(requiredSectionsOf(202)).toEqual(before)
    for (const s of before) expect(sectionStatus(202, s)).toBe('ready')
    expect(sectionStatus(301, 'vocabulary')).toBe('unknown') // B1 is still not loaded
  })
})
