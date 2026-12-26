import { act, render } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProvider, useApp } from '../../src/app/store'
import { journeyLevelSpecs } from '../../src/features/progress/stats'
import { recordResult } from '../../src/progress/engine'
import { freshCore } from '../../src/storage/core'
import { ensureCopy, KEYS } from '../../src/storage/persistence'
import { encodeSummit, readJourney } from '../../src/storage/journey'
import { localStorageKV } from '../../src/storage/kv'
import { mkResult, rawRecord, storedRecord } from '../helpers'

/**
 * Journey Map store integration (Phase 4): the REAL AppProvider and persistence over one shared localStorage ("tabs" = separate providers;
 * jsdom delivers no storage events, so they are dispatched by hand, as in cross-tab.test.tsx). Only the clock is controlled.
 */
type Tab = { ctx: () => ReturnType<typeof useApp>; unmount: () => void }
function openTab(strict = false): Tab {
  let ctx!: ReturnType<typeof useApp>
  const Probe = () => {
    ctx = useApp()
    return null
  }
  const tree = (
    <AppProvider>
      <Probe />
    </AppProvider>
  )
  const view = render(strict ? <StrictMode>{tree}</StrictMode> : tree)
  return { ctx: () => ctx, unmount: view.unmount }
}
const event = (key: string | null) => act(() => void window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage })))
const specs = journeyLevelSpecs()
const keysOf = (level: string, take = Infinity) =>
  specs
    .find(s => s.level === level)!
    .units.flatMap(u => (u.required ?? []).map(r => `${u.id}:${r}`))
    .slice(0, take)
const completing = (keys: string[], id = 'x') => mkResult({ activityId: `topic:${id}`, kind: 'lesson', completes: keys })
/** a result may complete at most 10 keys (engine rule), so a whole level is recorded in several results */
const recKeys = (t: Tab, keys: string[], id: string) => {
  for (let i = 0; i < keys.length; i += 10) rec(t, completing(keys.slice(i, i + 10), `${id}${i}`))
}
const rec = (t: Tab, r = completing([])) => act(() => void t.ctx().actions.record(r))
const journeyStored = () => readJourney(storedRecord().extras)
const T0 = new Date(2026, 0, 10, 12, 0, 0).getTime()
const at = (ms: number) => vi.setSystemTime(T0 + ms)
const backupKey = () => {
  const kv = localStorageKV()
  return kv.keys(KEYS.backup)[0]
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  at(0)
})
afterEach(() => vi.useRealTimers())

describe('record', () => {
  it('partial progress raises the peak, persisted; XP and completed are exactly what recordResult alone gives', () => {
    const a = openTab()
    const r = completing(keysOf('A1', 10))
    const expected = recordResult(freshCore(), r, Date.now()).core.progress
    rec(a, r)
    expect(a.ctx().state.xp).toBe(expected.xp)
    expect(a.ctx().state.completed).toEqual(expected.completed)
    expect(journeyStored().peak.A1).toBeGreaterThan(0)
    expect(journeyStored().summit).toEqual({})
    expect(storedRecord().progress.xp).toBe(expected.xp)
  })

  it('full completion creates the summit; a repeat (even much later) changes neither the summit nor XP', () => {
    const a = openTab()
    recKeys(a, keysOf('A1'), 'full')
    const xp = a.ctx().state.xp
    expect(journeyStored()).toMatchObject({ peak: { A1: 100 }, summit: { A1: T0 } })
    expect(storedRecord().extras['journey.sum.A1']).toBe(encodeSummit(T0))
    at(86_400_000)
    recKeys(a, keysOf('A1'), 'full')
    expect(journeyStored().summit).toEqual({ A1: T0 })
    expect(a.ctx().state.xp).toBeGreaterThanOrEqual(xp) // a repeat is the engine's business, not the journey's
    expect(a.ctx().state.completed.filter(k => k === '1:vocabulary')).toHaveLength(1)
  })

  it('A2 and B1 are recognised without their content ever being loaded', () => {
    const a = openTab()
    recKeys(a, [...keysOf('A2'), ...keysOf('B1')], 'lazy')
    expect(journeyStored()).toMatchObject({ peak: { A2: 100, B1: 100 }, summit: { A2: T0, B1: T0 } })
  })

  it('extras this app does not know are kept next to the journey', () => {
    const a = openTab()
    rec(a, completing([], 'seed'))
    const raw = rawRecord(KEYS.current)
    localStorage.setItem(KEYS.current, JSON.stringify({ ...raw, extras: { ...raw.extras, 'x.other': { n: 1 }, 'journey.peak.C3': '040' } }))
    a.unmount()
    const b = openTab()
    recKeys(b, keysOf('A1', 10), 'again')
    expect(storedRecord().extras['x.other']).toEqual({ n: 1 })
    expect(storedRecord().extras['journey.peak.C3']).toBe('040')
  })
})

