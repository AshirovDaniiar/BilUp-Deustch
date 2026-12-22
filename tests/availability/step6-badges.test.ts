// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { currentConceptIds, currentUnitIds, isConceptCurrent } from '../../src/data/availability'
import { grammarIndex, grammarOf, isLegacyUnitId, unitById } from '../../src/data/catalog'
import { UNIT_IDENTITIES } from '../../src/data/registry/selectors'
import type { UserProgress } from '../../src/data/types'
import { badges, completedCurrentTopics, completedTopics, requiredSections, unitProgress } from '../../src/features/progress/stats'
import { defaultProgress } from '../../src/storage/defaults'
import './progress-fixture' // registers A2 and B1

const state = (patch: Partial<UserProgress> = {}): UserProgress => ({ ...defaultProgress(), ...patch })
const earned = (s: UserProgress, id: string) => badges(s).find(b => b.id === id)!.earned
const sectionKeys = (id: number) => requiredSections(id).map(x => `${id}:${x}`)
const topic = (ids: readonly string[]) => ids.map(i => `topic:${i}`)

const CURRENT = UNIT_IDENTITIES.filter(u => u.track === 'current').map(u => u.id)
const LEGACY = UNIT_IDENTITIES.filter(u => u.track === 'legacy').map(u => u.id)
const ALL_LESSONS = (['A1', 'A2', 'B1'] as const).flatMap(l => grammarOf(l))
const currentLessons = ALL_LESSONS.filter(g => isConceptCurrent(g.id)).map(g => g.id)
const legacyOnlyLessons = ALL_LESSONS.filter(g => !isConceptCurrent(g.id)).map(g => g.id)

describe('the current curriculum helpers', () => {
  it('currentUnitIds are the 117 registry current units, never a legacy one, and need no loaded content', () => {
    expect(currentUnitIds()).toHaveLength(117)
    expect(new Set(currentUnitIds())).toEqual(new Set(CURRENT))
    expect(currentUnitIds().some(isLegacyUnitId)).toBe(false)
  })

  it('a lesson is current exactly when some current unit lists it in grammarIds', () => {
    const named = new Set(CURRENT.flatMap(id => unitById(id)!.grammarIds))
    expect(currentConceptIds()).toEqual(named)
    for (const g of ALL_LESSONS) expect(isConceptCurrent(g.id), g.id).toBe(named.has(g.id))
    expect(isConceptCurrent('no-such-lesson')).toBe(false)
  })

  it('there are both kinds of lesson to test with: current ones and lessons only legacy units use', () => {
    expect(currentLessons.length).toBeGreaterThan(40)
    expect(legacyOnlyLessons.length).toBeGreaterThanOrEqual(5)
  })

  it('shared lessons and legacy-owned lessons referenced by a current unit are current; ownership is not consulted', () => {
    for (const shared of ['articles', 'sein-haben', 'nominativ']) expect(isConceptCurrent(shared)).toBe(true) // unit 1 and another current unit
    const legacyOwnedButReferenced = currentLessons.filter(id => isLegacyUnitId(grammarIndex.get(id)!.unit))
    expect(legacyOwnedButReferenced.length).toBeGreaterThanOrEqual(5) // e.g. regular-verbs (owned by legacy unit 3, referenced by current 103)
    expect(isConceptCurrent('regular-verbs')).toBe(true)
  })
})

describe('"unit" badge: current units only', () => {
  it('a finished LEGACY unit does not earn it, for every one of the 31 legacy units', () => {
    expect(LEGACY).toHaveLength(31)
    for (const id of LEGACY) {
      const s = state({ completed: sectionKeys(id) })
      expect(unitProgress(s, id).pct, `legacy unit ${id}`).toBe(100) // it really is finished
      expect(earned(s, 'unit'), `legacy unit ${id}`).toBe(false)
    }
  })

  it('every legacy unit finished at once still earns nothing', () => {
    expect(earned(state({ completed: LEGACY.flatMap(sectionKeys) }), 'unit')).toBe(false)
  })

  it('a finished CURRENT unit earns it, for every one of the 117 current units (threshold: all its required sections)', () => {
    for (const id of CURRENT) expect(earned(state({ completed: sectionKeys(id) }), 'unit'), `unit ${id}`).toBe(true)
  })

  it('one required section short is not enough, for every current unit (the original threshold is unchanged)', () => {
    for (const id of CURRENT) expect(earned(state({ completed: sectionKeys(id).slice(1) }), 'unit'), `unit ${id}`).toBe(false)
  })

  it('a current unit finished next to legacy ones still earns it', () => {
    expect(earned(state({ completed: [...LEGACY.flatMap(sectionKeys), ...sectionKeys(202)] }), 'unit')).toBe(true)
  })

  it('legacy completion records stay stored and untouched: the state is read-only for the badge calculation', () => {
    const completed = Object.freeze([...LEGACY.flatMap(sectionKeys), ...topic(legacyOnlyLessons.slice(0, 3))]) as string[]
    const s = Object.freeze({ ...defaultProgress(), completed }) as UserProgress
    const before = JSON.stringify(s)
    expect(() => badges(s)).not.toThrow()
    expect(JSON.stringify(s)).toBe(before)
    expect(s.completed).toHaveLength(completed.length)
    expect(s.xp).toBe(0)
  })
})

