/**
 * S1 — universal unit view model. Real data, real availability module (wired in as the injected port by THIS test: the architecture guards
 * allow only an approved list of production files to import it), and a parity check against the real UnitScreen for every current unit.
 */
import { act, cleanup, render } from '@testing-library/react'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import './load-a2'
import { AppProvider } from '../src/app/store'
import { B1_CONTENT } from '../src/data/b1/b1-content'
import { registerLevelContent, unitById } from '../src/data/catalog'
import { unitNumber } from '../src/data/curriculum'
import { UNIT_IDENTITIES } from '../src/data/registry/selectors'
import { UNIT_MANIFEST } from '../src/data/availability'
import { SECTIONS } from '../src/data/units'
import { dictionaries } from '../src/i18n'
import { unitProgress } from '../src/features/progress/stats'
import { buildUnitView, CORE_AREAS, type AvailabilityPort, type UnitView } from '../src/features/unit-overview'
import { availabilityPort as port } from '../src/features/unit-overview/availability-adapter'
import { UnitScreen } from '../src/screens/UnitScreen'
import { defaultProgress } from '../src/storage/defaults'
import { KEY } from './helpers'

registerLevelContent('B1', B1_CONTENT)

const view = (id: number, completed: string[] = []) => buildUnitView(id, { availability: port, completed })!
const area = (v: UnitView, key: string) => v.areas.find(a => a.key === key)!

beforeEach(() => {
  window.scrollTo = () => undefined
  Element.prototype.scrollIntoView = () => undefined
})
afterEach(() => cleanup())

