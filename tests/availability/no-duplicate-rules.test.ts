// @vitest-environment node
/**
 * S4.2 step 7.2 — architectural guard. Availability (which sections a unit offers, requires and counts) is decided in ONE place,
 * src/data/availability. These tests fail when production code grows an independent copy of that logic. They scan source text with narrow patterns
 * and explicit, documented allowlists; ordinary content retrieval for rendering (`vocabularyForUnit(id)`, `readingForUnit(id)[0]`, …) is allowed.
 * Every detector is also run against synthetic bad source, so a detector that silently stops matching is itself a failing test.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(__dirname, '../../src')
const norm = (p: string) => p.split(sep).join('/')
const walk = (d: string): string[] => readdirSync(d).flatMap(n => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]))
/** Production source files, repo-relative to src, with comments removed (so prose that mentions a name is never a finding). */
const stripComments = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
const PRODUCTION = walk(SRC)
  .filter(f => /\.(ts|tsx)$/.test(f))
  .map(f => ({ file: norm(relative(SRC, f)), text: stripComments(readFileSync(f, 'utf8')) }))
const read = (file: string) => PRODUCTION.find(p => p.file === file)!.text
const outside = (prefix: string) => PRODUCTION.filter(p => !p.file.startsWith(prefix))

// ───────────── detectors (pure: text in, findings out) ─────────────

const SECTION_IDS = ['vocabulary', 'grammar', 'merksaetze', 'listening', 'reading', 'speaking', 'writing', 'review', 'test']
/** array literals made ONLY of section ids (≥3, including a section-only name such as merksaetze/review), i.e. a required-section table */
export function sectionListLiterals(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(/\[([^[\]]*)\]/g)) {
    const items = m[1]
      .split(',')
      .map(x => x.trim())
      .filter(Boolean)
    const names = items.map(x => /^'([a-z]+)'$/.exec(x)?.[1])
    if (
      items.length >= 3 &&
      names.every(n => n !== undefined && SECTION_IDS.includes(n)) &&
      names.some(n => n === 'merksaetze' || n === 'review')
    )
      out.push(m[0].slice(0, 60))
  }
  return out
}

/** declarations that (re)define an availability rule or table by name */
const RULE_NAMES =
  /\b(?:const|let|var|function)\s+(HAS_CONTENT|hasContent|HAS_SECTIONS?|REQUIRED_SECTIONS?|requiredSections\w*|unitHasContent|isSectionAvailable|isSectionEmpty|isUnitKnown|sectionStatus|sectionAvailable\w*|availableSections|sectionCount|sectionState|unitSectionProgress)\b/g
export const ruleDeclarations = (text: string): string[] => [...text.matchAll(RULE_NAMES)].map(m => m[1])
export const mentionsHasContent = (text: string) => /\bHAS_CONTENT\b/.test(text)

const FOR_UNIT = '(?:vocabulary|reading|merksaetze|listening|writing|exercises)ForUnit'
/** a unit-content selector whose result is tested for emptiness: `.length > 0`, `.length === 0`, `!selector(...)` */
export function emptinessPredicates(text: string): string[] {
  const re = new RegExp(
    `(?:${FOR_UNIT}\\([^)]*\\)(?:\\[0\\])?(?:\\.length)?\\s*(?:>\\s*0|>=\\s*1|===?\\s*0|!==?\\s*0)|!\\s*${FOR_UNIT}\\()`,
    'g',
  )
  return [...text.matchAll(re)].map(m => m[0])
}
export const grammarCountDecisions = (text: string) => [...text.matchAll(/grammarIds\.length|grammarIds\s*\?\.length/g)].map(m => m[0])

