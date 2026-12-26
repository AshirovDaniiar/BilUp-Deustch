// @vitest-environment jsdom
// Home's next step and currentUnit with a manifest that classifies sections differently from the shipped one (a mutable copy, restored after each test).
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../src/data/availability/manifest', async importOriginal => {
  const original = await importOriginal<typeof import('../../src/data/availability/manifest')>()
  return { UNIT_MANIFEST: { ...original.UNIT_MANIFEST } }
})

import { AppProvider } from '../../src/app/store'
import { UNIT_MANIFEST } from '../../src/data/availability/manifest'
import type { UnitManifestEntry } from '../../src/data/availability/types'
import type { LanguageLevel } from '../../src/data/types'
import { currentUnit } from '../../src/features/progress/stats'
import { HomeScreen } from '../../src/screens/HomeScreen'
import { defaultProgress } from '../../src/storage/defaults'
import { KEY } from '../helpers'
import './progress-fixture' // registers A2 and B1

const original = { ...UNIT_MANIFEST } as Record<number, UnitManifestEntry>
const set = (id: number, entry: UnitManifestEntry) => ((UNIT_MANIFEST as Record<number, UnitManifestEntry>)[id] = entry)
beforeEach(() => {
  window.scrollTo = () => undefined
  Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel: () => undefined, onfinish: null })) as never
})
afterEach(() => {
  cleanup()
  for (const [id, e] of Object.entries(original)) (UNIT_MANIFEST as Record<number, UnitManifestEntry>)[Number(id)] = e
  window.location.hash = ''
})

async function resume(level: LanguageLevel, completed: string[]) {
  localStorage.clear()
  localStorage.setItem(KEY, JSON.stringify({ ...defaultProgress(), lang: 'ru', level, completed }))
  render(
    <AppProvider>
      <HomeScreen />
    </AppProvider>,
  )
  await act(async () => {})
  return {
    href: document.querySelector('.resume a.btn')?.getAttribute('href') ?? '',
    where: document.querySelector('.resume__where')?.textContent ?? '',
  }
}

// unit 102 (A1, current): required vocabulary · merksaetze · reading · review. Unit 1 is done, so 102 is the current unit.
const unit1Done = ['vocabulary', 'grammar', 'merksaetze', 'listening', 'reading', 'speaking', 'writing', 'review', 'test'].map(
  s => `1:${s}`,
)
const after = (...sections: string[]) => [...unit1Done, ...sections.map(s => `102:${s}`)]

describe('Home next step follows availability', () => {
  it('baseline: after the words the next step is the Merksätze, then the reading text, then Review, then the unit overview', async () => {
    expect((await resume('A1', after('vocabulary'))).href).toBe('#/learn/unit/102/merksaetze')
    cleanup()
    expect((await resume('A1', after('vocabulary', 'merksaetze'))).href).toMatch(/^#\/practice\/reading\/a1-re-102/)
    cleanup()
    cleanup()
    expect((await resume('A1', after('vocabulary', 'merksaetze', 'reading'))).href).toBe('#/practice/review?unit=102') // Review is the last unfinished required area
    cleanup()
    // with Review done the unit is complete, so Continue Learning moves on to the next unit (it never falls back to a finished unit's overview)
    expect((await resume('A1', after('vocabulary', 'merksaetze', 'reading', 'review'))).href).toBe('#/learn/unit/103/vocabulary')
  })

  it('an EMPTY section (content not classified by the manifest) is not offered: Merksätze is skipped', async () => {
    set(102, { required: ['vocabulary', 'reading', 'review'] }) // merksätze content exists but is listed nowhere → empty
    const r = await resume('A1', after('vocabulary'))
    expect(r.where).toContain('102')
    expect(r.href).toMatch(/^#\/practice\/reading\/a1-re-102/)
  })

  it('a PARTIAL section stays accessible and is still the next step', async () => {
    set(102, { required: ['vocabulary', 'merksaetze', 'reading', 'review'], expected: { merksaetze: 99 } })
    expect((await resume('A1', after('vocabulary'))).href).toBe('#/learn/unit/102/merksaetze')
  })

  it('an OPTIONAL section stays accessible and is offered', async () => {
    set(102, { required: ['vocabulary', 'reading', 'review'], optional: ['merksaetze'] })
    expect((await resume('A1', after('vocabulary'))).href).toBe('#/learn/unit/102/merksaetze')
  })

  it('unit 1: with the speaking scenario unclassified the step after Review is the unit test, not a speaking link', async () => {
    const done = ['vocabulary', 'grammar', 'merksaetze', 'listening', 'reading', 'review'].map(s => `1:${s}`)
    expect((await resume('A1', done)).href).toBe('#/speak/meeting')
    cleanup()
    cleanup()
    set(1, { required: ['vocabulary', 'grammar', 'merksaetze', 'listening', 'reading', 'writing', 'review', 'test'] })
    expect((await resume('A1', done)).href).toBe('#/practice/tests/unit-1')
    cleanup()
    // Review comes immediately before the unit test: without it, Review is the next step
    expect((await resume('A1', done.filter(k => k !== '1:review'))).href).toBe('#/practice/review?unit=1')
  })

  it('A2 and B1 current units never suggest listening, speaking, writing or a test (they are empty there): after the words come the Merksätze, and Review comes last', async () => {
    for (const [level, id] of [
      ['A2', 201],
      ['B1', 301],
    ] as const) {
      const r = await resume(level, [`${id}:vocabulary`, `${id}:grammar`])
      expect(r.href, level).toBe(`#/learn/unit/${id}/merksaetze`)
      cleanup()
      const r2 = await resume(level, [`${id}:vocabulary`, `${id}:grammar`, `${id}:merksaetze`, `${id}:reading`])
      expect(r2.href, level).toBe(`#/practice/review?unit=${id}`) // the only area left is Review
      cleanup()
      cleanup()
    }
  })
})

describe('currentUnit with a partial vocabulary section', () => {
  it('a unit whose vocabulary is PARTIAL is still a current unit, and it cannot be finished while it is partial', () => {
    set(1, { ...original[1], expected: { vocabulary: 999 } })
    const all = Array.from({ length: 1 }, () =>
      ['vocabulary', 'grammar', 'merksaetze', 'listening', 'reading', 'speaking', 'writing', 'review', 'test'].map(s => `1:${s}`),
    ).flat()
    expect(currentUnit({ ...defaultProgress(), completed: [] }, 'A1')?.id).toBe(1)
    expect(currentUnit({ ...defaultProgress(), completed: all }, 'A1')?.id).toBe(1) // vocabulary partial → 8/9 → not finished
  })

  it('a unit that no longer offers vocabulary at all is skipped (it is an empty container for Continue Learning)', () => {
    set(1, { ...original[1], required: ['grammar', 'merksaetze', 'listening', 'reading', 'speaking', 'writing', 'test'] })
    expect(currentUnit({ ...defaultProgress(), completed: [] }, 'A1')?.id).toBe(102)
  })
})
