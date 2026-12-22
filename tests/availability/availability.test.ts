// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contentProblems } from '../../scripts/availability/check'
import {
  availableSections,
  isUnitKnown,
  requiredSectionsOf,
  sectionCount,
  sectionState,
  sectionStatus,
  unitHasContent,
  unitSectionProgress,
} from '../../src/data/availability'
import { UNIT_MANIFEST } from '../../src/data/availability/manifest'
import type { UnitManifestEntry } from '../../src/data/availability/types'
import { grammarForUnit, grammarIndex, isCurrentUnitId, isLegacyUnitId, unitById } from '../../src/data/catalog'
import { UNIT_RECORDS } from '../../src/data/registry/records'
import { SECTIONS } from '../../src/data/units'
import { FIXTURE_COMPLETIONS, FIXTURE_UNIT_IDS, type FixtureSnapshot } from './progress-fixture' // registers A2 and B1
import { speakingForUnit, topicTestOfUnit } from '../../src/data/catalog'

const fixture = JSON.parse(readFileSync(join(__dirname, 'baselines/progress-fixture.json'), 'utf8')) as Record<string, FixtureSnapshot>
const ids = [...FIXTURE_UNIT_IDS]
const current = ids.filter(isCurrentUnitId)
const legacy = ids.filter(isLegacyUnitId)

describe('availability against the real content (all 148 units, every level loaded)', () => {
  it('every unit is known once its level is loaded', () => {
    for (const id of ids) expect(isUnitKnown(id), `unit ${id}`).toBe(true)
    expect(isUnitKnown(999999)).toBe(false)
  })

  it('REQUIRED sections are the manifest; each is ready (the baseline has no thresholds, so nothing is partial or empty)', () => {
    for (const id of ids) {
      expect(requiredSectionsOf(id), `unit ${id}`).toEqual(UNIT_MANIFEST[id].required)
      for (const s of requiredSectionsOf(id)) expect(sectionStatus(id, s), `unit ${id}/${s}`).toBe('ready')
    }
  })

  it('every section that is NOT required has no content at all: nothing exists outside the manifest, and nothing is optional', () => {
    for (const id of ids)
      for (const s of SECTIONS.filter(x => !requiredSectionsOf(id).includes(x))) {
        const st = sectionState(id, s)
        expect(st, `unit ${id}/${s}`).toMatchObject({ status: 'empty', count: 0, classified: false })
      }
    for (const id of ids)
      expect(SECTIONS.filter(s => sectionStatus(id, s) === 'optional' || sectionStatus(id, s) === 'partial')).toEqual([])
  })

  it('available sections equal the required sections for every unit (no section appears or disappears)', () => {
    for (const id of ids) expect(availableSections(id), `unit ${id}`).toEqual(requiredSectionsOf(id))
  })

  it('unitHasContent is true for every one of the 148 units', () => {
    for (const id of ids) expect(unitHasContent(id), `unit ${id}`).toBe(true)
  })

  it('reproduces the stored fixture EXACTLY: unitSectionProgress equals the pre-change unitProgress for every unit and every fixture state', () => {
    for (const [name, completed] of Object.entries(FIXTURE_COMPLETIONS)) {
      const keys = new Set(completed)
      for (const id of ids) {
        const p = unitSectionProgress(id, keys)
        expect([p.done, p.total, p.pct], `${name}: unit ${id}`).toEqual(fixture[name].units[String(id)])
        expect(p.known).toBe(true)
      }
    }
  })

  it('the content check passes for the real manifest and FAILS for unclassified content or a required section without content', () => {
    expect(contentProblems(UNIT_MANIFEST)).toEqual([])
    // unit 202 has merksätze: take them out of the classification and the check must object
    const without: Record<number, UnitManifestEntry> = {
      ...UNIT_MANIFEST,
      202: { required: UNIT_MANIFEST[202].required.filter(s => s !== 'merksaetze') },
    }
    expect(contentProblems(without).join('\n')).toMatch(
      /unit 202\/merksaetze: has \d+ item\(s\) but the manifest lists it neither as required nor optional/,
    )
    // unit 202 has no listening: requiring it without a threshold must fail, with a threshold (being authored) it must not
    const noListening: Record<number, UnitManifestEntry> = {
      ...UNIT_MANIFEST,
      202: { required: ['vocabulary', 'grammar', 'merksaetze', 'listening', 'reading', 'review'] },
    }
    expect(contentProblems(noListening).join('\n')).toMatch(/unit 202\/listening: required but has no content/)
    const authoring: Record<number, UnitManifestEntry> = { ...UNIT_MANIFEST, 202: { ...noListening[202], expected: { listening: 2 } } }
    expect(contentProblems(authoring).join('\n')).not.toMatch(/202\/listening/)
  })
})

