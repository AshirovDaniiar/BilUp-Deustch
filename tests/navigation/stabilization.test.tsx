/**
 * Phase 1 stabilization — regression tests for AUD-002/003 (Home "Continue Learning"), AUD-004 (which unit a grammar lesson is credited to)
 * and AUD-011 (article training for a level without article exercises). Real screens and real content; only the quiz runner is stubbed.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '../load-a2'
import { AppProvider, useApp } from '../../src/app/store'
import { B1_CONTENT } from '../../src/data/b1/b1-content'
import {
  exercisesOf,
  merksaetzeForUnit,
  readingForUnit,
  registerLevelContent,
  unitsOfLevel,
  vocabularyForUnit,
} from '../../src/data/catalog'
import type { Lang, LanguageLevel, UserProgress } from '../../src/data/types'
import { SECTIONS } from '../../src/data/units'
import { dictionaries } from '../../src/i18n'
import { GrammarDetail } from '../../src/screens/GrammarScreen'
import { HomeScreen } from '../../src/screens/HomeScreen'
import { ArticlesScreen } from '../../src/screens/PracticeScreens'
import { TopicScreen } from '../../src/screens/TopicScreen'
import { UnitScreen } from '../../src/screens/UnitScreen'
import { defaultProgress } from '../../src/storage/defaults'
import { ruPlural } from '../../src/utils/text'
import { KEY } from '../helpers'

registerLevelContent('B1', B1_CONTENT)

vi.mock('../../src/features/tests/QuizRunner', () => ({
  QuizRunner: ({ onDone }: { onDone: (r: unknown) => void }) => (
    <button type="button" data-testid="quiz-stub" onClick={() => onDone({ correct: 1, total: 1, wrong: [], bySkill: {}, byConcept: {} })}>
      quiz
    </button>
  ),
}))

beforeEach(() => {
  window.scrollTo = () => undefined
  Element.prototype.scrollIntoView = () => undefined
  Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel: () => undefined, onfinish: null })) as never
})
afterEach(() => {
  cleanup()
  window.location.hash = ''
})

let completed: string[] = []
function Probe() {
  completed = useApp().state.completed
  return null
}

async function show(
  node: React.ReactNode,
  done: string[] = [],
  level: LanguageLevel = 'A1',
  lang: Lang = 'ru',
  more: Partial<UserProgress> = {},
) {
  cleanup()
  localStorage.clear()
  localStorage.setItem(KEY, JSON.stringify({ ...defaultProgress(), lang, level, completed: done, ...more }))
  const view = render(
    <AppProvider>
      <Probe />
      {node}
    </AppProvider>,
  )
  await act(async () => {})
  return view
}

// ───────────── Home ─────────────
/** every section of every visible unit before `id`, so that `id` is the current unit */
const before = (level: LanguageLevel, id: number) => {
  const units = unitsOfLevel(level)
  return units
    .slice(
      0,
      units.findIndex(u => u.id === id),
    )
    .flatMap(u => SECTIONS.map(s => `${u.id}:${s}`))
}
async function resumeHref(level: LanguageLevel, id: number, doneSections: string[] = [], extra: string[] = []) {
  const { container } = await show(<HomeScreen />, [...before(level, id), ...doneSections.map(s => `${id}:${s}`), ...extra], level)
  return container.querySelector('.resume a.btn')!.getAttribute('href')!
}

