// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const src = join(__dirname, '../../src')
const norm = (p: string) => p.split(sep).join('/')
const walk = (d: string): string[] => readdirSync(d).flatMap(n => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]))
const files = walk(src).filter(f => /\.(ts|tsx)$/.test(f))
const importsOf = (f: string) =>
  [...readFileSync(f, 'utf8').matchAll(/(?:import|export)[^;]*?from\s+'(\.[^']*)'|import\s*\(\s*'(\.[^']*)'\s*\)/gs)].map(m =>
    norm(relative(src, resolve(dirname(f), m[1] ?? m[2]))).replace(/\.(ts|tsx)$/, ''),
  )
const own = files.filter(f => norm(relative(src, f)).startsWith('data/availability/'))

describe('availability module boundaries (S4.2 steps 0–6)', () => {
  it('exists as exactly: types, derive, manifest, current-concepts, availability, index', () => {
    expect(own.map(f => norm(relative(src, f))).sort()).toEqual(
      ['availability', 'current-concepts', 'derive', 'index', 'manifest', 'types'].map(n => `data/availability/${n}.ts`),
    )
  })

  it('never imports A2 or B1 content (lazy loading is preserved): only the catalog, the unit sections, the identity-only registry selectors and its own files', () => {
    for (const f of own)
      for (const target of importsOf(f)) {
        expect(target.startsWith('data/a2') || target.startsWith('data/b1'), `${norm(relative(src, f))} → ${target}`).toBe(false)
        expect(
          ['data/catalog', 'data/units', 'data/registry/selectors'].includes(target) || target.startsWith('data/availability/'),
          `${norm(relative(src, f))} → ${target}`,
        ).toBe(true)
      }
  })

  it('the pure derivation, the types and the manifest import no catalog and no content at all', () => {
    for (const n of ['derive', 'types', 'manifest'])
      for (const target of importsOf(join(src, `data/availability/${n}.ts`)))
        expect(['data/units', 'data/availability/types'], `${n} → ${target}`).toContain(target)
  })

  // The approved consumers and exactly what each may take (steps 3–6). Badges and recommendations live in stats.ts and use none of these names
  // for that purpose; no other screen or feature imports the module.
  const APPROVED: Record<string, string[]> = {
    'features/progress/stats.ts': [
      'currentConceptIds',
      'currentUnitIds',
      'isSectionAvailable',
      'isUnitKnown',
      'requiredSectionsOf',
      'unitHasContent as availabilityHasContent',
      'unitSectionProgress',
    ],
    'screens/HomeScreen.tsx': ['isSectionAvailable'],
    'screens/LearnScreen.tsx': ['isUnitKnown'],
    'screens/UnitScreen.tsx': ['sectionStatus'],
    'features/unit-overview/availability-adapter.ts': ['requiredSectionsOf', 'sectionCount', 'sectionStatus', 'unitSectionProgress'],
  }
  const importedNames = (file: string) => {
    const text = readFileSync(join(src, file), 'utf8')
    return [...text.matchAll(/import \{([^}]*)\} from '(?:\.\.\/)+data\/availability'/g)].flatMap(m =>
      m[1]
        .split(',')
        .map(x => x.trim())
        .filter(Boolean),
    )
  }

  it('is consumed ONLY by the approved integrations (stats.ts, HomeScreen, LearnScreen, UnitScreen); nothing else imports it', () => {
    const users = files
      .filter(f => !norm(relative(src, f)).startsWith('data/availability/'))
      .filter(f => importsOf(f).some(t => t.startsWith('data/availability')))
      .map(f => norm(relative(src, f)))
      .sort()
    expect(users).toEqual(Object.keys(APPROVED).sort())
  })

  it('each approved consumer takes exactly its approved names, through the public index', () => {
    for (const [file, names] of Object.entries(APPROVED)) expect(importedNames(file).sort(), file).toEqual([...names].sort())
    expect(readFileSync(join(src, 'features/progress/stats.ts'), 'utf8')).not.toContain('HAS_CONTENT') // the old availability table is gone
  })

  it('consumers use the index only: none reaches into the manifest, the derivation or the catalog binding directly', () => {
    for (const file of Object.keys(APPROVED))
      for (const target of importsOf(join(src, file)).filter(t => t.startsWith('data/availability')))
        expect(target, file).toBe('data/availability')
  })

  it('no A2/B1 content is imported eagerly by the consumers (lazy loading preserved)', () => {
    for (const file of Object.keys(APPROVED))
      for (const target of importsOf(join(src, file)))
        expect(target.startsWith('data/a2') || target.startsWith('data/b1'), `${file} → ${target}`).toBe(false)
  })

  it('does not touch storage, progress or the UI', () => {
    for (const f of own) {
      const text = readFileSync(f, 'utf8')
      expect(text, f).not.toMatch(/localStorage|storage\/|\.\.\/progress|useApp|react/)
    }
  })
})