describe('detectors really detect (so the guard cannot rot silently)', () => {
  it('finds a HAS_CONTENT table and other rule declarations by name', () => {
    expect(mentionsHasContent('const HAS_CONTENT: Record<number, string[]> = {}')).toBe(true)
    expect(ruleDeclarations('export const requiredSections = (u) => []\nfunction unitHasContent() {}\nconst sectionStatus = 1')).toEqual([
      'requiredSections',
      'unitHasContent',
      'sectionStatus',
    ])
    expect(ruleDeclarations('const requiredNames = 1; const x = sectionStatusOf')).toEqual([])
  })
  it('finds a required-section table literal, but not skills, mistake kinds or ordinary arrays', () => {
    expect(sectionListLiterals("const R = { 5: ['vocabulary', 'merksaetze', 'reading', 'review'] }")).toHaveLength(1)
    expect(sectionListLiterals("const S = ['vocabulary', 'grammar', 'listening', 'reading', 'writing', 'speaking']")).toEqual([])
    expect(sectionListLiterals("const K = ['article', 'vocabulary', 'grammar', 'listening', 'writing']")).toEqual([])
    expect(sectionListLiterals("const a = ['vocabulary', 'review']")).toEqual([])
    expect(sectionListLiterals("const i = [{ id: 'x', scope: 'review' }, { scope: 'merksaetze' }, { scope: 'test' }]")).toEqual([]) // objects, not a table
  })
  it('finds emptiness predicates on unit content, but not plain retrieval or counts', () => {
    for (const bad of [
      'if (vocabularyForUnit(id).length > 0) show()',
      'const has = readingForUnit(u.id)[0] !== undefined && readingForUnit(u.id).length === 0',
      'const empty = !merksaetzeForUnit(id)',
      'listeningForUnit(id).length>=1',
    ])
      expect(emptinessPredicates(bad), bad).not.toEqual([])
    for (const ok of [
      'const r = readingForUnit(unit.id)[0]',
      'const n = vocabularyForUnit(id).length',
      "count(vocabularyForUnit(id).length, 'words')",
      'const words = vocabularyForUnit(id)',
      'list.length === 0',
    ])
      expect(emptinessPredicates(ok), ok).toEqual([])
  })
  it('finds grammar-count decisions', () => {
    expect(grammarCountDecisions('if (unit.grammarIds.length) {}')).toHaveLength(1)
    expect(grammarCountDecisions('unit.grammarIds[0]')).toEqual([])
  })
})

