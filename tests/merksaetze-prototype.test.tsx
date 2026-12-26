import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { A1_MERKSATZE } from '../src/data/a1-merksaetze'
import { UNIT_MANIFEST } from '../src/data/availability/manifest'
import { ACTIVITY_KINDS } from '../src/progress/types'
import { MerksaetzeCheckPrototype } from '../src/features/merksaetze-prototype/MerksaetzeCheckPrototype'
import { UNIT_102_EXERCISES } from '../src/features/merksaetze-prototype/unit102-exercises'

const root = join(__dirname, '..', 'src', 'features', 'merksaetze-prototype')
const unit102 = A1_MERKSATZE.find(u => u.unit === 102)!

const correctIndex = (i: number) => UNIT_102_EXERCISES[i].options.findIndex(o => o.correct)
const wrongIndex = (i: number) => UNIT_102_EXERCISES[i].options.findIndex(o => !o.correct)
const pick = (n: number) => fireEvent.click(screen.getByTestId(`proto-option-${n}`))

describe('Unit 102 Merksätze prototype — data', () => {
  it('has exactly five exercises, all machine-proposed with unique prototype ids', () => {
    expect(UNIT_102_EXERCISES).toHaveLength(5)
    expect(UNIT_102_EXERCISES.every(e => e.status === 'machine-proposed')).toBe(true)
    expect(new Set(UNIT_102_EXERCISES.map(e => e.id)).size).toBe(5)
    expect(UNIT_102_EXERCISES.every(e => /^proto-102-\d$/.test(e.id))).toBe(true) // never a permanent msc- id
  })

  it('has exactly one correct option among three distinct options in every exercise', () => {
    for (const e of UNIT_102_EXERCISES) {
      expect(e.options).toHaveLength(3)
      expect(e.options.filter(o => o.correct)).toHaveLength(1)
      expect(new Set(e.options.map(o => o.text)).size).toBe(3)
    }
  })

  it('uses only the six source sentences: every German string shown comes from Unit 102 (or is one word of it); no Russian text', () => {
    const de = unit102.sentences.map(s => s.de)
    const words = new Set(de.join(' ').split(/[\s.?!,]+/).filter(Boolean))
    const ru = unit102.sentences.map(s => s.ru)
    for (const e of UNIT_102_EXERCISES) {
      if (e.kind === 'verb-form-choice') {
        const answer = e.options.find(o => o.correct)!.text
        expect(de.some(s => s.replace(answer, '___') === e.prompt)).toBe(true) // the prompt is a source sentence with the answer hidden
        for (const o of e.options) expect(words.has(o.text)).toBe(true)
      } else {
        expect(de).toContain(e.prompt)
        for (const o of e.options) expect(de).toContain(o.text)
      }
      for (const o of e.options) expect(ru).not.toContain(o.text)
      expect(ru).not.toContain(e.prompt)
      expect(e.sourceIndices.length).toBeGreaterThan(0)
      for (const i of e.sourceIndices) expect(i >= 0 && i < 6).toBe(true)
    }
  })

  it('keeps the source sentences unmodified (six pairs, expected wording)', () => {
    expect(unit102.sentences.map(s => s.de)).toEqual([
      'Wie heißt du?',
      'Ich heiße Aibek.',
      'Woher kommst du?',
      'Ich komme aus Kirgisistan.',
      'Wie alt bist du?',
      'Ich bin neunzehn Jahre alt.',
    ])
  })

  it('response-choice: the correct answer is the source answer that follows the question', () => {
    const de = unit102.sentences.map(s => s.de)
    for (const e of UNIT_102_EXERCISES.filter(x => x.kind === 'response-choice')) {
      const q = de.indexOf(e.prompt)
      expect(q % 2).toBe(0)
      expect(e.options.find(o => o.correct)!.text).toBe(de[q + 1])
      for (const o of e.options.filter(x => !x.correct)) expect(de.indexOf(o.text) % 2).toBe(1) // every distractor is an answer to another question
    }
  })

  it('question-choice: the correct question is the source question that precedes the answer; distractors are other source questions', () => {
    const de = unit102.sentences.map(s => s.de)
    for (const e of UNIT_102_EXERCISES.filter(x => x.kind === 'question-choice')) {
      const a = de.indexOf(e.prompt)
      expect(a % 2).toBe(1)
      expect(e.options.find(o => o.correct)!.text).toBe(de[a - 1])
      for (const o of e.options.filter(x => !x.correct)) expect(de.indexOf(o.text) % 2).toBe(0)
    }
  })

  it('verb-form-choice: every distractor makes the sentence ungrammatical and no ambiguous form is offered', () => {
    const forbidden: Record<string, string[]> = {
      // sentence with its word hidden -> forms that would ALSO be correct German there (must never be offered as a distractor)
      'Ich ___ aus Kirgisistan.': ['bin'],
      'Wie ___ du?': ['bist'],
      'Woher ___ du?': ['bist'],
    }
    const valid: Record<string, string> = { 'Ich ___ Aibek.': 'heiße', 'Ich ___ aus Kirgisistan.': 'komme', 'Wie alt ___ du?': 'bist' }
    for (const e of UNIT_102_EXERCISES.filter(x => x.kind === 'verb-form-choice')) {
      expect(valid[e.prompt]).toBeDefined()
      expect(e.options.find(o => o.correct)!.text).toBe(valid[e.prompt])
      for (const o of e.options.filter(x => !x.correct)) expect((forbidden[e.prompt] ?? []).includes(o.text)).toBe(false)
    }
    // the three hidden verbs are different, the exercises are not copies of each other
    const verbs = UNIT_102_EXERCISES.filter(x => x.kind === 'verb-form-choice').map(x => x.options.find(o => o.correct)!.text)
    expect(new Set(verbs).size).toBe(verbs.length)
  })

  it('does not rely on translation recognition and mixes task types', () => {
    const kinds = new Set(UNIT_102_EXERCISES.map(e => e.kind))
    expect(kinds.size).toBeGreaterThanOrEqual(3)
    expect(UNIT_102_EXERCISES.every(e => e.skill.length > 10)).toBe(true)
    expect(new Set(UNIT_102_EXERCISES.map(e => e.prompt)).size).toBe(UNIT_102_EXERCISES.length) // no repeated prompt
  })

  it('avoids answer-position patterns: the correct option is not always in one place and never repeats three times in a row', () => {
    const idx = UNIT_102_EXERCISES.map(e => e.options.findIndex(o => o.correct))
    expect(new Set(idx).size).toBe(3) // all three positions are used
    for (let i = 2; i < idx.length; i++) expect(idx[i] === idx[i - 1] && idx[i] === idx[i - 2]).toBe(false)
    expect(idx.filter(n => n === 0).length).toBeLessThanOrEqual(2)
    expect(idx.filter(n => n === 1).length).toBeLessThanOrEqual(2)
    expect(idx.filter(n => n === 2).length).toBeLessThanOrEqual(2)
  })

  it('is deterministic: the data and the rendered option order are identical on every render', () => {
    const first = JSON.stringify(UNIT_102_EXERCISES)
    const a = render(<MerksaetzeCheckPrototype />)
    const labelsA = [0, 1, 2].map(n => screen.getByTestId(`proto-option-${n}`).textContent)
    a.unmount()
    render(<MerksaetzeCheckPrototype />)
    const labelsB = [0, 1, 2].map(n => screen.getByTestId(`proto-option-${n}`).textContent)
    expect(labelsB).toEqual(labelsA)
    expect(JSON.stringify(UNIT_102_EXERCISES)).toBe(first)
    expect(labelsA).toEqual(UNIT_102_EXERCISES[0].options.map(o => o.text))
  })
})

