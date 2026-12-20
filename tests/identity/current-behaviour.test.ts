// @vitest-environment node
/**
 * Pins the CURRENT curriculum identity and pool membership. A failure means identity or membership changed.
 * If the change is intended: run `IDENTITY_CAPTURE=1 npx vitest run tests/identity/current-behaviour`, review the JSON diff and explain it
 * in the change. Nothing is ever re-captured without that variable (and never in CI).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { identitySnapshot, legacyReadingIds, progressKeys, quizPools } from './snapshot'

const calls = vi.hoisted(() => [] as string[][])
vi.mock('../../src/utils/random', async original => {
  const real = await original<typeof import('../../src/utils/random')>()
  return {
    ...real,
    pick: <T>(arr: readonly T[], n: number, rnd?: () => number): T[] => {
      calls.push((arr as readonly { id: string }[]).map(x => x.id))
      return real.pick(arr, n, rnd)
    },
  }
})

const capture = !!process.env.IDENTITY_CAPTURE && !process.env.CI

/** one line per array element, so a baseline diff names exactly what changed */
const format = (v: unknown, depth = 0): string => {
  const pad = '  '.repeat(depth + 1)
  const end = '  '.repeat(depth)
  if (Array.isArray(v)) return v.length ? `[\n${v.map(x => pad + JSON.stringify(x)).join(',\n')}\n${end}]` : '[]'
  if (v && typeof v === 'object') {
    const entries = Object.entries(v).map(([k, x]) => `${pad}${JSON.stringify(k)}: ${format(x, depth + 1)}`)
    return `{\n${entries.join(',\n')}\n${end}}`
  }
  return JSON.stringify(v)
}

const check = (name: string, now: unknown) => {
  const path = join(__dirname, 'baselines', `${name}.json`)
  if (capture) writeFileSync(path, format(now) + '\n')
  expect(JSON.parse(JSON.stringify(now))).toEqual(JSON.parse(readFileSync(path, 'utf8')))
}

describe('current curriculum identity', () => {
  const snapshot = identitySnapshot()
  for (const [level, value] of Object.entries(snapshot))
    it(`${level}: units, membership, lessons, shared lessons, pools and reading ids`, () => check(`curriculum-${level}`, value))

  it('legacy reading ids', () => check('legacy-reading', legacyReadingIds()))
  it('progress storage keys and key templates', () => check('progress-keys', progressKeys()))
  it('quiz pool membership', () => check('quiz-pools', quizPools(calls)))
})