describe('"grammar5" badge: lessons of the current curriculum only', () => {
  it('five finished LEGACY-ONLY lessons do not earn it, while the global count still shows all five', () => {
    const s = state({ completed: topic(legacyOnlyLessons.slice(0, 5)) })
    expect(completedTopics(s)).toBe(5) // global, historical: unchanged
    expect(completedCurrentTopics(s)).toBe(0)
    expect(earned(s, 'grammar5')).toBe(false)
  })

  it('five finished current lessons earn it', () => {
    const s = state({ completed: topic(currentLessons.slice(0, 5)) })
    expect(completedCurrentTopics(s)).toBe(5)
    expect(earned(s, 'grammar5')).toBe(true)
  })

  it('four current + many legacy-only lessons do not (4 < 5), and the threshold stays exactly 5', () => {
    const s = state({ completed: [...topic(currentLessons.slice(0, 4)), ...topic(legacyOnlyLessons.slice(0, 5))] })
    expect(completedTopics(s)).toBe(9)
    expect(completedCurrentTopics(s)).toBe(4)
    expect(earned(s, 'grammar5')).toBe(false)
    expect(earned(state({ completed: [...s.completed, `topic:${currentLessons[4]}`] }), 'grammar5')).toBe(true)
  })

  it('shared lessons (referenced by several current units) count', () => {
    const s = state({
      completed: topic([
        'articles',
        'sein-haben',
        'nominativ',
        currentLessons.find(x => !['articles', 'sein-haben', 'nominativ'].includes(x))!,
        'akkusativ',
      ]),
    })
    expect(completedCurrentTopics(s)).toBe(5)
    expect(earned(s, 'grammar5')).toBe(true)
  })

  it('lessons OWNED by a legacy unit but referenced by a current one count', () => {
    const borrowed = currentLessons.filter(id => isLegacyUnitId(grammarIndex.get(id)!.unit)).slice(0, 5)
    expect(borrowed).toHaveLength(5)
    expect(earned(state({ completed: topic(borrowed) }), 'grammar5')).toBe(true)
  })

  it('a key naming a lesson that does not exist is not counted by the badge (but is by the global total); other key kinds are ignored as before', () => {
    const s = state({ completed: [...topic(currentLessons.slice(0, 4)), 'topic:no-such-lesson', '1:grammar', 'ex:x'] })
    expect(completedTopics(s)).toBe(5)
    expect(completedCurrentTopics(s)).toBe(4)
    expect(earned(s, 'grammar5')).toBe(false)
  })

  it('completedTopics is exactly what it always was: every topic: key, legacy included', () => {
    for (const n of [0, 1, 7, 20])
      expect(completedTopics(state({ completed: topic([...legacyOnlyLessons, ...currentLessons].slice(0, n)) }))).toBe(n)
  })

  it('does not rewrite or move anything: completion keys are only read, and no key is added', () => {
    const completed = [...topic(legacyOnlyLessons.slice(0, 3)), ...topic(currentLessons.slice(0, 3))]
    const s = state({ completed: [...completed] })
    badges(s)
    completedCurrentTopics(s)
    expect(s.completed).toEqual(completed)
  })
})

describe('the other badges are untouched', () => {
  const bases: UserProgress[] = [
    state(),
    state({ xp: 5 }),
    state({ activeDates: ['2025-01-01', '2025-01-05', '2025-01-10'] }),
    state({ scores: { ...defaultProgress().scores, speaking: [50], writing: [60] } }),
  ]
  it('adding legacy completion keys and legacy lessons changes no badge except none of them (unit and grammar5 stay false, the rest identical)', () => {
    const legacyKeys = [...LEGACY.flatMap(sectionKeys), ...topic(legacyOnlyLessons)]
    for (const base of bases) {
      const withLegacy = { ...base, completed: [...base.completed, ...legacyKeys] }
      expect(badges(withLegacy)).toEqual(badges(base))
    }
  })

  it('the badge list keeps its ids, keys, icons and order', () => {
    expect(badges(state()).map(b => [b.id, b.key, b.icon])).toEqual([
      ['first', 'badge_first', '🌱'],
      ['streak3', 'badge_streak3', '🔥'],
      ['streak7', 'badge_streak7', '🏅'],
      ['words25', 'badge_words25', '🔤'],
      ['grammar5', 'badge_grammar5', '🧪'],
      ['speaker', 'badge_speaker', '🎙️'],
      ['writer', 'badge_writer', '✍️'],
      ['unit', 'badge_unit', '🎓'],
    ])
  })

  it('first, speaker, writer and streak3 still follow xp, scores and dates exactly', () => {
    expect(earned(bases[1], 'first')).toBe(true)
    expect(earned(bases[0], 'first')).toBe(false)
    expect(earned(bases[2], 'streak3')).toBe(true)
    expect(earned(bases[3], 'speaker') && earned(bases[3], 'writer')).toBe(true)
  })
})
