// @vitest-environment jsdom
// Imports NOTHING that registers A2 or B1: both levels start unloaded, as in the real entry bundle.
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppProvider } from '../../src/app/store'
import { isLevelContentLoaded } from '../../src/data/catalog'
import { isUnitKnown, isSectionAvailable } from '../../src/data/availability'
import { currentUnit } from '../../src/features/progress/stats'
import { HomeScreen } from '../../src/screens/HomeScreen'
import { defaultProgress } from '../../src/storage/defaults'
import { KEY } from '../helpers'

beforeEach(() => {
  window.scrollTo = () => undefined
  Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel: () => undefined, onfinish: null })) as never
})
afterEach(() => cleanup())

describe('unloaded A2 / B1 (lazy loading preserved)', () => {
  it('starts with only A1 loaded', () => {
    expect([isLevelContentLoaded('A1'), isLevelContentLoaded('A2'), isLevelContentLoaded('B1')]).toEqual([true, false, false])
  })

  it('currentUnit of an unloaded level is undefined: there is no unit to judge, and no "empty" or "completed" one is invented', () => {
    for (const level of ['A2', 'B1'] as const) {
      expect(currentUnit({ ...defaultProgress(), completed: [] }, level)).toBeUndefined()
      expect(currentUnit({ ...defaultProgress(), completed: ['201:vocabulary', '301:vocabulary'] }, level)).toBeUndefined()
    }
    expect(currentUnit({ ...defaultProgress(), completed: [] }, 'A1')?.id).toBe(1)
  })

  it('no section of an unloaded unit is offered, and the unit is unknown (not empty)', () => {
    for (const id of [201, 243, 301, 336]) {
      expect(isUnitKnown(id)).toBe(false)
      for (const s of ['vocabulary', 'grammar', 'merksaetze', 'reading', 'review'] as const)
        expect(isSectionAvailable(id, s), `${id}/${s}`).toBe(false)
    }
  })

  it('Home for an A2 learner, rendered BEFORE the A2 chunk has loaded, falls back to the A1 unit and shows a real next step (no empty card)', async () => {
    localStorage.clear()
    localStorage.setItem(KEY, JSON.stringify({ ...defaultProgress(), lang: 'ru', level: 'A2', completed: [] }))
    render(
      <AppProvider>
        <HomeScreen />
      </AppProvider>,
    )
    expect(isLevelContentLoaded('A2')).toBe(false) // the first paint happens before the lazy chunk
    expect(document.querySelector('.resume__where')?.textContent).toContain('A1')
    expect(document.querySelector('.resume a.btn')?.getAttribute('href')).toBe('#/learn/unit/1/vocabulary')
    await act(async () => {})
  })
})
