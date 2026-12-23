// The availability check (npm run availability:check; also run by tests/availability). Returns human-readable problems; none = consistent.
import { readFileSync } from 'node:fs'
import { SECTIONS } from '../../src/data/units'
import { UNIT_MANIFEST } from '../../src/data/availability/manifest'
import { sectionCount } from '../../src/data/availability/availability'
import { deriveSection } from '../../src/data/availability/derive'
import type { UnitManifestEntry } from '../../src/data/availability/types'
import { CURRENT_CONCEPT_IDS } from '../../src/data/availability/current-concepts'
import { grammarIndex, registerLevelContent, unitsOfLevel } from '../../src/data/catalog'
import { UNIT_RECORDS } from '../../src/data/registry/records'
import { UNIT_IDENTITIES } from '../../src/data/registry/selectors'
import { CONCEPTS_FILE, MANIFEST_FILE, readBaselines } from './baselines'
import { currentConceptsFromRecords, renderCurrentConcepts } from './concepts-source'
import { generateManifestSource, renderManifest, requiredFromBaselines } from './manifest-source'

/** A generated file as text, line endings normalised to LF: a Windows checkout (core.autocrlf) turns the committed LF into CRLF, which is not drift. */
const readGenerated = (file: string): string => readFileSync(file, 'utf8').replace(/\r\n/g, '\n')

/** Structure of one entry: canonical order, no duplicates, no overlap, thresholds only where they mean something. */
export function entryProblems(id: number, e: UnitManifestEntry): string[] {
  const out: string[] = []
  const inOrder = (xs: readonly string[]) =>
    xs.every((s, i) => i === 0 || SECTIONS.indexOf(s as never) > SECTIONS.indexOf(xs[i - 1] as never))
  for (const [name, xs] of [
    ['required', e.required],
    ['optional', e.optional ?? []],
  ] as const) {
    for (const s of xs) if (!(SECTIONS as readonly string[]).includes(s)) out.push(`unit ${id}: ${name} lists unknown section "${s}"`)
    if (!inOrder(xs)) out.push(`unit ${id}: ${name} must be unique and in SECTIONS order`)
  }
  if (e.required.length === 0) out.push(`unit ${id}: required is empty (a unit that requires nothing cannot be completed or counted)`)
  for (const s of e.optional ?? []) if (e.required.includes(s)) out.push(`unit ${id}: "${s}" is both required and optional`)
  for (const [s, n] of Object.entries(e.expected ?? {})) {
    if (!e.required.includes(s as never) && !(e.optional ?? []).includes(s as never))
      out.push(`unit ${id}: expected for "${s}", which is neither required nor optional`)
    if (!Number.isInteger(n) || n < 1) out.push(`unit ${id}: expected for "${s}" must be a positive integer`)
    if ((s === 'speaking' || s === 'test') && n > 1) out.push(`unit ${id}: "${s}" is a single reference; expected cannot exceed 1`)
  }
  return out
}

export async function checkAvailability(): Promise<string[]> {
  const problems: string[] = []
  const baselines = readBaselines()

  // 1. identity: the manifest names exactly the registered units
  const registered = new Set(UNIT_IDENTITIES.map(u => u.id))
  const listed = new Set(Object.keys(UNIT_MANIFEST).map(Number))
  for (const id of registered) if (!listed.has(id)) problems.push(`registered unit ${id} has no manifest entry`)
  for (const id of listed) if (!registered.has(id)) problems.push(`manifest entry ${id} is not a registered unit`)

  // 2. structure of every entry
  for (const [id, e] of Object.entries(UNIT_MANIFEST)) problems.push(...entryProblems(Number(id), e))

  // 3. the required sections are exactly the verified baseline (a change is a reviewed edit of BOTH the manifest and the P0 baseline)
  const baseline = requiredFromBaselines(baselines)
  for (const [id, sections] of baseline) {
    const mine = UNIT_MANIFEST[id]?.required
    if (mine && mine.join(' ') !== sections.join(' '))
      problems.push(`unit ${id}: required [${mine.join(' ')}] differs from the baseline [${sections.join(' ')}]`)
  }

  // 4. the file is canonical (generated form), and its required-only projection is what the generator produces from the baselines
  const text = readGenerated(MANIFEST_FILE)
  if (text !== renderManifest(UNIT_MANIFEST))
    problems.push('manifest.ts is not in canonical generated form (ids ascending, one line per unit)')
  const requiredOnly = Object.fromEntries(Object.entries(UNIT_MANIFEST).map(([id, e]) => [id, { required: e.required }]))
  if (renderManifest(requiredOnly) !== generateManifestSource(baselines))
    problems.push('the manifest does not regenerate from the baselines')

  // 5. against the content: every level loaded, so no section can be "unknown"
  registerLevelContent('A2', (await import('../../src/data/a2/a2-content')).A2_CONTENT)
  registerLevelContent('B1', (await import('../../src/data/b1/b1-content')).B1_CONTENT)
  problems.push(...contentProblems(UNIT_MANIFEST))
  problems.push(...conceptProblems(CURRENT_CONCEPT_IDS, readGenerated(CONCEPTS_FILE)))
  return problems
}