describe('view model — structure', () => {
  it('always has the eight core areas in the agreed order (Review is the seventh, Abschlusstest the eighth); Sprechen is not among them', () => {
    const v = view(102)
    expect(v.areas.map(a => a.key)).toEqual(['vocabulary', 'grammar', 'merksaetze', 'reading', 'listening', 'writing', 'review', 'test'])
    expect(v.areas.map(a => a.no)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(CORE_AREAS).toHaveLength(8)
    expect(v.areas[6]).toMatchObject({ key: 'review', section: 'review', no: 7 })
    expect(v.areas[7]).toMatchObject({ key: 'test', no: 8 })
    expect(v.areas.filter(a => a.section === 'review')).toHaveLength(1) // exactly once
    expect(v.extras).toEqual([]) // nothing outside the structure for Units 102 and 103
    expect(view(103).extras).toEqual([])
  })

  it('a section outside the structure that the manifest requires is listed as an extra row, so the denominator is explained (Unit 1: Sprechen)', () => {
    const v = view(1)
    expect(v.extras.map(e => [e.section, e.required, e.state])).toEqual([['speaking', true, 'ready']])
    expect(v.extras[0].target).toMatch(/^\/speak\//)
    expect(v.areas.map(a => a.key)).toEqual(['vocabulary', 'grammar', 'merksaetze', 'reading', 'listening', 'writing', 'review', 'test']) // still the eight
    // required sections = rows that explain the real denominator: eight areas + extras
    const requiredRows = [...v.areas, ...v.extras].filter(r => r.required).length
    expect(requiredRows).toBe(v.progress.total)
  })

  it('for EVERY current unit the required rows (areas + extras) equal the progress denominator', () => {
    for (const u of UNIT_IDENTITIES.filter(x => x.track === 'current')) {
      const v = view(u.id)
      expect([...v.areas, ...v.extras].filter(r => r.required).length, String(u.id)).toBe(v.progress.total)
    }
  })

  it('every area label key and the review key exist in the RU, KY and DE dictionaries (no new strings needed for names)', () => {
    const v = view(103)
    for (const dict of Object.values(dictionaries))
      for (const k of v.areas.map(a => a.labelKey)) expect((dict as Record<string, string>)[k], k).toBeTruthy()
  })

  it('an unknown id has no view; a known unit gets identity from the registry', () => {
    expect(buildUnitView(999999, { availability: port })).toBeUndefined()
    const v = view(103)
    expect(v).toMatchObject({ id: 103, key: 'a1-u103', level: 'A1', track: 'current', number: 3, titleDe: 'Mein Tagesablauf' })
  })

  it('performs no side effect: it never reads or writes storage', () => {
    localStorage.clear()
    view(103, ['103:vocabulary'])
    expect(localStorage.length).toBe(0)
  })
})

describe('view model — Unit 102 (real data)', () => {
  const v = view(102)
  it('reports what exists: words, Merksätze, one reading text and Review (drilling the unit words) are ready; the rest is not ready', () => {
    expect(v.areas.map(a => [a.key, a.state])).toEqual([
      ['vocabulary', 'ready'],
      ['grammar', 'notReady'],
      ['merksaetze', 'ready'],
      ['reading', 'ready'],
      ['listening', 'notReady'],
      ['writing', 'notReady'],
      ['review', 'ready'],
      ['test', 'notReady'],
    ])
    expect(area(v, 'vocabulary').facts).toEqual([{ kind: 'words', n: 25 }])
    expect(area(v, 'merksaetze').facts).toEqual([{ kind: 'sentences', n: 6 }])
    expect(area(v, 'reading').facts).toEqual([{ kind: 'texts', n: 1 }, { kind: 'textWords', n: 59 }, { kind: 'questions', n: 1 }])
    expect(v.description).toBe('Fragen und Antworten: heißen, kommen und sein')
  })
  it('a not-ready area has no target and no facts; required flags and progress follow the manifest (4 sections)', () => {
    for (const k of ['grammar', 'listening', 'writing', 'test']) expect(area(v, k)).toMatchObject({ facts: [], required: false })
    expect(area(v, 'grammar').target).toBeUndefined()
    expect(v.areas.filter(a => a.required).map(a => a.key)).toEqual(['vocabulary', 'merksaetze', 'reading', 'review'])
    expect(v.areas[6]).toMatchObject({ state: 'ready', required: true, count: 25, target: '/practice/review?unit=102' })
    expect(v.progress).toMatchObject({ done: 0, total: 4, pct: 0 })
    expect(v.readiness).toEqual({ ready: 4, partial: 0, optional: 0, notReady: 4, unknown: 0, total: 8 })
  })
})

describe('view model — Unit 103 (real data)', () => {
  const v = view(103)
  it('shows the existing Grammatik lesson (a shared lesson referenced by the unit) with its RU/KY/DE title', () => {
    const g = area(v, 'grammar')
    expect(g.state).toBe('ready')
    expect(g.required).toBe(true)
    expect(g.target).toBe('/learn/topic/regular-verbs?unit=103')
    expect(g.facts).toHaveLength(1)
    expect(g.facts[0]).toMatchObject({ kind: 'lesson', id: 'regular-verbs', title: { ru: 'Правильные глаголы в настоящем времени', ky: 'Туура этиштер', de: 'Regelmäßige Verben im Präsens' } })
  })
  it('reports its own counts: 25 words, 5 Merksätze (not 6), 1 text of 64 words; nothing from Unit 102', () => {
    expect(area(v, 'vocabulary').facts).toEqual([{ kind: 'words', n: 25 }])
    expect(area(v, 'merksaetze').facts).toEqual([{ kind: 'sentences', n: 5 }])
    expect(area(v, 'reading').facts).toEqual([{ kind: 'texts', n: 1 }, { kind: 'textWords', n: 64 }, { kind: 'questions', n: 1 }])
    expect(v.description).toBe('Konjugation im Präsens')
    expect(v.areas.map(a => [a.key, a.state])).toEqual([
      ['vocabulary', 'ready'],
      ['grammar', 'ready'],
      ['merksaetze', 'ready'],
      ['reading', 'ready'],
      ['listening', 'notReady'],
      ['writing', 'notReady'],
      ['review', 'ready'],
      ['test', 'notReady'],
    ])
  })
  it('five required sections: progress denominator 5, readiness 5 ready / 3 not ready', () => {
    expect(v.progress.total).toBe(5)
    expect(v.readiness).toEqual({ ready: 5, partial: 0, optional: 0, notReady: 3, unknown: 0, total: 8 })
  })
  it('invents no test threshold: the view has no pass mark of any kind', () => {
    expect(JSON.stringify(v)).not.toMatch(/70|pass|Bestehens/i)
  })
})

describe('view model — Review as the eighth core area (U2)', () => {
  const current = UNIT_IDENTITIES.filter(x => x.track === 'current')
  it('all 117 current units have exactly one Review area, seventh, immediately before Abschlusstest; it stays required and is counted once', () => {
    expect(current).toHaveLength(117)
    for (const u of current) {
      const v = view(u.id)
      expect(v.areas.map(a => a.key), String(u.id)).toEqual(['vocabulary', 'grammar', 'merksaetze', 'reading', 'listening', 'writing', 'review', 'test'])
      expect(v.areas[6].required, String(u.id)).toBe(true)
      expect(v.areas[6].target, String(u.id)).toBe(`/practice/review?unit=${u.id}`)
      expect(port.required(u.id).filter(s => s === 'review'), String(u.id)).toHaveLength(1) // the manifest is untouched: once in the denominator
      expect(v.extras.map(e => e.section), String(u.id)).not.toContain('review')
    }
  })
  it('the progress denominator equals the manifest count, with and without a stored review key (no migration needed)', () => {
    for (const u of current) {
      const req = port.required(u.id)
      expect(view(u.id).progress.total, String(u.id)).toBe(req.length)
      const done = view(u.id, [`${u.id}:review`]).progress
      expect(done.total, String(u.id)).toBe(req.length)
      expect(done.done, String(u.id)).toBe(1)
    }
  })
  it('a stored review key shows Review as done when it is ready, and never when it is not ready (Review without words)', () => {
    expect(view(102, ['102:review']).areas[6]).toMatchObject({ state: 'ready', done: true })
    const noWords: AvailabilityPort = { ...port, status: (u, s) => (s === 'review' ? 'empty' : port.status(u, s)) }
    const v = buildUnitView(102, { availability: noWords, completed: ['102:review'] })!
    expect(v.areas[6]).toMatchObject({ state: 'notReady', done: false })
    expect(v.areas[6].target).toBeUndefined()
    expect(v.areas[6].facts).toEqual([])
  })
})

describe('view model — progress and completion', () => {
  it('done flags follow the stored keys; progress is the central module result', () => {
    const v = view(103, ['103:vocabulary', '103:grammar', '103:review'])
    expect(v.areas.filter(a => a.done).map(a => a.key)).toEqual(['vocabulary', 'grammar', 'review'])
    expect(v.areas[6].done).toBe(true)
    expect(v.progress).toMatchObject({ done: 3, total: 5, pct: 60 })
  })
  it('a key of another unit does not complete this one', () => {
    const v = view(103, ['102:vocabulary', '102:merksaetze'])
    expect(v.progress.done).toBe(0)
    expect(v.areas.some(a => a.done)).toBe(false)
  })
})

describe('parity with the existing application', () => {
  const currentIdentities = UNIT_IDENTITIES.filter(u => u.track === 'current')
  const current = currentIdentities.map(u => u.id)

  it('covers exactly the current curriculum: 117 units (A1 38, A2 43, B1 36); legacy units are not part of the comparison', () => {
    const per = (level: string) => currentIdentities.filter(u => u.level === level).length
    expect([per('A1'), per('A2'), per('B1')]).toEqual([38, 43, 36])
    expect(current).toHaveLength(117)
    expect(new Set(current).size).toBe(117)
  })

  it('the display number equals the unit screen number for every current unit', () => {
    for (const id of current) expect(view(id).number, String(id)).toBe(unitNumber(unitById(id)!))
  })

  it('progress equals stats.unitProgress for every current unit (with and without stored keys)', () => {
    const sets = (id: number) => [[], SECTIONS.map(s => `${id}:${s}`), [`${id}:vocabulary`, `${id}:review`]]
    for (const id of current)
      for (const completed of sets(id)) {
        const s = { ...defaultProgress(), completed }
        const p = unitProgress(s, id)
        expect(view(id, completed).progress, `${id}`).toMatchObject({ done: p.done, total: p.total, pct: p.pct })
      }
  })

  async function screenRows(id: number, completed: string[]) {
    cleanup()
    localStorage.clear()
    localStorage.setItem(KEY, JSON.stringify({ ...defaultProgress(), lang: 'ru', level: unitById(id)!.level, completed }))
    const { container } = render(
      <AppProvider>
        <UnitScreen id={id} />
      </AppProvider>,
    )
    await act(async () => {})
    // U1: the production unit screen renders the overview built from this very view model; read the cards it really shows
    return [...container.querySelectorAll('[data-testid^="area-"], [data-testid^="row-"]')]
      .filter(card => card.querySelector('a'))
      .map(card => ({ href: card.querySelector('a')!.getAttribute('href')!.replace(/^#/, ''), done: !!card.querySelector('.uu-chip--done') }))
  }

  it('the sections the real unit screen offers (links, order, targets, done marks) are exactly the non-empty areas + review, for every current unit', async () => {
    let compared = 0
    let withDone = 0
    for (const id of current) {
      const completed = id % 2 ? [] : [`${id}:vocabulary`, `${id}:reading`, `${id}:review`]
      const v = view(id, completed)
      const screen = await screenRows(id, completed)
      const expected = [...v.areas, ...v.extras].filter(a => a.state !== 'notReady').map(a => ({ href: a.target, done: a.done }))
      const byHref = (rows: { href?: string; done: boolean }[]) => Object.fromEntries(rows.map(r => [r.href!, r.done]))
      expect(Object.keys(byHref(expected)).sort(), `unit ${id} links`).toEqual(Object.keys(byHref(screen)).sort())
      expect(byHref(expected), `unit ${id} done marks`).toEqual(byHref(screen))
      compared += screen.length
      if (screen.some(r => r.done)) withDone++
    }
    // the comparison is not vacuous: many real rows were compared, including rows marked done
    expect(compared).toBeGreaterThan(300)
    expect(withDone).toBeGreaterThan(20)
  }, 120000)

  it('the production screen shows the cards in view-model order: eight areas, then extras', async () => {
    for (const id of [102, 103, 1, 201, 301]) {
      const v = view(id)
      const merged = [...v.areas.map(a => ({ section: a.section, state: a.state, target: a.target })), ...v.extras.map(e => ({ section: e.section, state: e.state, target: e.target }))]
        .filter(a => a.state !== 'notReady')
        .map(a => a.target)
      const screen = (await screenRows(id, [])).map(r => r.href)
      expect(merged, `unit ${id}`).toEqual(screen)
    }
  })
})

describe('isolation', () => {
  const dir = join(__dirname, '../src/features/unit-overview')
  const files = readdirSync(dir).map(f => join(dir, f))
  const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

  it('the view model imports only catalog, registry selectors, unit section ids, data types and its own files — not availability, storage, the app shell or React; only the adapter meets availability', () => {
    for (const f of files.filter(x => /\.tsx?$/.test(x))) {
      const adapter = f.endsWith('availability-adapter.ts')
      for (const m of strip(readFileSync(f, 'utf8')).matchAll(/from '([^']+)'/g))
        expect(m[1], f).toMatch(adapter ? /^(\.\/types|\.\.\/\.\.\/data\/availability)$/ : /^(\.\/[\w-]+|\.\.\/\.\.\/data\/(catalog|units|types|registry\/selectors))$/)
    }
  })

  it('only the production unit screen host imports it (U1), and the manifest of Units 102 and 103 is untouched', () => {
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))
    const offenders = walk(join(__dirname, '../src'))
      .filter(f => /\.(ts|tsx)$/.test(f) && !f.includes('unit-overview'))
      .filter(f => /from '[^']*unit-overview/.test(readFileSync(f, 'utf8')))
      .map(f => f.replace(/\\/g, '/').replace(/^.*\/src\//, ''))
    expect(offenders).toEqual(['screens/UnitOverviewScreen.tsx'])
    expect(UNIT_MANIFEST[102]).toEqual({ required: ['vocabulary', 'merksaetze', 'reading', 'review'] })
    expect(UNIT_MANIFEST[103]).toEqual({ required: ['vocabulary', 'grammar', 'merksaetze', 'reading', 'review'] })
    expect(existsSync(join(dir, 'build-unit-view.ts'))).toBe(true)
  })
})
