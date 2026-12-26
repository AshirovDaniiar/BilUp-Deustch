import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppProvider, defaultState } from '../../src/app/store'
import { unitsOfLevel } from '../../src/data/catalog'
import type { UserProgress } from '../../src/data/types'
import { JourneyMap, milestoneLabel, milestoneMeta } from '../../src/features/progress/JourneyMap'
import { buildJourney, mascotPoint, milestonePoint } from '../../src/features/progress/journey'
import { requiredSections } from '../../src/features/progress/stats'
import type { JourneyState } from '../../src/storage/journey'

const state = (patch: Partial<UserProgress> = {}): UserProgress => ({ ...defaultState(), lang: 'ru', ...patch })
const finishA1 = () => unitsOfLevel('A1').flatMap(u => requiredSections(u.id).map(sec => `${u.id}:${sec}`))
const T = 1_700_000_000_000
const saved = (peak: Record<string, number>, summit: Record<string, number> = {}): JourneyState => ({ peak, summit })

describe('buildJourney without a stored journey is unchanged', () => {
  it('derives everything from CP as before', () => {
    const j = buildJourney(state({ completed: finishA1() }))
    expect(j.position).toBeCloseTo(1, 5)
    expect(j.milestones[0]).toMatchObject({ status: 'completed', achieved: true })
    expect(j.milestones[1].achieved).toBe(false)
    expect(buildJourney(state()).position).toBe(0)
  })
})

describe('CP, HA and JP are separate', () => {
  it('JP: the position follows the stored peak, not the current progress', () => {
    const j = buildJourney(state(), saved({ A1: 100, A2: 40 }, { A1: T }))
    expect(j.position).toBeCloseTo(1.4, 5)
    expect(j.ready).toBe(true) // no loaded content is needed for the position
    expect(j.milestones.map(m => m.pct)).toEqual([0, 0, 0, 0, 0, 0]) // CP stays what the completion keys say
  })
  it('manifest expansion does not move the mascot back: summit stored, CP below 100', () => {
    const some = finishA1().slice(0, finishA1().length - 1) // one required section is "new" again
    const before = buildJourney(state({ completed: finishA1() }), saved({ A1: 100 }, { A1: T }))
    const after = buildJourney(state({ completed: some }), saved({ A1: 100 }, { A1: T }))
    expect(after.position).toBe(before.position)
    expect(after.position).toBeCloseTo(1, 5)
    expect(after.milestones[0].achieved).toBe(true) // HA stays
    expect(after.milestones[0].pct).toBeLessThan(100) // CP shows the real share
    expect(after.milestones[0].status).toBe('current') // the learner continues A1 (it is the chosen level)
  })
  it('an achieved level that is not the one being worked on is completed, with its CP still shown', () => {
    const some = finishA1().slice(0, 3)
    const j = buildJourney(state({ completed: some, level: 'A2' }), saved({ A1: 100 }, { A1: T }))
    expect(j.milestones[0]).toMatchObject({ status: 'completed', achieved: true })
    expect(j.milestones[0].pct).toBeGreaterThan(0)
    expect(j.milestones[0].pct).toBeLessThan(100)
  })
  it('peak 100 without a summit moves the mascot to the summit but is NOT an achievement', () => {
    const j = buildJourney(state(), saved({ A1: 100 }))
    expect(j.position).toBeCloseTo(1, 5)
    expect(j.milestones[0].achieved).toBe(false)
    expect(j.milestones[0].status).not.toBe('completed')
  })
  it('a summit shows the achievement', () => {
    const j = buildJourney(state(), saved({ A1: 100 }, { A1: T }))
    expect(j.milestones[0].achieved).toBe(true)
  })
  it('several finished levels: the mascot stands at the furthest peak, both are achieved, the next is current', () => {
    const j = buildJourney(state({ level: 'B1' }), saved({ A1: 100, A2: 100, B1: 30 }, { A1: T, A2: T + 1 }))
    expect(j.position).toBeCloseTo(2.3, 5)
    expect(j.milestones.map(m => m.achieved)).toEqual([true, true, false, false, false, false])
    expect(j.milestones.map(m => m.status).slice(0, 2)).toEqual(['completed', 'completed'])
    expect(j.currentIndex).toBe(2)
  })
  it('B2, C1 and C2 stay locked with no peak or flag, whatever is stored for them', () => {
    const j = buildJourney(state(), saved({ B2: 50, C1: 100 }, { C1: T }))
    expect(j.milestones.slice(3).map(m => [m.status, m.achieved])).toEqual([
      ['locked', false],
      ['locked', false],
      ['locked', false],
    ])
    expect(j.position).toBe(0)
  })
})

