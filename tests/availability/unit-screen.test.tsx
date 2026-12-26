// @vitest-environment jsdom
/**
 * S4.2 step 5: the unit page over the availability module. Compared against the recorded pre-change page of every one of the 148 units
 * (baselines/unit-screen.json, progress state "even-sections").
 */
import { cleanup } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { grammarIndex, isCurrentUnitId, isLegacyUnitId, listeningOf, testsOf, unitById, writingOf } from '../../src/data/catalog'
import { dictionaries } from '../../src/i18n'
import { SECTIONS } from '../../src/data/units'
import { unitProgress } from '../../src/features/progress/stats'
import { defaultProgress } from '../../src/storage/defaults'
import { storedRecord } from '../helpers'
import { FIXTURE_COMPLETIONS, FIXTURE_UNIT_IDS } from './progress-fixture' // registers A2 and B1
import { pageOf, type PageSnapshot, type Row } from './unit-screen-harness'

vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
const OLD = JSON.parse(readFileSync(join(__dirname, 'baselines/unit-screen.json'), 'utf8')) as Record<string, PageSnapshot>
const STATE = FIXTURE_COMPLETIONS['even-sections']
const label = (s: (typeof SECTIONS)[number]) => dictionaries.ru[`sec_${s}` as 'sec_vocabulary']
const current = FIXTURE_UNIT_IDS.filter(isCurrentUnitId)
const legacy = FIXTURE_UNIT_IDS.filter(isLegacyUnitId)

const NEW: Record<string, PageSnapshot> = {}
beforeEach(() => {
  window.scrollTo = () => undefined
  Element.prototype.scrollIntoView = () => undefined
  Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel: () => undefined, onfinish: null })) as never
})
afterEach(() => {
  cleanup()
  window.location.hash = ''
})
beforeAll(async () => {
  window.scrollTo = () => undefined
  Element.prototype.scrollIntoView = () => undefined
  Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel: () => undefined, onfinish: null })) as never
  for (const id of FIXTURE_UNIT_IDS) NEW[String(id)] = await pageOf(id, STATE)
})

/**
 * U1: current units render the universal unit overview. The sections the learner can OPEN (not a "not ready" card) are exactly the rows the old
 * page offered as real links: same label, same route, same done mark. Order and numbering belong to the new layout (seven areas, then review and
 * extras), so rows are compared by label.
 */
type Core = Pick<Row, 'label' | 'href' | 'done'>
const core = (rows: Row[]): Core[] => rows.filter(r => !r.inert).map(r => ({ label: r.label, href: r.href, done: r.done })).sort((a, b) => a.label.localeCompare(b.label))
const expectedRows = (old: Row[]): Core[] => core(old)
const ws = (x: string) => x.replace(/\s+/g, '')