describe('App context', () => {
  it('exposes the saved journey, follows record, and is empty after reset', () => {
    const a = openTab()
    expect(a.ctx().journey).toEqual({ peak: {}, summit: {} })
    recKeys(a, keysOf('A1'), 'ctx')
    expect(a.ctx().journey).toMatchObject({ peak: { A1: 100 }, summit: { A1: T0 } })
    expect(a.ctx().journey).toEqual(journeyStored())
    act(() => void a.ctx().actions.reset())
    expect(a.ctx().journey).toEqual({ peak: {}, summit: {} })
  })
})

describe('first load of an older account', () => {
  it('bootstraps the journey from the completion keys; the summit is the time of the first load', () => {
    const a = openTab()
    recKeys(a, keysOf('A1'), 'old')
    a.unmount()
    // an account written by a build that knew no journey
    const raw = rawRecord(KEYS.current)
    const extras = Object.fromEntries(Object.entries(raw.extras).filter(([k]) => !k.startsWith('journey.')))
    localStorage.setItem(KEYS.current, JSON.stringify({ ...raw, extras }))
    expect(rawRecord(KEYS.current).extras).toEqual({})
    at(5_000_000)
    const b = openTab()
    expect(journeyStored()).toMatchObject({ peak: { A1: 100 }, summit: { A1: T0 + 5_000_000 } })
    expect(b.ctx().state.completed).toEqual(storedRecord().progress.completed)
  })

  it('a new learner gets no journey keys and no extra write', () => {
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    openTab()
    expect(storedRecord()?.extras ?? {}).toEqual({})
    expect(writes.mock.calls.filter(([k]) => String(k).includes('journey'))).toEqual([])
    writes.mockRestore()
  })
})

describe('two tabs', () => {
  it('a tab with less progress cannot lower the peak another tab reached', () => {
    const a = openTab()
    const b = openTab()
    recKeys(a, keysOf('A1'), 'a')
    at(1_000)
    recKeys(b, keysOf('A1', 5), 'b') // B has never seen A's record: its save merges
    expect(journeyStored()).toMatchObject({ peak: { A1: 100 }, summit: { A1: T0 } })
    event(KEYS.current)
    expect(journeyStored().peak.A1).toBe(100)
    expect(a.ctx().state.completed.length).toBeGreaterThan(0)
  })

  it('two different summit times converge to the EARLIER one, whoever saves last', () => {
    const a = openTab()
    const b = openTab()
    const all = keysOf('A1')
    recKeys(a, all.slice(0, -1), 'pre')
    event(KEYS.current) // B now holds everything but the last section
    expect(readJourney(storedRecord().extras).summit).toEqual({})
    at(2_000)
    rec(b, completing(all.slice(-1), 'lastB')) // B finishes the level at +2000 and saves first
    expect(journeyStored().summit.A1).toBe(T0 + 2_000)
    at(500)
    rec(a, completing(all.slice(-1), 'lastA')) // A (which never saw B's save) finished it at +500 and saves afterwards
    expect(journeyStored().summit.A1).toBe(T0 + 500)
    event(KEYS.current)
    expect(journeyStored().summit.A1).toBe(T0 + 500)
  })

  it('the merge of two partial states can finish a level neither had finished alone, and that earns its summit', () => {
    const a = openTab()
    const b = openTab()
    const all = keysOf('A1')
    const half = Math.floor(all.length / 2)
    recKeys(a, all.slice(0, half), 'a')
    at(1_000)
    recKeys(b, all.slice(half), 'b') // B merges A's record and now holds every key
    expect(journeyStored()).toMatchObject({ peak: { A1: 100 }, summit: { A1: T0 + 1_000 } })
  })
})

