# Phase 1 stabilization — behaviour notes and follow-up tasks

Base commit: `363390e`. Addresses AUD-001, AUD-002, AUD-003, AUD-004, AUD-009 and AUD-011 of `BILUP_TIL_COMPREHENSIVE_AUDIT.md`.

## Stored progress (no migration)

- No stored record is moved, rewritten or deleted.
- A lesson finished earlier under a hidden legacy unit (for example `topic:regular-verbs` + `3:grammar`) does **not** count for the visible
  unit (`103:grammar`) automatically.
- The learner can open that lesson and finish it again; this adds the visible unit's key. The Finish button stays active while the unit's
  grammar section is open and all of the unit's other lessons are done.

## Which unit a grammar lesson is credited to

Decided only in `unitForConcept` (`src/data/catalog.ts`):

1. `?unit=`, if that unit uses the lesson (legacy unit pages);
2. the concept's own unit, if visible;
3. the visible unit of the same level that reuses the lesson;
4. otherwise the legacy unit (no visible unit uses the lesson).

## Home "Continue Learning"

Suggests only sections the current unit owns, in section order (vocabulary, grammar, Merksätze, listening, reading, speaking, test).
When all of these are done, it links to the unit overview (writing and review may still be open there).

## Lessons shared by two units

`articles` (units 1 and 110), `sein-haben` (1 and 104) and `nominativ` (1 and 121):

- Opened from a unit page or Home, the link carries `?unit=` and finishing credits that unit (under the usual rule: all of the unit's
  lessons are done).
- Opened without a unit (Grammar Lab, recommendations, typed link) or with a unit that does not use the lesson: finishing records
  `topic:<lesson>` only. No unit section is completed, no unit number is shown, and Back without history goes to the Grammar Lab.
- A learner who finished such a lesson this way can finish it again from a unit to credit that unit.
- Unit 1 sections already stored are kept.

## B1 audit tests

The clause-linking floor, Kyrgyz glossary record and vocabulary-gap register in `tests/b1/p1-remediation.test.ts` and
`p2-remediation.test.ts` were written for units 21–32 and are now limited to them. General content validation still covers all units.

## Also fixed: duplicate and doubly-correct quiz options (AUD-009, was TEST-1)

Vocabulary distractors are now chosen so that no option repeats a German word, or a translation written the same way, of another option or
of the asked word (all entries of a word count). Near-synonyms that differ by a bracketed note remain (OPEN-6). Clicked options are scored by exact text: three B1 comma exercises (`b1-ex-30-09`, `b1-ex-314-06`,
`b1-ex-336-05`) used to accept a wrong option. Four hashes in `tests/regression/baselines/a1-behaviour.json` changed; the five questions
behind them had repeated or synonymous options. The duplicate dictionary entries themselves (AUD-008) are unchanged.

## Open findings

See `PHASE1_OPEN_FINDINGS.md`. Article training has no exercises for A2 and B1 (both show an empty state); German-interface learners cannot
open these levels, so the German empty-state text is not reachable today.