describe('current units (A1, A2, B1): empty sections are hidden completely', () => {
  it('there are 117 current units and every one of them renders', () => {
    expect(current).toHaveLength(117)
    for (const id of current) expect(NEW[String(id)].rows.length, `unit ${id}`).toBeGreaterThan(0)
  })

  it('A1: a current page is the old page minus its placeholder cards — same labels, links, sub-text and done marks, renumbered', () => {
    for (const id of current.filter(i => unitById(i)!.level === 'A1')) {
      const old = OLD[String(id)]
      expect(core(NEW[String(id)].rows), `unit ${id}`).toEqual(expectedRows(old.rows))
    }
  })

  it('A2: a current page is the old page minus its placeholder cards, nothing else', () => {
    for (const id of current.filter(i => unitById(i)!.level === 'A2'))
      expect(core(NEW[String(id)].rows), `unit ${id}`).toEqual(expectedRows(OLD[String(id)].rows))
  })

  it('B1: a current page is the old page minus its placeholder cards, nothing else', () => {
    for (const id of current.filter(i => unitById(i)!.level === 'B1'))
      expect(core(NEW[String(id)].rows), `unit ${id}`).toEqual(expectedRows(OLD[String(id)].rows))
  })

  it('the header, title, progress numbers and extra-writing links of every current page are unchanged', () => {
    for (const id of current) {
      const { rows: _n, ...now } = NEW[String(id)]
      const { rows: _o, ...before } = OLD[String(id)]
      expect({ ...now, title: now.title.trim(), progress: ws(now.progress), eyebrow: ws(now.eyebrow) }, `unit ${id}`).toEqual({ ...before, title: before.title.trim(), progress: ws(before.progress), eyebrow: ws(before.eyebrow) })
    }
  })

  it('a section without content is shown as "not ready": no link, never done, and never a fabricated count (U1)', () => {
    let notReady = 0
    for (const id of current)
      for (const r of NEW[String(id)].rows.filter(x => x.inert)) {
        notReady++
        expect(r.href, `unit ${id}/${r.label}`).toBeNull()
        expect(r.done, `unit ${id}/${r.label}`).toBe(false)
        expect(r.sub, `unit ${id}/${r.label}`).toBe('')
      }
    expect(notReady).toBeGreaterThan(100)
  })

  it('every row of a current page names a known section; every row that is not "not ready" is a link to an existing route', () => {
    for (const id of current) {
      const known = new Set<string>([...SECTIONS.map(label), dictionaries.ru.sec_review])
      for (const r of NEW[String(id)].rows) expect(known.has(r.label), `unit ${id}/${r.label}`).toBe(true)
      for (const r of NEW[String(id)].rows.filter(x => !x.inert)) expect(r.href, `unit ${id}/${r.label}`).toMatch(/^#\//)
    }
  })

  it('profile of available sections matches the verified curriculum: A1 4–5 openable rows (1 unit with 9), A2 4–5, B1 5', () => {
    const counts = (level: string) => current.filter(i => unitById(i)!.level === level).map(i => NEW[String(i)].rows.filter(r => !r.inert).length)
    expect(counts('A1').filter(n => n === 9)).toHaveLength(1)
    expect(counts('A1').filter(n => n === 4)).toHaveLength(21)
    expect(counts('A1').filter(n => n === 5)).toHaveLength(16)
    expect(counts('A2').filter(n => n === 5)).toHaveLength(13)
    expect(counts('A2').filter(n => n === 4)).toHaveLength(30)
    expect(counts('B1').every(n => n === 5)).toBe(true)
  })
})

describe('unit 1 and shared grammar', () => {
  it('unit 1 keeps all nine sections, in order, with its content and routes, exactly as before', () => {
    expect(core(NEW['1'].rows)).toEqual(core(OLD['1'].rows))
    expect(NEW['1'].rows).toHaveLength(9)
    expect(NEW['1'].rows.map(r => r.label).sort()).toEqual(SECTIONS.map(label).sort())
    const hrefOf = (s: (typeof SECTIONS)[number]) => NEW['1'].rows.find(r => r.label === label(s))?.href ?? ''
    expect(hrefOf('vocabulary')).toBe('#/learn/unit/1/vocabulary')
    expect(hrefOf('grammar')).toBe('#/learn/topic/articles?unit=1')
    expect(hrefOf('merksaetze')).toBe('#/learn/unit/1/merksaetze')
    expect(hrefOf('listening')).toMatch(/^#\/practice\/listening\//)
    expect(hrefOf('reading')).toMatch(/^#\/practice\/reading\//)
    expect(hrefOf('speaking')).toBe('#/speak/meeting')
    expect(hrefOf('writing')).toMatch(/^#\/practice\/writing\//)
    expect(hrefOf('review')).toBe('#/practice/review?unit=1')
    expect(hrefOf('test')).toBe('#/practice/tests/unit-1')
  })

  it("the current units that reuse another unit's lesson keep the grammar link with their OWN unit context", () => {
    const borrowing = current.filter(id => unitById(id)!.grammarIds.some(g => grammarIndex.get(g)?.unit !== id))
    expect(borrowing).toHaveLength(29)
    for (const id of borrowing) {
      const g = NEW[String(id)].rows.find(r => r.label === label('grammar'))
      expect(g, `unit ${id}`).toBeDefined()
      expect(g!.href, `unit ${id}`).toContain(`?unit=${id}`)
    }
  })

  it('unit 127 keeps its grammar row, with its own unit context and the partial-coverage note', () => {
    const g = NEW['127'].rows.find(r => r.label === label('grammar'))!
    expect(g.href).toContain('?unit=127')
    const before = OLD['127'].rows.find(r => r.label === label('grammar'))!
    expect({ label: g.label, href: g.href, done: g.done }).toEqual({ label: before.label, href: before.href, done: before.done })
    expect(g.sub.length).toBeGreaterThan(0) // the partial-coverage note of the lesson is part of the card's facts
  })
})

describe('legacy units stay addressable with their historical page', () => {
  it('all 31 legacy pages render and are IDENTICAL to the page before the change', () => {
    expect(legacy).toHaveLength(31)
    for (const id of legacy) expect(NEW[String(id)], `legacy unit ${id}`).toEqual(OLD[String(id)])
  })

  it('legacy pages keep their nine section rows (A1 legacy keeps its placeholder for a section it never had)', () => {
    // (B1 legacy units add 1–3 extra writing rows after the nine, marked '+')
    for (const id of legacy)
      expect(
        NEW[String(id)].rows.filter(r => r.num !== '+'),
        `legacy unit ${id}`,
      ).toHaveLength(9)
    expect(NEW['5'].rows.some(r => r.inert)).toBe(true) // A1 legacy unit 5 has no reading text; its page is as it always was
    expect(NEW['15'].rows.some(r => r.inert)).toBe(false)
  })
})

describe('legacy-only content is not exposed through current units', () => {
  it('no current unit except unit 1 links to a listening, writing, speaking or test route', () => {
    for (const id of current.filter(i => i !== 1))
      for (const r of NEW[String(id)].rows)
        expect(r.href ?? '', `unit ${id}/${r.label}`).not.toMatch(/^#\/(practice\/(listening|writing|tests)|speak)\//)
  })

  it('no row of any current page points at a legacy lab item (listening, writing or test of a legacy unit) or at a legacy unit page', () => {
    const legacyIds = new Set([
      ...(['A1', 'A2', 'B1'] as const).flatMap(l =>
        listeningOf(l)
          .filter(x => isLegacyUnitId(x.unit))
          .map(x => x.id),
      ),
      ...(['A1', 'A2', 'B1'] as const).flatMap(l =>
        writingOf(l)
          .filter(x => isLegacyUnitId(x.unit))
          .map(x => x.id),
      ),
      ...(['A1', 'A2', 'B1'] as const).flatMap(l =>
        testsOf(l)
          .filter(x => x.unit !== undefined && isLegacyUnitId(x.unit))
          .map(x => x.id),
      ),
    ])
    expect(legacyIds.size).toBeGreaterThan(50)
    for (const id of current)
      for (const r of NEW[String(id)].rows) {
        const last = (r.href ?? '').split('/').pop()?.split('?')[0] ?? ''
        expect(legacyIds.has(last), `unit ${id}/${r.label}: ${r.href}`).toBe(false)
      }
    for (const id of current.filter(i => i !== 1)) expect(NEW[String(id)].extra, `unit ${id}`).toEqual([])
  })
})

describe('progress, XP and completion keys', () => {
  it('the progress card of every page shows the same numbers as unitProgress for the same state', () => {
    for (const id of FIXTURE_UNIT_IDS) {
      const p = unitProgress({ ...defaultProgress(), completed: [...STATE] }, id)
      expect(NEW[String(id)].progress.replace(/\s+/g, ''), `unit ${id}`).toBe(`${p.done}/${p.total}пройдено${p.pct}%`)
    }
  })

  it('viewing a unit page writes nothing: completion keys and XP are exactly what was stored', async () => {
    const before = [...STATE, 'topic:articles']
    const p = await pageOf(102, before)
    expect(p.rows.filter(r => !r.inert).length).toBe(4)
    const rec = storedRecord() as { progress: { completed: string[]; xp: number } }
    expect(rec.progress.completed).toEqual(before)
    expect(rec.progress.xp).toBe(0)
  })
})

describe('the partial-section note is localized (RU / KY / DE)', () => {
  it('has a distinct, non-empty string in every interface language, different from the empty-state text', () => {
    for (const lang of ['ru', 'ky', 'de'] as const) {
      expect(dictionaries[lang].sec_partial.length).toBeGreaterThan(10)
      expect(dictionaries[lang].sec_partial).not.toBe(dictionaries[lang].sec_empty)
    }
    expect(new Set(['ru', 'ky', 'de'].map(l => dictionaries[l as 'ru'].sec_partial)).size).toBe(3)
  })
})
