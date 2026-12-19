// @vitest-environment node
/**
 * Quiz options are distinct answers. Every word that could collide with another one is FORCED into the distractor slots through the random
 * source (no seeds, no chance), for every level, both question directions and every language of the question.
 */
import { describe, expect, it } from 'vitest'
import './load-a2'
import { B1_CONTENT } from '../src/data/b1/b1-content'
import {
  exercisesOf,
  finalTestsOf,
  levelAssessmentOf,
  listeningOf,
  readingOf,
  registerLevelContent,
  vocabularyOf,
} from '../src/data/catalog'
import type { LanguageLevel, VocabularyItem } from '../src/data/types'
import { displayWord } from '../src/data/vocabulary'
import { vocabQuestion } from '../src/features/tests/questions'
import { normalize } from '../src/utils/text'

registerLevelContent('B1', B1_CONTENT)
const LEVELS: LanguageLevel[] = ['A1', 'A2', 'B1']

type Mode = 'ru' | 'ky' | undefined
const meaning = (x: VocabularyItem, lang: Mode) => (lang === 'ky' ? x.ky : x.ru)
/** "озеро, пруд" means озеро and пруд */
const senses = (text: string) => text.split(/[,;/]/).map(normalize).filter(Boolean)
/** the two words cannot both be options: they look the same, or one translation fits both */
const collide = (a: VocabularyItem, b: VocabularyItem, lang: Mode) =>
  normalize(displayWord(a)) === normalize(displayWord(b)) || senses(meaning(a, lang)).some(s => senses(meaning(b, lang)).includes(s))

const poolOf = (level: LanguageLevel, v: VocabularyItem) =>
  vocabularyOf(level).filter(x => x.id !== v.id && x.pos === v.pos && x.unit !== undefined)

/**
 * A random source under which the shuffle of `n` items moves `front[i]` to position i and leaves everything else alone
 * (indices in `front` must be >= front.length).
 */
const forceFront = (n: number, front: number[]) => {
  let call = 0
  return () => {
    const i = n - 1 - call++
    const slot = front.indexOf(i)
    return slot >= 0 && call <= n - 1 ? (slot + 0.5) / (i + 1) : 0.9999999
  }
}

function problems(v: VocabularyItem, front: number[], size: number, lang: Mode): string[] {
  const out: string[] = []
  for (const index of [0, 1]) {
    const q = vocabQuestion(v, index, forceFront(size, front), lang)
    const options = q.options!
    const shown = options.map(normalize)
    const label = `${v.id} ${lang ?? 'legacy'} #${index}: ${options.join(' | ')}`
    if (options.length !== 4) out.push(`not 4 options — ${label}`)
    if (new Set(shown).size !== shown.length) out.push(`repeated option — ${label}`)
    // a second entry of the same German word gives it further correct meanings: none of those may be offered as a wrong option
    const level = LEVELS.find(l => vocabularyOf(l).includes(v))!
    const right = [v, ...poolOf(level, v).filter(x => normalize(displayWord(x)) === normalize(displayWord(v)))].flatMap(x =>
      senses(meaning(x, lang)),
    )
    if (index === 0 && options.filter(o => o !== q.answer && senses(o).some(s => right.includes(s))).length > 0)
      out.push(`second correct meaning — ${label}`)
  }
  return out
}

describe('vocabulary question options are distinct answers', () => {
  for (const level of LEVELS)
    for (const lang of level === 'A1' ? [undefined] : (['ru', 'ky'] as const)) {
      it(`${level} ${lang ?? 'legacy'}: a word that collides with the asked word is never offered next to it`, () => {
        const bad: string[] = []
        let forced = 0
        for (const v of vocabularyOf(level)) {
          const pool = poolOf(level, v)
          pool.forEach((x, k) => {
            if (k < 1 || !collide(v, x, lang)) return
            forced++
            const q = vocabQuestion(v, 1, forceFront(pool.length, [k]), lang)
            if (normalize(displayWord(x)) !== normalize(q.answer) && q.options!.includes(displayWord(x)))
              bad.push(`${v.id} also fits ${x.id} (${displayWord(x)})`)
            bad.push(...problems(v, [k], pool.length, lang))
          })
        }
        expect(forced).toBeGreaterThan(0)
        expect(bad.slice(0, 5)).toEqual([])
      }, 120_000)

      it(`${level} ${lang ?? 'legacy'}: two distractors that collide with each other are never both offered`, () => {
        const bad: string[] = []
        let forced = 0
        const all = vocabularyOf(level)
        all.forEach((a, ia) => {
          const b = all.slice(ia + 1).find(x => x.pos === a.pos && collide(a, x, lang))
          const v = b && all.find(x => x.pos === a.pos && x !== a && x !== b && !collide(x, a, lang) && !collide(x, b, lang))
          if (!b || !v) return
          const pool = poolOf(level, v)
          const front = [pool.indexOf(a), pool.indexOf(b)]
          if (front.some(k => k < 2)) return
          forced++
          bad.push(...problems(v, front, pool.length, lang))
        })
        expect(forced).toBeGreaterThan(0)
        expect(bad.slice(0, 5)).toEqual([])
      }, 120_000)
    }

  it('a word with a second meaning is still asked, with its own meaning as the only right answer', () => {
    const all = vocabularyOf('A1')
    const twins = all.filter(a => all.some(b => b !== a && normalize(displayWord(b)) === normalize(displayWord(a)) && b.ru !== a.ru))
    expect(twins.length).toBeGreaterThan(0)
    for (const v of twins) {
      const q = vocabQuestion(v, 0, () => 0.5)
      expect(q.answer).toBe(v.ru)
      expect(q.options!.filter(o => normalize(o) === normalize(v.ru))).toHaveLength(1)
    }
  })
})

describe('authored question options are distinct', () => {
  for (const level of LEVELS)
    it(`${level}: exercises, listening, reading, final tests and the level assessment (compared exactly, as a click is)`, () => {
      const lists: [string, readonly string[]][] = [
        ...exercisesOf(level).map(e => [e.id, e.options ?? []] as [string, string[]]),
        ...listeningOf(level).flatMap(l => l.questions.map(q => [l.id, q.options] as [string, string[]])),
        ...readingOf(level).flatMap(r => r.questions.map(q => [r.id, q.options] as [string, string[]])),
        ...finalTestsOf(level).flatMap(t => t.questions.map(q => [q.id, q.options ?? []] as [string, readonly string[]])),
        ...(levelAssessmentOf(level)?.questions ?? []).map(q => [q.id, q.options ?? []] as [string, readonly string[]]),
      ]
      expect(lists.filter(([, o]) => new Set(o).size !== o.length)).toEqual([])
    })
})
