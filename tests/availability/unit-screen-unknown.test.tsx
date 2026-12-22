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
import { SECTIONS } from '../../src/data/units'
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
const labels = () => [...document.querySelectorAll('.sections .secrow b')].map(b => b.textContent)
const all = SECTIONS.map(s => dictionaries.ru[`sec_${s}` as 'sec_vocabulary'])

describe('unknown sections on a current unit page', () => {
  it('are NOT hidden: every section is rendered, in order, as a normal link', async () => {
    probe.status = 'unknown'
    for (const id of [1, 102, 202, 301]) {
      await openUnit(id, [])
      expect(labels(), `unit ${id}`).toEqual(all)
      for (const r of document.querySelectorAll('.sections .secrow')) {
        expect(r.getAttribute('href'), `unit ${id}`).toMatch(/^#\//)
        expect(r.hasAttribute('data-empty-section')).toBe(false)
        expect(r.hasAttribute('data-partial-section')).toBe(false)
      }
      cleanup()
    }
  })

  it('with real availability the same units show only their available sections (the contrast)', async () => {
    await openUnit(102, [])
    expect(labels()).toHaveLength(4)
  })

  it('a section that is genuinely empty is the only thing that is hidden', async () => {
    probe.status = 'empty'
    await openUnit(102, [])
    expect(labels()).toEqual([])
  })
})
