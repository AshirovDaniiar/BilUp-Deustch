import type { CefrLevel, UnitContentRefs, UnitIdentity } from './types'

/** The approved key for a unit that has no older key: `<level>-u<id padded to 3 digits>`. Derived from the permanent id, never from a title. */
export const derivedUnitKey = (level: CefrLevel, id: number): string => `${level.toLowerCase()}-u${String(id).padStart(3, '0')}`

/** Any permanent key: lower-case kebab segments, starting with the level (`a2-ueber-mich`, `a1-u102`). */
export const UNIT_KEY_FORM = /^[a-c][1-2]-[a-z0-9]+(?:-[a-z0-9]+)*$/
/** Keys of the generated form; they must equal `derivedUnitKey`. Older keys are letters-only slugs, so the two forms never overlap. */
const GENERATED_FORM = /^[a-c][1-2]-u\d{3}$/

export interface RegistryProblem {
  rule: string
  unit: number
  message: string
}

/** Pure consistency rules of a unit record list. Returns every problem; an empty list means the records are consistent. */
export function validateUnitRecords(records: readonly (UnitIdentity & { refs?: UnitContentRefs })[]): RegistryProblem[] {
  const out: RegistryProblem[] = []
  const add = (rule: string, unit: number, message: string) => out.push({ rule, unit, message })
  const ids = new Map<number, number>()
  const keys = new Map<string, number>()
  const numbers = new Map<string, number>()
  const positions = new Map<CefrLevel, number[]>()
  for (const r of records) {
    if (!Number.isInteger(r.id) || r.id <= 0) add('id', r.id, 'id must be a positive integer')
    if (ids.has(r.id)) add('id-duplicate', r.id, 'id is used by two records')
    ids.set(r.id, r.id)
    const other = keys.get(r.key)
    if (other !== undefined) add('key-duplicate', r.id, `key "${r.key}" is also used by unit ${other}`)
    keys.set(r.key, r.id)
    if (!UNIT_KEY_FORM.test(r.key)) add('key-form', r.id, `key "${r.key}" is not a lower-case kebab key`)
    if (!r.key.startsWith(`${r.level.toLowerCase()}-`))
      add('key-level', r.id, `key "${r.key}" does not start with "${r.level.toLowerCase()}-"`)
    if (GENERATED_FORM.test(r.key) && r.key !== derivedUnitKey(r.level, r.id))
      add('key-derived', r.id, `generated key "${r.key}" must be "${derivedUnitKey(r.level, r.id)}"`)
    if (!r.titleDe.trim()) add('title', r.id, 'German title is empty')
    // learner-visible numbers are unique only within one track of a level (legacy numbers repeat the current ones by design)
    const slot = `${r.level}/${r.track}/${r.number}`
    if (numbers.has(slot)) add('number-duplicate', r.id, `number ${r.number} is used twice in ${r.level} ${r.track}`)
    numbers.set(slot, r.id)
    if (r.track === 'current') {
      if (r.position === undefined) add('position-missing', r.id, 'a current unit needs a position')
      else positions.set(r.level, [...(positions.get(r.level) ?? []), r.position])
    } else if (r.position !== undefined) add('position-legacy', r.id, 'a legacy unit has no position')
    if (r.status === 'planned' && r.refs && (r.refs.grammar.length > 0 || r.refs.speakingScenarioId || r.refs.topicTestId))
      add('planned-refs', r.id, 'a planned unit holds no content references')
  }
  for (const [level, list] of positions) {
    const sorted = [...list].sort((a, b) => a - b)
    if (sorted.some((p, i) => p !== i + 1)) add('position-order', 0, `${level} positions are not 1..${list.length} without gaps or repeats`)
  }
  return out
}
