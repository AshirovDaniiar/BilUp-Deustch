// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { bundleProblems, readOutput, type BuildOutput, type Markers } from '../../scripts/availability/bundle-check'
import { contentMarkers, pickPresent, proseStrings, refIds } from '../../scripts/availability/bundle-markers'
import { LIMITS } from '../../scripts/availability/check-bundle'
import { CURRENT_CONCEPT_IDS } from '../../src/data/availability/current-concepts'
import { A2_UNIT_REFS } from '../../src/data/registry/refs-a2'
import { B1_UNIT_REFS } from '../../src/data/registry/refs-b1'

const A2_TEXT = 'Perfekt: wir sprechen über das letzte Wochenende und erzählen'
const B1_TEXT = 'Relativsätze im Nominativ und Akkusativ mit Beispielen aus dem Alltag'
const markers: Markers = { A2: [A2_TEXT, '"a2-sp-11-01"'], B1: [B1_TEXT, '"b1-sp-21-01"'] }

// lightweight metadata that IS allowed in the entry: the generated current-concept list (a2-/b1- lesson ids) and unit identities
const PERMITTED = `var ids=${JSON.stringify(CURRENT_CONCEPT_IDS)};var titles=["Mein letztes Jahr","Beziehungen und Kommunikation"];`
const ENTRY = `${PERMITTED}import("./a2-content-AAAA1111.js");import("./b1-content-BBBB2222.js");`

const valid = (): BuildOutput => ({
  html: '<script type="module" crossorigin src="/assets/index-ENTRY.js"></script>',
  entry: { name: 'index-ENTRY.js', text: ENTRY },
  chunks: {
    A2: [{ name: 'a2-content-AAAA1111.js', text: `x="${A2_TEXT}";"a2-sp-11-01"` }],
    B1: [{ name: 'b1-content-BBBB2222.js', text: `x="${B1_TEXT}";"b1-sp-21-01"` }],
  },
  pwa: { precache: ['index.html', 'assets/index-ENTRY.js'], lazy: ['assets/a2-content-AAAA1111.js', 'assets/b1-content-BBBB2222.js'] },
})
const problemsOf = (o: BuildOutput, limits = {}) => bundleProblems(o, markers, limits)
const withEntry = (extra: string): BuildOutput => ({ ...valid(), entry: { name: 'index-ENTRY.js', text: ENTRY + extra } })

