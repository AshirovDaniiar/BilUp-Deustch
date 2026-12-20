// @vitest-environment node
/** Reading text identity: the old `re…` ids are reserved, the new ids are independent, and stored progress is not rewritten. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from '../../scripts/identity/ledger'
import { LEGACY_IDS } from '../../src/app/store'
import { A2_CONTENT } from '../../src/data/a2/a2-content'
import { B1_CONTENT } from '../../src/data/b1/b1-content'
import * as catalog from '../../src/data/catalog'
import { LEGACY_READING, READING } from '../../src/data/reading'
import { RETIRED_A1_READING_IDS } from '../../src/data/retired-ids'
import { unitProgress } from '../../src/features/progress/stats'
import { readingQuestions } from '../../src/features/tests/questions'
import { recordResult } from '../../src/progress/engine'
import { OLDER_TEXT_UNITS, predecessorKey } from '../../src/progress/predecessors'
import type { ActivityResult } from '../../src/progress/types'
import { freshCore, type Core } from '../../src/storage/core'
import { COURSE_ID, defaultProgress } from '../../src/storage/defaults'
import { KEYS, loadProgress } from '../../src/storage/persistence'
import { memoryKV } from '../storage/fakes'

catalog.registerLevelContent('A2', A2_CONTENT)
catalog.registerLevelContent('B1', B1_CONTENT)
const current = (['A1', 'A2', 'B1'] as const).flatMap(l => [...catalog.readingOf(l)])
const NOW = Date.UTC(2026, 11, 20, 12)

/** what ReadingView records when the question of a text is answered correctly */
const finish = (core: Core, textId: string, unit: number, resultId: string) =>
  recordResult(
    core,
    {
      resultId,
      courseId: COURSE_ID,
      activityId: `ex:${textId}`,
      kind: 'reading',
      levelId: 'A1',
      startedAt: NOW - 1000,
      finishedAt: NOW,
      activeMs: 1000,
      assisted: false,
      items: [{ itemRef: `q:rq-${textId}-0`, outcome: 'correct' }],
      score: { earned: 1, possible: 1 },
      evidence: 'measured',
      completes: [`${unit}:reading`],
    } satisfies ActivityResult,
    NOW,
  )

describe('reading ids', () => {
  it('every current A1 text is a1-re-<unit>-01', () => {
    expect(READING.map(r => r.id)).toEqual(READING.map(r => `a1-re-${r.unit}-01`))
    expect(READING).toHaveLength(38)
  })

  it('no id is shared by two texts of any level, current or legacy', () => {
    const all = [...current, ...LEGACY_READING].map(r => r.id)
    expect(new Set(all).size).toBe(all.length)
  })

  it('no current text uses a retired id, and the legacy texts keep theirs', () => {
    const retired = new Set(RETIRED_A1_READING_IDS)
    expect(current.filter(r => retired.has(r.id))).toEqual([])
    expect(LEGACY_READING.map(r => r.id)).toEqual(RETIRED_A1_READING_IDS.slice(0, 10))
  })

  it('old links resolve to nothing instead of to a different text', () => {
    for (const id of RETIRED_A1_READING_IDS) expect(catalog.readingIndex.get(id), id).toBeUndefined()
  })

  it('question ids follow the new text ids', () => {
    for (const text of READING) expect(readingQuestions(text, 's')[0].id).toBe(`rq-${text.id}-0`)
  })
})