describe('current versus legacy, as verified in S4.1', () => {
  const owns = (id: number, s: 'listening' | 'writing' | 'speaking' | 'test') => (sectionCount(id, s) ?? 0) > 0
  it('current units: 117; legacy: 31', () => {
    expect([current.length, legacy.length]).toEqual([117, 31])
  })

  it('no current unit except unit 1 has listening, writing, a speaking reference or a topic test: no automatic references to legacy content', () => {
    for (const id of current.filter(x => x !== 1))
      for (const s of ['listening', 'writing', 'speaking', 'test'] as const) expect(owns(id, s), `unit ${id}/${s}`).toBe(false)
    for (const s of ['listening', 'writing', 'speaking', 'test'] as const) expect(owns(1, s), `unit 1/${s}`).toBe(true)
  })

  it('the registry gives current units no speaking or topic-test reference (other than unit 1) and the catalog agrees', () => {
    for (const r of UNIT_RECORDS.filter(r => r.track === 'current' && r.id !== 1)) {
      expect(r.refs.speakingScenarioId, `unit ${r.id}`).toBeUndefined()
      expect(r.refs.topicTestId, `unit ${r.id}`).toBeUndefined()
      expect(speakingForUnit(r.id)).toBeUndefined()
      expect(topicTestOfUnit(r.id)).toBeUndefined()
    }
  })

  it('every current unit has vocabulary, merksätze and reading; the legacy units keep their listening, speaking, writing and test', () => {
    for (const id of current)
      for (const s of ['vocabulary', 'merksaetze', 'reading'] as const) expect(sectionStatus(id, s), `unit ${id}/${s}`).toBe('ready')
    for (const id of legacy)
      for (const s of ['listening', 'speaking', 'writing', 'test'] as const)
        expect(sectionStatus(id, s), `legacy unit ${id}/${s}`).toBe('ready')
    for (const id of legacy) expect(sectionStatus(id, 'merksaetze')).toBe('empty') // legacy units own no merksätze
  })

  it('A2 and B1 current units own no listening, writing, speaking or test content; B1 current units own exercises-backed grammar', () => {
    for (const id of current.filter(x => x >= 200))
      for (const s of ['listening', 'writing', 'speaking', 'test'] as const) expect(sectionStatus(id, s)).toBe('empty')
  })
})

describe('shared grammar: availability by explicit reference, ownership untouched', () => {
  const borrowing = current.filter(id => unitById(id)!.grammarIds.some(g => grammarIndex.get(g)?.unit !== id))

  it('29 current units reference lessons that other units own, and grammar is ready for all of them', () => {
    expect(borrowing).toHaveLength(29)
    for (const id of borrowing) {
      expect(sectionStatus(id, 'grammar'), `unit ${id}`).toBe('ready')
      expect(sectionCount(id, 'grammar')).toBe(unitById(id)!.grammarIds.length)
    }
  })

  it('a unit that owns no lesson still has grammar available through its reference; nothing is reassigned', () => {
    expect(grammarForUnit(110)).toHaveLength(0)
    expect(unitById(110)!.grammarIds).toEqual(['articles'])
    expect(grammarIndex.get('articles')!.unit).toBe(1)
    expect(sectionStatus(110, 'grammar')).toBe('ready')
  })

  it('every lesson any unit names exists, so counting resolved ids equals the baseline rule (grammarIds.length > 0)', () => {
    for (const id of ids) {
      const u = unitById(id)!
      expect(sectionCount(id, 'grammar'), `unit ${id}`).toBe(u.grammarIds.length)
      expect(sectionStatus(id, 'grammar') === 'ready', `unit ${id}`).toBe(
        u.grammarIds.length > 0 && UNIT_MANIFEST[id].required.includes('grammar'),
      )
    }
  })

  it('units 1/110, 1/104 and 1/121 share a lesson, and each keeps its own grammar section (completion is not transferred)', () => {
    for (const [lesson, other] of [
      ['articles', 110],
      ['sein-haben', 104],
      ['nominativ', 121],
    ] as const) {
      expect(unitById(1)!.grammarIds).toContain(lesson)
      expect(unitById(other)!.grammarIds).toContain(lesson)
      // availability reads no completion: a stored key of one unit changes nothing for the other
      expect(unitSectionProgress(other, new Set(['1:grammar'])).done).toBe(0)
      expect(unitSectionProgress(1, new Set([`${other}:grammar`])).done).toBe(0)
    }
  })
})

describe('unit 127 baseline', () => {
  it('has grammarPartial metadata, yet its grammar is ready and its percentages equal the baseline', () => {
    const u = unitById(127)!
    expect(Object.keys(u.grammarPartial ?? {}).length).toBeGreaterThan(0)
    expect(sectionState(127, 'grammar')).toMatchObject({ status: 'ready' })
    expect(sectionState(127, 'grammar').expected).toBeUndefined()
    const grammarOnly = unitSectionProgress(127, new Set(['127:grammar']))
    expect(grammarOnly.done).toBe(1)
    const all = unitSectionProgress(127, new Set(SECTIONS.map(s => `127:${s}`)))
    expect(all.pct).toBe(100)
    expect([all.done, all.total, all.pct]).toEqual(fixture.all.units['127'])
  })
})
