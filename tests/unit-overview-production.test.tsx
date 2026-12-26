// @vitest-environment jsdom
/** U1 — the production route `#/learn/unit/:id` renders the universal unit overview from real application state and real unit data. */
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../src/app/App'
import { AppProvider } from '../src/app/store'
import { isCurrentUnitId } from '../src/data/catalog'
import { UNIT_IDENTITIES } from '../src/data/registry/selectors'
import { dictionaries } from '../src/i18n'
import { buildUnitView } from '../src/features/unit-overview'
import { availabilityPort } from '../src/features/unit-overview/availability-adapter'
import { defaultProgress } from '../src/storage/defaults'
import { KEY } from './helpers'
import { area, cardHref, cards, notReadyCards, openCards } from './overview-dom'
import './availability/progress-fixture' // registers A2 and B1

vi.setConfig({ testTimeout: 120_000 })
type Lang = 'ru' | 'ky' | 'de'

async function open(hash: string, lang: Lang = 'ru', completed: string[] = []) {
  localStorage.clear()
  localStorage.setItem(KEY, JSON.stringify({ ...defaultProgress(), lang, completed }))
  window.location.hash = hash
  const view = render(
    <AppProvider>
      <App />
    </AppProvider>,
  )
  await act(async () => {
    await new Promise(r => setTimeout(r, 20))
  })
  return view
}
beforeEach(() => {
  window.scrollTo = () => undefined
  Element.prototype.scrollIntoView = () => undefined
  Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel: () => undefined, onfinish: null })) as never
})
afterEach(() => {
  cleanup()
  window.location.hash = ''
})

const current = UNIT_IDENTITIES.filter(u => u.track === 'current').map(u => u.id)

describe('the production route renders the universal overview', () => {
  it('#/learn/unit/102 and /103 render <UnitOverviewView> with their own real data', async () => {
    await open('#/learn/unit/102')
    expect(document.querySelector('[data-testid="unit-overview"]')?.getAttribute('data-unit')).toBe('102')
    expect(document.querySelector('h1')?.textContent).toBe('Wer bin ich?')
    expect(area('merksaetze')!.textContent).toContain('6 ')
    cleanup()
    await open('#/learn/unit/103')
    expect(document.querySelector('[data-testid="unit-overview"]')?.getAttribute('data-unit')).toBe('103')
    expect(document.querySelector('h1')?.textContent).toBe('Mein Tagesablauf')
    expect(cardHref(area('grammar')!)).toBe('#/learn/topic/regular-verbs?unit=103')
  })

  it('every one of the 117 current units builds an overview from real data and renders it on the production route', async () => {
    expect(current).toHaveLength(117)
    expect([...new Set(UNIT_IDENTITIES.filter(u => u.track === 'current').map(u => u.level))].sort()).toEqual(['A1', 'A2', 'B1'])
    for (const id of current) {
      expect(buildUnitView(id, { availability: availabilityPort }), `unit ${id}`).toBeDefined()
      await open(`#/learn/unit/${id}`)
      expect(document.querySelector(`[data-testid="unit-overview"][data-unit="${id}"]`), `unit ${id}`).not.toBeNull()
      expect(cards(), `unit ${id}`).toHaveLength(8 + (id === 1 ? 1 : 0)) // eight areas (Review is the seventh) (+ Sprechen of Unit 1 as an extra row)
      cleanup()
    }
  })

  it('legacy units keep their historical page (the overview is for the current curriculum only)', async () => {
    const legacy = UNIT_IDENTITIES.find(u => u.track === 'legacy')!
    expect(isCurrentUnitId(legacy.id)).toBe(false)
    await open(`#/learn/unit/${legacy.id}`)
    expect(document.querySelector('[data-testid="unit-overview"]')).toBeNull()
    expect(document.querySelectorAll('.sections .secrow').length).toBeGreaterThan(0)
  })

  it('an unknown unit id is "not found", not an empty overview', async () => {
    await open('#/learn/unit/99999')
    expect(document.querySelector('[data-testid="unit-overview"]')).toBeNull()
  })
})

describe('localization (the application language is used)', () => {
  it.each(['ru', 'ky', 'de'] as const)('%s: area names, "not ready" text and progress label come from that dictionary', async lang => {
    await open('#/learn/unit/102', lang)
    const d = dictionaries[lang]
    expect(area('vocabulary')!.querySelector('h3')!.textContent).toBe(d.sec_vocabulary)
    expect(area('grammar')!.textContent).toContain(d.sec_empty)
    expect(document.querySelector('.uu-ringbox')!.textContent).toContain(d.unitProgress)
    expect(document.querySelector('[data-testid="unit-overview"]')!.getAttribute('lang')).toBe(lang)
  })
})