describe('Home "Continue Learning" (AUD-002, AUD-003)', () => {
  for (const level of ['A1', 'A2'] as const)
    it(`${level}: a unit without grammar goes Vocabulary → Merksätze → Reading → Review`, async () => {
      const u = unitsOfLevel(level).find(x => x.id > 100 && x.grammarIds.length === 0)!
      const reading = `#/practice/reading/${readingForUnit(u.id)[0].id}`
      expect(await resumeHref(level, u.id)).toBe(`#/learn/unit/${u.id}/vocabulary`)
      expect(await resumeHref(level, u.id, ['vocabulary'])).toBe(`#/learn/unit/${u.id}/merksaetze`)
      expect(await resumeHref(level, u.id, ['vocabulary', 'merksaetze'])).toBe(reading)
      expect(await resumeHref(level, u.id, ['vocabulary', 'merksaetze', 'reading'])).toBe(`#/practice/review?unit=${u.id}`)
    })

  it('a unit with grammar offers its lesson in the context of that unit', async () => {
    expect(await resumeHref('B1', 301, ['vocabulary'])).toMatch(/^#\/learn\/topic\/[\w-]+\?unit=301$/)
  })

  it('a unit with several lessons offers the first unfinished one', async () => {
    expect(await resumeHref('A1', 1, ['vocabulary'], ['topic:articles'])).toBe('#/learn/topic/sein-haben?unit=1')
  })

  it('no visible unit ever leads to an undefined lesson or to another unit’s activity', async () => {
    for (const level of ['A1', 'A2', 'B1'] as const)
      for (const u of unitsOfLevel(level)) {
        const href = await resumeHref(level, u.id, ['vocabulary', 'grammar', 'merksaetze', 'reading'])
        expect(href, `unit ${u.id}`).not.toContain('undefined')
        // only unit 1 owns listening/speaking/test content today: every other unit has only Review left (its own existing route)
        if (u.id !== 1) expect(href, `unit ${u.id}`).toBe(`#/practice/review?unit=${u.id}`)
      }
  }, 60_000)
})

describe('wording of the steps added to Home', () => {
  it('the Merksätze step is grammatical for any count and the reading step has no stray level line', async () => {
    const card = async (done: string[]) => {
      const { container } = await show(<HomeScreen />, [...before('A1', 102), ...done.map(s => `102:${s}`)])
      return [...container.querySelectorAll('.resume__step')].map(e => e.textContent)
    }
    expect((await card(['vocabulary']))[0]).toMatch(/^Merksätze · Примеры: \d+$/)
    const reading = await card(['vocabulary', 'merksaetze'])
    expect(reading).toHaveLength(2) // the step and the resume hint only
  })
})

// ───────────── grammar attribution ─────────────
async function finishLesson(concept: string, query = '', done: string[] = []) {
  window.location.hash = `#/learn/topic/${concept}${query}`
  const { container } = await show(<TopicScreen id={concept} />, done)
  for (let step = 0; step < 6; step++) {
    const click = async (el: Element) => {
      fireEvent.click(el)
      await act(async () => {})
    }
    const stub = container.querySelector('[data-testid="quiz-stub"]')
    if (stub) await click(stub)
    const blocks = container.querySelectorAll('.slide-in .btn--block')
    await click(blocks[blocks.length - 1])
  }
  const finish = container.querySelector('.slide-in .row button') as HTMLButtonElement
  const enabled = !finish.disabled
  fireEvent.click(finish)
  await act(async () => {})
  return { enabled, container }
}
const grammarKeys = () => completed.filter(k => k.endsWith(':grammar'))

describe('which unit a grammar lesson is credited to (AUD-004)', () => {
  it('without ?unit=, a reused lesson credits the visible unit, not the hidden legacy one', async () => {
    await finishLesson('regular-verbs')
    expect(grammarKeys()).toEqual(['103:grammar'])
  })
  it('a valid ?unit= wins', async () => {
    await finishLesson('regular-verbs', '?unit=103')
    expect(grammarKeys()).toEqual(['103:grammar'])
  })
  it('an explicit legacy unit is honoured, so legacy unit pages keep working', async () => {
    await finishLesson('regular-verbs', '?unit=3', ['topic:verb-position', 'topic:separable'])
    expect(grammarKeys()).toEqual(['3:grammar'])
  })
  it('a ?unit= that does not use the lesson is ignored', async () => {
    await finishLesson('regular-verbs', '?unit=102')
    expect(grammarKeys()).toEqual(['103:grammar'])
  })
  it('a lesson of a visible unit credits that unit', async () => {
    await finishLesson('questions', '', ['topic:articles', 'topic:sein-haben', 'topic:nominativ'])
    expect(grammarKeys()).toEqual(['1:grammar'])
  })
  it('a lesson that no visible unit uses stays with its legacy unit', async () => {
    await finishLesson('negation', '', ['topic:akkusativ', 'topic:modal'])
    expect(grammarKeys()).toEqual(['4:grammar'])
  })

  it('old records are not transferred, and the learner can finish the lesson again to credit the visible unit', async () => {
    const old = ['topic:regular-verbs', '3:grammar']
    window.location.hash = '#/learn/topic/regular-verbs'
    await show(<TopicScreen id="regular-verbs" />, old)
    expect(completed).toEqual(old)
    const { enabled } = await finishLesson('regular-verbs', '', old)
    expect(enabled).toBe(true)
    expect(completed).toEqual(expect.arrayContaining([...old, '103:grammar']))
  })
  it('once the unit is credited the finish button stays disabled', async () => {
    const { enabled } = await finishLesson('regular-verbs', '', ['topic:regular-verbs', '103:grammar'])
    expect(enabled).toBe(false)
  })

  it('unit pages link to their own lesson; the next-lesson link keeps a legacy context', async () => {
    const grammarHref = async (id: number) =>
      (await show(<UnitScreen id={id} />)).container.querySelector('a[href*="/learn/topic/"]')!.getAttribute('href')
    expect(await grammarHref(1)).toBe('#/learn/topic/articles?unit=1')
    expect(await grammarHref(3)).toBe('#/learn/topic/regular-verbs?unit=3')
    expect(await grammarHref(103)).toBe('#/learn/topic/regular-verbs?unit=103')
    const { container } = await finishLesson('regular-verbs', '?unit=3')
    expect(container.querySelector('.slide-in .row a.btn--soft')!.getAttribute('href')).toBe('#/learn/topic/verb-position?unit=3')
  })
})

// ───────────── articles ─────────────
describe('article training (AUD-011)', () => {
  for (const level of ['A2', 'B1'] as const)
    for (const lang of ['ru', 'ky'] as const)
      it(`${level}/${lang}: says that there are no exercises and offers a way back`, async () => {
        const { container } = await show(<ArticlesScreen />, [], level, lang)
        const empty = container.querySelector('[data-testid="articles-empty"]')!
        expect(empty.textContent).toContain(dictionaries[lang].articlesEmpty)
        expect(empty.querySelector('a')!.getAttribute('href')).toBe('#/practice')
        expect(container.querySelector('[data-testid="quiz-stub"]')).toBeNull()
        expect(container.textContent).not.toContain(dictionaries[lang].articleNoticeBody) // no promise of practice above "no exercises"
      })
  it('A1 still shows the drill', async () => {
    const { container } = await show(<ArticlesScreen />)
    expect(container.querySelector('[data-testid="articles-empty"]')).toBeNull()
  })
  it('each interface language has its own text', () => {
    expect(new Set([dictionaries.ru.articlesEmpty, dictionaries.ky.articlesEmpty, dictionaries.de.articlesEmpty]).size).toBe(3)
  })
})

// ───────────── lessons shared by two visible units ─────────────
/** lesson → the visible units that use it, and what else unit 1 (four lessons) needs before this one can complete it */
const SHARED = [
  { lesson: 'articles', other: 110 },
  { lesson: 'sein-haben', other: 104 },
  { lesson: 'nominativ', other: 121 },
]
const unit1Others = (lesson: string) =>
  ['articles', 'sein-haben', 'questions', 'nominativ'].filter(x => x !== lesson).map(x => `topic:${x}`)

describe('a lesson shared by two visible units', () => {
  it('the three shared lessons are exactly these', () => {
    const units = unitsOfLevel('A1')
    const shared = [...new Set(units.flatMap(u => u.grammarIds))].filter(g => units.filter(u => u.grammarIds.includes(g)).length > 1)
    expect(shared.sort()).toEqual(SHARED.map(s => s.lesson).sort())
    for (const { lesson, other } of SHARED) expect(units.filter(u => u.grammarIds.includes(lesson)).map(u => u.id)).toEqual([1, other])
  })

  for (const { lesson, other } of SHARED) {
    describe(lesson, () => {
      it('opened from the Grammar Lab (no unit context): records the lesson, credits no unit and names none', async () => {
        const detail = await show(<GrammarDetail id={lesson} />)
        expect(detail.container.querySelector(`a[href*="/learn/topic/"]`)!.getAttribute('href')).toBe(`#/learn/topic/${lesson}`)
        const { container } = await finishLesson(lesson, '', unit1Others(lesson))
        expect(completed).toContain(`topic:${lesson}`)
        expect(grammarKeys()).toEqual([])
        expect(container.querySelector('.pagehead')!.textContent).not.toMatch(/Юнит \d/)
      })
      it('an unrelated ?unit= is ignored and credits nothing', async () => {
        await finishLesson(lesson, '?unit=102', unit1Others(lesson))
        expect(grammarKeys()).toEqual([])
      })
      it(`?unit= credits exactly that unit (1 or ${other})`, async () => {
        await finishLesson(lesson, '?unit=1', unit1Others(lesson))
        expect(grammarKeys()).toEqual(['1:grammar'])
        await finishLesson(lesson, `?unit=${other}`, unit1Others(lesson))
        expect(grammarKeys()).toEqual([`${other}:grammar`])
      })
      it('each unit page links to the lesson in its own context', async () => {
        const hrefs = async (id: number) =>
          [...(await show(<UnitScreen id={id} />)).container.querySelectorAll('a[href*="/learn/topic/"]')].map(a => a.getAttribute('href'))
        // unit 1 has four lessons and links to its first one
        expect(await hrefs(1)).toEqual(['#/learn/topic/articles?unit=1'])
        expect(await hrefs(other)).toEqual([`#/learn/topic/${lesson}?unit=${other}`])
      })
      it('Home passes the unit context for both units', async () => {
        expect(await resumeHref('A1', other, ['vocabulary'])).toBe(`#/learn/topic/${lesson}?unit=${other}`)
        expect(await resumeHref('A1', 1, ['vocabulary'], unit1Others(lesson))).toBe(`#/learn/topic/${lesson}?unit=1`)
      })
      it('finished first in the Grammar Lab, it can still be finished from the unit, and nothing stored is changed', async () => {
        const stored = [`topic:${lesson}`, '3:grammar']
        const { enabled } = await finishLesson(lesson, `?unit=${other}`, stored)
        expect(enabled).toBe(true)
        expect(completed).toEqual(expect.arrayContaining([...stored, `${other}:grammar`]))
        expect(grammarKeys()).not.toContain('1:grammar')
      })
      it('without context a finished lesson stays finished', async () => {
        const { enabled } = await finishLesson(lesson, '', [`topic:${lesson}`])
        expect(enabled).toBe(false)
      })
    })
  }
})

// ───────────── article drill with nothing to drill ─────────────
describe('article drill when every remembered mistake points to a removed word', () => {
  const mistakes = [1, 2, 3].map(n => ({ at: n, kind: 'article' as const, ref: `art-gone-${n}` }))
  for (const lang of ['ru', 'ky', 'de'] as const)
    it(`${lang}: explains it, offers the general drill and a way back`, async () => {
      const { container } = await show(<ArticlesScreen />, [], 'A1', lang, { mistakes })
      const empty = container.querySelector('[data-testid="articles-empty"]')!
      expect(empty.textContent).toContain(dictionaries[lang].articlesStale)
      expect(empty.querySelector('a')!.getAttribute('href')).toBe('#/practice')
      expect(container.querySelector('[data-testid="quiz-stub"]')).toBeNull()
      fireEvent.click(empty.querySelector('button')!)
      await act(async () => {})
      expect(container.querySelector('[data-testid="quiz-stub"]')).not.toBeNull()
      expect(container.querySelector('[data-testid="articles-empty"]')).toBeNull()
    })
  it('mistakes that still match a word keep the targeted drill', async () => {
    const id = exercisesOf('A1').find(e => e.type === 'article')!.id
    const { container } = await show(<ArticlesScreen />, [], 'A1', 'ru', { mistakes: mistakes.map(m => ({ ...m, ref: id })) })
    expect(container.querySelector('[data-testid="quiz-stub"]')).not.toBeNull()
  })
})

// ───────────── Russian counts on unit pages ─────────────
describe('Russian count labels on unit pages', () => {
  it('picks the form by the Russian plural rules', () => {
    const forms = ['пример', 'примера', 'примеров'] as const
    const of = (n: number) => ruPlural(n, forms)
    expect([1, 21, 101].map(of)).toEqual(Array(3).fill('пример'))
    expect([2, 3, 4, 22, 104].map(of)).toEqual(Array(5).fill('примера'))
    expect([0, 5, 6, 11, 12, 14, 25, 111, 112].map(of)).toEqual(Array(9).fill('примеров'))
  })
  it('unit pages agree the noun with the number; other languages are unchanged', async () => {
    const rows = async (id: number, lang: Lang) => (await show(<UnitScreen id={id} />, [], 'A1', lang)).container.textContent!
    for (const u of unitsOfLevel('A1')) {
      const text = await rows(u.id, 'ru')
      const words = vocabularyForUnit(u.id).length
      const examples = merksaetzeForUnit(u.id)[0].sentences.length
      expect(text, `unit ${u.id}`).toContain(`${words} ${ruPlural(words, ['слово', 'слова', 'слов'])}`)
      expect(text, `unit ${u.id}`).toContain(`${examples} ${ruPlural(examples, ['пример', 'примера', 'примеров'])}`)
      expect(text).not.toContain('Примеры')
    }
    expect(await rows(102, 'ru')).toContain('6 примеров')
    expect(await rows(102, 'de')).toContain(`6 ${dictionaries.de.examples}`)
  })
})
