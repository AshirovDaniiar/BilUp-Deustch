/**
 * Centralized content availability (S4.2). The manifest says what each unit REQUIRES; the catalog says what EXISTS.
 * Nothing in the application imports this module yet (steps 0–2); `check.ts`-style tooling lives in scripts/availability.
 */
export type { SectionProgress, SectionState, SectionStatus, UnitManifestEntry } from './types'
export { deriveProgress, deriveSection } from './derive'
export { UNIT_MANIFEST } from './manifest'
export {
  availableSections,
  currentConceptIds,
  currentUnitIds,
  isConceptCurrent,
  isSectionAvailable,
  isUnitKnown,
  requiredSectionsOf,
  sectionCount,
  sectionState,
  sectionStatus,
  unitHasContent,
  unitManifest,
  unitSectionProgress,
} from './availability'
