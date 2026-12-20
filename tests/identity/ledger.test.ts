// @vitest-environment node
/** The id ledger matches the content, and its rules catch reuse, removal and rewriting. */
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { collect, KINDS } from '../../scripts/identity/collect'
import { check, parse, record, rewritten, serialise, type Entry } from '../../scripts/identity/ledger'
import { CONTENT_LEVELS, isLevelContentLoaded } from '../../src/data/catalog'
import { RETIRED_A1_READING_IDS } from '../../src/data/retired-ids'

const content = collect()
const ledger = (kind: string) => parse(readFileSync(join(__dirname, '../../id-ledger', `${kind}.jsonl`), 'utf8'))
const rules = (entries: Entry[], items: { id: string; meaning: string }[]) => check(entries, items).map(p => `${p.rule} ${p.id}`)

describe('the committed ledger', () => {
  it('covers every level (a new lazy level must be registered in scripts/identity/collect.ts)', () => {
    expect(CONTENT_LEVELS.filter(l => !isLevelContentLoaded(l))).toEqual([])
  })

  for (const kind of KINDS)
    it(`${kind}: every id is registered with its current meaning; nothing was removed or reused`, () => {
      expect(check(ledger(kind), content[kind])).toEqual([])
    })

  it('has exactly one checked file per kind: no file drops out of the checks', () => {
    const files = readdirSync(join(__dirname, '../../id-ledger')).filter(f => f.endsWith('.jsonl'))
    expect(files.sort()).toEqual(KINDS.map(k => `${k}.jsonl`).sort())
  })

  it('keeps every old reading id', () => {
    const known = new Set(ledger('reading').map(e => e.id))
    expect(RETIRED_A1_READING_IDS.filter(id => !known.has(id))).toEqual([])
  })
})

describe('ledger rules', () => {
  const unit = { id: '201', meaning: 'A2|1|Mein letztes Jahr' }
  const base = record([], [unit])

  it('reports a new id until it is recorded, and records it at the end without touching the rest', () => {
    const next = { id: '202', meaning: 'A2|2|Erlebnisse' }
    expect(rules(base, [unit, next])).toEqual(['unregistered 202'])
    const after = record(base, [unit, next])
    expect(after.slice(0, 1)).toEqual(base)
    expect(rules(after, [unit, next])).toEqual([])
    expect(rewritten(base, after)).toEqual([])
  })

  it('reports an id that now means something else, and `record` does not accept it', () => {
    const other = { id: '201', meaning: 'A2|1|Etwas anderes' }
    expect(rules(base, [other])).toEqual(['changed 201'])
    expect(rules(record(base, [other]), [other])).toEqual(['changed 201'])
  })

  it('a rename keeps the id and appends the new title', () => {
    const renamed = { id: '201', meaning: 'A2|1|Das letzte Jahr' }
    const amended = [{ id: '201', meaning: [unit.meaning, renamed.meaning] }]
    expect(rules(amended, [renamed])).toEqual([])
    expect(rewritten(base, amended)).toEqual([])
  })

  it('reports removal, and reuse of a retired id', () => {
    expect(rules(base, [])).toEqual(['removed 201'])
    const retired = [{ ...base[0], retired: 'withdrawn' }]
    expect(rules(retired, [])).toEqual([])
    expect(rules(retired, [unit])).toEqual(['reused 201'])
  })

  it('reports one id on two items', () => {
    expect(rules(base, [unit, unit])).toEqual(['duplicate 201'])
  })

  it('refuses a ledger in which history was deleted, edited or un-retired', () => {
    const previous = [
      { id: 'a', meaning: ['one'], retired: 'gone' },
      { id: 'b', meaning: ['two'] },
    ]
    expect(rewritten(previous, [previous[0]]).map(p => p.id)).toEqual(['b'])
    expect(rewritten(previous, [previous[0], { id: 'b', meaning: ['other'] }]).map(p => p.id)).toEqual(['b'])
    expect(rewritten(previous, [{ id: 'a', meaning: ['one'] }, previous[1]]).map(p => p.id)).toEqual(['a'])
  })

  it('round-trips through the file format', () => {
    expect(parse(serialise(base).replace(/\n/g, '\r\n'))).toEqual(base)
  })
})

describe('the append-only command', () => {
  const root = join(__dirname, '../..')
  const run = (ref: string) =>
    spawnSync(process.execPath, [join(root, 'node_modules/vite-node/vite-node.mjs'), 'scripts/identity/cli.ts', 'append-only', ref], {
      cwd: root,
      encoding: 'utf8',
    })

  for (const [name, ref] of [
    ['an empty base', ''],
    ['the all-zero base', '0'.repeat(40)],
    ['a base that is not in the clone', '1'.repeat(40)],
  ])
    it(`fails, never skips, on ${name}`, () => {
      const result = run(ref)
      expect(result.status).not.toBe(0)
      expect(result.stderr).toContain('the ledger cannot be compared')
    }, 60_000)
})
