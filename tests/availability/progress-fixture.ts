/**
 * Baseline protection for the availability work (S4.2 step 0).
 *
 * Builds a handful of FIXED progress states and records what `unitProgress` and `levelProgress` answer for them, for every registered unit.
 * The committed JSON (`baselines/progress-fixture.json`) was captured from the code as it was BEFORE any availability change; the test
 * `progress-fixture.test.ts` proves the live code still answers exactly the same. The states are built only from `SECTIONS` and the registry
 * (never from `requiredSections`), so the fixture does not move when availability logic changes.
 */
import { A2_CONTENT } from '../../src/data/a2/a2-content'
import { B1_CONTENT } from '../../src/data/b1/b1-content'
import { registerLevelContent } from '../../src/data/catalog'
import { UNIT_IDENTITIES } from '../../src/data/registry/selectors'
import { SECTIONS } from '../../src/data/units'
import { levelProgress, unitProgress } from '../../src/features/progress/stats'
import { defaultProgress } from '../../src/storage/defaults'
import type { LanguageLevel, UserProgress } from '../../src/data/types'

registerLevelContent('A2', A2_CONTENT)
registerLevelContent('B1', B1_CONTENT)

export const FIXTURE_LEVELS: readonly LanguageLevel[] = ['A1', 'A2', 'B1']
/** Every registered unit id (current and legacy), ascending. */
export const FIXTURE_UNIT_IDS: readonly number[] = UNIT_IDENTITIES.map(u => u.id).sort((a, b) => a - b)

type Pick = (index: number) => boolean
const keys = (pick: Pick): string[] => FIXTURE_UNIT_IDS.flatMap(id => SECTIONS.filter((_, i) => pick(i)).map(s => `${id}:${s}`))

/** name → completion keys. Patterns depend only on the section's position in SECTIONS. */
export const FIXTURE_COMPLETIONS: Readonly<Record<string, readonly string[]>> = {
  empty: [],
  all: keys(() => true),
  'even-sections': keys(i => i % 2 === 0),
  'odd-sections': keys(i => i % 2 === 1),
  'all-but-test': keys(i => SECTIONS[i] !== 'test'),
  'first-three': keys(i => i < 3),
  'vocabulary-only': keys(i => SECTIONS[i] === 'vocabulary'),
}

const stateOf = (completed: readonly string[]): UserProgress => ({ ...defaultProgress(), completed: [...completed] })

export interface FixtureSnapshot {
  units: Record<string, [done: number, total: number, pct: number]>
  levels: Record<string, number>
}

export function progressSnapshot(): Record<string, FixtureSnapshot> {
  return Object.fromEntries(
    Object.entries(FIXTURE_COMPLETIONS).map(([name, completed]) => {
      const s = stateOf(completed)
      const units = Object.fromEntries(
        FIXTURE_UNIT_IDS.map(id => {
          const p = unitProgress(s, id)
          return [String(id), [p.done, p.total, p.pct] as [number, number, number]]
        }),
      )
      const levels = Object.fromEntries(FIXTURE_LEVELS.map(l => [l, levelProgress(s, l)]))
      return [name, { units, levels }]
    }),
  )
}

/** Deterministic text form: one line per unit, so a change is a readable diff. */
export function serialiseSnapshot(snapshot: Record<string, FixtureSnapshot>): string {
  const lines: string[] = ['{']
  const names = Object.keys(snapshot)
  names.forEach((name, n) => {
    const { units, levels } = snapshot[name]
    lines.push(`  ${JSON.stringify(name)}: {`)
    lines.push(`    "levels": ${JSON.stringify(levels)},`)
    lines.push('    "units": {')
    const ids = Object.keys(units)
    ids.forEach((id, i) => lines.push(`      ${JSON.stringify(id)}: ${JSON.stringify(units[id])}${i < ids.length - 1 ? ',' : ''}`))
    lines.push('    }')
    lines.push(`  }${n < names.length - 1 ? ',' : ''}`)
  })
  lines.push('}', '')
  return lines.join('\n')
}
