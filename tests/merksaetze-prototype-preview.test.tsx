import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { Unit102Preview } from '../src/features/merksaetze-prototype/Unit102Preview'
import { UNIT_102_EXERCISES } from '../src/features/merksaetze-prototype/unit102-exercises'

const repo = join(__dirname, '..')
const read = (...p: string[]) => readFileSync(join(repo, ...p), 'utf8')
const correct = (i: number) => UNIT_102_EXERCISES[i].options.findIndex(o => o.correct)
const wrong = (i: number) => UNIT_102_EXERCISES[i].options.findIndex(o => !o.correct)
const pick = (n: number) => fireEvent.click(screen.getByTestId(`proto-option-${n}`))

describe('development preview page (rendered like the dev entry does)', () => {
  it('shows the heading, the not-approved warning, the exercise number, progress and the instruction', () => {
    render(<Unit102Preview />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('A1 · Unit 102 · Merksätze')
    expect(screen.getByTestId('preview-warning').textContent).toBe('MACHINE-PROPOSED — NOT APPROVED')
    expect(screen.getByTestId('proto-counter').textContent).toBe('Aufgabe 1 von 5')
    expect(screen.getByRole('progressbar')).toBeTruthy()
    expect(screen.getByTestId('proto-prompt').textContent).toBe(UNIT_102_EXERCISES[0].prompt)
    expect(document.body.textContent).toContain(UNIT_102_EXERCISES[0].instruction)
  })

  it('completes all five exercises with a retry, shows the result and restarts — without any persistence write', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem')
    render(<Unit102Preview />)
    for (let i = 0; i < 5; i++) {
      expect(screen.getByTestId('proto-counter').textContent).toBe(`Aufgabe ${i + 1} von 5`)
      if (i === 2) {
        pick(wrong(i))
        expect(screen.getByTestId('proto-feedback').textContent).toContain('Nicht richtig')
      }
      pick(correct(i))
      expect(screen.getByTestId('proto-feedback').textContent).toContain('Richtig')
      fireEvent.click(screen.getByTestId('proto-next'))
    }
    expect(screen.getByTestId('proto-result').textContent).toContain('5 / 5')
    expect(screen.getByTestId('proto-first-try').textContent).toContain('4 / 5')
    fireEvent.click(screen.getByText(/Von vorn/))
    expect(screen.getByTestId('proto-counter').textContent).toBe('Aufgabe 1 von 5')
    expect(setItem).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })
})

describe('preview isolation from the production application (static)', () => {
  it('the dev entry HTML and module exist and are the only entry points of the preview', () => {
    expect(existsSync(join(repo, 'dev-merksaetze-102.html'))).toBe(true)
    const html = read('dev-merksaetze-102.html').replace(/<!--[\s\S]*?-->/g, '')
    expect(html).toContain('/src/features/merksaetze-prototype/preview-entry.tsx')
    expect(html).not.toMatch(/manifest|serviceWorker|sw\.js/i)
  })

  it('the production HTML entry, main.tsx, the router and the Vite config do not reference the preview or the prototype', () => {
    for (const f of ['index.html', 'src/main.tsx', 'vite.config.ts']) expect(read(f)).not.toMatch(/merksaetze-prototype|dev-merksaetze/)
    // vite.config.ts configures no extra build input: the production build bundles index.html only
    expect(read('vite.config.ts')).not.toMatch(/rollupOptions|input\s*:/)
    const walk = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))
    const folder = join(repo, 'src', 'features', 'merksaetze-prototype')
    const offenders = walk(join(repo, 'src')).filter(f => !f.startsWith(folder) && !f.startsWith(join(repo, 'src', 'features', 'unit102-design')) && !f.startsWith(join(repo, 'src', 'features', 'unit-overview', 'preview')) && /\.(ts|tsx|html)$/.test(f) && readFileSync(f, 'utf8').match(/merksaetze-prototype|dev-merksaetze/))
    expect(offenders).toEqual([])
  })

  it('the preview files import no store, storage, progress or router module', () => {
    for (const f of ['Unit102Preview.tsx', 'preview-entry.tsx']) {
      const src = read('src', 'features', 'merksaetze-prototype', f)
      const imports = [...src.matchAll(/(?:from\s+|import\s+)'([^']+)'/g)].map(m => m[1])
      for (const spec of imports) expect(spec).toMatch(/^(react|react-dom\/client|\.\/(Merksaetze|Unit102|unit102)[A-Za-z0-9-]*|\.\.\/\.\.\/styles\/(base|features)\.css)$/)
    }
  })
})
