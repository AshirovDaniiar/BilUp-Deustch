// @vitest-environment node
/**
 * Grammar topics and lessons are matched to units by unit ID, never by position (P1 / S2.1b).
 * The registry order is reversed for a fresh module graph: every unit must still get exactly its own lessons, partial notes and topic.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { A1_GRAMMAR_TOPICS, A1_UNITS } from '../../src/data/a1-curriculum'
import { A2_GRAMMAR_TOPICS, A2_VISIBLE_UNITS } from '../../src/data/a2/curriculum'
import { B1_CURRICULUM, B1_GRAMMAR_TOPICS, B1_VISIBLE_UNITS } from '../../src/data/b1/curriculum'
import { B1_V2_GRAMMAR, B1_V2_LESSON_BY_UNIT_ID, B1_V2_LESSON_OF_UNIT } from '../../src/data/b1/grammar-v2'
import { buildCurriculum } from '../../src/data/curriculum'
import { currentUnitIdentitiesOf } from '../../src/data/registry'
import type { LearningUnit } from '../../src/data/types'

const ids = (units: readonly LearningUnit[]) => units.map(u => u.id)

describe('every mapping names its unit by id and covers exactly the current units', () => {
  it('A1: one row per current unit, ids unique and equal to the registry set', () => {
    expect(A1_GRAMMAR_TOPICS.map(t => t.unit).sort((a, b) => a - b)).toEqual(ids(A1_UNITS).sort((a, b) => a - b))
    expect(new Set(A1_GRAMMAR_TOPICS.map(t => t.unit)).size).toBe(38)
  })
  it('A2: one row per current unit', () => {
    expect(A2_GRAMMAR_TOPICS.map(t => t.unit).sort((a, b) => a - b)).toEqual(ids(A2_VISIBLE_UNITS).sort((a, b) => a - b))
    expect(new Set(A2_GRAMMAR_TOPICS.map(t => t.unit)).size).toBe(43)
  })
  it('B1: a topic and a lesson for every current unit, keyed by id', () => {
    const current = ids(currentUnitIdentitiesOf('B1') as unknown as LearningUnit[])
    expect(
      Object.keys(B1_GRAMMAR_TOPICS)
        .map(Number)
        .sort((a, b) => a - b),
    ).toEqual([...current].sort((a, b) => a - b))
    expect(
      Object.keys(B1_V2_LESSON_BY_UNIT_ID)
        .map(Number)
        .sort((a, b) => a - b),
    ).toEqual([...current].sort((a, b) => a - b))
  })
  it('the built units carry exactly the lessons, partial notes and topics of their own row', () => {
    for (const t of A1_GRAMMAR_TOPICS) {
      if (t.unit === 1) continue // the reused legacy unit keeps its own lessons
      const u = A1_UNITS.find(x => x.id === t.unit)!
      expect(u.grammarIds, `A1 ${t.unit}`).toEqual(t.concept ? [t.concept] : [])
      expect(u.grammarPartial, `A1 ${t.unit}`).toEqual(t.concept && t.partial ? { [t.concept]: t.partial } : undefined)
    }
    for (const t of A2_GRAMMAR_TOPICS)
      expect(A2_VISIBLE_UNITS.find(x => x.id === t.unit)!.grammarIds, `A2 ${t.unit}`).toEqual(t.concept ? [t.concept] : [])
    for (const u of B1_VISIBLE_UNITS) {
      expect(u.grammarIds).toEqual([B1_V2_LESSON_BY_UNIT_ID[u.id]])
      expect(u.grammarTopic).toBe(B1_GRAMMAR_TOPICS[u.id])
    }
  })
  it('B1 lessons name their own unit, and the number-keyed export agrees (numbers 1–36 are the registry numbers)', () => {
    for (const g of B1_V2_GRAMMAR) expect(B1_V2_LESSON_BY_UNIT_ID[g.unit]).toBe(g.id)
    expect(Object.keys(B1_V2_LESSON_OF_UNIT)).toHaveLength(36)
    for (const r of currentUnitIdentitiesOf('B1')) expect(B1_V2_LESSON_OF_UNIT[r.number]).toBe(B1_V2_LESSON_BY_UNIT_ID[r.id])
  })
  it('B1_CURRICULUM pairs each title with the topic of that very unit', () => {
    for (const r of currentUnitIdentitiesOf('B1')) {
      const row = B1_CURRICULUM.find(x => x.title === r.titleDe)!
      expect(row.grammarTopic).toBe(B1_GRAMMAR_TOPICS[r.id])
    }
  })
})

describe('the builder refuses a mapping that does not name a current unit of the level', () => {
  it('rejects an unknown id, a legacy id and an id of another level, for every kind of mapping', () => {
    for (const bad of [999, 5, 201, 11]) {
      expect(() => buildCurriculum('A1', [], { [bad]: ['x'] }), `grammar ${bad}`).toThrow(/not a current A1 unit/)
      expect(() => buildCurriculum('A1', [], {}, { [bad]: { x: 'y' } }), `partial ${bad}`).toThrow(/not a current A1 unit/)
      expect(() => buildCurriculum('A1', [], {}, {}, { [bad]: 't' }), `topic ${bad}`).toThrow(/not a current A1 unit/)
    }
  })
})

describe('reordering the registry cannot reassign grammar content', () => {
  afterEach(() => {
    vi.doUnmock('../../src/data/registry/selectors')
    vi.resetModules()
  })

  it('with every level reversed, each unit (by id) is exactly the same object content as before', async () => {
    const normal = {
      a1: A1_UNITS,
      a2: A2_VISIBLE_UNITS,
      b1: B1_VISIBLE_UNITS,
    }
    vi.resetModules()
    vi.doMock('../../src/data/registry/selectors', async () => {
      const real = await vi.importActual<typeof import('../../src/data/registry/selectors')>('../../src/data/registry/selectors')
      return {
        ...real,
        currentUnitIdentitiesOf: (level: Parameters<typeof real.currentUnitIdentitiesOf>[0]) =>
          [...real.currentUnitIdentitiesOf(level)].reverse(),
      }
    })
    const reversed = {
      a1: (await import('../../src/data/a1-curriculum')).A1_UNITS,
      a2: (await import('../../src/data/a2/curriculum')).A2_VISIBLE_UNITS,
      b1: (await import('../../src/data/b1/curriculum')).B1_VISIBLE_UNITS,
    }
    for (const level of ['a1', 'a2', 'b1'] as const) {
      expect(ids(reversed[level]), level).toEqual(ids(normal[level]).reverse()) // the order really changed
      for (const u of normal[level]) {
        const same = reversed[level].find(x => x.id === u.id)!
        expect(same, `${level} ${u.id}`).toEqual(u) // identical: id, number, title, grammarIds, grammarPartial, grammarTopic
      }
    }
  })
})
