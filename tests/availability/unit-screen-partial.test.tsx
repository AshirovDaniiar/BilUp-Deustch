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

const rowOf = (section: string) =>
  [...document.querySelectorAll('.sections .secrow')].find(
    r => r.querySelector('b')?.textContent === dictionaries.ru[`sec_${section}` as 'sec_vocabulary'],
  )
const labels = () => [...document.querySelectorAll('.sections .secrow b')].map(b => b.textContent)
const progress = () => (document.querySelector('.card .row--between')?.textContent ?? '').replace(/\s+/g, '')

describe('partial section (the manifest expects more items than exist)', () => {
  const partial = () => (manifest[102] = { required: ['vocabulary', 'merksaetze', 'reading', 'review'], expected: { merksaetze: 99 } })

  it('stays accessible: same link, same position, with a clear "in progress" note and a data marker', async () => {
    partial()
    await openUnit(102, [])
    const row = rowOf('merksaetze')!
    expect(row.getAttribute('href')).toBe('#/learn/unit/102/merksaetze')
    expect(row.getAttribute('data-partial-section')).toBe('merksaetze')
    expect(row.textContent).toContain(dictionaries.ru.sec_partial)
    expect(labels()).toHaveLength(4) // nothing else appears or disappears
    expect(document.querySelectorAll('[data-partial-section]')).toHaveLength(1)
  })

  it('is never shown as finished, even when its completion key is stored, and the unit cannot reach 100 %', async () => {
    partial()
    await openUnit(102, ['102:vocabulary', '102:merksaetze', '102:reading', '102:review'])
    const row = rowOf('merksaetze')!
    expect(row.classList.contains('is-done')).toBe(false)
    expect(row.querySelector('.secrow__num')?.textContent).toBe('2')
    expect(progress()).toContain('3/4')
    expect(progress()).toContain('75%')
    expect(rowOf('vocabulary')!.classList.contains('is-done')).toBe(true) // the other sections are unaffected
  })

  it('the note is shown in Russian, Kyrgyz and German, each from its own dictionary', async () => {
    for (const lang of ['ru', 'ky', 'de'] as const) {
      partial()
      await openUnit(102, [], lang)
      const row = document.querySelector('[data-partial-section]')!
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
    expect(document.querySelectorAll('[data-partial-section]')).toHaveLength(0)
    expect(document.body.textContent).not.toContain(dictionaries.ru.sec_partial)
  })
})

describe('optional section', () => {
  it('is an ordinary accessible link without a note, and is not part of the completion denominator', async () => {
    manifest[102] = { required: ['vocabulary', 'reading', 'review'], optional: ['merksaetze'] }
    await openUnit(102, [])
    const row = rowOf('merksaetze')!
    expect(row.getAttribute('href')).toBe('#/learn/unit/102/merksaetze')
    expect(row.hasAttribute('data-partial-section')).toBe(false)
    expect(row.textContent).not.toContain(dictionaries.ru.sec_partial)
    expect(labels()).toEqual(['vocabulary', 'merksaetze', 'reading', 'review'].map(s => dictionaries.ru[`sec_${s}` as 'sec_vocabulary']))
    expect(progress()).toContain('0/3') // three required sections, not four
  })

  it('finishing it does not move the unit toward 100 %', async () => {
    manifest[102] = { required: ['vocabulary', 'reading', 'review'], optional: ['merksaetze'] }
    await openUnit(102, ['102:merksaetze'])
    expect(progress()).toContain('0/3')
  })
})

describe('a section the manifest does not list is hidden even though content exists', () => {
  it('Merksätze content that nobody classified is not offered (and the availability check fails until the manifest says so)', async () => {
    manifest[102] = { required: ['vocabulary', 'reading', 'review'] }
    await openUnit(102, [])
    expect(rowOf('merksaetze')).toBeUndefined()
    expect(labels()).toHaveLength(3)
  })
})