describe('levels the interface language cannot enter', () => {
  const stored = saved({ A1: 100, A2: 60 }, { A1: T, A2: T + 5 })
  it('German: A2 peak and summit are not shown and do not move the mascot; A1 is', () => {
    const j = buildJourney(state({ lang: 'de' }), stored)
    expect(j.milestones[1]).toMatchObject({ status: 'locked', achieved: false })
    expect(j.position).toBeCloseTo(1, 5) // stays on the A1 summit, not on the closed A2 one
    expect(j.milestones[0].achieved).toBe(true)
  })
  it('back to Russian: A2 reappears with its stored peak and summit (nothing was removed)', () => {
    const de = buildJourney(state({ lang: 'de' }), stored)
    const ru = buildJourney(state({ lang: 'ru' }), stored)
    expect(de.position).toBeCloseTo(1, 5)
    expect(ru.position).toBeCloseTo(1.6, 5)
    expect(ru.milestones[1].achieved).toBe(true)
    expect(stored).toEqual(saved({ A1: 100, A2: 60 }, { A1: T, A2: T + 5 })) // the stored journey itself is never edited by the view
  })
})

describe('the mascot is on the road', () => {
  it('for any stored peak the position is a point of the road, never behind an earlier one', () => {
    let prevY = -1
    for (const [a1, a2, b1] of [
      [0, 0, 0],
      [50, 0, 0],
      [100, 0, 0],
      [100, 40, 0],
      [100, 100, 20],
      [100, 100, 100],
    ]) {
      const j = buildJourney(state(), saved({ ...(a1 ? { A1: a1 } : {}), ...(a2 ? { A2: a2 } : {}), ...(b1 ? { B1: b1 } : {}) }))
      const [, y] = mascotPoint(j.position)
      expect(y).toBeGreaterThanOrEqual(prevY)
      prevY = y
    }
    expect(mascotPoint(2)[1]).toBeCloseTo(milestonePoint(1)[1], 3)
  })
})

describe('JourneyMap rendering', () => {
  beforeEach(() => localStorage.clear())
  const view = (s: UserProgress, j?: JourneyState) => {
    const journey = buildJourney(s, j)
    return render(
      <AppProvider>
        <JourneyMap journey={journey} lang={s.lang} onSelect={() => undefined} />
      </AppProvider>,
    )
  }
  const flags = (c: HTMLElement) => [...c.querySelectorAll('li.jm')].map(li => !!li.querySelector('.jm__flag'))

  it('draws a flag on every achieved summit and not for peak 100 without a summit; C2 keeps its decorative flag', () => {
    const { container } = view(state(), saved({ A1: 100, A2: 100 }, { A1: T }))
    expect(flags(container)).toEqual([true, false, false, false, false, true])
  })
  it('a level achieved earlier shows ✓ and the CURRENT share; the screen-reader label states both separately', () => {
    const s = state({ completed: finishA1().slice(0, 4), level: 'A2' })
    const j = buildJourney(s, saved({ A1: 100 }, { A1: T }))
    const pct = j.milestones[0].pct
    expect(milestoneMeta(j.milestones[0], 'ru')).toBe(`✓ ${pct}%`)
    expect(milestoneLabel(j.milestones[0], 'ru')).toBe(`A1 · Мугалим чокусу · Вершина достигнута · сейчас ${pct}%`)
    expect(milestoneLabel(j.milestones[0], 'de')).toContain('Gipfel erreicht')
    expect(milestoneLabel(j.milestones[0], 'ky')).toContain('Чокуга жетти')
    view(s, saved({ A1: 100 }, { A1: T }))
    expect(screen.getAllByRole('button', { name: new RegExp(`A1 · .*сейчас ${pct}%`) }).length).toBeGreaterThan(0)
  })
  it('enterable levels are buttons (keyboard), locked levels are not focusable images; current is marked', () => {
    const { container } = view(state(), saved({}))
    expect(screen.getAllByRole('button').map(b => b.getAttribute('aria-label')?.slice(0, 2))).toEqual(['A1', 'A2', 'B1'])
    expect(screen.getAllByRole('img').map(i => i.getAttribute('aria-label')?.slice(0, 2))).toEqual(['B2', 'C1', 'C2'])
    for (const img of screen.getAllByRole('img')) expect(img.getAttribute('aria-label')).toMatch(/🔒$/)
    expect(container.querySelectorAll('[aria-current="step"]')).toHaveLength(1)
  })
  it('the mascot is drawn from the stored position without waiting for any content', () => {
    const { container } = view(state(), saved({ A1: 30 }))
    expect(container.querySelector('.jmap__rider')).not.toBeNull()
  })
  it('a finished level reads ✓ Пройден; a new learner has no labels', () => {
    const j = buildJourney(state({ completed: finishA1() }), saved({ A1: 100 }, { A1: T }))
    expect(milestoneMeta(j.milestones[0], 'ru')).toBe('✓ Пройден')
    expect(milestoneMeta(buildJourney(state(), saved({})).milestones[0], 'ru')).toBe('')
  })
})
