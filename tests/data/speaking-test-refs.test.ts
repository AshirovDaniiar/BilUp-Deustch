// @vitest-environment node
/**
 * Speaking scenarios and topic tests are addressed by unit ID through the registry references (P1 / S3).
 * Every reference resolves to the same content as the old positional / range lookup, for current and legacy units.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { A2_CONTENT } from '../../src/data/a2/a2-content'
import { A2_UNIT_SPEAKING } from '../../src/data/a2/units'
import { B1_CONTENT } from '../../src/data/b1/b1-content'
import * as catalog from '../../src/data/catalog'
import { COURSE } from '../../src/data/course'
import { UNIT_RECORDS, speakingScenarioByUnit } from '../../src/data/registry'
import { A1_UNIT_REFS } from '../../src/data/registry/refs-a1'
import { A2_UNIT_REFS } from '../../src/data/registry/refs-a2'
import { B1_UNIT_REFS } from '../../src/data/registry/refs-b1'
import { UNIT_SPEAKING } from '../../src/data/units'

beforeAll(() => {
  catalog.registerLevelContent('A2', A2_CONTENT)
  catalog.registerLevelContent('B1', B1_CONTENT)
})

/** the pre-S3 lookup, kept here as the oracle: position within the level's unit-id range */
const oldSpeaking = (unit: number) => {
  const level = catalog.levelOfUnit(unit)
  const range = level ? COURSE.levels.find(l => l.id === level)?.unitIdRange : undefined
  return level && range ? catalog.unitSpeakingOf(level)[unit - range[0]] : undefined
}

describe('speaking scenario by unit id', () => {
  it('every registry record resolves to its own reference, current and legacy alike', () => {
    for (const r of UNIT_RECORDS) expect(catalog.speakingForUnit(r.id), `unit ${r.id}`).toBe(r.refs.speakingScenarioId)
  })
  it('the 32 units with a scenario are exactly the legacy-numbered ones (1–32); the 117 current v2 containers other than unit 1 have none', () => {
    const withScenario = UNIT_RECORDS.filter(r => r.refs.speakingScenarioId).map(r => r.id)
    expect(withScenario).toEqual(Array.from({ length: 32 }, (_, i) => i + 1))
    for (const r of UNIT_RECORDS.filter(x => x.id > 32)) expect(catalog.speakingForUnit(r.id), `unit ${r.id}`).toBeUndefined()
  })
  it('matches the old range-derived lookup for every integer from −5 to 400 (so every migrated reference resolves to the same content)', () => {
    for (let u = -5; u <= 400; u++) expect(catalog.speakingForUnit(u), `unit ${u}`).toBe(oldSpeaking(u))
  })
  it('still agrees with the positional lists the validator reads (A1 UNIT_SPEAKING, A2 and B1 unitSpeaking)', () => {
    UNIT_SPEAKING.forEach((id, i) => expect(catalog.speakingForUnit(i + 1)).toBe(id))
    A2_UNIT_SPEAKING.forEach((id, i) => expect(catalog.speakingForUnit(11 + i)).toBe(id))
    B1_CONTENT.unitSpeaking.forEach((id, i) => expect(catalog.speakingForUnit(21 + i)).toBe(id))
  })
  it('each level payload carries a by-id map equal to its registry references', () => {
    expect(catalog.contentOf('A1').speakingByUnit).toEqual(speakingScenarioByUnit(A1_UNIT_REFS))
    expect(A2_CONTENT.speakingByUnit).toEqual(speakingScenarioByUnit(A2_UNIT_REFS))
    expect(B1_CONTENT.speakingByUnit).toEqual(speakingScenarioByUnit(B1_UNIT_REFS))
  })
  it('unitOfScenario inverts it for every scenario that belongs to a unit; an unowned scenario and an unknown id give 0', () => {
    for (const r of UNIT_RECORDS)
      if (r.refs.speakingScenarioId) expect(catalog.unitOfScenario(r.refs.speakingScenarioId), r.refs.speakingScenarioId).toBe(r.id)
    expect(catalog.unitOfScenario('doctor')).toBe(0) // exists, but is not any unit's scenario (as before)
    expect(catalog.unitOfScenario('no-such-scenario')).toBe(0)
  })
  it('an unloaded or unknown level answers undefined rather than another unit’s scenario', () => {
    expect(catalog.speakingForUnit(9999)).toBeUndefined()
    expect(catalog.speakingForUnit(0)).toBeUndefined()
  })
})

describe('topic test by unit id', () => {
  it('every record resolves to the test its reference names, current and legacy alike', () => {
    for (const r of UNIT_RECORDS) expect(catalog.topicTestOfUnit(r.id)?.id, `unit ${r.id}`).toBe(r.refs.topicTestId)
  })
  it('is found by the test’s own unit metadata, and only the 32 legacy-numbered units have one', () => {
    const withTest = UNIT_RECORDS.filter(r => catalog.topicTestOfUnit(r.id)).map(r => r.id)
    expect(withTest).toEqual(Array.from({ length: 32 }, (_, i) => i + 1))
    for (const id of withTest) expect(catalog.topicTestOfUnit(id)).toMatchObject({ kind: 'topic', unit: id })
  })
})
