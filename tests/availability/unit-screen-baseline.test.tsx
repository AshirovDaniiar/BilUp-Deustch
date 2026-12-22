// @vitest-environment jsdom
/**
 * S4.2 step 5 baseline: the unit page of EVERY registered unit (148), exactly as it rendered BEFORE the page was moved onto the availability
 * module (recorded with RECORD_UNIT_SCREEN=1 from the old code). The step-5 tests compare against it: legacy pages must be identical, and a
 * current page may differ only by the genuinely empty sections that are no longer rendered. Do not re-record it to make a test pass.
 */
import { cleanup } from '@testing-library/react'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pageOf, type PageSnapshot } from './unit-screen-harness'
import { FIXTURE_COMPLETIONS, FIXTURE_UNIT_IDS } from './progress-fixture' // registers A2 and B1

vi.setConfig({ testTimeout: 120_000 })
const FILE = join(__dirname, 'baselines/unit-screen.json')

beforeEach(() => {
  window.scrollTo = () => undefined
  Element.prototype.scrollIntoView = () => undefined
  Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel: () => undefined, onfinish: null })) as never
})
afterEach(() => {
  cleanup()
  window.location.hash = ''
})

const STATE = FIXTURE_COMPLETIONS['even-sections']

describe('unit pages: the pre-availability baseline (148 units)', () => {
  it(process.env.RECORD_UNIT_SCREEN ? 'RECORDS the baseline' : 'is only read by the step-5 tests (see unit-screen.test.tsx)', async () => {
    if (!process.env.RECORD_UNIT_SCREEN) {
      expect(JSON.parse(readFileSync(FILE, 'utf8'))).toBeTruthy()
      return
    }
    const out: Record<string, PageSnapshot> = {}
    for (const id of FIXTURE_UNIT_IDS) out[String(id)] = await pageOf(id, STATE)
    mkdirSync(join(__dirname, 'baselines'), { recursive: true })
    writeFileSync(FILE, JSON.stringify(out, null, 1) + '\n')
  })
})
