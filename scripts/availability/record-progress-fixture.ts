// Usage: vite-node scripts/availability/record-progress-fixture.ts
// Captures the progress fixture from the CURRENT code. Run it only to (re)create the baseline BEFORE availability logic changes;
// afterwards the committed JSON is the oracle and this script must not be run to "fix" a failing test.
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { progressSnapshot, serialiseSnapshot } from '../../tests/availability/progress-fixture'

const file = join(__dirname, '../../tests/availability/baselines/progress-fixture.json')
if (existsSync(file) && !process.argv.includes('--force')) {
  console.error(`[availability] ${file} already exists; it is a baseline. Pass --force only to deliberately re-record it.`)
  process.exitCode = 1
} else {
  writeFileSync(file, serialiseSnapshot(progressSnapshot()))
  console.log(`[availability] progress fixture written to ${file}`)
}
