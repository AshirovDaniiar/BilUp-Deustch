import { A1_UNIT_REFS } from './refs-a1'
import { A2_UNIT_REFS } from './refs-a2'
import { B1_UNIT_REFS } from './refs-b1'
import { UNIT_IDENTITIES } from './selectors'
import type { UnitRecord } from './types'

const REFS = { ...A1_UNIT_REFS, ...A2_UNIT_REFS, ...B1_UNIT_REFS }

/**
 * Every existing unit with its content references (identity + refs). For tests and tooling only: it imports the reference modules, which name
 * learning-content ids, so nothing in the application may import it (asserted in tests/data/registry.test.ts).
 */
export const UNIT_RECORDS: readonly UnitRecord[] = UNIT_IDENTITIES.map(identity => ({ ...identity, refs: REFS[identity.id] }))
