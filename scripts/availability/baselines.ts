import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BaselineFile } from './manifest-source'

export const ROOT = join(__dirname, '../..')
export const MANIFEST_FILE = join(ROOT, 'src/data/availability/manifest.ts')
export const CONCEPTS_FILE = join(ROOT, 'src/data/availability/current-concepts.ts')
/** The P0 per-level curriculum baselines; their `units[].sections` are the verified `requiredSections` of every unit. */
export const BASELINE_FILES = ['A1', 'A2', 'B1'].map(l => join(ROOT, `tests/identity/baselines/curriculum-${l}.json`))

export const readBaselines = (): BaselineFile[] => BASELINE_FILES.map(f => JSON.parse(readFileSync(f, 'utf8')) as BaselineFile)
