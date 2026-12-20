// Usage (see id-ledger/README.md):
//   ids:check                              ledger against content
//   ids:record                             append entries for new ids (never changes an existing one)
//   ids:amend <kind> <id>                  the same item was renamed or corrected: append its current description
//   ids:retire <kind> <id> <reason>        the item was removed: reserve its id
//   ids:append-only <git-ref>              nothing recorded at <git-ref> was edited or deleted
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { collect, KINDS, type Kind } from './collect'
import { check, parse, record, rewritten, serialise, type Entry, type Problem } from './ledger'

const root = join(__dirname, '../..')
const file = (kind: Kind) => join(root, 'id-ledger', `${kind}.jsonl`)
const read = (kind: Kind): Entry[] => (existsSync(file(kind)) ? parse(readFileSync(file(kind), 'utf8')) : [])

const report = (problems: (Problem & { kind: Kind })[]) => {
  for (const p of problems.slice(0, 50)) console.error(`[ids] ${p.kind} ${p.id}: ${p.rule}: ${p.message}`)
  console.log(`[ids] ${problems.length} problem(s)`)
  if (problems.length) process.exitCode = 1
}

const [command = 'check', ...args] = process.argv.slice(2).filter(a => a !== '--')

if (command === 'check') {
  const content = collect()
  report(KINDS.flatMap(kind => check(read(kind), content[kind]).map(p => ({ ...p, kind }))))
} else if (command === 'record') {
  const content = collect()
  for (const kind of KINDS) {
    const before = read(kind)
    const after = record(before, content[kind])
    if (after.length === before.length) continue
    writeFileSync(file(kind), serialise(after))
    console.log(`[ids] ${kind}: ${after.length - before.length} id(s) added`)
  }
} else if (command === 'amend' || command === 'retire') {
  const [kind, id, ...reason] = args as [Kind, string, ...string[]]
  const entries = KINDS.includes(kind) ? read(kind) : []
  const entry = entries.find(e => e.id === id)
  if (!entry || entry.retired !== undefined) throw new Error(`no active entry "${id}" in "${kind}"`)
  const now = collect()[kind].find(i => i.id === id)
  if (command === 'amend') {
    if (!now) throw new Error(`no content carries "${id}": retire it instead`)
    if (entry.meaning.at(-1) === now.meaning) throw new Error(`"${id}" already matches its content: nothing to amend`)
    entry.meaning.push(now.meaning)
  } else {
    if (now) throw new Error(`"${id}" is still used by content`)
    if (reason.length === 0) throw new Error('give the reason for retiring the id')
    entry.retired = reason.join(' ')
  }
  writeFileSync(file(kind), serialise(entries))
} else if (command === 'append-only') {
  // there is no "nothing to compare with" success: a missing base fails, so that the check can never be skipped unnoticed
  const ref = args[0] ?? ''
  if (/^0*$/.test(ref)) throw new Error(`no base commit ("${ref}"): the ledger cannot be compared`)
  const git = (...a: string[]) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  try {
    git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`)
  } catch {
    throw new Error(`base commit ${ref} is not in this clone (shallow clone or rewritten history): the ledger cannot be compared`)
  }
  // the files of the BASE commit, not KINDS: dropping a kind from the code must not drop its history from the check
  const paths = git('ls-tree', '--name-only', ref, 'id-ledger/')
    .split('\n')
    .filter(p => p.endsWith('.jsonl'))
  console.log(`[ids] comparing ${paths.length} ledger file(s) with ${ref}`)
  report(
    paths.flatMap(path => {
      const kind = path.slice('id-ledger/'.length, -'.jsonl'.length) as Kind
      return rewritten(parse(git('show', `${ref}:${path}`)), read(kind)).map(p => ({ ...p, kind }))
    }),
  )
} else throw new Error(`unknown command "${command}"`)
