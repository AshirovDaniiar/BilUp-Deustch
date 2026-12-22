// Usage: npm run availability:bundle [-- <build directory>]   (default: .tmp-build, the output of `npm run build:ci`; falls back to dist)
// Checks an ALREADY BUILT production output; it never builds. A2 and B1 learning content must stay in their own lazy chunks, out of the entry bundle.
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { bundleProblems, readOutput, sizeOf, type Limits } from './bundle-check'
import { contentMarkers } from './bundle-markers'
import { ROOT } from './baselines'

/**
 * Coarse backstop only (content markers are the real protection). Entry today: ~885 kB raw / ~263 kB gzip. These ceilings leave ~13 % growth room and sit far
 * below what a whole level would add (A2 ≈ +1.2 MB raw, B1 ≈ +2.0 MB). Raising them is a reviewed edit, not a way to silence a leak.
 */
export const LIMITS: Limits = { entryRawMax: 1_000_000, entryGzipMax: 300_000 }

const arg = process.argv.slice(2).filter(a => a !== '--')[0]
const dir = arg ?? ['.tmp-build', 'dist'].map(d => join(ROOT, d)).find(d => existsSync(join(d, 'index.html')))

async function main() {
  if (!dir || !existsSync(join(dir, 'index.html'))) {
    console.error(
      '[bundle] no production build found. Run `npm run build:ci` first (this check never builds), or pass the build directory.',
    )
    process.exitCode = 1
    return
  }
  const out = readOutput(dir)
  const newestSource = Math.max(
    ...['src', 'index.html'].map(p => {
      const f = join(ROOT, p)
      const walk = (d: string): number =>
        readdirSync(d).reduce(
          (m, n) => Math.max(m, statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : statSync(join(d, n)).mtimeMs),
          0,
        )
      return statSync(f).isDirectory() ? walk(f) : statSync(f).mtimeMs
    }),
  )
  if (statSync(join(dir, 'index.html')).mtimeMs < newestSource)
    console.warn(`[bundle] warning: ${dir} is older than the sources; rebuild to check the current code`)
  const markers = await contentMarkers({ A2: out.chunks.A2[0]?.text, B1: out.chunks.B1[0]?.text })
  const problems = bundleProblems(out, markers, LIMITS)
  for (const c of [out.entry, out.chunks.A2[0], out.chunks.B1[0]]) {
    if (!c) continue
    const s = sizeOf(c)
    console.log(
      `[bundle] ${s.name.padEnd(28)} raw ${String(s.raw).padStart(9)}  gzip ${String(s.gzip).padStart(8)}  brotli ${String(s.brotli).padStart(8)}`,
    )
  }
  console.log(`[bundle] markers checked: A2 ${markers.A2.length}, B1 ${markers.B1.length}`)
  for (const p of problems.slice(0, 50)) console.error(`[bundle] ${p}`)
  console.log(`[bundle] ${problems.length} problem(s)`)
  if (problems.length) process.exitCode = 1
}
void main()
