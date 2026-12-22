import { currentUnitIdentitiesOf, unitIdentity } from './registry/selectors'
import type { UnitIdentity } from './registry/types'
import type { LanguageLevel, LearningUnit } from './types'

/**
 * Shared builder of a level's CURRICULUM v2 unit list (A1: 38 units, A2: 43 units, B1: 36 units; one implementation).
 * Unit IDENTITY comes from the canonical registry (src/data/registry): which units are current, their order, ids, numbers and German titles, and which
 * are legacy. A current unit that already exists as an authored/legacy unit (A1 unit 1) REUSES that object (same id, content, progress keys); every other
 * current unit becomes an empty container with the registry's id and number. Legacy units are the authored units whose registry track is `legacy`: kept
 * untouched and addressable by id, but not listed. An authored unit the registry does not know is an error, never silently classified.
 */
export function buildCurriculum(
  level: LanguageLevel,
  legacy: readonly LearningUnit[],
  /** existing grammar lessons (concept ids) to REFERENCE from a new unit, by unit id; never copies, never new content */
  grammarById: Readonly<Record<number, readonly string[]>> = {},
  /** by unit id: concept id → what the (partially matching) lesson really covers */
  partialById: Readonly<Record<number, Readonly<Record<string, string>>>> = {},
  /** by unit id: the approved grammar topic, stored on the unit as metadata (no lesson is created or attached) */
  topicById: Readonly<Record<number, string>> = {},
): { units: LearningUnit[]; legacyUnits: LearningUnit[] } {
  // a mapping that names a unit the level does not list would be silently dropped: refuse it
  const currentIds = new Set(currentUnitIdentitiesOf(level).map(r => r.id))
  for (const [name, byId] of Object.entries({ grammarById, partialById, topicById }))
    for (const id of Object.keys(byId))
      if (!currentIds.has(Number(id))) throw new Error(`${name} names unit ${id}, which is not a current ${level} unit in the curriculum registry`)
  for (const u of legacy)
    if (!unitIdentity(u.id)) throw new Error(`unit ${u.id} ("${u.title}") has no record in the curriculum registry (src/data/registry)`)
  const container = (r: UnitIdentity): LearningUnit => ({
    id: r.id,
    number: r.number,
    level,
    title: r.titleDe,
    icon: '📘',
    subtitle: { ru: '', ky: '', de: '' },
    grammarIds: [...(grammarById[r.id] ?? [])],
    ...(partialById[r.id] ? { grammarPartial: { ...partialById[r.id] } } : {}),
    ...(topicById[r.id] ? { grammarTopic: topicById[r.id] } : {}),
  })
  const units = currentUnitIdentitiesOf(level).map(r => legacy.find(u => u.id === r.id) ?? container(r))
  return { units, legacyUnits: legacy.filter(u => unitIdentity(u.id)?.track === 'legacy') }
}

/** Number shown to learners for a unit. */
export const unitNumber = (u: LearningUnit): number => u.number ?? u.id

/** True for an empty container created by `buildCurriculum` (only those carry a display `number`); never for authored/legacy units. */
export const isPlaceholderUnit = (u: LearningUnit): boolean => u.number !== undefined
