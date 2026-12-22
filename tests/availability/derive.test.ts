// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { deriveProgress, deriveSection } from '../../src/data/availability/derive'
import type { SectionState, UnitManifestEntry } from '../../src/data/availability/types'
import type { SectionId } from '../../src/data/units'
import { pct } from '../../src/utils/text'

const entry: UnitManifestEntry = {
  required: ['vocabulary', 'grammar', 'listening', 'review'],
  optional: ['reading'],
  expected: { listening: 3, reading: 2 },
}

describe('deriveSection: the five statuses', () => {
  it('ready: a required section with content (no threshold: one item is enough)', () => {
    expect(deriveSection(entry, 'vocabulary', 1)).toEqual({ status: 'ready', count: 1, classified: true })
    expect(deriveSection(entry, 'vocabulary', 25)).toMatchObject({ status: 'ready', count: 25 })
  })

  it('ready: a required section that reaches its expected count', () => {
    expect(deriveSection(entry, 'listening', 3)).toEqual({ status: 'ready', count: 3, expected: 3, classified: true })
    expect(deriveSection(entry, 'listening', 5).status).toBe('ready')
  })

  it('partial: fewer items than the manifest EXPECTS (and only then)', () => {
    expect(deriveSection(entry, 'listening', 1)).toEqual({ status: 'partial', count: 1, expected: 3, classified: true })
    expect(deriveSection(entry, 'listening', 2).status).toBe('partial')
    // no threshold declared → never partial, however little content there is
    expect(deriveSection(entry, 'vocabulary', 1).status).toBe('ready')
  })

  it('empty: no items in a classified section', () => {
    expect(deriveSection(entry, 'grammar', 0)).toEqual({ status: 'empty', count: 0, classified: true })
    expect(deriveSection(entry, 'listening', 0).status).toBe('empty') // declared threshold but nothing yet: not partial
  })

  it('optional: content in an optional section is offered but is not "ready"; its own threshold still applies', () => {
    expect(deriveSection(entry, 'reading', 2)).toEqual({ status: 'optional', count: 2, expected: 2, classified: true })
    expect(deriveSection(entry, 'reading', 1).status).toBe('partial')
    expect(deriveSection(entry, 'reading', 0).status).toBe('empty')
  })

  it('empty and unclassified: content in a section the manifest lists nowhere is not offered (and is flagged by the availability check)', () => {
    expect(deriveSection(entry, 'writing', 4)).toEqual({ status: 'empty', count: 4, classified: false })
    expect(deriveSection(undefined, 'vocabulary', 4)).toEqual({ status: 'empty', count: 4, classified: false })
  })

  it('unknown: content not loaded is NEVER reported as empty, whatever the manifest says', () => {
    for (const section of ['vocabulary', 'listening', 'reading', 'writing'] as SectionId[]) {
      const s = deriveSection(entry, section, undefined)
      expect(s.status).toBe('unknown')
      expect(s.count).toBe(0)
    }
    expect(deriveSection(undefined, 'vocabulary', undefined).status).toBe('unknown')
    expect(deriveSection(entry, 'listening', undefined).expected).toBe(3)
  })

  it('is pure: the same input gives the same answer and the manifest entry is not changed', () => {
    const before = JSON.stringify(entry)
    expect(deriveSection(entry, 'listening', 2)).toEqual(deriveSection(entry, 'listening', 2))
    expect(JSON.stringify(entry)).toBe(before)
  })
})

describe('deriveProgress', () => {
  const states =
    (m: Partial<Record<SectionId, SectionState>>) =>
    (s: SectionId): SectionState =>
      m[s] ?? { status: 'ready', count: 1, classified: true }
  const all = new Set(['7:vocabulary', '7:grammar', '7:listening', '7:review'])

  it('counts the stored keys of required sections: the denominator is the manifest, nothing else', () => {
    expect(deriveProgress(7, entry, all, states({}))).toEqual({ done: 4, total: 4, pct: 100, known: true })
    expect(deriveProgress(7, entry, ['7:vocabulary'], states({}))).toEqual({ done: 1, total: 4, pct: 25, known: true })
    expect(deriveProgress(7, entry, [], states({}))).toEqual({ done: 0, total: 4, pct: 0, known: true })
  })

  it('keys of sections that are not required (or of another unit) never count', () => {
    expect(deriveProgress(7, entry, ['7:reading', '7:writing', '8:vocabulary', 'topic:x'], states({}))).toMatchObject({ done: 0, total: 4 })
  })

  it('a PARTIAL required section never counts as completed, even when its key is stored, so the unit cannot reach 100 %', () => {
    const partial: SectionState = { status: 'partial', count: 1, expected: 3, classified: true }
    const p = deriveProgress(7, entry, all, states({ listening: partial }))
    expect(p).toEqual({ done: 3, total: 4, pct: 75, known: true })
    expect(p.pct).toBeLessThan(100)
  })

  it('adding content cannot change the denominator: more items, an optional section or an unclassified one leave total as it is', () => {
    const base = deriveProgress(7, entry, all, states({}))
    const more = deriveProgress(
      7,
      entry,
      all,
      states({
        vocabulary: { status: 'ready', count: 99, classified: true },
        reading: { status: 'optional', count: 9, classified: true },
        writing: { status: 'empty', count: 9, classified: false },
      }),
    )
    expect(more).toEqual(base)
  })

  it('UNKNOWN with a threshold is not counted and marks the result unknown; UNKNOWN without one counts by its key like before', () => {
    const unknownExpected: SectionState = { status: 'unknown', count: 0, expected: 3, classified: true }
    const unknownPlain: SectionState = { status: 'unknown', count: 0, classified: true }
    expect(deriveProgress(7, entry, all, states({ listening: unknownExpected }))).toEqual({ done: 3, total: 4, pct: 75, known: false })
    expect(
      deriveProgress(
        7,
        entry,
        all,
        states({ vocabulary: unknownPlain, grammar: unknownPlain, listening: unknownPlain, review: unknownPlain }),
      ),
    ).toEqual({
      done: 4,
      total: 4,
      pct: 100,
      known: true,
    })
  })

  it('an EMPTY required section with a stored key still counts (the key is what was earned); nothing is revoked', () => {
    const empty: SectionState = { status: 'empty', count: 0, classified: true }
    expect(deriveProgress(7, entry, all, states({ grammar: empty })).done).toBe(4)
  })

  it('a unit without a manifest entry requires nothing: 0 / 0 → 0 %', () => {
    expect(deriveProgress(9999, undefined, all, states({}))).toEqual({ done: 0, total: 0, pct: 0, known: true })
  })

  it('rounds exactly like the application percentage helper', () => {
    for (let total = 1; total <= 9; total++)
      for (let done = 0; done <= total; done++) {
        const e: UnitManifestEntry = {
          required: ['vocabulary', 'grammar', 'merksaetze', 'listening', 'reading', 'speaking', 'writing', 'review', 'test'].slice(
            0,
            total,
          ) as SectionId[],
        }
        const keys = e.required.slice(0, done).map(s => `3:${s}`)
        expect(deriveProgress(3, e, keys, states({})).pct).toBe(pct(done, total))
      }
  })

  it('accepts a Set or an array of keys', () => {
    expect(deriveProgress(7, entry, new Set(['7:vocabulary']), states({}))).toEqual(deriveProgress(7, entry, ['7:vocabulary'], states({})))
  })
})
