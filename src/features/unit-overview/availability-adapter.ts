import { requiredSectionsOf, sectionCount, sectionStatus, unitSectionProgress } from '../../data/availability'
import type { AvailabilityPort } from './types'

/**
 * The ONE place where the unit view model meets the central availability module (an approved consumer, see the two architecture guards).
 * Four one-line delegates, no rule of its own: what a unit requires, what exists and what counts as progress are decided in
 * `data/availability` only. Reads no storage (the completion keys are passed in by the caller).
 */
export const availabilityPort: AvailabilityPort = {
  status: (unit, section) => sectionStatus(unit, section),
  count: (unit, section) => sectionCount(unit, section),
  progress: (unit, completed) => unitSectionProgress(unit, completed),
  required: unit => requiredSectionsOf(unit),
}