describe('Unit 102 Merksätze prototype — behaviour', () => {
  it('marks itself as a machine-proposed draft', () => {
    render(<MerksaetzeCheckPrototype />)
    expect(screen.getByTestId('proto-draft').textContent).toContain('machine-proposed')
  })

  it('gives positive feedback for a correct answer and then offers to continue', () => {
    render(<MerksaetzeCheckPrototype />)
    pick(correctIndex(0))
    expect(screen.getByTestId('proto-feedback').textContent).toContain('Richtig')
    expect(screen.getByTestId(`proto-option-${correctIndex(0)}`).getAttribute('data-state')).toBe('correct')
    expect(screen.getByTestId('proto-next')).toBeTruthy()
  })

  it('gives corrective feedback for a wrong answer and allows a retry of the same exercise', () => {
    render(<MerksaetzeCheckPrototype />)
    const prompt = screen.getByTestId('proto-prompt').textContent
    pick(wrongIndex(0))
    expect(screen.getByTestId('proto-feedback').textContent).toContain('Nicht richtig')
    expect(screen.getByTestId(`proto-option-${wrongIndex(0)}`).getAttribute('data-state')).toBe('wrong')
    expect(screen.queryByTestId('proto-next')).toBeNull()
    expect(screen.getByTestId('proto-prompt').textContent).toBe(prompt) // still the same exercise
    pick(correctIndex(0)) // retry
    expect(screen.getByTestId('proto-feedback').textContent).toContain('Richtig')
  })

  it('does not accept a second click on an already-wrong option', () => {
    render(<MerksaetzeCheckPrototype />)
    const w = wrongIndex(0)
    pick(w)
    expect((screen.getByTestId(`proto-option-${w}`) as HTMLButtonElement).disabled).toBe(true)
  })

  it('a perfect run ends with 5 of 5, all on the first try', () => {
    render(<MerksaetzeCheckPrototype />)
    for (let i = 0; i < 5; i++) {
      pick(correctIndex(i))
      fireEvent.click(screen.getByTestId('proto-next'))
    }
    expect(screen.getByTestId('proto-result').textContent).toContain('5 / 5')
    expect(screen.getByTestId('proto-first-try').textContent).toContain('5 / 5')
  })

  it('counts a retried exercise as completed but not as first try', () => {
    render(<MerksaetzeCheckPrototype />)
    for (let i = 0; i < 5; i++) {
      if (i === 1) pick(wrongIndex(1))
      pick(correctIndex(i))
      fireEvent.click(screen.getByTestId('proto-next'))
    }
    expect(screen.getByTestId('proto-result').textContent).toContain('5 / 5')
    expect(screen.getByTestId('proto-first-try').textContent).toContain('4 / 5')
  })

  it('skipped wrong exercises are not counted and can be repeated until solved', () => {
    render(<MerksaetzeCheckPrototype />)
    pick(correctIndex(0))
    fireEvent.click(screen.getByTestId('proto-next'))
    pick(wrongIndex(1))
    fireEvent.click(screen.getByTestId('proto-skip'))
    for (let i = 2; i < 5; i++) {
      pick(wrongIndex(i))
      fireEvent.click(screen.getByTestId('proto-skip'))
    }
    expect(screen.getByTestId('proto-result').textContent).toContain('1 / 5')
    fireEvent.click(screen.getByText(/Offene Aufgaben wiederholen/))
    expect(screen.getByTestId('proto-counter').textContent).toContain('Aufgabe 1 von 4')
    expect(screen.getByTestId('proto-prompt').textContent).toBe(UNIT_102_EXERCISES[1].prompt)
    for (const i of [1, 2, 3, 4]) {
      pick(correctIndex(i))
      fireEvent.click(screen.getByTestId('proto-next'))
    }
    expect(screen.getByTestId('proto-result').textContent).toContain('5 / 5')
    expect(screen.getByTestId('proto-first-try').textContent).toContain('1 / 5') // the repeats were not first tries
  })

  it('restart resets everything', () => {
    render(<MerksaetzeCheckPrototype />)
    for (let i = 0; i < 5; i++) {
      pick(correctIndex(i))
      fireEvent.click(screen.getByTestId('proto-next'))
    }
    fireEvent.click(screen.getByText(/Von vorn/))
    expect(screen.getByTestId('proto-counter').textContent).toContain('Aufgabe 1 von 5')
    expect(screen.getByTestId('proto-prompt').textContent).toBe(UNIT_102_EXERCISES[0].prompt)
  })
})

