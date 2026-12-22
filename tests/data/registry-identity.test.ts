// @vitest-environment node
/**
 * Unit identity is derived from the canonical registry (P1 / S2). Pins the behaviour of every derived selector against the values the
 * app had BEFORE the migration (the P0 baselines and the old unit-id ranges), so the rewiring cannot change identity.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { A1_CURRICULUM_TITLES, A1_LEGACY_UNITS, A1_UNITS } from '../../src/data/a1-curriculum'
import { A2_CONTENT } from '../../src/data/a2/a2-content'
import { A2_CURRICULUM_TITLES, A2_LEGACY_UNITS, A2_VISIBLE_UNITS } from '../../src/data/a2/curriculum'
import { B1_CONTENT } from '../../src/data/b1/b1-content'
import { B1_CURRICULUM_TITLES, B1_LEGACY_UNITS, B1_VISIBLE_UNITS } from '../../src/data/b1/curriculum'
import * as catalog from '../../src/data/catalog'
import { COURSE, levelOfUnitId } from '../../src/data/course'
import { buildCurriculum, unitNumber } from '../../src/data/curriculum'
import { UNIT_IDENTITIES, currentUnitIdentitiesOf, legacyUnitIdentitiesOf, registeredLevelOf, unitIdentity } from '../../src/data/registry'
import type { LanguageLevel, LearningUnit } from '../../src/data/types'
import { UNITS } from '../../src/data/units'

catalog.registerLevelContent('A2', A2_CONTENT)
catalog.registerLevelContent('B1', B1_CONTENT)

const LEVELS = ['A1', 'A2', 'B1'] as const
const baseline = (level: string) =>
  JSON.parse(readFileSync(join(__dirname, '../identity/baselines', `curriculum-${level}.json`), 'utf8')) as {
    currentUnitOrder: number[]
    units: { id: number; number: number; title: string; membership: 'current' | 'legacy'; lessons: string[] }[]
  }

describe('levelOfUnitId derives from the registry and equals the old id ranges', () => {
  // the definition used before S2, reproduced here from the (retained) level metadata
  const byRange = (unit: number): LanguageLevel | undefined =>
    Number.isInteger(unit)
      ? COURSE.levels.find(l => [l.unitIdRange, ...(l.extraUnitIdRanges ?? [])].some(([lo, hi]) => unit >= lo && unit <= hi))?.id
      : undefined

  it('gives the same level for every integer from -50 to 1000, and for non-integers', () => {
    for (let id = -50; id <= 1000; id++) expect(levelOfUnitId(id), `unit ${id}`).toBe(byRange(id))
    for (const x of [1.5, NaN, Infinity, -0.5]) expect(levelOfUnitId(x)).toBeUndefined()
  })

  it('the level id ranges and the registry describe exactly the same unit ids', () => {
    for (const level of LEVELS) {
      const c = COURSE.levels.find(l => l.id === level)!
      const fromRanges = [c.unitIdRange, ...(c.extraUnitIdRanges ?? [])].flatMap(([lo, hi]) =>
        Array.from({ length: hi - lo + 1 }, (_, i) => lo + i),
      )
      const fromRegistry = UNIT_IDENTITIES.filter(r => r.level === level).map(r => r.id)
      expect([...fromRegistry].sort((a, b) => a - b)).toEqual(fromRanges.sort((a, b) => a - b))
    }
  })

  it('every registered id resolves through unitIdentity and registeredLevelOf', () => {
    for (const r of UNIT_IDENTITIES) {
      expect(unitIdentity(r.id)).toBe(r)
      expect(registeredLevelOf(r.id)).toBe(r.level)
    }
    expect(unitIdentity(101)).toBeUndefined()
    expect(unitIdentity(139)).toBeUndefined()
  })
})

describe('the curriculum builders derive current and legacy units from the registry', () => {
  it('the titles lists are the registry titles, in order', () => {
    expect([...A1_CURRICULUM_TITLES]).toEqual(currentUnitIdentitiesOf('A1').map(r => r.titleDe))
    expect([...A2_CURRICULUM_TITLES]).toEqual(currentUnitIdentitiesOf('A2').map(r => r.titleDe))
    expect([...B1_CURRICULUM_TITLES]).toEqual(currentUnitIdentitiesOf('B1').map(r => r.titleDe))
  })

  it('unitsOfLevel is the registry current units in curriculum order (the same arrays as before)', () => {
    expect(catalog.unitsOfLevel('A1')).toBe(A1_UNITS)
    expect(catalog.unitsOfLevel('A2')).toBe(A2_VISIBLE_UNITS)
    expect(catalog.unitsOfLevel('B1')).toBe(B1_VISIBLE_UNITS)
    for (const level of LEVELS) {
      expect(catalog.unitsOfLevel(level).map(u => u.id)).toEqual(currentUnitIdentitiesOf(level).map(r => r.id))
      expect(catalog.unitsOfLevel(level).map(unitNumber)).toEqual(currentUnitIdentitiesOf(level).map(r => r.number))
      expect(catalog.unitsOfLevel(level).map(u => u.title)).toEqual(currentUnitIdentitiesOf(level).map(r => r.titleDe))
    }
  })

  it('legacy units are exactly the registry legacy records, in the same order, and unit 1 is not among them', () => {
    expect(A1_LEGACY_UNITS.map(u => u.id)).toEqual(legacyUnitIdentitiesOf('A1').map(r => r.id))
    expect(A2_LEGACY_UNITS.map(u => u.id)).toEqual(legacyUnitIdentitiesOf('A2').map(r => r.id))
    expect(B1_LEGACY_UNITS.map(u => u.id)).toEqual(legacyUnitIdentitiesOf('B1').map(r => r.id))
    expect(A1_LEGACY_UNITS.some(u => u.id === 1)).toBe(false)
    expect(UNIT_IDENTITIES.filter(r => r.track === 'legacy')).toHaveLength(31)
    expect(UNIT_IDENTITIES.filter(r => r.track === 'current')).toHaveLength(117)
  })

  it('unit 1 is one object: current, and it is the legacy UNITS entry itself (content and progress keys untouched)', () => {
    expect(A1_UNITS[0]).toBe(UNITS[0])
    expect(catalog.allUnits.filter(u => u.id === 1)).toHaveLength(1)
    expect(catalog.allUnits.filter(u => u.id === 1)[0]).toBe(UNITS[0])
    expect(catalog.isCurrentUnitId(1)).toBe(true)
    expect(catalog.isLegacyUnitId(1)).toBe(false)
    expect(catalog.legacyUnitsOf('A1').some(u => u.id === 1)).toBe(false)
  })

  it('the legacy objects are the authored ones, unchanged and still addressable by id', () => {
    for (const u of UNITS.filter(x => x.id !== 1)) expect(catalog.unitById(u.id)).toBe(u)
    for (const level of LEVELS)
      for (const r of legacyUnitIdentitiesOf(level)) expect(catalog.unitById(r.id), `legacy ${r.id}`).toBeDefined()
    expect(catalog.legacyUnitsOf('A2').map(u => u.id)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
    expect(catalog.legacyUnitsOf('B1').map(u => u.id)).toEqual([21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32])
  })

  it('a unit the registry does not know is rejected, never silently classified', () => {
    const stray = { id: 999, level: 'A1', title: 'Fremd', subtitle: { ru: '' }, icon: '·', grammarIds: [] } as LearningUnit
    expect(() => buildCurriculum('A1', [stray])).toThrow(/no record in the curriculum registry/)
  })

  it('containers carry the registry id, number, level and title, and take grammar by unit id only', () => {
    const built = buildCurriculum('A1', [], { 102: ['sein-haben'] }, { 102: { 'sein-haben': 'part' } })
    const u = built.units.find(x => x.id === 102)!
    expect(u).toMatchObject({
      id: 102,
      number: 2,
      level: 'A1',
      title: 'Wer bin ich?',
      grammarIds: ['sein-haben'],
      grammarPartial: { 'sein-haben': 'part' },
    })
    expect(built.units.find(x => x.id === 103)!.grammarIds).toEqual([])
    expect(built.legacyUnits).toEqual([])
  })
})

describe('identity is unchanged from the P0 baselines', () => {
  for (const level of LEVELS)
    it(`${level}: current order, membership, numbers, titles and grammar references`, () => {
      const b = baseline(level)
      expect(catalog.unitsOfLevel(level).map(u => u.id)).toEqual(b.currentUnitOrder)
      const mine = catalog.allUnits.filter(u => levelOfUnitId(u.id) === level).sort((a, c) => a.id - c.id)
      expect(mine.map(u => u.id)).toEqual(b.units.map(u => u.id))
      for (const row of b.units) {
        const u = catalog.unitById(row.id)!
        expect(unitNumber(u)).toBe(row.number)
        expect(u.title).toBe(row.title)
        expect(u.grammarIds).toEqual(row.lessons)
        expect(catalog.isCurrentUnitId(row.id)).toBe(row.membership === 'current')
        expect(catalog.isLegacyUnitId(row.id)).toBe(row.membership === 'legacy')
      }
    })

  it('allUnits is A1, A2, B1 in registry order with each id once', () => {
    expect(catalog.allUnits.map(u => u.id)).toEqual(UNIT_IDENTITIES.map(r => r.id))
    expect(new Set(catalog.allUnits.map(u => u.id)).size).toBe(148)
  })
})
