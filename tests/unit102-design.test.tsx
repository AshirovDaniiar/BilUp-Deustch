import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { Unit102Design } from '../src/features/unit102-design/Unit102Design'
import { AREAS, READINESS, UNIT } from '../src/features/unit102-design/unit102-facts'
import { UNIT_102_EXERCISES } from '../src/features/merksaetze-prototype/unit102-exercises'
import { A1_MERKSATZE } from '../src/data/a1-merksaetze'
import { vocabForUnit } from '../src/data/vocabulary'
import { readingForUnit } from '../src/data/reading'

const repo = join(__dirname, '..')
const read = (...p: string[]) => readFileSync(join(repo, ...p), 'utf8')
const correct = (i: number) => UNIT_102_EXERCISES[i].options.findIndex(o => o.correct)
const wrong = (i: number) => UNIT_102_EXERCISES[i].options.findIndex(o => !o.correct)
const pick = (n: number) => fireEvent.click(screen.getByTestId(`proto-option-${n}`))
const open = () => {
  render(<Unit102Design />)
  fireEvent.click(screen.getByTestId('open-merksaetze'))
}

describe('Unit 102 design preview — overview', () => {
  it('shows level, unit number, title, topic and the seven areas in order', () => {
    render(<Unit102Design />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Wer bin ich?')
    expect(document.body.textContent).toContain('A1 · Einheit 02')
    expect(UNIT.topic.length).toBeGreaterThan(5) // read from the Merksätze source, not invented
    const names = screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)
    expect(names).toEqual(['Wortschatz', 'Grammatik', 'Merksätze', 'Lesen', 'Hören', 'Schreiben', 'Abschlusstest'])
  })

  it('counts come from the real data (25 words, 6 Merksätze, 1 reading text)', () => {
    expect(vocabForUnit(102)).toHaveLength(25)
    expect(A1_MERKSATZE.find(u => u.unit === 102)!.sentences).toHaveLength(6)
    expect(readingForUnit(102)).toHaveLength(1)
    render(<Unit102Design />)
    expect(within(screen.getByTestId('area-vocabulary')).getByText('25 Wörter')).toBeTruthy()
    expect(within(screen.getByTestId('area-merksaetze')).getByText('6 Merksätze')).toBeTruthy()
    expect(within(screen.getByTestId('area-reading')).getByText('1 Text')).toBeTruthy()
  })

  it('represents readiness honestly: only vocabulary and reading exist, Merksätze is a draft, four areas are not ready', () => {
    expect(AREAS.map(a => [a.key, a.state])).toEqual([
      ['vocabulary', 'present'],
      ['grammar', 'planned'],
      ['merksaetze', 'draft'],
      ['reading', 'present'],
      ['listening', 'planned'],
      ['writing', 'planned'],
      ['test', 'planned'],
    ])
    expect(READINESS).toEqual({ present: 2, draft: 1, planned: 4, total: 7 })
    render(<Unit102Design />)
    for (const k of ['grammar', 'listening', 'writing', 'test']) {
      const card = screen.getByTestId(`area-${k}`)
      expect(card.getAttribute('data-state')).toBe('planned')
      expect(card.textContent).toContain('Noch ')
      expect(card.textContent).not.toMatch(/abgeschlossen|fertig|100/i)
      expect(within(card).queryByRole('button')).toBeNull() // nothing unavailable is clickable
    }
    expect(screen.getByTestId('area-merksaetze').textContent).toContain('machine-proposed — not approved')
  })

  it('progress is a placeholder at 0 of 7 and Sprechen is shown as outside the seven areas', () => {
    render(<Unit102Design />)
    expect(screen.getByRole('img', { name: /Lernfortschritt: 0 von 7 \(Platzhalter\)/ })).toBeTruthy()
    expect(screen.getByTestId('outside-note').textContent).toContain('Sprechen')
    expect(screen.getByTestId('outside-note').textContent).toContain('nicht zu den sieben')
    expect(screen.getByTestId('dev-banner').textContent).toContain('kein Fortschritt wird gespeichert')
  })

  it('does not invent a description: the planned grammar topic is the one recorded in the curriculum data', () => {
    render(<Unit102Design />)
    expect(screen.getByTestId('area-grammar').textContent).toContain('Geplantes Thema: Personalpronomen im Nominativ')
  })
})

