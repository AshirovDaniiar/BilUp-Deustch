/**
 * Credit that was already paid for the SAME text under its old id. Read-only: it only decides how much a new award may still add; no stored
 * record is changed, and nothing is granted or revoked.
 *
 * The 38 A1 reading texts were renamed `reNN` → `a1-re-<unit>-01`. An old credit `…reNN` alone does not say which text was read, because
 * `re01`–`re10` named an older text first. The unit sections tell them apart:
 *   - `<unit>:reading` of the text's unit is completed → the learner finished THIS text;
 *   - but if the older text's unit is completed too (or is the same unit: unit 1), the single old payment may have been for the older text,
 *     so the new one is paid normally. In doubt the learner gets the XP (at most 15, once).
 *
 * KNOWN LIMITATION, accepted: in those two cases a learner who really had read the current text is paid for it a second time. The stored
 * records cannot tell the two texts apart, and history is not rewritten, granted or revoked to guess.
 */

/** unit of the older text that first had `re01`…`re10` (asserted against LEGACY_READING in tests) */
export const OLDER_TEXT_UNITS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 6]

const RENAMED = /^(bonus:ex:|q:rq-)a1-re-(\d+)-01(-\d+)?$/

/** The old credit key that already paid for `key`, or undefined. `completed` is the progress BEFORE the attempt being credited. */
export function predecessorKey(key: string, completed: readonly string[]): string | undefined {
  const m = RENAMED.exec(key)
  if (!m) return undefined
  const [, prefix, unitText, question = ''] = m
  const unit = Number(unitText)
  // position of the text in the old series: unit 1 was re01, unit 100+n was re<n>
  const n = unit === 1 ? 1 : unit - 100
  if (n < 1 || n > 38 || (unit !== 1 && n === 1)) return undefined
  const older = OLDER_TEXT_UNITS[n - 1]
  if (!completed.includes(`${unit}:reading`) || (older !== undefined && completed.includes(`${older}:reading`))) return undefined
  return `${prefix}re${String(n).padStart(2, '0')}${question}`
}