describe('the bundle checker on synthetic build output', () => {
  it('valid output passes', () => {
    expect(problemsOf(valid())).toEqual([])
  })

  it('the permitted lightweight metadata (all 66 current concept ids, unit titles) is not a false positive', () => {
    expect(ENTRY).toContain('a2-perfekt-erfahrungen')
    expect(CURRENT_CONCEPT_IDS.length).toBe(66)
    expect(problemsOf(valid())).toEqual([])
  })

  it('an A2 marker in the entry chunk fails, naming the level and the marker', () => {
    const p = problemsOf(withEntry(`;var leak="${A2_TEXT}"`))
    expect(p).toHaveLength(1)
    expect(p[0]).toContain('entry chunk index-ENTRY.js contains 1 of 2 A2 learning-content markers')
    expect(p[0]).toContain('Perfekt: wir sprechen')
  })

  it('an A2 content id (speaking scenario) in the entry fails', () => {
    expect(problemsOf(withEntry(';var s="a2-sp-11-01"')).join('\n')).toContain(
      'contains 1 of 2 A2 learning-content markers, e.g. "\\"a2-sp-11-01\\""',
    )
  })

  it('a B1 marker in the entry chunk fails', () => {
    const p = problemsOf(withEntry(`;var leak="${B1_TEXT}"`))
    expect(p).toHaveLength(1)
    expect(p[0]).toContain('contains 1 of 2 B1 learning-content markers')
  })

  it('a missing A2 lazy chunk fails (and only A2 is reported missing)', () => {
    const o = valid()
    o.chunks.A2 = []
    const p = problemsOf(o)
    expect(p.some(x => x.startsWith('A2: no lazy chunk'))).toBe(true)
    expect(p.some(x => x.startsWith('B1: no lazy chunk'))).toBe(false)
  })

  it('a missing B1 lazy chunk fails', () => {
    const o = valid()
    o.chunks.B1 = []
    expect(problemsOf(o).some(x => x.startsWith('B1: no lazy chunk'))).toBe(true)
  })

  it('A2 and B1 content combined into the entry fails for both levels', () => {
    const o = valid()
    const combined = ENTRY + o.chunks.A2[0].text + o.chunks.B1[0].text
    const p = problemsOf({ ...o, entry: { name: 'index-ENTRY.js', text: combined }, chunks: { A2: [], B1: [] } })
    expect(p.some(x => x.includes('A2 learning-content markers'))).toBe(true)
    expect(p.some(x => x.includes('B1 learning-content markers'))).toBe(true)
    expect(p.some(x => x.startsWith('A2: no lazy chunk'))).toBe(true)
  })

  it('both levels merged into ONE chunk fails (levels must stay separate)', () => {
    const o = valid()
    const both = { name: 'a2-content-AAAA1111.js', text: o.chunks.A2[0].text + o.chunks.B1[0].text }
    o.chunks = { A2: [both], B1: [both] }
    expect(problemsOf(o).join('\n')).toContain('resolve to the same chunk')
  })

  it('B1 content inside the A2 chunk fails', () => {
    const o = valid()
    o.chunks.A2[0] = { ...o.chunks.A2[0], text: o.chunks.A2[0].text + `;"${B1_TEXT}"` }
    expect(problemsOf(o).join('\n')).toContain('A2 chunk a2-content-AAAA1111.js contains 1 B1 learning-content marker(s)')
  })

  it('a chunk that lost its markers (stale markers, or content moved elsewhere) is reported', () => {
    const o = valid()
    o.chunks.B1[0] = { ...o.chunks.B1[0], text: 'nothing here' }
    expect(problemsOf(o).join('\n')).toContain('B1 chunk b1-content-BBBB2222.js lacks 2 expected content marker(s)')
  })

  it('an entry that no longer references a chunk fails; so do a preloading index.html and a precached chunk', () => {
    expect(problemsOf({ ...valid(), entry: { name: 'index-ENTRY.js', text: PERMITTED } }).join('\n')).toContain(
      'does not reference a2-content-AAAA1111.js',
    )
    expect(
      problemsOf({ ...valid(), html: valid().html + '<link rel="modulepreload" href="/assets/b1-content-BBBB2222.js">' }).join('\n'),
    ).toContain('index.html references the B1 chunk')
    const pre = valid()
    pre.pwa = { precache: ['assets/a2-content-AAAA1111.js'], lazy: ['assets/a2-content-AAAA1111.js', 'assets/b1-content-BBBB2222.js'] }
    expect(problemsOf(pre).join('\n')).toContain('precaches a2-content-AAAA1111.js')
  })

  it('more than one chunk for a level fails; no entry chunk at all fails', () => {
    const o = valid()
    o.chunks.A2.push({ name: 'a2-content-ZZZZ9999.js', text: '' })
    expect(problemsOf(o).join('\n')).toContain('A2: 2 lazy chunks')
    expect(bundleProblems({ ...valid(), entry: undefined }, markers)).toEqual([
      'no entry chunk: index.html names no module script that exists in assets/',
    ])
  })

  it('the coarse size ceiling flags an entry the size of a merged level, and tolerates normal size', () => {
    const big = withEntry(` ${'a'.repeat(1_100_000)}`)
    expect(problemsOf(big, { entryRawMax: 1_000_000 }).join('\n')).toContain('above the ceiling 1000000')
    expect(problemsOf(valid(), LIMITS)).toEqual([])
    expect(LIMITS.entryRawMax).toBeGreaterThan(884_785) // headroom over the measured entry (≈ +13 %) …
    expect(LIMITS.entryRawMax! + 0).toBeLessThan(884_785 + 1_244_610) // … and far below entry + A2 content
  })
})

