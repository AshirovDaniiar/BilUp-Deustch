/**
 * The append-only identity ledger (`id-ledger/<kind>.jsonl`, one JSON object per line). Pure rules, no file access.
 *
 *   {"id":"a1-re-1-01","meaning":["1|Hallo & Ich"]}
 *
 * `meaning` is the history of what the id has stood for: the LAST entry must describe the content that carries the id today. Entries are
 * only ever appended (a rename or a typo fix appends one); a removed id gets `retired` and stays forever.
 */
export interface Entry {
  id: string
  meaning: string[]
  /** why the id is no longer used by any content */
  retired?: string
}

export interface Item {
  id: string
  meaning: string
}

export interface Problem {
  rule: 'duplicate' | 'unregistered' | 'changed' | 'removed' | 'reused' | 'rewritten'
  id: string
  message: string
}

const show = (s: string) => JSON.stringify(s)

export function check(entries: readonly Entry[], items: readonly Item[]): Problem[] {
  const problems: Problem[] = []
  const add = (rule: Problem['rule'], id: string, message: string) => problems.push({ rule, id, message })
  const ledger = new Map<string, Entry>()
  for (const e of entries) {
    if (ledger.has(e.id)) add('duplicate', e.id, 'listed twice in the ledger')
    ledger.set(e.id, e)
  }
  const content = new Map<string, string>()
  for (const item of items) {
    if (content.has(item.id)) add('duplicate', item.id, 'used by two content items')
    content.set(item.id, item.meaning)
  }
  for (const [id, meaning] of content) {
    const e = ledger.get(id)
    if (!e) add('unregistered', id, `new id ${show(meaning)}: run \`npm run ids:record\``)
    else if (e.retired !== undefined) add('reused', id, `retired (${e.retired}) but used again for ${show(meaning)}: choose a new id`)
    else if (e.meaning.at(-1) !== meaning)
      add('changed', id, `was ${show(e.meaning.at(-1) ?? '')}, now ${show(meaning)}: amend if it is the same item, otherwise use a new id`)
  }
  for (const e of ledger.values())
    if (e.retired === undefined && !content.has(e.id)) add('removed', e.id, 'no content carries it: restore it or retire the id')
  return problems
}

/** New ids appended at the end; existing entries are returned untouched. */
export function record(entries: readonly Entry[], items: readonly Item[]): Entry[] {
  const known = new Set(entries.map(e => e.id))
  return [...entries, ...items.filter(i => !known.has(i.id)).map(i => ({ id: i.id, meaning: [i.meaning] }))]
}

/** What `next` did to `previous` other than appending. */
export function rewritten(previous: readonly Entry[], next: readonly Entry[]): Problem[] {
  const now = new Map(next.map(e => [e.id, e]))
  return previous.flatMap((old): Problem[] => {
    const e = now.get(old.id)
    const message = !e
      ? 'entry deleted'
      : old.meaning.some((m, i) => e.meaning[i] !== m)
        ? 'recorded meaning edited or deleted'
        : old.retired !== undefined && e.retired === undefined
          ? 'retired id brought back'
          : ''
    return message ? [{ rule: 'rewritten', id: old.id, message }] : []
  })
}

export const parse = (text: string): Entry[] =>
  text
    .split(/\r?\n/)
    .filter(Boolean)
    .map(line => JSON.parse(line) as Entry)

export const serialise = (entries: readonly Entry[]): string => entries.map(e => JSON.stringify(e) + '\n').join('')
