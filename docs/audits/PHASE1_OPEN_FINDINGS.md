# Open findings after Phase 1

Base commit: `363390e`. The findings in the tables are **not resolved**.

## Requested for follow-up

| ID | Finding | Where | Note |
|---|---|---|---|
| OPEN-2 | Home shows internal unit ids ("Юнит 301") | `src/screens/HomeScreen.tsx` | AUD-017. Lesson and unit pages show the display number (01–43). |
| OPEN-3 | Back on a lesson opened from a typed or pasted link can leave the app | `goBack` in `src/app/router.tsx` | Goes back whenever the tab has any history. With no history it goes to the correct unit. |
| OPEN-4 | All 117 current reading texts have one question, "Wie lautet der Titel dieses Textes?" | `src/data/reading.ts`, `src/data/a2/a2-lesetexte.ts`, `src/data/b1/b1-lesetexte.ts` | Reading must not be treated as implemented. The older A1 texts with real questions remain as `LEGACY_READING`, not shown. |
| OPEN-5 | Kyrgyz strings need native-speaker review | `articlesEmpty`, `backToPractice`, `articlesStale`, `practiceAllArticles` (`src/i18n/ky.ts`), `JOURNEY_TEXT.unitOverview` (`journey.ts`) | The wider Kyrgyz gaps (AUD-010) also remain. |

## Found in the final review

| ID | Finding | Note |
|---|---|---|
| OPEN-6 | Vocabulary options can still be near-synonyms whose glosses differ only by a bracketed note, e.g. `wollen` «хотеть» beside `möchten` «хотеть (вежливо)» | Pairs of this shape, counted per level and gloss language: A1 ru 44, A2 ru 9 / ky 10, B1 ru 12 / ky 18. Some are legitimately different (Arzt / Ärztin). Needs a content decision per pair, or a sense key in the data (with AUD-008). |
| OPEN-9 | Russian count wording outside unit pages is still not inflected ("23 слов" in the Learn unit list, and other count labels) | AUD-020. `ruPlural` in `src/utils/text.ts` can be reused. |

## Resolved after the final review

| ID | Finding | Resolution |
|---|---|---|
| OPEN-1 | "6 Примеры" on unit pages | Unit pages pick the Russian form for word, example and question counts. |
| OPEN-7 | Shared lessons (`articles`, `sein-haben`, `nominativ`) credited Unit 1 when opened without a unit | Without a valid `?unit=` they credit no unit (see `PHASE1_STABILIZATION.md`). |
| OPEN-8 | Blank A1 article drill when every remembered mistake points to a removed word | Localized empty state with "practise all articles" and a way back. Stored mistakes are not changed. |

## Decisions still with the owner

- Should B1 units 301–336 meet the clause-linking floor of units 21–32 (`b1-re-326-01` scores 2.3 against 3.0)?
- Should `B1_VOCAB_GAPS` be updated now that units 301–336 teach some of its words (`Grund`, `Folge`)?
- `content:validate:release` still reports 67 errors: human CEFR and language reviews, and an A2 level test.
