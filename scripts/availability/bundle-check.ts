// Pure checks of a production build output against the lazy-loading architecture (S4.2 step 7.3). No file access except `readOutput`, so tests can
// feed synthetic output. Used by scripts/availability/check-bundle.ts (npm run availability:bundle).
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { brotliCompressSync, gzipSync } from 'node:zlib'

export type LazyLevel = 'A2' | 'B1'
export const LAZY_LEVELS: readonly LazyLevel[] = ['A2', 'B1']

export interface Chunk {
  /** file name inside assets/ */
  name: string
  text: string
}
export interface BuildOutput {
  /** index.html as shipped */
  html: string
  /** the application entry chunk (the module script index.html loads) */
  entry: Chunk | undefined
  /** every assets/<level>-content-*.js chunk found, by level */
  chunks: Record<LazyLevel, Chunk[]>
  /** pwa-build.json, when present */
  pwa?: { precache: string[]; lazy: string[] }
}
/** Full-content markers per level: strings that exist only in that level's learning content (never in identity or availability metadata). */
export type Markers = Record<LazyLevel, string[]>
export interface Limits {
  /** coarse backstop on the entry chunk, in bytes (see docs/availability.md); undefined = not enforced */
  entryRawMax?: number
  entryGzipMax?: number
}

const chunkPattern = (level: LazyLevel) => new RegExp(`^${level.toLowerCase()}-content-[A-Za-z0-9_-]+\\.js$`)

/** Read a build directory (npm run build:ci → .tmp-build, or dist). The entry is the module script index.html names, never a guessed file name. */
export function readOutput(dir: string): BuildOutput {
  const html = readFileSync(join(dir, 'index.html'), 'utf8')
  const assets = existsSync(join(dir, 'assets')) ? readdirSync(join(dir, 'assets')) : []
  const read = (name: string): Chunk => ({ name, text: readFileSync(join(dir, 'assets', name), 'utf8') })
  const src = /<script[^>]*type="module"[^>]*src="\/assets\/([^"]+\.js)"/.exec(html)?.[1]
  const pwaFile = join(dir, 'pwa-build.json')
  const pwa = existsSync(pwaFile) ? (JSON.parse(readFileSync(pwaFile, 'utf8')) as { precache: string[]; lazy: string[] }) : undefined
  return {
    html,
    entry: src && assets.includes(src) ? read(src) : undefined,
    chunks: { A2: assets.filter(f => chunkPattern('A2').test(f)).map(read), B1: assets.filter(f => chunkPattern('B1').test(f)).map(read) },
    pwa,
  }
}

const hits = (text: string, markers: readonly string[]) => markers.filter(m => text.includes(m))
const show = (m: string) => JSON.stringify(m.length > 70 ? `${m.slice(0, 67)}…` : m)

/** Human-readable problems; none = the output keeps A2 and B1 learning content out of the entry bundle and in two separate lazy chunks. */
export function bundleProblems(out: BuildOutput, markers: Markers, limits: Limits = {}): string[] {
  const problems: string[] = []
  const { entry } = out
  if (!entry) return ['no entry chunk: index.html names no module script that exists in assets/']

  // 1. each lazy level has exactly one chunk of its own, distinct from the entry and from the other level
  for (const level of LAZY_LEVELS) {
    const found = out.chunks[level]
    if (found.length === 0)
      problems.push(
        `${level}: no lazy chunk (assets/${level.toLowerCase()}-content-*.js) — its content is missing or was merged into another chunk`,
      )
    if (found.length > 1)
      problems.push(`${level}: ${found.length} lazy chunks (${found.map(c => c.name).join(', ')}); expected exactly one`)
  }
  const a2 = out.chunks.A2[0]
  const b1 = out.chunks.B1[0]
  if (a2 && b1 && a2.name === b1.name) problems.push('A2 and B1 resolve to the same chunk')

  // 2. no full-content marker in the entry chunk (one finding per level, with the count and examples)
  for (const level of LAZY_LEVELS) {
    const found = hits(entry.text, markers[level])
    if (found.length)
      problems.push(
        `entry chunk ${entry.name} contains ${found.length} of ${markers[level].length} ${level} learning-content markers, e.g. ${found.slice(0, 3).map(show).join(', ')} (it must live only in the ${level} lazy chunk)`,
      )
  }

  // 3. each level's markers are in its own chunk (proves they are real content) and not in the other level's chunk (the levels stay separate)
  for (const level of LAZY_LEVELS) {
    const own = out.chunks[level][0]
    const otherLevel = level === 'A2' ? 'B1' : 'A2'
    const other = out.chunks[otherLevel][0]
    if (own) {
      const missing = markers[level].filter(m => !own.text.includes(m))
      if (missing.length)
        problems.push(
          `${level} chunk ${own.name} lacks ${missing.length} expected content marker(s), e.g. ${show(missing[0])} (stale markers, or the content moved)`,
        )
    }
    if (other) {
      const found = hits(other.text, markers[level])
      if (found.length)
        problems.push(
          `${otherLevel} chunk ${other.name} contains ${found.length} ${level} learning-content marker(s), e.g. ${show(found[0])} (levels must stay separate)`,
        )
    }
  }

  // 4. the entry only REFERENCES the chunks (the dynamic import), and nothing else loads them eagerly
  for (const level of LAZY_LEVELS) {
    const c = out.chunks[level][0]
    if (!c) continue
    if (!entry.text.includes(c.name))
      problems.push(`entry chunk ${entry.name} does not reference ${c.name}: the ${level} content would never load`)
    if (out.html.includes(c.name) || out.html.includes(`${level.toLowerCase()}-content`))
      problems.push(`index.html references the ${level} chunk ${c.name} (it must not be preloaded)`)
    if (out.pwa) {
      if (out.pwa.precache.some(p => p.includes(c.name)))
        problems.push(`pwa-build.json precaches ${c.name} (lazy chunks must be cached only after first use)`)
      if (!out.pwa.lazy.some(p => p.includes(c.name))) problems.push(`pwa-build.json does not list ${c.name} as lazy`)
    }
  }

  // 5. coarse backstop: a whole level merged into the entry is far above these ceilings
  const raw = Buffer.byteLength(entry.text)
  if (limits.entryRawMax !== undefined && raw > limits.entryRawMax)
    problems.push(`entry chunk is ${raw} bytes raw, above the ceiling ${limits.entryRawMax}`)
  if (limits.entryGzipMax !== undefined) {
    const gz = gzipSync(entry.text).length
    if (gz > limits.entryGzipMax) problems.push(`entry chunk is ${gz} bytes gzip, above the ceiling ${limits.entryGzipMax}`)
  }
  return problems
}

export interface SizeRow {
  name: string
  raw: number
  gzip: number
  brotli: number
}
export const sizeOf = (c: Chunk): SizeRow => ({
  name: c.name,
  raw: Buffer.byteLength(c.text),
  gzip: gzipSync(c.text).length,
  brotli: brotliCompressSync(c.text).length,
})
