import { A1_UNIT_IDENTITIES } from './units-a1'
import { A2_UNIT_IDENTITIES } from './units-a2'
import { B1_UNIT_IDENTITIES } from './units-b1'
import type { CefrLevel, CurriculumTrack, UnitContentRefs, UnitIdentity } from './types'

/**
 * Identity selectors over the registry (P1 / S2). The registry is the one source of unit identity: which units exist, their level, track,
 * learner-visible number and order. Pure functions of the identities; no content references, no progress, no course or catalog.
 * Content OWNERSHIP is not decided here: a content item keeps its own `unit`, and a current unit may reference content that a legacy unit owns.
 */
export const UNIT_IDENTITIES: readonly UnitIdentity[] = [...A1_UNIT_IDENTITIES, ...A2_UNIT_IDENTITIES, ...B1_UNIT_IDENTITIES]

const byId: ReadonlyMap<number, UnitIdentity> = new Map(UNIT_IDENTITIES.map(r => [r.id, r]))
const position = (r: UnitIdentity) => r.position ?? Number.POSITIVE_INFINITY

const orderOf: ReadonlyMap<number, number> = new Map(UNIT_IDENTITIES.map((r, i) => [r.id, i]))
/** Position of a unit in the canonical registry order (A1, A2, B1; current units then legacy within a level); undefined for an unregistered id. */
export const registryOrderOf = (id: number): number | undefined => orderOf.get(id)

/** The identity of a unit id, or undefined for an id no unit has (including non-integers). */
export const unitIdentity = (id: number): UnitIdentity | undefined => byId.get(id)

/** The units of a level on one track. Current: in curriculum order (by position). Legacy: in registry order. */
export const unitIdentitiesOf = (level: CefrLevel, track: CurriculumTrack): readonly UnitIdentity[] => {
  const mine = UNIT_IDENTITIES.filter(r => r.level === level && r.track === track)
  return track === 'current' ? [...mine].sort((a, b) => position(a) - position(b)) : mine
}

export const currentUnitIdentitiesOf = (level: CefrLevel): readonly UnitIdentity[] => unitIdentitiesOf(level, 'current')
export const legacyUnitIdentitiesOf = (level: CefrLevel): readonly UnitIdentity[] => unitIdentitiesOf(level, 'legacy')

/** Level that owns a registered unit id; undefined for an unregistered id. */
export const registeredLevelOf = (id: number): CefrLevel | undefined => byId.get(id)?.level
export const trackOfUnit = (id: number): CurriculumTrack | undefined => byId.get(id)?.track
export const isCurrentUnitId = (id: number): boolean => byId.get(id)?.track === 'current'
export const isLegacyUnitId = (id: number): boolean => byId.get(id)?.track === 'legacy'

/**
 * The speaking scenario of each unit that has one, by unit id, from a level's content references. Pure: the caller passes its own level's refs
 * (A2 and B1 import theirs inside their lazy chunk), so no content id reaches the entry bundle through this module.
 */
export const speakingScenarioByUnit = (refs: Readonly<Record<number, UnitContentRefs>>): Readonly<Record<number, string>> =>
  Object.fromEntries(Object.entries(refs).flatMap(([id, r]) => (r.speakingScenarioId ? [[Number(id), r.speakingScenarioId] as const] : [])))
