/**
 * Canonical curriculum registry (Phase 2 P1). S0: types and constants. S1: the existing units and the pure consistency rules. S2: identity
 * selectors; `course.levelOfUnitId` and the curriculum builders derive unit identity from here.
 *
 * Identity (`UNIT_IDENTITIES`, the selectors) is separate from content references (`UNIT_RECORDS`, joined in records.ts for tests and tooling):
 * the app may read identity only, so no learning-content id reaches the entry bundle through the registry.
 * Keep this module free of imports from course, catalog, curriculum, units and the A2/B1 modules (asserted in tests/data/registry.test.ts).
 */
export { CEFR_LEVELS, CURRICULUM_TRACKS, LEVEL_LOADING, UNIT_STATUSES } from './types'
export type {
  CefrLevel,
  CurriculumTrack,
  LevelLoading,
  LevelRecord,
  RegistryLevelStatus,
  RegistryLocale,
  UnitContentRefs,
  UnitIdRange,
  UnitIdentity,
  UnitRecord,
  UnitStatus,
} from './types'
export { derivedUnitKey, UNIT_KEY_FORM, validateUnitRecords } from './validate'
export type { RegistryProblem } from './validate'
export { A1_UNIT_IDENTITIES } from './units-a1'
export { A2_UNIT_IDENTITIES } from './units-a2'
export { B1_UNIT_IDENTITIES } from './units-b1'
export { A1_UNIT_REFS } from './refs-a1'
export { A2_UNIT_REFS } from './refs-a2'
export { B1_UNIT_REFS } from './refs-b1'
export { UNIT_RECORDS } from './records'
export {
  UNIT_IDENTITIES,
  currentUnitIdentitiesOf,
  isCurrentUnitId,
  isLegacyUnitId,
  legacyUnitIdentitiesOf,
  registeredLevelOf,
  registryOrderOf,
  speakingScenarioByUnit,
  trackOfUnit,
  unitIdentitiesOf,
  unitIdentity,
} from './selectors'