describe('XP for a renamed text', () => {
  /** a learner's state after finishing texts under the OLD ids: [old id, unit of that text] */
  const read = (...texts: [string, number][]) => texts.reduce((core, [id, unit], i) => finish(core, id, unit, `old-${i}`).core, freshCore())
  const readNew = (core: Core, unit = 102) => finish(core, `a1-re-${unit}-01`, unit, `new-${unit}`)

  it('keeps the old records: completion keys, unit section and ledger entries are untouched', () => {
    const before = read(['re02', 102])
    const after = readNew(before).core
    expect(unitProgress(before.progress, 102).done).toBe(1)
    expect(after.progress.completed).toEqual(expect.arrayContaining(['ex:re02', '102:reading', 'ex:a1-re-102-01']))
    expect(after.credit.entries).toEqual(before.credit.entries)
    expect(after.progress.xp).toBe(before.progress.xp)
  })

  it('does not mark the new text completed until it is finished', () => {
    expect(read(['re02', 102]).progress.completed).not.toContain('ex:a1-re-102-01')
  })

  it('pays nothing again when the unit section proves this text was read, also for texts without an older namesake', () => {
    expect(readNew(read(['re02', 102])).outcome.xpAwarded).toBe(0)
    expect(readNew(read(['re11', 111]), 111).outcome.xpAwarded).toBe(0)
  })

  it('still pays what was not paid: a question answered wrongly before', () => {
    const state = read(['re02', 102])
    const noQuestion = { ...state, credit: { entries: state.credit.entries.filter(e => !e.key.startsWith('q:')) } }
    expect(readNew(noQuestion).outcome.xpAwarded).toBe(5)
  })

  it('pays the new text to a learner who read only the older text of that id', () => {
    expect(readNew(read(['re02', 2])).outcome.xpAwarded).toBe(15)
  })

  it('pays when the old payment may have been for the older text: both units completed, or unit 1', () => {
    expect(readNew(read(['re02', 2], ['re02', 102])).outcome.xpAwarded).toBe(15)
    expect(readNew(read(['re01', 1]), 1).outcome.xpAwarded).toBe(15)
  })

  it('pays a new learner once, and nothing on a repeat', () => {
    const first = readNew(freshCore())
    expect(first.outcome.xpAwarded).toBe(15)
    expect(finish(first.core, 'a1-re-102-01', 102, 'repeat').outcome.xpAwarded).toBe(0)
  })

  it('maps every current text to the id it really had (checked against the ledger history)', () => {
    const ledger = parse(readFileSync(join(__dirname, '../../id-ledger/reading.jsonl'), 'utf8'))
    for (const text of READING) {
      const old = predecessorKey(`bonus:ex:${text.id}`, [`${text.unit}:reading`])
      if (text.unit === 1) expect(old).toBeUndefined()
      else expect(ledger.find(e => `bonus:ex:${e.id}` === old)?.meaning, text.id).toContain(`${text.unit}|${text.title}`)
    }
    expect(OLDER_TEXT_UNITS).toEqual(LEGACY_READING.map(r => r.unit))
  })
})

describe('a v1 save holding an old reading id', () => {
  const v1 = { ...defaultProgress(), xp: 40, completed: ['ex:re02', 'ex:re38', '2:reading'] }
  const raw = JSON.stringify(v1)
  const kv = memoryKV({ [KEYS.legacy]: raw })
  const { core } = loadProgress(kv, { now: NOW, ids: LEGACY_IDS })

  it('migrates with its keys as they were: nothing is renamed, added or transferred', () => {
    expect([...core.progress.completed].sort()).toEqual(['2:reading', 'ex:re02', 'ex:re38'])
    expect(core.progress.xp).toBe(40)
    expect(kv.get(KEYS.legacy)).toBe(raw)
  })

  it('does not pay again for the text it proves was read', () => {
    // this save completed 2:reading (the OLDER re02 text) but not 102:reading, so the current text is still unpaid
    expect(finish(core, 'a1-re-102-01', 102, 'after-older').outcome.xpAwarded).toBe(15)
    const read = loadProgress(memoryKV({ [KEYS.legacy]: JSON.stringify({ ...v1, completed: ['ex:re02', '102:reading'] }) }), {
      now: NOW,
      ids: LEGACY_IDS,
    })
    expect(finish(read.core, 'a1-re-102-01', 102, 'after-current').outcome.xpAwarded).toBe(5) // the v1 save paid the bonus, not the question
  })

  it('still knows the retired ids were paid for', () => {
    const seeded = core.credit.entries.flatMap(e => Object.keys(e.credits ?? {}))
    expect(seeded).toEqual(expect.arrayContaining(['bonus:ex:re02', 'bonus:ex:re38']))
  })
})
