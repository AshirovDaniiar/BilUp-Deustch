// @vitest-environment node
/**
 * Registry unit records (P1 / S1): parity with the CURRENT curriculum sources, the P0 identity baselines and the id ledger.
 * The records are compared with the live data (catalog, course, plans), never with retyped values.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { A2_CONTENT } from '../../src/data/a2/a2-content'
import { A2_UNIT_PLAN } from '../../src/data/a2/registry'
import { B1_CONTENT } from '../../src/data/b1/b1-content'
import { B1_UNIT_PLAN } from '../../src/data/b1/registry'
import * as catalog from '../../src/data/catalog'
import { COURSE, levelOfUnitId } from '../../src/data/course'
import { unitNumber } from '../../src/data/curriculum'
import { CEFR_LEVELS, UNIT_RECORDS, derivedUnitKey, validateUnitRecords, type UnitRecord } from '../../src/data/registry'
import { parse } from '../../scripts/identity/ledger'

catalog.registerLevelContent('A2', A2_CONTENT)
catalog.registerLevelContent('B1', B1_CONTENT)

const LEVELS = ['A1', 'A2', 'B1'] as const
const root = join(__dirname, '../..')
const baseline = (level: string) => JSON.parse(readFileSync(join(root, 'tests/identity/baselines', `curriculum-${level}.json`), 'utf8'))
const byId = new Map(UNIT_RECORDS.map(r => [r.id, r]))

describe('registry unit records: totals and identity', () => {
  it('has exactly 148 unique records, 117 current and 31 legacy', () => {
    expect(UNIT_RECORDS).toHaveLength(148)
    expect(byId.size).toBe(148)
    expect(UNIT_RECORDS.filter(r => r.track === 'current')).toHaveLength(117)
    expect(UNIT_RECORDS.filter(r => r.track === 'legacy')).toHaveLength(31)
  })

  it('represents the reused A1 unit 1 exactly once, as current', () => {
    const ones = UNIT_RECORDS.filter(r => r.id === 1)
    expect(ones).toHaveLength(1)
    expect(ones[0]).toMatchObject({ level: 'A1', track: 'current', number: 1, position: 1, titleDe: 'Hallo & Ich' })
  })

  it('invents nothing for B2, C1 and C2 and uses only registered levels', () => {
    expect(UNIT_RECORDS.every(r => (LEVELS as readonly string[]).includes(r.level))).toBe(true)
    expect(CEFR_LEVELS).toContain('C2')
    expect(COURSE.levels.map(l => l.id)).toEqual([...LEVELS])
  })

  it('passes the registry consistency rules', () => {
    expect(validateUnitRecords(UNIT_RECORDS)).toEqual([])
  })

  it('every record is active (legacy stays active, nothing is archived or planned)', () => {
    expect(UNIT_RECORDS.every(r => r.status === 'active')).toBe(true)
  })
})

describe('registry unit records: keys', () => {
  const keyed = UNIT_RECORDS.filter(r => catalog.unitById(r.id)?.key !== undefined)

  it('keeps all 22 existing keys exactly, and they equal the approved A2/B1 plans', () => {
    expect(keyed).toHaveLength(22)
    for (const r of keyed) expect(r.key, `unit ${r.id}`).toBe(catalog.unitById(r.id)!.key)
    const plans = [...A2_UNIT_PLAN, ...B1_UNIT_PLAN]
    expect(plans).toHaveLength(22)
    for (const p of plans) expect(byId.get(p.id)?.key, `plan ${p.id}`).toBe(p.key)
  })

  it('gives the other 126 units the approved derived key, and nothing else', () => {
    const fresh = UNIT_RECORDS.filter(r => !keyed.includes(r))
    expect(fresh).toHaveLength(126)
    for (const r of fresh) expect(r.key, `unit ${r.id}`).toBe(derivedUnitKey(r.level, r.id))
    expect(byId.get(1)!.key).toBe('a1-u001')
    expect(byId.get(102)!.key).toBe('a1-u102')
    expect(byId.get(201)!.key).toBe('a2-u201')
    expect(byId.get(301)!.key).toBe('b1-u301')
  })

  it('has 148 distinct keys, and does not put the new keys on the learning units yet', () => {
    expect(new Set(UNIT_RECORDS.map(r => r.key)).size).toBe(148)
    for (const u of catalog.allUnits) if (u.key !== undefined) expect(u.key).toBe(byId.get(u.id)!.key)
    expect(catalog.allUnits.filter(u => u.key !== undefined)).toHaveLength(22)
  })

  it('the rules reject a duplicate key, a wrong derived key, a wrong level prefix and a bad form', () => {
    const base = byId.get(102)!
    const rules = (...rs: UnitRecord[]) => validateUnitRecords(rs).map(p => p.rule)
    expect(rules(base, { ...base, id: 999 })).toContain('key-duplicate')
    expect(rules({ ...base, key: 'a1-u103' })).toContain('key-derived')
    expect(rules({ ...base, key: 'a2-u102' })).toContain('key-level')
    expect(rules({ ...base, key: 'a1_Wer Bin' })).toContain('key-form')
    expect(rules(base, { ...base, key: 'a1-u777' })).toContain('id-duplicate')
  })

  it('the rules reject a repeated number within a track, a bad position and a planned unit with references', () => {
    const base = byId.get(102)!
    const other = byId.get(103)!
    const rules = (...rs: UnitRecord[]) => validateUnitRecords(rs).map(p => p.rule)
    expect(rules(base, { ...other, number: base.number })).toContain('number-duplicate')
    expect(rules({ ...base, position: undefined })).toContain('position-missing')
    expect(rules({ ...byId.get(2)!, position: 1 })).toContain('position-legacy')
    expect(rules({ ...base, position: 3 })).toContain('position-order')
    expect(rules({ ...byId.get(1)!, status: 'planned' })).toContain('planned-refs')
  })
})

describe('registry unit records: parity with the current source data', () => {
  it('lists the units in the order of catalog.allUnits', () => {
    expect(UNIT_RECORDS.map(r => r.id)).toEqual(catalog.allUnits.map(u => u.id))
  })

  for (const level of LEVELS)
    describe(level, () => {
      const current = catalog.unitsOfLevel(level)
      const mine = UNIT_RECORDS.filter(r => r.level === level)

      it('current records are exactly the listed curriculum, in order, with positions 1..n', () => {
        const cur = mine.filter(r => r.track === 'current')
        expect(cur.map(r => r.id)).toEqual(current.map(u => u.id))
        expect(cur.map(r => r.position)).toEqual(current.map((_, i) => i + 1))
      })

      it('every record equals its source unit: id, level, number, title and content references', () => {
        for (const r of mine) {
          const u = catalog.unitById(r.id)!
          expect(u, `unit ${r.id}`).toBeDefined()
          expect(r.level).toBe(u.level)
          expect(r.number).toBe(unitNumber(u))
          expect(r.titleDe).toBe(u.title)
          expect(levelOfUnitId(r.id)).toBe(level)
          expect(r.refs.grammar).toEqual(u.grammarIds)
          expect(r.refs.grammarPartial).toEqual(u.grammarPartial)
          expect(r.refs.grammarTopic).toBe(u.grammarTopic)
          expect(r.refs.speakingScenarioId).toBe(catalog.speakingForUnit(r.id))
          expect(r.refs.topicTestId).toBe(catalog.topicTestOfUnit(r.id)?.id)
        }
      })

      it('agrees with the P0 identity baseline (order, membership, number, title, key, lessons, speaking, test)', () => {
        const b = baseline(level)
        expect(mine.filter(r => r.track === 'current').map(r => r.id)).toEqual(b.currentUnitOrder)
        expect([...mine].sort((x, y) => x.id - y.id).map(r => r.id)).toEqual(b.units.map((u: { id: number }) => u.id))
        for (const u of b.units) {
          const r = byId.get(u.id)!
          expect(r.track, `unit ${u.id}`).toBe(u.membership)
          expect(r.number).toBe(u.number)
          expect(r.titleDe).toBe(u.title)
          expect(r.refs.grammar).toEqual(u.lessons)
          expect(r.refs.speakingScenarioId ?? null).toBe(u.speaking)
          expect(r.refs.topicTestId ?? null).toBe(u.test)
          if (u.key !== null) expect(r.key).toBe(u.key) // the baseline records only the keys the units already had
        }
      })

      it('lies inside the level id ranges', () => {
        const course = COURSE.levels.find(l => l.id === level)!
        const ranges = [course.unitIdRange, ...(course.extraUnitIdRanges ?? [])]
        for (const r of mine)
          expect(
            ranges.some(([lo, hi]) => r.id >= lo && r.id <= hi),
            `unit ${r.id}`,
          ).toBe(true)
      })
    })

  it('agrees with the id ledger (level|number|title) for every unit, and the ledger has no other unit', () => {
    const ledger = parse(readFileSync(join(root, 'id-ledger/units.jsonl'), 'utf8'))
    expect(ledger).toHaveLength(148)
    for (const e of ledger) {
      const r = byId.get(Number(e.id))!
      expect(r, `ledger id ${e.id}`).toBeDefined()
      expect(e.meaning.at(-1)).toBe(`${r.level}|${r.number}|${r.titleDe}`)
    }
  })
})
