// @vitest-environment jsdom
/**
 * S4.2 step 4 baseline: what `currentUnit`, the Home "resume" card and the Learn unit lists answered BEFORE they were moved onto the availability
 * module. `baselines/home-learn.json` was recorded from the old code (RECORD_HOME_LEARN=1) and must stay identical afterwards, for every level and
 * every progress state below. Do not re-record it to make a test pass.
 */
import { act, cleanup, render } from '@testing-library/react'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../src/app/App'
import { AppProvider } from '../../src/app/store'
import { unitsOfLevel } from '../../src/data/catalog'
import type { LanguageLevel } from '../../src/data/types'
import { SECTIONS } from '../../src/data/units'
import { currentUnit } from '../../src/features/progress/stats'
import { defaultProgress } from '../../src/storage/defaults'
import { KEY } from '../helpers'
import { FIXTURE_COMPLETIONS } from './progress-fixture' // registers A2 and B1 (static, so no lazy waiting)

vi.setConfig({ testTimeout: 30_000 })

const LEVELS: LanguageLevel[] = ['A1', 'A2', 'B1']
const FILE = join(__dirname, 'baselines/home-learn.json')

/** the fixture states of Step 0, plus states that move the current unit along each level's own curriculum */
const states = (level: LanguageLevel): Record<string, string[]> => {
  const units = unitsOfLevel(level)
  const done = (n: number) => units.slice(0, n).flatMap(u => SECTIONS.map(s => `${u.id}:${s}`))
  return {
    ...Object.fromEntries(Object.entries(FIXTURE_COMPLETIONS).map(([k, v]) => [k, [...v]])),
    'first-1-done': done(1),
    'first-5-done': done(5),
    'all-but-last-done': done(units.length - 1),
    'first-unit-vocab-grammar': units.slice(0, 1).flatMap(u => [`${u.id}:vocabulary`, `${u.id}:grammar`]),
    'topic-keys': ['topic:articles', 'topic:sein-haben'],
  }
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

async function show(path: string, level: LanguageLevel, completed: string[]) {
  localStorage.clear()
  localStorage.setItem(KEY, JSON.stringify({ ...defaultProgress(), lang: 'ru', level, completed }))
  window.location.hash = `#${path}`
  render(
    <AppProvider>
      <App />
    </AppProvider>,
  )
  await act(async () => {
    await new Promise(r => setTimeout(r, 30))
  })
}
const txt = (sel: string) => [...document.querySelectorAll(sel)].map(n => (n.textContent ?? '').trim())

async function snapshot() {
  const out: Record<string, unknown> = {}
  for (const level of LEVELS) {
    for (const [name, completed] of Object.entries(states(level))) {
      const p = { ...defaultProgress(), level, lang: 'ru' as const, completed }
      out[`currentUnit ${level} ${name}`] = currentUnit(p, level)?.id ?? null
      await show('/', level, completed)
      out[`home ${level} ${name}`] = {
        where: txt('.resume__where'),
        title: txt('.resume__title'),
        steps: txt('.resume__step'),
        href: document.querySelector('.resume a.btn')?.getAttribute('href') ?? null,
      }
      cleanup()
    }
    for (const name of ['empty', 'all', 'even-sections', 'first-5-done']) {
      await show(`/learn?level=${level}`, level, states(level)[name])
      out[`learn ${level} ${name}`] = [...document.querySelectorAll('a.unitcard')].map(a => ({
        href: a.getAttribute('href'),
        eyebrow: txt('.eyebrow').length ? (a.querySelector('.eyebrow')?.textContent ?? '') : '',
        title: a.querySelector('h3')?.textContent ?? '',
        text: (a.textContent ?? '').replace(/\s+/g, ' ').trim(),
      }))
      cleanup()
    }
  }
  return out
}

describe('Home and Learn: the pre-availability baseline', () => {
  it(
    process.env.RECORD_HOME_LEARN
      ? 'RECORDS the baseline'
      : 'currentUnit, the Home resume card and the Learn lists equal the recorded baseline',
    async () => {
      const live = await snapshot()
      if (process.env.RECORD_HOME_LEARN) {
        mkdirSync(join(__dirname, 'baselines'), { recursive: true })
        writeFileSync(FILE, JSON.stringify(live, null, 1) + '\n')
        return
      }
      const baseline = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, unknown>
      expect(Object.keys(live)).toEqual(Object.keys(baseline))
      for (const key of Object.keys(baseline)) expect(live[key], key).toEqual(baseline[key])
    },
  )
})
