// Full-content markers of the A2 and B1 levels, derived from the real content (not typed in): the checker never goes stale when content changes.
import * as catalog from '../../src/data/catalog'
import { COURSE } from '../../src/data/course'
import { A2_UNIT_REFS } from '../../src/data/registry/refs-a2'
import { B1_UNIT_REFS } from '../../src/data/registry/refs-b1'
import { UNIT_IDENTITIES } from '../../src/data/registry/selectors'
import type { UnitContentRefs } from '../../src/data/registry/types'
import type { LazyLevel, Markers } from './bundle-check'

/** Every string in a content object that is natural-language text: ≥40 chars with a space, and nothing a minifier would escape. Ids never qualify. */
export function proseStrings(root: unknown): string[] {
  const out = new Set<string>()
  const seen = new Set<object>()
  const visit = (v: unknown, depth: number) => {
    if (typeof v === 'string') {
      if (v.length >= 40 && v.length <= 160 && / /.test(v) && !/["'`\\\n\r\t$]|[^\x20-\x7e\u00a0-\u024f\u0400-\u04ff]/.test(v)) out.add(v)
    } else if (v && typeof v === 'object' && depth < 12 && !seen.has(v)) {
      seen.add(v)
      for (const x of v instanceof Map ? v.values() : Object.values(v)) visit(x, depth + 1)
    }
  }
  visit(root, 0)
  return [...out].sort()
}

/** The candidates that really occur in the chunk; when there are more than `count`, an even, deterministic spread of them (stable between runs). */
export function pickPresent(candidates: readonly string[], chunkText: string, count: number): string[] {
  const present = candidates.filter(c => chunkText.includes(c))
  if (present.length <= count) return present
  return Array.from({ length: count }, (_, i) => present[Math.floor((i * present.length) / count)])
}

/** Speaking-scenario ids and topic-test ids named by a level's registry refs (every unit, current and legacy): content ids that only the level's chunk holds. */
export function refIds(refs: Readonly<Record<number, UnitContentRefs>>): string[] {
  const ids = Object.values(refs).flatMap(r => [r.speakingScenarioId, r.topicTestId].filter((x): x is string => !!x))
  return [...new Set(ids)].sort()
}

/** Every prose string of the level's content that survives into its chunk is a marker (a few thousand today; each check is one substring search). */
const MAX_PROSE = 20_000

const REFS: Record<LazyLevel, Readonly<Record<number, UnitContentRefs>>> = { A2: A2_UNIT_REFS, B1: B1_UNIT_REFS }

/**
 * Text that is PERMITTED in the entry bundle because it is entry-resident data: everything the catalog serves eagerly (A1 content, the plan), the unit
 * identities (titles) and the course. Evaluated while no lazy level is registered, so it never contains A2 or B1 learning content.
 */
export const permittedEntryText = (): Set<string> => new Set(proseStrings([catalog, UNIT_IDENTITIES, COURSE]))

/** Markers per level for a given chunk text: the level's prose from the level's content plus its speaking/test ids as quoted tokens. */
export async function contentMarkers(chunkText: Record<LazyLevel, string | undefined>): Promise<Markers> {
  const content = {
    A2: (await import('../../src/data/a2/a2-content')).A2_CONTENT,
    B1: (await import('../../src/data/b1/b1-content')).B1_CONTENT,
  }
  const result = { A2: [] as string[], B1: [] as string[] }
  const permitted = permittedEntryText()
  const prose = { A2: new Set(proseStrings(content.A2)), B1: new Set(proseStrings(content.B1)) }
  for (const level of ['A2', 'B1'] as const) {
    const text = chunkText[level] ?? ''
    // exclusive to this level: not entry-resident data, not shared with the other level (a shared sentence proves nothing about where it came from)
    const exclusive = [...prose[level]].filter(s => !permitted.has(s) && !prose[level === 'A2' ? 'B1' : 'A2'].has(s))
    const picked = pickPresent(exclusive, text, MAX_PROSE)
    const ids = refIds(REFS[level])
      .map(id => `"${id}"`)
      .filter(q => text.includes(q))
    result[level] = [...picked, ...ids]
  }
  return result
}