describe('Unit 102 Merksätze prototype — isolation', () => {
  it('writes to no persistent storage while being used', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem')
    const idb = vi.fn()
    const win = window as unknown as { indexedDB?: unknown }
    const saved = win.indexedDB
    win.indexedDB = { open: idb }
    try {
      render(<MerksaetzeCheckPrototype />)
      for (let i = 0; i < 5; i++) {
        pick(wrongIndex(i))
        pick(correctIndex(i))
        fireEvent.click(screen.getByTestId('proto-next'))
      }
    } finally {
      win.indexedDB = saved
    }
    expect(setItem).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
    expect(idb).not.toHaveBeenCalled()
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })

  it('imports no store, progress, storage, router or attempt API', () => {
    for (const f of ['MerksaetzeCheckPrototype.tsx', 'unit102-exercises.ts']) {
      const src = readFileSync(join(root, f), 'utf8')
      const imports = [...src.matchAll(/from\s+'([^']+)'/g)].map(m => m[1])
      for (const spec of imports) expect(spec).toMatch(/^(react|\.\/|\.\.\/\.\.\/components\/ui$|\.\.\/\.\.\/data\/a1-merksaetze$)/)
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
      expect(code).not.toMatch(/useAttempt|attempt\.finish|localStorage|sessionStorage|indexedDB/)
    }
  })

  it('does not change production behaviour: unit 102 manifest, activity kinds and source Merksätze are as before', () => {
    expect(UNIT_MANIFEST[102]).toEqual({ required: ['vocabulary', 'merksaetze', 'reading', 'review'] })
    expect(ACTIVITY_KINDS).toHaveLength(13)
    expect(ACTIVITY_KINDS.some(k => /merks|ms-|check|satzbau|dictation|cloze/i.test(k))).toBe(false)
    expect(unit102.sentences).toHaveLength(6)
  })

  it('nothing outside the prototype folder and the (dev-only) design preview folder imports the prototype', () => {
    const walk = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap(e =>
        e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])
    const offenders = walk(join(__dirname, '..', 'src')).filter(f => !f.startsWith(root) && !f.startsWith(join(__dirname, '..', 'src', 'features', 'unit102-design')) && !f.startsWith(join(__dirname, '..', 'src', 'features', 'unit-overview', 'preview')) && /\.(ts|tsx)$/.test(f) && readFileSync(f, 'utf8').includes('merksaetze-prototype'))
    expect(offenders).toEqual([])
  })
})
