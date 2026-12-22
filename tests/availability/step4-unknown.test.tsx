// @vitest-environment jsdom
// "Unknown" (level content not loaded) must never be read as empty or as completed. The availability module's isUnitKnown / unitHasContent are driven
// by hand here so that Learn and currentUnit can be seen answering for a unit they cannot judge.
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const probe = vi.hoisted(() => ({
  known: ((_id: number) => true) as (id: number) => boolean,
  hasContent: undefined as undefined | ((id: number) => boolean),
}))
vi.mock('../../src/data/availability', async importOriginal => {
  const original = await importOriginal<typeof import('../../src/data/availability')>()
  return {
    ...original,
    isUnitKnown: (id: number) => probe.known(id),
    unitHasContent: (id: number) => (probe.hasContent ? probe.hasContent(id) : original.unitHasContent(id)),
  }
})

import { App } from '../../src/app/App'
import { AppProvider } from '../../src/app/store'
import { unitsOfLevel } from '../../src/data/catalog'
import { SECTIONS } from '../../src/data/units'
import { currentUnit } from '../../src/features/progress/stats'
import { defaultProgress } from '../../src/storage/defaults'
import { dictionaries } from '../../src/i18n'
import { KEY } from '../helpers'
import './progress-fixture' // registers A2 and B1

const EMPTY_RU = dictionaries.ru.sec_empty
beforeEach(() => {
  probe.known = () => true
  probe.hasContent = undefined
  window.scrollTo = () => undefined
  Element.prototype.scrollIntoView = () => undefined
  Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel: () => undefined, onfinish: null })) as never
})
afterEach(() => {
  cleanup()
  window.location.hash = ''
})

const state = (completed: string[] = []) => ({ ...defaultProgress(), lang: 'ru' as const, completed })
async function learn(level: 'A1' | 'A2' | 'B1') {
  localStorage.clear()
  localStorage.setItem(KEY, JSON.stringify({ ...state(), level }))
  window.location.hash = `#/learn?level=${level}`
  render(
    <AppProvider>
      <App />
    </AppProvider>,
  )
  await act(async () => {
    await new Promise(r => setTimeout(r, 30))
  })
  return [...document.querySelectorAll('a.unitcard')] as HTMLElement[]
}

describe('currentUnit and unknown units', () => {
  it('an unknown unit is neither empty nor completed: it is skipped, and the next known unit is selected', () => {
    const order = unitsOfLevel('A1').map(u => u.id)
    probe.known = id => id !== order[0]
    expect(currentUnit(state(), 'A1')?.id).toBe(order[1])
  })

  it('when every unit is unknown there is nothing to select (undefined), NOT "the last unit, completed"', () => {
    probe.known = () => false
    expect(currentUnit(state(), 'A1' as never)).toBeUndefined()
    const everything = unitsOfLevel('A2').flatMap(u => SECTIONS.map(s => `${u.id}:${s}`))
    expect(currentUnit(state(everything), 'A2')).toBeUndefined()
  })

  it('known units behave exactly as before (the probe changes nothing when everything is known)', () => {
    expect(currentUnit(state(), 'A1')?.id).toBe(1)
    expect(currentUnit(state(), 'B1')?.id).toBe(301)
  })
})

describe('Learn: unknown is not empty', () => {
  it('a unit that is KNOWN to have no content shows the empty text (existing behaviour kept)', async () => {
    probe.hasContent = () => false
    const cards = await learn('A1')
    expect(cards).toHaveLength(38)
    for (const c of cards) expect(c.textContent).toContain(EMPTY_RU)
  })

  it('a unit whose content is UNKNOWN keeps its normal card: subtitle and progress, no "empty" text', async () => {
    probe.known = () => false
    probe.hasContent = () => false // what the module answers for an unloaded unit
    const cards = await learn('A1')
    expect(cards).toHaveLength(38) // nothing is hidden
    for (const c of cards) {
      expect(c.textContent).not.toContain(EMPTY_RU)
      expect(c.textContent).toMatch(/\d+\/\d+/) // the progress comes from the manifest
    }
  })

  it('with real availability the lists keep their size and order in every level', async () => {
    for (const [level, n] of [
      ['A1', 38],
      ['A2', 43],
      ['B1', 36],
    ] as const) {
      const cards = await learn(level)
      expect(
        cards.map(c => c.getAttribute('href')),
        level,
      ).toEqual(unitsOfLevel(level).map(u => `#/learn/unit/${u.id}`))
      expect(cards).toHaveLength(n)
      for (const c of cards) expect(c.textContent).toMatch(/\d+ (слов|сөз)/)
      cleanup()
    }
  })
})
