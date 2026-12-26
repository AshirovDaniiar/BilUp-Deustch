/**
 * S2 — the generic unit overview UI and its dev preview. jsdom checks DOM / ARIA / focus / text; it is NOT a visual or screen-reader test
 * (those were done in a real browser, see the S2 report).
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildUnitView } from '../src/features/unit-overview'
import { availabilityPort } from '../src/features/unit-overview/availability-adapter'
import { UnitOverviewView } from '../src/features/unit-overview/ui/UnitOverviewView'
import { UnitOverviewPreview } from '../src/features/unit-overview/preview/UnitOverviewPreview'
import { dictionaries, makeT } from '../src/i18n'
import { KY_MISSING, OVERVIEW_STRINGS, overviewT } from '../src/features/unit-overview/ui/strings'
import { factText } from '../src/features/unit-overview/ui/format'
import type { Lang } from '../src/data/types'

afterEach(() => cleanup())

const repo = join(__dirname, '..')
const read = (...p: string[]) => readFileSync(join(repo, ...p), 'utf8')
const show = (unit: number, lang: Lang = 'de', completed: string[] = [], onNavigate?: (to: string) => void) => {
  const view = buildUnitView(unit, { availability: availabilityPort, completed })!
  return render(<UnitOverviewView view={view} lang={lang} t={makeT(lang)} onNavigate={onNavigate} />)
}
const card = (k: string) => screen.getByTestId(`area-${k}`)

describe('generic overview: one component, any unit', () => {
  it('renders Unit 102 and Unit 103 with their OWN titles, numbers, topics and counts', () => {
    show(102)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Wer bin ich?')
    expect(document.body.textContent).toContain('Einheit 02 · A1')
    expect(within(card('merksaetze')).getByText(/6 /)).toBeTruthy()
    expect(document.body.textContent).toContain('Fragen und Antworten: heißen, kommen und sein')
    cleanup()
    show(103)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Mein Tagesablauf')
    expect(document.body.textContent).toContain('Einheit 03 · A1')
    expect(within(card('merksaetze')).getByText(/5 /)).toBeTruthy()
    expect(document.body.textContent).toContain('Konjugation im Präsens')
    expect(document.body.textContent).not.toContain('Wer bin ich')
  })

  it('shows all eight areas in order with real states: Unit 102 has no Grammatik, Unit 103 has its existing lesson', () => {
    show(102)
    expect(screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual(['Wortschatz', 'Grammatik', 'Merksätze', 'Lesen', 'Hören', 'Schreiben', 'Wiederholung', 'Abschlusstest'])
    expect(card('grammar').getAttribute('data-state')).toBe('notReady')
    expect(within(card('grammar')).getByText(/Noch nicht bereit/)).toBeTruthy()
    expect(within(card('grammar')).queryByRole('link')).toBeNull()
    cleanup()
    show(103)
    expect(card('grammar').getAttribute('data-state')).toBe('ready')
    expect(within(card('grammar')).getByText('Regelmäßige Verben im Präsens')).toBeTruthy()
    expect(within(card('grammar')).getByRole('link').getAttribute('href')).toBe('#/learn/topic/regular-verbs?unit=103')
    for (const k of ['listening', 'writing', 'test']) expect(card(k).getAttribute('data-state')).toBe('notReady')
  })

  it('invents no pass mark and no test content: the test card of both units is just "not ready"', () => {
    for (const u of [102, 103]) {
      cleanup()
      show(u)
      expect(within(card('test')).queryByRole('link')).toBeNull()
      expect(document.body.textContent).not.toMatch(/70\s?%|Bestehens/)
    }
  })

  it('Review is the seventh normal card (before Abschlusstest) with its existing route, and there is no Sprechen row for Units 102/103', () => {
    show(103)
    const review = card('review')
    expect(within(review).getByRole('link').getAttribute('href')).toBe('#/practice/review?unit=103')
    expect(review.textContent).toContain('7 / 8')
    expect(card('test').textContent).toContain('8 / 8')
    expect(within(review).getByText('Wiederholung des Stoffs dieser Einheit')).toBeTruthy()
    expect(screen.queryByTestId('row-review')).toBeNull() // no separate review row any more
    expect(screen.queryByTestId('row-speaking')).toBeNull()
  })

  it('explains the real denominator: Unit 1 requires Sprechen, so it appears as an extra row', () => {
    show(1)
    expect(screen.getByTestId('row-speaking')).toBeTruthy()
    expect(within(screen.getByTestId('row-speaking')).getByRole('link').getAttribute('href')).toMatch(/^#\/speak\//)
  })

  it('progress is the real result of the central module and done marks follow the stored keys', () => {
    show(103, 'de', ['103:vocabulary', '103:grammar', '103:review'])
    expect(screen.getByRole('img', { name: /3 \/ 5/ })).toBeTruthy()
    expect(within(card('vocabulary')).getByText(/Abgeschlossen/)).toBeTruthy()
    expect(within(card('merksaetze')).queryByText(/Abgeschlossen/)).toBeNull()
    expect(within(card('review')).getByText(/Abgeschlossen/)).toBeTruthy()
  })
})

describe('generic overview: languages (no invented translations)', () => {
  it('RU: area names come from the dictionary, new strings from the feature table', () => {
    show(103, 'ru')
    expect(within(card('vocabulary')).getByRole('heading', { level: 3 }).textContent).toBe(dictionaries.ru.sec_vocabulary)
    expect(within(card('listening')).getByText(OVERVIEW_STRINGS.ru.notReady, { exact: false })).toBeTruthy()
  })

  it('KY: area names and lesson title come from the dictionary, the new strings from the approved table (no Russian left on the page)', () => {
    show(103, 'ky')
    expect(within(card('vocabulary')).getByRole('heading', { level: 3 }).textContent).toBe(dictionaries.ky.sec_vocabulary)
    expect(within(card('merksaetze')).getByRole('heading', { level: 3 }).textContent).toBe('Merksätze')
    expect(within(card('grammar')).getByText('Туура этиштер')).toBeTruthy()
    expect(within(card('listening')).getByText('Азырынча даяр эмес', { exact: false })).toBeTruthy()
    expect(within(card('vocabulary')).getByText('Материал бар', { exact: false })).toBeTruthy()
    expect(within(card('vocabulary')).getByText('Милдеттүү')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Сегиз окуу багыты' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Бөлүмдө азыр эмне бар' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Кошумча материалдар' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Сөздөр: Ачуу' })).toBeTruthy()
    // 'текст' is the same word in Russian and Kyrgyz (approved), so the Russian-leak check skips the text keys
    for (const [k, ru] of Object.entries(OVERVIEW_STRINGS.ru)) if (k !== 'text' && k !== 'texts') expect(document.body.textContent).not.toContain(ru)
  })

  it('the approved Kyrgyz table is complete: KY_MISSING is empty, every key has a Kyrgyz text (different from the Russian one, except the shared word «текст»), RU/DE/KY share the same keys', () => {
    expect(KY_MISSING).toEqual([])
    expect(OVERVIEW_STRINGS.ky.reviewDesc).toBe('Бул бөлүмдө ушул блокто үйрөнгөн материалдарды кайталаңыз.') // approved text, exact
    expect(overviewT('ky')('reviewDesc')).toBe('Бул бөлүмдө ушул блокто үйрөнгөн материалдарды кайталаңыз.')
    expect(Object.keys(OVERVIEW_STRINGS.ky).sort()).toEqual(Object.keys(OVERVIEW_STRINGS.ru).sort())
    expect(Object.keys(OVERVIEW_STRINGS.de).sort()).toEqual(Object.keys(OVERVIEW_STRINGS.ru).sort())
    for (const k of Object.keys(OVERVIEW_STRINGS.ru) as (keyof typeof OVERVIEW_STRINGS.ru)[]) {
      expect(OVERVIEW_STRINGS.ky[k]).toBeTruthy()
      if (k !== 'text' && k !== 'texts') expect(OVERVIEW_STRINGS.ky[k]).not.toBe(OVERVIEW_STRINGS.ru[k]) // «текст» is identical in both languages
    }
    expect(overviewT('ky')('open')).toBe('Ачуу')
  })

  it('counters: Kyrgyz nouns keep one form after a numeral; RU and DE keep their plural rules', () => {
    const f = (lang: 'ru' | 'ky' | 'de', kind: 'texts' | 'questions' | 'words', n: number) => {
      const t = makeT(lang)
      return factText({ kind, n } as never, lang, t, overviewT(lang)).text
    }
    expect([1, 3].map(n => f('ky', 'texts', n))).toEqual(['1 текст', '3 текст'])
    expect([1, 5].map(n => f('ky', 'questions', n))).toEqual(['1 суроо', '5 суроо'])
    expect(f('ky', 'words', 25)).toBe('25 сөз')
    expect([1, 2, 5, 21].map(n => f('ru', 'texts', n))).toEqual(['1 текст', '2 текста', '5 текстов', '21 текст'])
    expect([1, 2, 5].map(n => f('ru', 'questions', n))).toEqual(['1 вопрос', '2 вопроса', '5 вопросов'])
    expect([1, 3].map(n => f('de', 'texts', n))).toEqual(['1 Text', '3 Texte'])
    expect([1, 3].map(n => f('de', 'questions', n))).toEqual(['1 Frage', '3 Fragen'])
  })

  it('the shared dictionaries are untouched: no overview key was added to src/i18n (the project ratchets stay as they are)', () => {
    for (const d of [read('src/i18n/ru.ts'), read('src/i18n/de.ts'), read('src/i18n/ky.ts')]) expect(d).not.toMatch(/\buo_/)
  })
})

describe('generic overview: navigation, structure and accessibility', () => {
  it('a link navigates like the app (hash route) unless the host intercepts it', () => {
    const onNavigate = vi.fn()
    show(103, 'de', [], onNavigate)
    fireEvent.click(within(card('vocabulary')).getByRole('link'))
    expect(onNavigate).toHaveBeenCalledWith('/learn/unit/103/vocabulary')
  })

  it('has exactly one h1, h2 sections and h3 cards, and every action has a descriptive accessible name', () => {
    show(103)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThanOrEqual(3)
    for (const link of screen.getAllByRole('link')) expect(link.getAttribute('aria-label') ?? link.textContent).toMatch(/\S+: Öffnen|Öffnen/)
    expect(within(card('vocabulary')).getByRole('link', { name: 'Wortschatz: Öffnen' })).toBeTruthy()
  })

  it('status is never colour only: every card has a text label (and a glyph hidden from assistive technology)', () => {
    show(103)
    for (const k of ['vocabulary', 'grammar', 'listening']) expect(card(k).textContent).toMatch(/Inhalt vorhanden|Noch nicht bereit/)
  })

  it('reads and writes no storage', () => {
    localStorage.clear()
    show(103, 'ky', ['103:vocabulary'])
    expect(localStorage.length).toBe(0)
  })
})

describe('dev preview: the same components for both units', () => {
  it('switches between Unit 102 and 103 in place; the draft exercise exists only for Unit 102', () => {
    render(<UnitOverviewPreview />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const unit = screen.getByLabelText('Einheit') as HTMLSelectElement
    expect(unit.value).toBe('102')
    expect(screen.getByTestId('overlay-badge-merksaetze').textContent).toBe('machine-proposed — not approved')
    fireEvent.change(unit, { target: { value: '103' } })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Mein Tagesablauf')
    expect(screen.queryByTestId('overlay-badge-merksaetze')).toBeNull()
    expect(screen.queryByTestId('overlay-action-merksaetze')).toBeNull()
  })

  it('the Unit 102 draft opens the existing exercise component and returns to the overview with focus on the heading', () => {
    render(<UnitOverviewPreview />)
    fireEvent.click(screen.getByTestId('overlay-action-merksaetze'))
    expect(screen.getByTestId('proto-root')).toBeTruthy()
    expect(screen.getByTestId('proto-draft').textContent).toBe('machine-proposed — not approved')
    fireEvent.click(screen.getByRole('button', { name: /Übersicht/ }))
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
  })

  it('links show their target instead of navigating, and language / simulated progress change the view', () => {
    render(<UnitOverviewPreview />)
    fireEvent.change(screen.getByLabelText('Einheit'), { target: { value: '103' } })
    fireEvent.click(within(card('grammar')).getByRole('link'))
    expect(screen.getByTestId('preview-nav').textContent).toContain('/learn/topic/regular-verbs?unit=103')
    fireEvent.change(screen.getByLabelText('Fortschritt (simuliert)'), { target: { value: 'all' } })
    expect(screen.getByRole('img', { name: /5 \/ 5/ })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Sprache'), { target: { value: 'ky' } })
    expect(within(card('grammar')).getByText('Туура этиштер')).toBeTruthy()
  })
})

describe('isolation of the preview and the generic UI', () => {
  const ui = join(repo, 'src/features/unit-overview/ui')
  const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

  it('no generic UI source mentions a particular unit', () => {
    for (const f of readdirSync(ui).filter(n => /\.(tsx?|css)$/.test(n))) {
      const text = strip(read('src/features/unit-overview/ui', f))
      expect(text, f).not.toMatch(/\b10[23]\b|UNIT_ID|Einheit 0\d|u102/)
    }
  })

  it('the generic UI imports no availability, storage, router, store, or exercise prototype', () => {
    for (const f of readdirSync(ui).filter(n => /\.tsx?$/.test(n)))
      for (const m of strip(read('src/features/unit-overview/ui', f)).matchAll(/from '([^']+)'/g))
        expect(m[1], f).toMatch(/^(react|\.\/[\w-]+|\.\.\/types|\.\.\/\.\.\/\.\.\/(data\/types|i18n|utils\/text))$/)
  })

  it('only the dev HTML loads the preview; production sources never reference it; the entry is not in index.html', () => {
    expect(existsSync(join(repo, 'dev-unit-overview.html'))).toBe(true)
    expect(read('dev-unit-overview.html')).toContain('/src/features/unit-overview/preview/preview-entry.tsx')
    expect(read('index.html')).not.toMatch(/unit-overview|dev-unit/)
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))
    const offenders = walk(join(repo, 'src'))
      .filter(f => /\.(ts|tsx)$/.test(f) && !f.includes('features\\unit-overview') && !f.includes('features/unit-overview'))
      .filter(f => /from '[^']*unit-overview/.test(readFileSync(f, 'utf8')))
      .map(f => f.replace(/\\/g, '/').replace(/^.*\/src\//, ''))
    // U1: the production unit screen host is the one approved consumer of the shared overview; nothing references the PREVIEW
    expect(offenders).toEqual(['screens/UnitOverviewScreen.tsx'])
    expect(read('src/screens/UnitOverviewScreen.tsx')).not.toMatch(/preview|unit102-design|merksaetze-prototype|overlays/)
  })
})

describe('Review description (U2): the approved Kyrgyz text is shown on the Kyrgyz page', () => {
  it('KY page shows the approved sentence in the Review card; RU and DE keep their own texts', () => {
    show(103, 'ky')
    expect(within(card('review')).getByText('Бул бөлүмдө ушул блокто үйрөнгөн материалдарды кайталаңыз.')).toBeTruthy()
    cleanup()
    show(103, 'ru')
    expect(within(card('review')).getByText('Повторение материала этого юнита')).toBeTruthy()
  })
})
