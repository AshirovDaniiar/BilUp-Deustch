// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_EXERCISE_LABELS, DRAFT_BADGE, MerksaetzeExercise } from '../src/features/unit102-design/MerksaetzeExercise'
import { UNIT_102_EXERCISES } from '../src/features/merksaetze-prototype/unit102-exercises'

/**
 * The exercise component is reusable: it knows no unit. The host passes the exercises, the heading, the optional badge and (optionally) its own
 * interface strings. The mechanics (answer check, retry, result) are the ones of the isolated prototype and are not changed.
 */
afterEach(cleanup)
const TWO = UNIT_102_EXERCISES.slice(0, 2)
const correct = (i: number) => TWO[i].options.findIndex(o => o.correct)
const wrong = (i: number) => TWO[i].options.findIndex(o => !o.correct)
const h1 = () => screen.getByRole('heading', { level: 1 })
const mount = (props: Partial<Parameters<typeof MerksaetzeExercise>[0]> = {}) =>
  render(<MerksaetzeExercise exercises={TWO} title="Merksätze · Mein Tagesablauf" onExit={vi.fn()} {...props} />)

describe('MerksaetzeExercise is reusable: heading, badge and strings come from props', () => {
  it('the page heading is the title prop; nothing mentions a unit number', () => {
    mount()
    expect(h1().textContent).toBe('Merksätze · Mein Tagesablauf')
    expect(document.body.textContent).not.toMatch(/Einheit 0\d/)
  })

  it('another host passes another title and gets exactly that heading', () => {
    mount({ title: 'Merksätze · Zahlen und Preise' })
    expect(h1().textContent).toBe('Merksätze · Zahlen und Preise')
  })

  it('the result heading defaults to "<title> · Ergebnis" and can be overridden', () => {
    const a = mount()
    for (let i = 0; i < 2; i++) {
      fireEvent.click(screen.getByTestId(`proto-option-${correct(i)}`))
      fireEvent.click(screen.getByTestId('proto-next'))
    }
    expect(h1().textContent).toBe('Merksätze · Mein Tagesablauf · Ergebnis')
    a.unmount()
    mount({ resultTitle: 'Merksätze · Ergebnis' })
    for (let i = 0; i < 2; i++) {
      fireEvent.click(screen.getByTestId(`proto-option-${correct(i)}`))
      fireEvent.click(screen.getByTestId('proto-next'))
    }
    expect(h1().textContent).toBe('Merksätze · Ergebnis')
  })

  it('no draft badge unless the host passes one (exercise and result)', () => {
    const a = mount()
    expect(screen.queryByTestId('proto-draft')).toBeNull()
    a.unmount()
    mount({ badge: DRAFT_BADGE })
    expect(screen.getByTestId('proto-draft').textContent).toBe(DRAFT_BADGE)
    for (let i = 0; i < 2; i++) {
      fireEvent.click(screen.getByTestId(`proto-option-${correct(i)}`))
      fireEvent.click(screen.getByTestId('proto-next'))
    }
    expect(screen.getByTestId('proto-summary')).toBeTruthy()
    expect(screen.getByTestId('proto-draft').textContent).toBe(DRAFT_BADGE)
  })

  it('interface strings default to the German chrome and can be replaced by the host, partly or wholly', () => {
    const a = mount()
    expect(DEFAULT_EXERCISE_LABELS.back).toBe('‹ Übersicht')
    expect(screen.getByTestId('proto-counter').textContent).toBe('Aufgabe 1 von 2')
    expect(screen.getByRole('button', { name: DEFAULT_EXERCISE_LABELS.back })).toBeTruthy()
    a.unmount()
    mount({ labels: { taskCounter: 'Задача {pos} из {n}', back: '‹ Обзор', kinds: { ...DEFAULT_EXERCISE_LABELS.kinds, 'response-choice': 'Выберите ответ' } } })
    expect(screen.getByTestId('proto-counter').textContent).toBe('Задача 1 из 2')
    expect(screen.getByRole('button', { name: '‹ Обзор' })).toBeTruthy()
    expect(screen.getByRole('progressbar').getAttribute('aria-valuetext')).toBe('0 von 2 gelöst')
  })
})

describe('MerksaetzeExercise: the mechanics are unchanged', () => {
  it('a wrong pick is marked, the right one is accepted, the result separates first-try from retried', () => {
    mount({ badge: DRAFT_BADGE })
    fireEvent.click(screen.getByTestId(`proto-option-${wrong(0)}`))
    expect(screen.getByTestId(`proto-option-${wrong(0)}`).getAttribute('data-state')).toBe('wrong')
    expect((screen.getByTestId(`proto-option-${wrong(0)}`) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByTestId(`proto-option-${correct(0)}`))
    expect(screen.getByTestId(`proto-option-${correct(0)}`).getAttribute('data-state')).toBe('correct')
    fireEvent.click(screen.getByTestId('proto-next'))
    fireEvent.click(screen.getByTestId(`proto-option-${correct(1)}`))
    fireEvent.click(screen.getByTestId('proto-next'))
    expect(screen.getByTestId('proto-result').textContent).toBe('Richtig gelöst: 2 / 2')
    expect(screen.getByTestId('proto-first-try').textContent).toBe('Beim ersten Versuch: 1 / 2')
  })

  it('skipping leaves the task open and the result offers to repeat it', () => {
    mount()
    fireEvent.click(screen.getByTestId(`proto-option-${wrong(0)}`))
    fireEvent.click(screen.getByTestId('proto-skip'))
    fireEvent.click(screen.getByTestId(`proto-option-${correct(1)}`))
    fireEvent.click(screen.getByTestId('proto-next'))
    expect(screen.getByTestId('proto-result').textContent).toBe('Richtig gelöst: 1 / 2')
    expect(screen.getByText('Noch offen')).toBeTruthy()
  })
})

describe('MerksaetzeExercise: no binding to a unit left in the source', () => {
  const src = readFileSync(join(__dirname, '..', 'src', 'features', 'unit102-design', 'MerksaetzeExercise.tsx'), 'utf8')
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
  it('no unit number, no default exercise list, no value import of the Unit 102 data', () => {
    expect(code).not.toMatch(/Einheit 0\d|Unit 10\d|u102/i)
    expect(code).not.toMatch(/exercises\s*=\s*UNIT_/)
    expect(code).not.toMatch(/import\s+\{[^}]*UNIT_102_EXERCISES/)
    expect(code).not.toMatch(/import\s+\{(?![^}]*\btype\b)[^}]*\}\s+from\s+'\.\.\/merksaetze-prototype\/unit102-exercises'/)
  })
})
