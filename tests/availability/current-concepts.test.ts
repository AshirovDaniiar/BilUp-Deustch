// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { conceptProblems } from '../../scripts/availability/check'
import { CONCEPTS_FILE } from '../../scripts/availability/baselines'
import { currentConceptsFromRecords, renderCurrentConcepts } from '../../scripts/availability/concepts-source'
import { currentConceptIds, isConceptCurrent } from '../../src/data/availability'
import { CURRENT_CONCEPT_IDS } from '../../src/data/availability/current-concepts'
import { grammarIndex, grammarOf, unitsOfLevel } from '../../src/data/catalog'
import { UNIT_RECORDS } from '../../src/data/registry/records'
import { UNIT_IDENTITIES } from '../../src/data/registry/selectors'
import './progress-fixture' // registers A2 and B1 (the "everything loaded" world)

const fileText = readFileSync(CONCEPTS_FILE, 'utf8').replace(/\r\n/g, '\n')
const levels = ['A1', 'A2', 'B1'] as const

describe('the generated current-concepts list', () => {
  it('equals the union of grammarIds over all 117 current units, and the union of their registry refs', () => {
    const fromUnits = new Set(levels.flatMap(l => unitsOfLevel(l)).flatMap(u => u.grammarIds))
    expect(levels.flatMap(l => unitsOfLevel(l))).toHaveLength(117)
    expect(new Set(CURRENT_CONCEPT_IDS)).toEqual(fromUnits)
    expect(CURRENT_CONCEPT_IDS).toEqual(currentConceptsFromRecords(UNIT_RECORDS))
    expect(CURRENT_CONCEPT_IDS).toHaveLength(66)
  })

  it('is sorted, unique, and in canonical generated form', () => {
    expect([...CURRENT_CONCEPT_IDS]).toEqual([...new Set(CURRENT_CONCEPT_IDS)].sort())
    expect(fileText).toBe(renderCurrentConcepts(CURRENT_CONCEPT_IDS))
  })

  it('every listed concept resolves to an actual grammar lesson', () => {
    for (const id of CURRENT_CONCEPT_IDS) expect(grammarIndex.has(id), id).toBe(true)
  })

  it("introduces no cross-level reference: A2 and B1 units name only their own level's lessons, A1 units only A1 lessons", () => {
    for (const level of levels)
      for (const u of unitsOfLevel(level)) for (const g of u.grammarIds) expect(grammarIndex.get(g)!.level, `${u.id} → ${g}`).toBe(level)
    const owned = new Set(levels.flatMap(l => grammarOf(l).map(g => g.id)))
    for (const id of CURRENT_CONCEPT_IDS) expect(owned.has(id), id).toBe(true)
  })

  it('only current units contribute: every legacy-only lesson is absent', () => {
    const legacyIds = new Set(UNIT_IDENTITIES.filter(u => u.track === 'legacy').map(u => u.id))
    const legacyOnly = levels.flatMap(l => grammarOf(l)).filter(g => !CURRENT_CONCEPT_IDS.includes(g.id))
    expect(legacyOnly.length).toBeGreaterThanOrEqual(5)
    for (const g of legacyOnly) {
      expect(isConceptCurrent(g.id), g.id).toBe(false)
      expect(UNIT_RECORDS.filter(r => r.track === 'current').some(r => r.refs.grammar.includes(g.id))).toBe(false)
    }
    expect(legacyIds.size).toBe(31)
  })

  it('the public helpers serve exactly this list', () => {
    expect([...currentConceptIds()].sort()).toEqual([...CURRENT_CONCEPT_IDS])
    for (const id of CURRENT_CONCEPT_IDS) expect(isConceptCurrent(id)).toBe(true)
    expect(isConceptCurrent('no-such-lesson')).toBe(false)
  })
})

describe('availability:check detects drift of the list', () => {
  const text = (ids: readonly string[]) => renderCurrentConcepts(ids)
  it('a consistent list has no problems', () => {
    expect(conceptProblems(CURRENT_CONCEPT_IDS, fileText)).toEqual([])
  })
  it('a missing concept, an extra concept, a legacy-only concept and an unknown id are all reported', () => {
    const [first, ...rest] = CURRENT_CONCEPT_IDS
    expect(conceptProblems(rest, text(rest)).join('\n')).toContain(`missing "${first}"`)
    const legacyOnly = levels.flatMap(l => grammarOf(l)).find(g => !CURRENT_CONCEPT_IDS.includes(g.id))!.id
    const extra = [...CURRENT_CONCEPT_IDS, legacyOnly].sort()
    expect(conceptProblems(extra, text(extra)).join('\n')).toContain(`lists "${legacyOnly}", which no current unit references`)
    const bogus = [...CURRENT_CONCEPT_IDS, 'zzz-not-a-lesson']
    expect(conceptProblems(bogus, text(bogus)).join('\n')).toContain('not a grammar lesson')
  })
  it('a hand-edited (unsorted or non-canonical) file is reported', () => {
    const reversed = [...CURRENT_CONCEPT_IDS].reverse()
    expect(conceptProblems(reversed, text(reversed)).length).toBeGreaterThan(0)
    expect(conceptProblems(CURRENT_CONCEPT_IDS, fileText + '\n')).toContain(
      'current-concepts.ts is not in canonical generated form (run npm run availability:generate-concepts)',
    )
  })
})