describe('A. no duplicated availability tables or predicates outside the central module', () => {
  it('there is source to scan (the walk is not silently empty)', () => {
    expect(PRODUCTION.length).toBeGreaterThan(100)
    expect(PRODUCTION.some(p => p.file === 'data/availability/availability.ts')).toBe(true)
  })

  it('no HAS_CONTENT table anywhere in production code', () => {
    expect(PRODUCTION.filter(p => mentionsHasContent(p.text)).map(p => p.file)).toEqual([])
  })

  it('no required-section table: section lists exist only in SECTIONS (data/units.ts) and the generated manifest', () => {
    const hits = PRODUCTION.filter(p => sectionListLiterals(p.text).length).map(p => p.file)
    expect(hits.sort()).toEqual(['data/availability/manifest.ts', 'data/units.ts'])
  })

  it('availability functions are DEFINED only in the module, with two thin wrappers kept in stats.ts', () => {
    const declared = outside('data/availability/')
      .filter(p => ruleDeclarations(p.text).length)
      .map(p => `${p.file}: ${ruleDeclarations(p.text).sort().join(', ')}`)
    // stats.ts keeps `requiredSections` and `unitHasContent` as one-line delegates for its callers; both are asserted to delegate in section B
    expect(declared).toEqual(['features/progress/stats.ts: requiredSections, unitHasContent'])
  })

  it('no independent emptiness predicate on unit content; the two known non-availability uses are pinned', () => {
    const found = Object.fromEntries(
      outside('data/availability/')
        .filter(p => p.file !== 'data/catalog.ts') // the catalog implements the selectors the module is built on
        .map(p => [p.file, emptinessPredicates(p.text).length] as const)
        .filter(([, n]) => n > 0),
    )
    expect(found).toEqual({
      // LearnScreen: shows the "N words" caption only when there are words — a label, it does not hide the unit, count progress or gate a link
      'screens/LearnScreen.tsx': 1,
      // questions.ts: which units can supply questions to a generated test (a quiz pool), not whether a unit section is offered or counted
      'features/tests/questions.ts': 1,
    })
  })

  it('no screen or feature decides from grammarIds.length (grammar availability is isSectionAvailable / sectionStatus)', () => {
    expect(
      outside('data/')
        .filter(p => grammarCountDecisions(p.text).length)
        .map(p => p.file),
    ).toEqual([])
  })

  it('only the module builds on the manifest or the derivation: no other file imports them', () => {
    for (const p of outside('data/availability/'))
      expect(p.text, p.file).not.toMatch(/availability\/(manifest|derive|current-concepts|types)'/)
  })
})

describe('B. production consumers use the central API for availability decisions', () => {
  const APPROVED: Record<string, string[]> = {
    'features/progress/stats.ts': [
      'currentConceptIds',
      'currentUnitIds',
      'isSectionAvailable',
      'isUnitKnown',
      'requiredSectionsOf',
      'unitSectionProgress',
    ],
    'screens/HomeScreen.tsx': ['isSectionAvailable'],
    'screens/LearnScreen.tsx': ['isUnitKnown'],
    'screens/UnitScreen.tsx': ['sectionStatus'],
    'features/unit-overview/availability-adapter.ts': ['requiredSectionsOf', 'sectionCount', 'sectionStatus', 'unitSectionProgress'],
  }
  const body = (file: string) => read(file).replace(/^import[\s\S]*?from\s+'[^']+'\s*$/gm, '')
  const calls = (file: string, name: string) => [...body(file).matchAll(new RegExp(`\\b${name}\\s*\\(`, 'g'))].length

  it('the consumers are exactly the approved four, and each really CALLS what it imports (no dead import standing in for a local rule)', () => {
    const users = outside('data/availability/')
      .filter(p => /from '(\.\.\/)+data\/availability'/.test(p.text))
      .map(p => p.file)
      .sort()
    expect(users).toEqual(Object.keys(APPROVED).sort())
    for (const [file, names] of Object.entries(APPROVED))
      for (const n of names) expect(calls(file, n), `${file} calls ${n}`).toBeGreaterThan(0)
    expect(read('features/progress/stats.ts')).toContain('availabilityHasContent(unit)') // the wrapper delegates
  })

  it('stats.ts keeps requiredSections / unitHasContent / unitProgress as pure delegates of the module', () => {
    const t = read('features/progress/stats.ts')
    expect(t).toMatch(/export const requiredSections = \(unit: number\): SectionId\[\] => \[\.\.\.requiredSectionsOf\(unit\)\]/)
    expect(t).toMatch(/export const unitHasContent = \(unit: number\): boolean => availabilityHasContent\(unit\)/)
    expect(t).toMatch(/export const unitProgress = [\s\S]{0,40}\{\s*const p = unitSectionProgress\(unit, s\.completed\)/)
  })

  it('badges and recommendations take "current" from the module (currentUnitIds, currentConceptIds), never a local list', () => {
    const t = read('features/progress/stats.ts')
    expect(t).toMatch(/currentUnitIds\(\)\.some\(id => unitProgress\(s, id\)\.pct === 100\)/)
    expect(t).toMatch(/const current = currentConceptIds\(\)/)
    expect(t).toMatch(/\.filter\(w => current\.has\(w\.id\)\)/)
    expect(t).toMatch(/const current = currentConceptIds\(\)\s*\n\s*return s\.completed\.filter/)
  })

  it('HomeScreen: every learning-path step is gated by isSectionAvailable for its OWN section', () => {
    const t = read('screens/HomeScreen.tsx')
    const gated = [...t.matchAll(/offered\('(\w+)'\)\s*&&[^\n]*?\{\s*section:\s*'(\w+)'/g)].map(m => [m[1], m[2]])
    const steps = [...t.matchAll(/\{\s*section:\s*'(\w+)'/g)].map(m => m[1])
    expect(steps.length).toBeGreaterThanOrEqual(7)
    expect(gated.length).toBe(steps.length)
    for (const [gate, section] of gated) expect(gate).toBe(section)
    expect(t).toMatch(/const offered = \(section: SectionId\) => isSectionAvailable\(unit\.id, section\)/)
  })

  it('LearnScreen: a unit is marked empty only through isUnitKnown + unitHasContent (the module)', () => {
    expect(read('screens/LearnScreen.tsx')).toMatch(/const empty = isUnitKnown\(u\.id\) && !unitHasContent\(u\.id\)/)
  })

  it('UnitScreen: current units are filtered by sectionStatus; the legacy gate below is the one frozen exception (see C)', () => {
    const t = read('screens/UnitScreen.tsx')
    expect(t).toMatch(/const status = \(s: SectionId\) => sectionStatus\(id, s\)/)
    expect(t).toMatch(/const visible = current \? SECTIONS\.filter\(s => status\(s\) !== 'empty'\) : SECTIONS/)
    expect(t).toMatch(/const partial = current && status\(s\) === 'partial'/)
  })

  it("stats' availability wrappers have exactly the approved importers (a new importer is a reviewed decision)", () => {
    const importers = (name: string) =>
      outside('features/progress/')
        .filter(p => new RegExp(`import \\{[^}]*\\b${name}\\b[^}]*\\} from '(?:\\.\\./)+features/progress/stats'`).test(p.text))
        .map(p => p.file)
        .sort()
    expect(importers('requiredSections')).toEqual(['screens/UnitScreen.tsx'])
    expect(importers('unitHasContent')).toEqual(['screens/LearnScreen.tsx', 'screens/UnitScreen.tsx'])
  })
})

describe('C. isPlaceholderUnit: exactly two approved production uses (both out of scope for availability)', () => {
  const uses = (text: string) => [...text.matchAll(/\bisPlaceholderUnit\s*\(/g)].length
  const production = PRODUCTION.filter(p => p.file !== 'data/curriculum.ts').filter(p => /\bisPlaceholderUnit\b/.test(p.text))

  it('it is defined once, in data/curriculum.ts, as "has a curriculum number" (registry containers)', () => {
    expect(read('data/curriculum.ts')).toMatch(/export const isPlaceholderUnit = \(u: LearningUnit\): boolean => u\.number !== undefined/)
  })

  it('production code uses it in exactly two places: data/catalog.ts and screens/UnitScreen.tsx, one call each', () => {
    expect(production.map(p => [p.file, uses(p.text)])).toEqual([
      ['data/catalog.ts', 1],
      ['screens/UnitScreen.tsx', 1],
    ])
  })

  it('catalog.ts: lesson ROUTING (does a lesson shown from this unit need an explicit ?unit= context?), not section availability', () => {
    expect(read('data/catalog.ts')).toMatch(
      /const needed = inUnit && \(isPlaceholderUnit\(unit!\) \|\| unitForConcept\(conceptId\)\?\.id !== unit!\.id\)/,
    )
  })

  it('UnitScreen.tsx: the legacy-only gate is frozen verbatim; current units never reach it (the `!current` guard)', () => {
    const t = read('screens/UnitScreen.tsx')
    expect(t).toMatch(/const gated = unit\.level === 'A1' \|\| isPlaceholderUnit\(unit\)/)
    expect(t).toMatch(
      /const empty = \(s: SectionId\) => !current && s !== 'merksaetze' && gated && !\(s === 'test' \? !!unitTest : requiredSections\(id\)\.includes\(s\)\)/,
    )
  })

  it('tooling may use it (content validation classifies containers); nothing else in scripts does so for availability', () => {
    const scripts = join(__dirname, '../../scripts')
    const users = walk(scripts)
      .filter(f => /\.(ts|mjs)$/.test(f))
      .filter(f => /\bisPlaceholderUnit\b/.test(readFileSync(f, 'utf8')))
      .map(f => norm(relative(scripts, f)))
    expect(users).toEqual(['content-validate/bundle.ts'])
  })
})