/**
 * The generated current-concepts list against the registry refs, the file's canonical form, the loaded units' grammarIds (every level must be
 * loaded) and the lessons that exist. Injectable so tests can feed a corrupted list.
 */
export function conceptProblems(ids: readonly string[], fileText: string): string[] {
  const problems: string[] = []
  const expected = currentConceptsFromRecords(UNIT_RECORDS)
  if (ids.join() !== expected.join()) {
    for (const id of expected)
      if (!ids.includes(id)) problems.push(`current-concepts.ts is missing "${id}", which a current unit references in the registry`)
    for (const id of ids)
      if (!expected.includes(id)) problems.push(`current-concepts.ts lists "${id}", which no current unit references in the registry`)
    if (ids.length !== new Set(ids).size) problems.push('current-concepts.ts has duplicate ids')
    if (problems.length === 0) problems.push('current-concepts.ts is not sorted')
  }
  if (fileText !== renderCurrentConcepts(ids))
    problems.push('current-concepts.ts is not in canonical generated form (run npm run availability:generate-concepts)')
  // the content agrees with the registry: the loaded current units reference exactly the listed lessons
  const fromUnits = new Set<string>()
  for (const level of ['A1', 'A2', 'B1'] as const) for (const u of unitsOfLevel(level)) for (const g of u.grammarIds) fromUnits.add(g)
  for (const id of [...fromUnits].sort())
    if (!ids.includes(id)) problems.push(`current unit grammarIds name "${id}", which current-concepts.ts does not list`)
  for (const id of ids)
    if (!fromUnits.has(id)) problems.push(`current-concepts.ts lists "${id}", which no loaded current unit names in grammarIds`)
  // every listed id is a real lesson, and a level's units reference only that level's own lessons or A1's (no cross-level references)
  for (const id of ids) if (!grammarIndex.has(id)) problems.push(`current-concepts.ts lists "${id}", which is not a grammar lesson`)
  for (const level of ['A2', 'B1'] as const)
    for (const u of unitsOfLevel(level))
      for (const g of u.grammarIds) {
        const owner = grammarIndex.get(g)?.level
        if (owner && owner !== level) problems.push(`unit ${u.id} (${level}) references "${g}", a ${owner} lesson (cross-level reference)`)
      }
  return problems
}

/**
 * Manifest against the content that exists (every level must be loaded). Content in a section the manifest lists neither as required nor optional
 * FAILS: classifying it is an explicit, reviewed decision, never a silent default. A required section without content fails too, unless an
 * expected count says it is being authored.
 */
export function contentProblems(manifest: Readonly<Record<number, UnitManifestEntry>>): string[] {
  const problems: string[] = []
  for (const id of Object.keys(manifest)
    .map(Number)
    .sort((a, b) => a - b))
    for (const section of SECTIONS) {
      const count = sectionCount(id, section)
      const s = deriveSection(manifest[id], section, count)
      if (s.status === 'unknown') problems.push(`unit ${id}/${section}: unknown after loading every level`)
      if (s.count > 0 && !s.classified)
        problems.push(
          `unit ${id}/${section}: has ${s.count} item(s) but the manifest lists it neither as required nor optional — classify it (docs/availability.md)`,
        )
      if (manifest[id].required.includes(section) && s.count === 0 && s.expected === undefined && s.status !== 'unknown')
        problems.push(
          `unit ${id}/${section}: required but has no content (declare an expected count while it is being authored, or remove it from required)`,
        )
    }
  return problems
}
