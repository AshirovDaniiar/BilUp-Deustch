// @vitest-environment jsdom
// "Unknown" is never "empty": when the availability module cannot judge a section (level content not loaded) the unit page does not hide it.
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const probe = vi.hoisted(() => ({ status: undefined as undefined | string }))
vi.mock('../../src/data/availability', async importOriginal => {
  const original = await importOriginal<typeof import('../../src/data/availability')>()
  return {
    ...original,
    sectionStatus: (unit: number, section: never) => (probe.status ? probe.status : original.sectionStatus(unit, section)),
  }
})

import { dictionaries } from '../../src/i18n'
import './progress-fixture' // registers A2 and B1
import { openUnit } from './unit-screen-harness'

beforeEach(() => {
  probe.status = undefined
  window.scrollTo = () => undefined
  Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel: () => undefined, onfinish: null })) as never
})
afterEach(() => {
  cleanup()
  window.location.hash = ''
})
// U1: the page is the universal overview; "openable" = a card that has a link
const cards = () => [...document.querySelectorAll('[data-testid^="area-"], [data-testid^="row-"]')]
const labels = () => cards().filter(c => c.querySelector('a')).map(c => c.querySelector('h3')?.textContent)
const AREAS = ['vocabulary', 'grammar', 'merksaetze', 'reading', 'listening', 'writing', 'review', 'test'].map(s => dictionaries.ru[`sec_${s}` as 'sec_vocabulary'])

describe('unknown sections on a current unit page', () => {
  it('are NOT hidden: every section is rendered, in order, as a normal link', async () => {
    probe.status = 'unknown'
    for (const id of [1, 102, 202, 301]) {
      await openUnit(id, [])
      // every area and review is rendered (none hidden); each is a link unless the unit has no route for it at all (a unit without a grammar lesson)
      expect(cards().filter(c => c.getAttribute('data-testid')!.startsWith('area-')).map(c => c.querySelector('h3')?.textContent), `unit ${id}`).toEqual(AREAS)
      expect(labels().length, `unit ${id}`).toBeGreaterThanOrEqual(7)
      for (const c of cards()) {
        expect(c.getAttribute('data-state'), `unit ${id}`).toBe('unknown')
        expect(c.textContent).not.toContain(dictionaries.ru.sec_empty) // unknown is never shown as "not ready"
        for (const a of c.querySelectorAll('a')) expect(a.getAttribute('href'), `unit ${id}`).toMatch(/^#\/(?!speak\/undefined)/)
      }
      cleanup()
    }
  })

  it('with real availability the same unit offers links only for its available sections (the contrast)', async () => {
    await openUnit(102, [])
    expect(labels()).toHaveLength(4)
  })

  it('a section that is genuinely empty is the only thing shown as "not ready": no link', async () => {
    probe.status = 'empty'
    await openUnit(102, [])
    expect(labels()).toEqual([])
    for (const c of cards()) expect(c.getAttribute('data-state')).toBe('notReady')
  })
})
