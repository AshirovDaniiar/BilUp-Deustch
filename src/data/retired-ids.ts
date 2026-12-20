/**
 * Content ids that no current item may use again, but that stored progress can still contain.
 *
 * `re01`–`re38`: the ids of the A1 reading texts before they were renamed to `a1-re-<unit>-01`. `re01`–`re10` had already been used once
 * before, by the older texts kept as `LEGACY_READING`. Stored records under these ids are never moved or rewritten; the old-save migrator
 * still needs the list to know which XP a `ex:re…` completion had paid. The id ledger (`id-ledger/`) keeps them reserved.
 */
export const RETIRED_A1_READING_IDS: readonly string[] = Array.from({ length: 38 }, (_, i) => `re${String(i + 1).padStart(2, '0')}`)