describe('Review labels (U2)', () => {
  it.each([
    ['ru', 'Повторение'],
    ['ky', 'Кайталоо'],
    ['de', 'Wiederholung'],
  ] as const)('%s: the Review card is named «%s», seventh of eight, and the global practice label is unchanged', async (lang, name) => {
    await open('#/learn/unit/102', lang)
    expect(dictionaries[lang].sec_review).toBe(name)
    expect(area('review')!.querySelector('h3')!.textContent).toBe(name)
    expect(area('review')!.textContent).toContain('7 / 8')
    expect(area('test')!.textContent).toContain('8 / 8')
    expect(cards().map(c => c.getAttribute('data-testid')).slice(0, 8)).toEqual(['vocabulary', 'grammar', 'merksaetze', 'reading', 'listening', 'writing', 'review', 'test'].map(k => `area-${k}`))
  })
  it('the global "smart review" lab keeps its own labels', () => {
    expect(dictionaries.ru.lab_review).toBe('Умное повторение')
    expect(dictionaries.ky.lab_review).toBe('Акылдуу кайталоо')
  })
  it('Sprechen of Unit 1 stays an extra row, not a ninth area', async () => {
    await open('#/learn/unit/1')
    expect(document.querySelectorAll('[data-testid^="area-"]')).toHaveLength(8)
    expect(document.querySelector('[data-testid="row-speaking"]')).not.toBeNull()
    expect(document.querySelector('[data-testid="row-review"]')).toBeNull()
  })
})

describe('real availability and real completion', () => {
  it('Unit 102: grammar, listening, writing and test are "not ready": no link, no count, never done — even if a completion key is stored', async () => {
    await open('#/learn/unit/102', 'ru', ['102:vocabulary', '102:writing', '102:test'])
    expect(notReadyCards().map(c => c.getAttribute('data-testid'))).toEqual(['area-grammar', 'area-listening', 'area-writing', 'area-test'])
    for (const c of notReadyCards()) {
      expect(cardHref(c)).toBeNull()
      expect(c.querySelector('.uu-chip--done')).toBeNull()
      expect(c.querySelector('.uu-facts')).toBeNull()
    }
    expect(area('vocabulary')!.querySelector('.uu-chip--done')).not.toBeNull() // real completion is shown
  })

  it('the progress ring and percentage are the central availability numbers for the stored keys; nothing is written', async () => {
    const stored = ['102:vocabulary', '102:merksaetze']
    await open('#/learn/unit/102', 'ru', stored)
    const p = availabilityPort.progress(102, stored)
    expect(document.querySelector('.uu-ringbox')!.textContent).toContain(`${p.done}/${p.total}`)
    expect(document.querySelector('.uu-ringbox b')!.textContent).toBe(`${p.pct}%`)
    const rec = JSON.parse(localStorage.getItem('bilup-deutsch:progress') ?? localStorage.getItem(KEY) ?? '{}')
    expect(JSON.stringify(rec)).not.toContain('"102:reading"')
  })

  it('a partial section is shown as partial and never done', async () => {
    const { UNIT_MANIFEST } = await import('../src/data/availability/manifest')
    const m = UNIT_MANIFEST as Record<number, unknown>
    const before = m[102]
    m[102] = { required: ['vocabulary', 'merksaetze', 'reading', 'review'], expected: { merksaetze: 99 } }
    try {
      await open('#/learn/unit/102', 'ru', ['102:merksaetze'])
      expect(area('merksaetze')!.getAttribute('data-state')).toBe('partial')
      expect(area('merksaetze')!.querySelector('.uu-chip--done')).toBeNull()
    } finally {
      m[102] = before
    }
  })
})

describe('navigation uses the existing routes', () => {
  it('Unit 102: the cards link to the existing Wortschatz, Merksätze, Lesen routes and review', async () => {
    await open('#/learn/unit/102')
    expect(cardHref(area('vocabulary')!)).toBe('#/learn/unit/102/vocabulary')
    expect(cardHref(area('merksaetze')!)).toBe('#/learn/unit/102/merksaetze')
    expect(cardHref(area('reading')!)).toMatch(/^#\/practice\/reading\/.+/)
    expect(cardHref(area('review')!)).toBe('#/practice/review?unit=102')
  })

  it('Unit 1 links all eight areas to existing routes, including listening, writing and the final test', async () => {
    await open('#/learn/unit/1')
    expect(openCards().map(c => cardHref(c))).toEqual([
      '#/learn/unit/1/vocabulary',
      '#/learn/topic/articles?unit=1',
      '#/learn/unit/1/merksaetze',
      expect.stringMatching(/^#\/practice\/reading\//),
      expect.stringMatching(/^#\/practice\/listening\//),
      expect.stringMatching(/^#\/practice\/writing\//),
      '#/practice/review?unit=1',
      '#/practice/tests/unit-1',
      '#/speak/meeting',
    ])
  })

  it('the existing activity routes still render their own screens', async () => {
    await open('#/learn/unit/102/merksaetze')
    expect(document.querySelector('[data-testid="unit-overview"]')).toBeNull()
    expect(document.body.textContent).toContain(dictionaries.ru.sec_merksaetze)
    cleanup()
    await open('#/learn/unit/102/vocabulary')
    expect(document.body.textContent).toContain(dictionaries.ru.sec_vocabulary)
    cleanup()
    await open('#/learn/unit/1')
    for (const c of openCards()) {
      const to = cardHref(c)!.slice(1)
      cleanup()
      await open(`#${to}`)
      expect(document.body.textContent, to).not.toMatch(/404|Not found/i)
      await open('#/learn/unit/1')
    }
  })

  it('the Merksätze card offers the existing activity only: no draft badge, no exercise action, no machine-proposed claim', async () => {
    await open('#/learn/unit/102')
    const c = area('merksaetze')!
    expect(c.querySelector('[data-testid^="overlay-"]')).toBeNull()
    expect(c.className).not.toContain('draft')
    expect(document.body.textContent).not.toMatch(/machine-proposed|Entwurf/i)
  })
})