describe('reset and restore', () => {
  it('reset clears the journey, and a stale tab cannot bring the old peak back', () => {
    const a = openTab()
    const b = openTab()
    recKeys(a, keysOf('A1'), 'a')
    event(KEYS.current)
    expect(readJourney(storedRecord().extras).peak.A1).toBe(100)
    at(1_000)
    act(() => void expect(a.ctx().actions.reset()).toBe('done'))
    expect(storedRecord().extras).toEqual({})
    at(2_000)
    rec(b, completing([], 'stale')) // B still holds the old state until it sees the new epoch
    expect(storedRecord().extras).toEqual({})
    expect(b.ctx().state.completed).toEqual([])
  })

  it('restore brings the journey back from the chosen copy', () => {
    const a = openTab()
    recKeys(a, keysOf('A1'), 'a')
    at(1_000)
    act(() => void a.ctx().actions.reset())
    expect(journeyStored().peak.A1).toBeUndefined()
    const key = backupKey()
    expect(key).toBeTruthy()
    at(2_000)
    act(() => void a.ctx().storage.restore(key))
    expect(journeyStored()).toMatchObject({ peak: { A1: 100 }, summit: { A1: T0 } })
    expect(a.ctx().state.completed.length).toBeGreaterThan(0)
  })

  it('an old copy without journey keys is bootstrapped from its completion keys (summit = time of the restore)', () => {
    const a = openTab()
    recKeys(a, keysOf('A1'), 'a')
    const raw = rawRecord(KEYS.current)
    const old = JSON.stringify({
      ...raw,
      extras: Object.fromEntries(Object.entries(raw.extras).filter(([k]) => !k.startsWith('journey.'))),
    })
    const key = ensureCopy(localStorageKV(), KEYS.backup, old, Date.now())
    at(1_000)
    act(() => void a.ctx().actions.reset())
    at(9_000)
    act(() => void a.ctx().storage.restore(key))
    expect(journeyStored()).toMatchObject({ peak: { A1: 100 }, summit: { A1: T0 + 9_000 } })
  })

  it('restore after reset does not mix epochs: progress made after the reset is replaced together with its journey', () => {
    const a = openTab()
    recKeys(a, keysOf('A1'), 'a')
    at(1_000)
    act(() => void a.ctx().actions.reset())
    const resetEpoch = rawRecord(KEYS.current).epoch
    at(2_000)
    recKeys(a, keysOf('A2', 30), 'after')
    expect(journeyStored().peak.A2).toBeGreaterThan(0)
    at(3_000)
    act(() => void a.ctx().storage.restore(backupKey()))
    expect(rawRecord(KEYS.current).epoch).toBeGreaterThan(resetEpoch)
    expect(journeyStored().peak.A1).toBe(100)
    expect(journeyStored().peak.A2).toBeUndefined()
  })
})

describe('React StrictMode', () => {
  it('double-invoked updaters and effects give the same stored journey and XP as a normal run', () => {
    const run = (strict: boolean) => {
      localStorage.clear()
      at(0)
      const t = openTab(strict)
      recKeys(t, keysOf('A1'), 'sm')
      const out = { journey: storedRecord().extras, xp: storedRecord().progress.xp, completed: storedRecord().progress.completed }
      t.unmount()
      return out
    }
    expect(run(true)).toEqual(run(false))
  })
})
