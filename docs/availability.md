# Content availability and the required-sections manifest (S4.2)

`src/data/availability/manifest.ts` says which sections each unit **requires** for completion. The catalog says what content **exists**.
Completion is `done / required.length`, so content that merely exists can never change a percentage.

## Authoring workflow

1. **New content in a section the unit already requires** — nothing to do; it is simply more of a ready section.
2. **New content in a section the unit does not list** — `npm run availability:check` FAILS ("neither required nor optional").
   Decide, in the same pull request, and edit the manifest:
   - `optional: ['listening']` — learners can open it; it never counts toward completion. No percentage changes.
   - `required: [...]` — it now counts. **This changes the unit's and its level's percentages** for everyone who already has progress,
     so it needs an explicit review, and the P0 baseline `tests/identity/baselines/curriculum-<level>.json` (`sections`) must be updated with it.
3. **A section that will have several items** — add `expected: { listening: 3 }` *before* adding the first item. With fewer items the section is
   `partial`: reachable, but it does not count as completed and the unit cannot reach 100 % until it is `ready`. `expected` is the only way a
   section becomes partial; content alone never decides it. Thresholds apply to required and optional sections, are positive integers, and
   `speaking` / `test` (single references) cannot exceed 1.
4. Never edit `manifest.ts` to silence a failing check, and never re-run `availability:generate --force` for that: the generator rebuilds only the
   *initial* manifest from the P0 baselines.

## Statuses (derived, never stored)

`ready` · `partial` · `empty` · `optional` · `unknown`. `unknown` means the unit's level content is not loaded yet; it is never treated as `empty`,
and a section with an `expected` threshold that is `unknown` is not counted as completed.

## Shared grammar

A lesson listed in a unit's `grammarIds` is available to that unit whoever owns the lesson. Which unit a finished lesson credits stays
`unitForConcept` / `?unit=`; `topic:<id>` keys are global and unchanged.

## Current grammar lessons

`src/data/availability/current-concepts.ts` lists, as plain ids, the grammar lessons that at least one **current** unit references (any owner, any
level; 66 today). The Grammar badge (`completedCurrentTopics`) and the weak-concept recommendations read it through `isConceptCurrent` /
`currentConceptIds`, so the answer is the same whether or not A2 or B1 has been loaded and in whatever order the learner navigated. It holds ids only
and ships in the entry bundle (about 2 KB); the registry `refs-*.ts` files stay out of the application.

- It is **generated**, never authored: `npm run availability:generate-concepts` rebuilds it from the registry refs of the current units (sorted,
  unique, one id per line). Regenerating is always safe; run it after changing a current unit's grammar references.
- `npm run availability:check` fails when the file is not in canonical form, differs from the registry refs, differs from the `grammarIds` of the
  loaded current units, lists an id that is not a grammar lesson, or when an A2/B1 unit references a lesson of another level.
- Legacy-only lessons are, by construction, not in the list. Ownership, `unitForConcept` and `topic:<id>` keys are not involved.

## Commands

- `npm run availability:check` — manifest vs baselines, registry and content (part of `npm run check`).
- `npm run availability:generate` — writes the initial manifest; refuses to overwrite an existing one.
- `npm run availability:generate-concepts` — regenerates `current-concepts.ts` from the registry refs (derived data: always safe).