describe('Unit 102 design preview — Merksätze exercise', () => {
  it('opens from the overview, shows the draft badge, step progress, task type, prompt and three options', () => {
    open()
    expect(screen.getByTestId('proto-draft').textContent).toBe('machine-proposed — not approved')
    expect(screen.getByTestId('proto-counter').textContent).toBe('Aufgabe 1 von 5')
    expect(screen.getByRole('progressbar', { name: /Fortschritt/ })).toBeTruthy()
    expect(screen.getByTestId('proto-prompt').textContent).toBe(UNIT_102_EXERCISES[0].prompt)
    expect([0, 1, 2].map(n => screen.getByTestId(`proto-option-${n}`).textContent?.replace(/^[ABC]/, '').replace(/[✓✕]|richtig|falsch/g, '')))
      .toEqual(UNIT_102_EXERCISES[0].options.map(o => o.text))
  })

  it('uses the same exercises and logic: correct and incorrect feedback, retry, result and restart', () => {
    open()
    for (let i = 0; i < 5; i++) {
      expect(screen.getByTestId('proto-prompt').textContent).toBe(UNIT_102_EXERCISES[i].prompt)
      if (i === 3) {
        pick(wrong(i))
        expect(screen.getByTestId('proto-feedback').textContent).toContain('Nicht richtig')
        expect(screen.getByTestId(`proto-option-${wrong(i)}`).getAttribute('data-state')).toBe('wrong')
        expect((screen.getByTestId(`proto-option-${wrong(i)}`) as HTMLButtonElement).disabled).toBe(true)
        expect(screen.queryByTestId('proto-next')).toBeNull()
      }
      pick(correct(i))
      expect(screen.getByTestId('proto-feedback').textContent).toContain('Richtig')
      fireEvent.click(screen.getByTestId('proto-next'))
    }
    expect(screen.getByTestId('proto-result').textContent).toContain('5 / 5')
    expect(screen.getByTestId('proto-first-try').textContent).toContain('4 / 5')
    expect(screen.getByRole('list', { name: 'Rückblick' }).querySelectorAll('li')).toHaveLength(5)
    fireEvent.click(screen.getByText(/Von vorn/))
    expect(screen.getByTestId('proto-counter').textContent).toBe('Aufgabe 1 von 5')
  })

  it('skipped exercises stay open in the recap and can be repeated; Übersicht returns to the overview', () => {
    open()
    for (let i = 0; i < 5; i++) {
      if (i === 0) {
        pick(correct(0))
        fireEvent.click(screen.getByTestId('proto-next'))
      } else {
        pick(wrong(i))
        fireEvent.click(screen.getByTestId('proto-skip'))
      }
    }
    expect(screen.getByTestId('proto-result').textContent).toContain('1 / 5')
    expect(screen.getAllByText('Noch offen')).toHaveLength(4)
    fireEvent.click(screen.getByText(/Offene Aufgaben wiederholen/))
    expect(screen.getByTestId('proto-counter').textContent).toBe('Aufgabe 1 von 4')
    fireEvent.click(screen.getAllByText('‹ Übersicht')[0])
    expect(screen.getByTestId('unit-overview')).toBeTruthy()
  })

  it('renders a cloze gap as a visible blank and keeps the prompt text unchanged', () => {
    open()
    for (let i = 0; i < 2; i++) {
      pick(correct(i))
      fireEvent.click(screen.getByTestId('proto-next'))
    }
    expect(screen.getByTestId('proto-prompt').textContent).toBe(UNIT_102_EXERCISES[2].prompt)
    expect(screen.getByRole('img', { name: 'Lücke' })).toBeTruthy()
  })

  it('writes to no persistent storage during a full run', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem')
    open()
    for (let i = 0; i < 5; i++) {
      pick(wrong(i))
      pick(correct(i))
      fireEvent.click(screen.getByTestId('proto-next'))
    }
    expect(setItem).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })
})