describe('readOutput reads a build directory by its own metadata, not by guessed names', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bilup-bundle-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  it('finds the entry through index.html and the lazy chunks by their level-content names', () => {
    mkdirSync(join(dir, 'assets'))
    writeFileSync(join(dir, 'index.html'), valid().html)
    writeFileSync(join(dir, 'assets', 'index-ENTRY.js'), ENTRY)
    writeFileSync(join(dir, 'assets', 'index-OTHER.js'), 'not the entry')
    writeFileSync(join(dir, 'assets', 'a2-content-AAAA1111.js'), valid().chunks.A2[0].text)
    writeFileSync(join(dir, 'assets', 'b1-content-BBBB2222.js'), valid().chunks.B1[0].text)
    writeFileSync(join(dir, 'pwa-build.json'), JSON.stringify(valid().pwa))
    const out = readOutput(dir)
    expect(out.entry?.name).toBe('index-ENTRY.js')
    expect(out.chunks.A2.map(c => c.name)).toEqual(['a2-content-AAAA1111.js'])
    expect(out.chunks.B1.map(c => c.name)).toEqual(['b1-content-BBBB2222.js'])
    expect(bundleProblems(out, markers)).toEqual([])
    expect(readFileSync(join(dir, 'assets', 'index-ENTRY.js'), 'utf8')).toBe(ENTRY)
  })
})

describe('markers are derived from the real content and never overlap permitted entry metadata', () => {
  it('prose markers are long natural-language strings, never ids; id markers are quoted scenario / test ids', () => {
    expect(
      proseStrings({
        a: 'short',
        b: 'a2-perfekt-erfahrungen',
        c: 'x'.repeat(60),
        d: 'Ein ganz normaler deutscher Satz mit vielen Wörtern darin.',
      }),
    ).toEqual(['Ein ganz normaler deutscher Satz mit vielen Wörtern darin.'])
    expect(proseStrings({ q: "it's a string with a quote inside it, long enough to pass the length" })).toEqual([])
    expect(pickPresent(['a b', 'c d'], 'a b only', 5)).toEqual(['a b'])
    const ids = refIds(A2_UNIT_REFS)
    expect(ids).toContain('a2-sp-11-01')
    expect(refIds(B1_UNIT_REFS).length).toBeGreaterThan(10)
  })

  it('real markers: plenty per level, and none of them occurs in the permitted entry metadata (concept ids, manifest, identity titles)', async () => {
    const a2 = await import('../../src/data/a2/a2-content')
    const b1 = await import('../../src/data/b1/b1-content')
    const fake = (c: unknown, refs: typeof A2_UNIT_REFS) => [...proseStrings(c), ...refIds(refs).map(i => `"${i}"`)].join('\n')
    const m = await contentMarkers({ A2: fake(a2.A2_CONTENT, A2_UNIT_REFS), B1: fake(b1.B1_CONTENT, B1_UNIT_REFS) })
    expect(m.A2.length).toBeGreaterThan(1000)
    expect(m.B1.length).toBeGreaterThan(1000)
    const metadata = [
      readFileSync(join(__dirname, '../../src/data/availability/current-concepts.ts'), 'utf8'),
      readFileSync(join(__dirname, '../../src/data/availability/manifest.ts'), 'utf8'),
      readFileSync(join(__dirname, '../../src/data/registry/units-a2.ts'), 'utf8'),
      readFileSync(join(__dirname, '../../src/data/registry/units-b1.ts'), 'utf8'),
      readFileSync(join(__dirname, '../../src/data/registry/selectors.ts'), 'utf8'),
    ].join('\n')
    for (const marker of [...m.A2, ...m.B1]) expect(metadata.includes(marker), marker).toBe(false)
    for (const id of CURRENT_CONCEPT_IDS) for (const marker of [...m.A2, ...m.B1]) expect(marker === id).toBe(false)
  }, 120_000)
})
