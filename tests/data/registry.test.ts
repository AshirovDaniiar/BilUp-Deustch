// @vitest-environment node
/** Registry foundation (P1 / S0): vocabulary, contracts and isolation. The unit data is tested in registry-units.test.ts. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, expectTypeOf, it } from 'vitest'
import type { ExplanationLocale, LevelStatus } from '../../src/data/course'
import * as registry from '../../src/data/registry'
import {
  CEFR_LEVELS,
  CURRICULUM_TRACKS,
  LEVEL_LOADING,
  UNIT_STATUSES,
  type CefrLevel,
  type LevelRecord,
  type RegistryLevelStatus,
  type RegistryLocale,
  type UnitRecord,
} from '../../src/data/registry'
import type { LanguageLevel } from '../../src/data/types'

describe('registry vocabulary', () => {
  it('covers the whole CEFR scale in order, without duplicates', () => {
    expect(CEFR_LEVELS).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
    expect(new Set(CEFR_LEVELS).size).toBe(CEFR_LEVELS.length)
  })

  it('has exactly the approved statuses, tracks and loading strategies', () => {
    expect(UNIT_STATUSES).toEqual(['active', 'planned', 'archived'])
    expect(CURRICULUM_TRACKS).toEqual(['current', 'legacy'])
    expect(LEVEL_LOADING).toEqual(['eager', 'lazy', 'none'])
  })

  it('does not widen the application-wide LanguageLevel, and covers it', () => {
    expectTypeOf<LanguageLevel>().toEqualTypeOf<'A1' | 'A2' | 'B1' | 'B2' | 'C1'>()
    expectTypeOf<LanguageLevel>().toExtend<CefrLevel>()
  })

  it('repeats the course registry vocabulary exactly (the registry may not import course.ts)', () => {
    expectTypeOf<RegistryLevelStatus>().toEqualTypeOf<LevelStatus>()
    expectTypeOf<RegistryLocale>().toEqualTypeOf<ExplanationLocale>()
  })
})

describe('record contracts', () => {
  // a local type-level fixture, not curriculum data
  const unit = {
    id: 1,
    key: 'fixture-unit',
    level: 'A1',
    track: 'current',
    status: 'active',
    number: 1,
    titleDe: 'Fixture',
    refs: { grammar: [] },
  } satisfies UnitRecord

  it('requires identity fields, and keeps position and optional refs optional', () => {
    expect(Object.keys(unit).sort()).toEqual(['id', 'key', 'level', 'number', 'refs', 'status', 'titleDe', 'track'])
    // @ts-expect-error a unit needs a permanent key
    const noKey: UnitRecord = { id: 1, level: 'A1', track: 'current', status: 'active', number: 1, titleDe: 'x', refs: { grammar: [] } }
    // @ts-expect-error a unit needs explicit references
    const noRefs: UnitRecord = { id: 1, key: 'k', level: 'A1', track: 'current', status: 'active', number: 1, titleDe: 'x' }
    // @ts-expect-error only registered statuses exist
    const badStatus: UnitRecord = { ...unit, status: 'hidden' }
    // @ts-expect-error only registered tracks exist
    const badTrack: UnitRecord = { ...unit, track: 'old' }
    expect([noKey, noRefs, badStatus, badTrack]).toHaveLength(4)
  })

  it('is readonly all the way down', () => {
    const rec: UnitRecord = { ...unit, refs: { grammar: ['a'], grammarPartial: { a: 'x' } } }
    // @ts-expect-error readonly field
    rec.status = 'archived'
    // @ts-expect-error readonly reference list
    rec.refs.grammar.push('b')
    // @ts-expect-error readonly partial map
    rec.refs.grammarPartial!.a = 'y'
    const level: LevelRecord = { id: 'C2', order: 5, status: 'planned', releasedLocales: [], loading: 'none' }
    // @ts-expect-error readonly locales
    level.releasedLocales.push('ru')
    expect(level.idRanges).toBeUndefined() // no range is invented for a level that has none
  })
})

describe('module isolation', () => {
  it('exports the vocabulary, identities, references, joined records, the pure rules and the identity selectors', () => {
    expect(Object.keys(registry).sort()).toEqual([
      'A1_UNIT_IDENTITIES',
      'A1_UNIT_REFS',
      'A2_UNIT_IDENTITIES',
      'A2_UNIT_REFS',
      'B1_UNIT_IDENTITIES',
      'B1_UNIT_REFS',
      'CEFR_LEVELS',
      'CURRICULUM_TRACKS',
      'LEVEL_LOADING',
      'UNIT_IDENTITIES',
      'UNIT_KEY_FORM',
      'UNIT_RECORDS',
      'UNIT_STATUSES',
      'currentUnitIdentitiesOf',
      'derivedUnitKey',
      'isCurrentUnitId',
      'isLegacyUnitId',
      'legacyUnitIdentitiesOf',
      'registeredLevelOf',
      'registryOrderOf',
      'speakingScenarioByUnit',
      'trackOfUnit',
      'unitIdentitiesOf',
      'unitIdentity',
      'validateUnitRecords',
    ])
  })

  const dir = join(__dirname, '../../src/data/registry')
  const specsOf = (f: string) =>
    [...readFileSync(join(dir, f), 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map(m => m[1])
  const files = readdirSync(dir).filter(f => f.endsWith('.ts'))
  const LAYER = ['types.ts', 'validate.ts', 'selectors.ts', 'units-a1.ts', 'units-a2.ts', 'units-b1.ts']

  it('imports nothing but its own files and the shared data types', () => {
    const own = new Set(files.map(f => './' + f.replace(/\.ts$/, '')).concat(['./types', '../types']))
    expect(
      files.flatMap(f =>
        specsOf(f)
          .filter(s => !own.has(s))
          .map(s => `${f}: ${s}`),
      ),
    ).toEqual([])
  })

  it('the identity layer never imports the content references or the joined records', () => {
    for (const f of LAYER)
      expect(
        specsOf(f).filter(s => /records|refs-/.test(s)),
        f,
      ).toEqual([])
  })

  it('only the three level content payloads import a references module (each its own), nobody imports the joined records or the index; the app reads identity selectors otherwise', () => {
    const src = join(__dirname, '../../src')
    const walk = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))
    const offenders = walk(src)
      .filter(f => /\.(ts|tsx)$/.test(f) && !f.replaceAll('\\', '/').includes('/data/registry/'))
      .filter(f => /registry\/(records|refs-|index|'|")/.test(readFileSync(f, 'utf8')))
    const norm = (f: string) => f.replaceAll('\\', '/').replace(/^.*\/src\//, '')
    expect(offenders.map(norm).sort()).toEqual(['data/a2/a2-content.ts', 'data/b1/b1-content.ts', 'data/catalog.ts'])
    for (const f of offenders) {
      const src = readFileSync(f, 'utf8')
      expect(src, f).not.toMatch(/registry\/(records|index)/)
      const level = norm(f).startsWith('data/a2') ? 'a2' : norm(f).startsWith('data/b1') ? 'b1' : 'a1'
      for (const other of ['a1', 'a2', 'b1'].filter(l => l !== level)) expect(src, f).not.toMatch(new RegExp(`refs-${other}`))
    }
  })
})