describe('Unit 102 design preview — isolation from the production application (static)', () => {
  const dir = join(repo, 'src', 'features', 'unit102-design')
  const src = (f: string) => readFileSync(join(dir, f), 'utf8')
  const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

  it('has its own dev-only HTML entry that loads only the design entry module', () => {
    expect(existsSync(join(repo, 'dev-unit-102.html'))).toBe(true)
    const html = read('dev-unit-102.html').replace(/<!--[\s\S]*?-->/g, '')
    expect(html).toContain('/src/features/unit102-design/design-entry.tsx')
    expect(html).not.toMatch(/manifest|serviceWorker|sw\.js/i)
  })

  it('the production HTML entry, main.tsx and the Vite config never reference the design preview', () => {
    for (const f of ['index.html', 'src/main.tsx', 'vite.config.ts']) expect(read(f)).not.toMatch(/unit102-design|dev-unit-102/)
    expect(read('vite.config.ts')).not.toMatch(/rollupOptions|input\s*:/)
  })

  it('no file outside the design folder (and the tests) references it', () => {
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))
    const offenders = walk(join(repo, 'src')).filter(f => !f.startsWith(dir) && !f.startsWith(join(repo, 'src', 'features', 'unit-overview', 'preview')) && /\.(ts|tsx|css|html)$/.test(f) && /unit102-design|dev-unit-102/.test(readFileSync(f, 'utf8')))
    expect(offenders).toEqual([])
  })

  it('imports only React, data modules, the existing prototype, its own files and the base design tokens — no store, storage, progress, router or availability', () => {
    for (const f of readdirSync(dir).filter(n => /\.(ts|tsx)$/.test(n))) {
      for (const m of src(f).matchAll(/(?:from\s+|import\s+)'([^']+)'/g)) {
        expect(m[1], `${f} imports ${m[1]}`).toMatch(
          /^(react|react-dom\/client|\.\/[A-Za-z0-9-]+(\.css)?|\.\.\/merksaetze-prototype\/[A-Za-z0-9-]+|\.\.\/\.\.\/styles\/base\.css|\.\.\/\.\.\/data\/(a1-merksaetze|a1-curriculum|reading|vocabulary|registry\/units-a1))$/,
        )
      }
      expect(code(src(f))).not.toMatch(/localStorage|sessionStorage|indexedDB|useAttempt|attempt\.finish|useApp|completes/)
    }
  })

  it('does not touch the real availability: the manifest entry of Unit 102 is unchanged', async () => {
    const { UNIT_MANIFEST } = await import('../src/data/availability/manifest')
    expect(UNIT_MANIFEST[102]).toEqual({ required: ['vocabulary', 'merksaetze', 'reading', 'review'] })
  })
})

describe('Unit 102 design preview — accessibility behaviour (jsdom: DOM/ARIA/focus only, not a visual or screen-reader test)', () => {
  it('has one main landmark and exactly one h1 per view, with a sensible heading order', () => {
    render(<Unit102Design />)
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    fireEvent.click(screen.getByTestId('open-merksaetze'))
    expect(screen.getAllByRole('main')).toHaveLength(1)
    const h1 = screen.getAllByRole('heading', { level: 1 })
    expect(h1).toHaveLength(1)
    expect(h1[0].textContent).toContain('Merksätze')
  })

  it('moves focus into the exercise, to the continue button after a right answer, and to an open option after a wrong one', () => {
    open()
    expect(document.activeElement?.tagName).toBe('H1')
    const w = wrong(0)
    pick(w)
    const active = document.activeElement as HTMLElement
    expect(active.getAttribute('data-testid')).toMatch(/^proto-option-/)
    expect((active as HTMLButtonElement).disabled).toBe(false)
    expect(active.getAttribute('aria-describedby')).toBe('uu-feedback')
    pick(correct(0))
    expect(document.activeElement).toBe(screen.getByTestId('proto-next'))
    fireEvent.click(screen.getByTestId('proto-next'))
    expect(document.activeElement).toBe(screen.getByTestId('proto-counter'))
  })

  it('returns focus to the page heading when going back to the overview', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: /Übersicht/ }))
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
  })

  it('labels Russian text with lang="ru", gives the progress bar a text value and keeps the feedback in a polite live region', () => {
    open()
    expect(screen.getByRole('progressbar').getAttribute('aria-valuetext')).toBe('0 von 5 gelöst')
    expect(screen.getByTestId('proto-feedback').getAttribute('role')).toBe('status')
    pick(correct(0))
    const ru = screen.getByTestId('proto-feedback').querySelector('[lang="ru"]')
    expect(ru?.textContent).toBe('Верно!')
    expect(screen.getByTestId('proto-next').querySelector('[lang="ru"]')?.textContent).toBe('Дальше')
  })

  it('never communicates the state of an answer by colour alone (text + glyph for right and wrong)', () => {
    open()
    pick(wrong(0))
    expect(screen.getByTestId(`proto-option-${wrong(0)}`).textContent).toContain('falsch')
    pick(correct(0))
    expect(screen.getByTestId(`proto-option-${correct(0)}`).textContent).toContain('richtig')
  })
})
