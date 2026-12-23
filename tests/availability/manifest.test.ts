// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkAvailability, entryProblems } from '../../scripts/availability/check'
import { BASELINE_FILES, MANIFEST_FILE, readBaselines } from '../../scripts/availability/baselines'
import { generateManifestSource, renderManifest, requiredFromBaselines } from '../../scripts/availability/manifest-source'
import { UNIT_MANIFEST } from '../../src/data/availability/manifest'
import type { UnitManifestEntry } from '../../src/data/availability/types'
import { UNIT_IDENTITIES } from '../../src/data/registry/selectors'
import { SECTIONS } from '../../src/data/units'

const baselines = readBaselines()
const baselineSections = new Map(baselines.flatMap(f => f.units.map(u => [u.id, u.sections] as const)))
const track = (id: number) => UNIT_IDENTITIES.find(u => u.id === id)!.track

describe('required-sections manifest: the initial baseline (S4.2 step 1)', () => {
  it('has exactly the 148 registered units: 117 current and 31 legacy', () => {
    const ids = Object.keys(UNIT_MANIFEST)
      .map(Number)
      .sort((a, b) => a - b)
    expect(ids).toEqual(UNIT_IDENTITIES.map(u => u.id).sort((a, b) => a - b))
    expect(ids).toHaveLength(148)
    expect(ids.filter(id => track(id) === 'current')).toHaveLength(117)
    expect(ids.filter(id => track(id) === 'legacy')).toHaveLength(31)
  })

  it("preserves EVERY unit's required sections exactly as the P0 baselines recorded them (read straight from the JSON)", () => {
    expect(baselineSections.size).toBe(148)
    for (const [id, sections] of baselineSections) expect(UNIT_MANIFEST[id].required.join(' '), `unit ${id}`).toBe(sections)
  })

  it('keeps the verified profile of the curriculum: required-section counts per track and level', () => {
    const hist = (pick: (id: number) => boolean) => {
      const h: Record<string, number> = {}
      for (const u of UNIT_IDENTITIES.filter(u => pick(u.id))) {
        const k = `${u.level}:${UNIT_MANIFEST[u.id].required.length}`
        h[k] = (h[k] ?? 0) + 1
      }
      return h
    }
    expect(hist(id => track(id) === 'current')).toEqual({ 'A1:9': 1, 'A1:4': 21, 'A1:5': 16, 'A2:5': 13, 'A2:4': 30, 'B1:5': 36 })
    // legacy: A1 units 2–10 require 7 sections, A2 (11–20) and B1 (21–32) require 8
    expect(hist(id => track(id) === 'legacy')).toEqual({ 'A1:7': 9, 'A2:8': 10, 'B1:8': 12 })
    expect(UNIT_MANIFEST[1].required).toEqual([...SECTIONS]) // unit 1: all nine, exists once, current
  })

  it('adds nothing of its own: no optional sections and no expected thresholds yet, so no unit can be partial', () => {
    for (const [id, e] of Object.entries(UNIT_MANIFEST)) {
      expect(e.optional, `unit ${id}`).toBeUndefined()
      expect(e.expected, `unit ${id}`).toBeUndefined()
    }
  })

  it('unit 127 keeps its baseline: grammar required, no threshold (its grammarPartial metadata is not part of the manifest)', () => {
    expect(UNIT_MANIFEST[127].required).toContain('grammar')
    expect(UNIT_MANIFEST[127].expected).toBeUndefined()
  })
})

// the committed file is LF; a Windows checkout (core.autocrlf) delivers CRLF, which is not drift (same approach as the P0 snapshot tests)
const manifestText = () => readFileSync(MANIFEST_FILE, 'utf8').replace(/\r\n/g, '\n')

describe('manifest generation is deterministic and checked', () => {
  it('regenerating from the P0 baselines gives exactly the committed file, byte for byte', () => {
    const a = generateManifestSource(readBaselines())
    expect(a).toBe(generateManifestSource(readBaselines()))
    expect(a).toBe(manifestText())
  })

  it('the committed file is in canonical rendered form (ids ascending, one line per unit)', () => {
    expect(manifestText()).toBe(renderManifest(UNIT_MANIFEST))
  })

  it('the generator reads only the three P0 baseline files', () => {
    expect(BASELINE_FILES.map(f => f.replace(/\\/g, '/').split('/').slice(-3).join('/'))).toEqual([
      'identity/baselines/curriculum-A1.json',
      'identity/baselines/curriculum-A2.json',
      'identity/baselines/curriculum-B1.json',
    ])
  })

  it('the availability check finds NO problem against the real manifest, registry, baselines and content', async () => {
    expect(await checkAvailability()).toEqual([])
  }, 60_000) // loads A2 and B1 (several seconds); the default 5 s is too close on a busy machine

  it('DRIFT is detected: a changed required list no longer regenerates from the baselines, and an unknown id or missing unit is not canonical', () => {
    const drifted = new Map(Object.entries(UNIT_MANIFEST).map(([id, e]) => [Number(id), e] as const))
    drifted.set(202, { required: [...UNIT_MANIFEST[202].required, 'listening'] }) // a new required section, silently added
    expect(renderManifest(drifted)).not.toBe(generateManifestSource(readBaselines()))
    drifted.delete(202)
    expect(renderManifest(drifted)).not.toBe(generateManifestSource(readBaselines()))
  })

  it('requiredFromBaselines rejects an unknown section and a unit listed twice', () => {
    expect(() => requiredFromBaselines([{ units: [{ id: 1, sections: 'vocabulary bogus' }] }])).toThrow(/unknown section/)
    expect(() =>
      requiredFromBaselines([{ units: [{ id: 1, sections: 'vocabulary' }] }, { units: [{ id: 1, sections: 'review' }] }]),
    ).toThrow(/more than one/)
  })

  it('the manifest names sections only: it imports nothing but its own types (no content, no catalog)', () => {
    const imports = [...manifestText().matchAll(/^import .* from '([^']+)'/gm)].map(m => m[1])
    expect(imports).toEqual(['./types'])
  })
})

describe('entryProblems (the structure rules of a manifest entry)', () => {
  const ok: UnitManifestEntry = { required: ['vocabulary', 'grammar'], optional: ['reading'], expected: { grammar: 2, reading: 1 } }
  it('accepts a valid entry', () => expect(entryProblems(1, ok)).toEqual([]))
  it.each([
    ['empty required', { required: [] }, /required is empty/],
    ['out of order', { required: ['grammar', 'vocabulary'] }, /SECTIONS order/],
    ['duplicate', { required: ['vocabulary', 'vocabulary'] }, /SECTIONS order/],
    ['unknown section', { required: ['vocabulary', 'bogus' as never] }, /unknown section/],
    ['required and optional', { required: ['vocabulary'], optional: ['vocabulary'] }, /both required and optional/],
    ['threshold on a section nobody classified', { required: ['vocabulary'], expected: { listening: 2 } }, /neither required nor optional/],
    ['zero threshold', { required: ['vocabulary'], expected: { vocabulary: 0 } }, /positive integer/],
    ['fractional threshold', { required: ['vocabulary'], expected: { vocabulary: 1.5 } }, /positive integer/],
    ['speaking cannot expect more than one reference', { required: ['speaking'], expected: { speaking: 2 } }, /single reference/],
    ['test cannot expect more than one reference', { required: ['test'], expected: { test: 2 } }, /single reference/],
  ] as [string, UnitManifestEntry, RegExp][])('rejects %s', (_name, e, re) => {
    expect(entryProblems(5, e).join('\n')).toMatch(re)
  })
})
