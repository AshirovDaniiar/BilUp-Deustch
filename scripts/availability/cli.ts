// Usage:
//   availability:generate     write src/data/availability/manifest.ts from the P0 baselines (refuses to overwrite an existing manifest without --force)
//   availability:generate-concepts   write src/data/availability/current-concepts.ts from the registry refs of the current units
//   availability:check        the manifest agrees with the baselines and the registry (and, once the module exists, with the content)
import { existsSync, writeFileSync } from 'node:fs'
import { UNIT_RECORDS } from '../../src/data/registry/records'
import { currentConceptsFromRecords, renderCurrentConcepts } from './concepts-source'
import { generateManifestSource } from './manifest-source'
import { CONCEPTS_FILE, MANIFEST_FILE, readBaselines } from './baselines'
import { checkAvailability } from './check'

const [command = 'check', ...args] = process.argv.slice(2).filter(a => a !== '--')

if (command === 'generate') {
  if (existsSync(MANIFEST_FILE) && !args.includes('--force')) {
    console.error(
      '[availability] the manifest already exists. Changing a required section is a reviewed edit of the manifest (see docs/availability.md); pass --force only to regenerate the initial baseline.',
    )
    process.exitCode = 1
  } else {
    writeFileSync(MANIFEST_FILE, generateManifestSource(readBaselines()))
    console.log(`[availability] manifest written to ${MANIFEST_FILE}`)
  }
} else if (command === 'generate-concepts') {
  // fully derived from the registry refs, so it is always safe to regenerate (unlike the manifest, which is a reviewed decision)
  writeFileSync(CONCEPTS_FILE, renderCurrentConcepts(currentConceptsFromRecords(UNIT_RECORDS)))
  console.log(`[availability] current concepts written to ${CONCEPTS_FILE}`)
} else if (command === 'check') {
  void checkAvailability().then(problems => {
    for (const p of problems.slice(0, 50)) console.error(`[availability] ${p}`)
    console.log(`[availability] ${problems.length} problem(s)`)
    if (problems.length) process.exitCode = 1
  })
} else {
  console.error(`[availability] unknown command "${command}" (generate | generate-concepts | check)`)
  process.exitCode = 1
}
