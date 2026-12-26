// @vitest-environment jsdom
// Partial and optional sections on the unit page. The shipped manifest has no thresholds, so these use a synthetic, mutable copy (restored after each test).
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../src/data/availability/manifest', async importOriginal => {
  const original = await importOriginal<typeof import('../../src/data/availability/manifest')>()
  return { UNIT_MANIFEST: { ...original.UNIT_MANIFEST } }
})

import { UNIT_MANIFEST } from '../../src/data/availability/manifest'
import type { UnitManifestEntry } from '../../src/data/availability/types'
import { dictionaries } from '../../src/i18n'
import { storedRecord } from '../helpers'
import './progress-fixture' // registers A2 and B1
import { openUnit } from './unit-screen-harness'

const manifest = UNIT_MANIFEST as Record<number, UnitManifestEntry>
const original = { ...manifest }
beforeEach(() => {
  window.scrollTo = () => undefined
  Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel: () => undefined, onfinish: null })) as never
})
afterEach(() => {
  cleanup()
  for (const [id, e] of Object.entries(original)) manifest[Number(id)] = e
  window.location.hash = ''
})

// U1: the page is the universal overview — one card per area (data-testid area-<key>), review as row-review
const rowOf = (section: string) => document.querySelector(`[data-testid="area-${section}"], [data-testid="row-${section}"]`) ?? undefined
/** the cards that can be opened (not "not ready"), as section ids */
const openable = () => [...document.querySelectorAll('[data-testid^="area-"], [data-testid^="row-"]')].filter(c => c.querySelector('a')).map(c => c.getAttribute('data-testid')!.replace(/^(area|row)-/, ''))
const hrefOf = (section: string) => rowOf(section)?.querySelector('a')?.getAttribute('href')
const isDone = (section: string) => !!rowOf(section)?.querySelector('.uu-chip--done')
const progress = () => (document.querySelector('.uu-ringbox')?.textContent ?? '').replace(/\s+/g, '')

describe('partial section (the manifest expects more items than exist)', () => {
  const partial = () => (manifest[102] = { required: ['vocabulary', 'merksaetze', 'reading', 'review'], expected: { merksaetze: 99 } })

  it('stays accessible: same link, same position, with a clear "in progress" note and a data marker', async () => {
    partial()
    await openUnit(102, [])
    const row = rowOf('merksaetze')!
    expect(hrefOf('merksaetze')).toBe('#/learn/unit/102/merksaetze')
    expect(row.getAttribute('data-state')).toBe('partial')
    expect(row.textContent).toContain(dictionaries.ru.sec_partial)
    expect(openable()).toEqual(['vocabulary', 'merksaetze', 'reading', 'review']) // nothing else becomes openable
    expect(document.querySelectorAll('[data-state="partial"]')).toHaveLength(1)
  })

  it('is never shown as finished, even when its completion key is stored, and the unit cannot reach 100 %', async () => {
    partial()
    await openUnit(102, ['102:vocabulary', '102:merksaetze', '102:reading', '102:review'])
    expect(isDone('merksaetze')).toBe(false)
    expect(progress()).toContain('3/4')
    expect(progress()).toContain('75%')
    expect(isDone('vocabulary')).toBe(true) // the other sections are unaffected
  })

  it('the note is shown in Russian, Kyrgyz and German, each from its own dictionary', async () => {
    for (const lang of ['ru', 'ky', 'de'] as const) {
      partial()
      await openUnit(102, [], lang)
      const row = document.querySelector('[data-state="partial"]')!
      expect(row.textContent).toContain(dictionaries[lang].sec_partial)
      cleanup()
    }
  })

  it('writes nothing: completion keys and XP stay exactly as stored (no item-level progress, no new keys)', async () => {
    partial()
    const stored = ['102:vocabulary', '102:merksaetze']
    await openUnit(102, stored)
    const rec = storedRecord() as { progress: { completed: string[]; xp: number } }
    expect(rec.progress.completed).toEqual(stored)
    expect(rec.progress.xp).toBe(0)
  })

  it('a READY section has no note and no marker', async () => {
    await openUnit(102, [])
    expect(document.querySelectorAll('[data-state="partial"]')).toHaveLength(0)
    expect(document.body.textContent).not.toContain(dictionaries.ru.sec_partial)
  })
})

describe('optional section', () => {
  it('is an ordinary accessible link without a note, and is not part of the completion denominator', async () => {
    manifest[102] = { required: ['vocabulary', 'reading', 'review'], optional: ['merksaetze'] }
    await openUnit(102, [])
    const row = rowOf('merksaetze')!
    expect(hrefOf('merksaetze')).toBe('#/learn/unit/102/merksaetze')
    expect(row.getAttribute('data-state')).toBe('optional')
    expect(row.textContent).not.toContain(dictionaries.ru.sec_partial)
    expect(openable()).toEqual(['vocabulary', 'merksaetze', 'reading', 'review'])
    expect(progress()).toContain('0/3') // three required sections, not four
  })

  it('finishing it does not move the unit toward 100 %', async () => {
    manifest[102] = { required: ['vocabulary', 'reading', 'review'], optional: ['merksaetze'] }
    await openUnit(102, ['102:merksaetze'])
    expect(progress()).toContain('0/3')
  })
})

describe('a section the manifest does not list is not offered even though content exists', () => {
  it('Merksätze content that nobody classified is shown as "not ready", with no link and no done mark (and the availability check fails until the manifest says so)', async () => {
    manifest[102] = { required: ['vocabulary', 'reading', 'review'] }
    await openUnit(102, ['102:merksaetze'])
    expect(rowOf('merksaetze')!.getAttribute('data-state')).toBe('notReady')
    expect(hrefOf('merksaetze')).toBeUndefined()
    expect(isDone('merksaetze')).toBe(false)
    expect(openable()).toEqual(['vocabulary', 'reading', 'review'])
  })
})
