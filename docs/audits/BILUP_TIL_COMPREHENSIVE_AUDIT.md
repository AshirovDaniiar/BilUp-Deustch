# BilUp Til — Comprehensive Platform Audit

**Audit date:** 2026-12-19
**Repository:** `AshirovDaniiar/BilUp-Deustch` (local working tree at `main`, commit `363390e`, "feat Wörter B1 Done", 2026-11-25)
**Scope:** current implementation of the learning platform (frontend, content, storage, PWA, tests, localization, UX)
**Mode:** audit only — no application code, tests, dependencies, configuration or data were modified. The only file created is this report.

**Evidence basis:** everything below was verified against the repository and executed checks. Existing documentation was treated as claims to verify, not as truth. Where a claim comes from older documentation that is no longer true, it is called out explicitly.

---

## A. Executive Summary

### Overall project condition

BilUp Til is a single-user, client-side React 18 + TypeScript + Vite learning application with no backend, no accounts and no network API. Its engineering foundation is unusually mature for an MVP:

* a strict TypeScript configuration (`strict`, `noUnusedLocals`, …) and a clean typecheck;
* a well-designed progress engine (credit ledger, idempotent attempt recording, tombstones, active-time measurement);
* a carefully engineered localStorage persistence layer with schema v2, split records, verified backups, quarantine, cross-tab merge and a learner-facing recovery screen;
* a custom, testable service worker for the offline application shell;
* a large automated test suite (134 test files, 3,468 tests at run time) and a strong content-validation pipeline;
* a documented curriculum registry and lazy-loaded A2/B1 content chunks.

However, the **current working tree is not in a deliverable state**:

* `npm test` fails: **12 tests fail in 8 files** (3,456 pass); `npm run format:check` fails on **40 files**. CI (`npm test` in `.github/workflows/ci.yml`) would be red.
* The latest content commits (A1/A2/B1 curriculum-v2 vocabulary, Merksätze and B1 grammar lessons, 2026-11-23…25) were **not reconciled with the test suite or with the navigation/curriculum model**.
* The visible curriculum is only partially filled: 37 of 38 A1 units, all 43 A2 units and all 36 B1 units lack listening, speaking, writing and tests; all 43 A2 visible units have no exercises; 51 visible units have no grammar link.
* Older ("legacy") units remain hidden in the unit list but are still **reachable, listed and mixed into** vocabulary, exercise, listening, writing, speaking, test and grammar screens, and the Home resume flow even sends learners into them.
* The Home "Continue Learning" flow generates a **broken link (`/learn/topic/undefined`)** for 51 visible units and **attributes grammar completion to hidden legacy units** when the lesson is opened from Home or the Grammar Lab.
* The Home screen downloads both the A2 and B1 lazy chunks on first load for Russian/Kyrgyz learners. Production build sizes are **733.6 kB main JS / 893.9 kB A2 / 1,442.5 kB B1** (255.9 / 333.6 / 544.4 kB gzip), i.e. ~3.07 MB raw / ~1.13 MB gzip JavaScript on a first Home visit — plus CSS.
* Kyrgyz localization is incomplete in ways the learner can see (72 of 320 UI dictionary keys still equal Russian; 766 of 846 grammar/exercise L10n strings have no Kyrgyz text).
* Release gates are explicitly closed: `content:validate:release` reports **67 errors** (44 missing locale reviews, 22 missing CEFR sign-offs, 1 missing A2 level test) and 99 review flags.

### Implementation maturity

| Area | Maturity | Comment |
|---|---|---|
| Progress engine & persistence | **High** | Best-engineered part; pure engine, ledger/tombstones, backup/quarantine/recovery, tested thoroughly |
| PWA shell | **Medium–High** | Shell precache + lazy-chunk cache, kill switch, update prompt; offline copy is outdated |
| Learning flow (A1 legacy unit 1) | **Medium** | Complete 9-section unit works; multi-topic grammar discoverability and unit numbering are inconsistent |
| Curriculum v2 content | **Low–Medium** | 38/43/36 structure exists and vocabulary/reading/merksatz were added, but most skill sections are absent |
| Assessment | **Medium** | Runner, scoring, pass thresholds, placement and B1 level test exist; no multi-select, no A2 level test, option duplication and stale tests |
| Localization | **Low–Medium** | RU source is complete; KY has visible fallbacks and hardcoded RU/EN strings; DE interface shows RU learning glosses |
| UX/UI & responsive | **Medium** | No page-level horizontal overflow in tested widths; grammar segmented controls clip on mobile; a11y gaps (modal focus, reduce-motion in JS) |
| Performance | **Low–Medium** | Lazy chunks exist but Home loads all; no route splitting; main bundle >500 kB warning; O(n²) word lookup in ReadingView |
| Testing/QA | **Mixed** | Large, sophisticated suite; currently red; no browser E2E/visual/responsive automation in the repository |

### Main strengths

1. **Progress persistence and recovery** are genuinely robust: schema validation with salvage, exact-byte quarantine/backups, cross-tab merge with epochs, reset snapshot, recovery UI, failure notices — and extensive tests.
2. **Content validation** is real and deep (schema, references, localization parity, CEFR heuristics, answer distribution, B1 profile rules). Authoring mode is clean: 0 errors / 0 warnings.
3. **Learning engine** (`src/progress/engine.ts`, `policy.ts`) centralises XP/completion, enforces idempotency by `resultId`, credit ledger and tombstones, and pass thresholds (70 % for assessments/reviews).
4. **Accessibility-aware CSS base**: focus-visible styles, semantic buttons, `prefers-reduced-motion` media query, dark/light token themes, min touch sizes mostly ≥ 24 px.
5. **No exposed secrets, no XSS sinks, no backend attack surface** in the current scope; the tutor/analysers are pure client-side logic and the service worker refuses non-GET, cross-origin, credentialed and sensitive-path requests.

### Main weaknesses

1. **Broken core navigation/progress paths** in Home resume and TopicScreen attribution (AUD-002…004).
2. **Content leakage and duplication**: hidden legacy units remain visible/reachable and duplicate visible vocabulary; quiz options can duplicate due to duplicate translations (AUD-005, AUD-008, AUD-009).
3. **Curriculum incompleteness**: most visible v2 units have only 4–5 of 9 sections; listening/speaking/writing/tests are absent from all visible A2/B1 units and 37/38 A1 units (AUD-006).
4. **CI is red**: 12 failing tests and 40 unformatted files; tests encode the pre-vocabulary/Earlier content state (AUD-001).
5. **Localization gaps**: RU fallback in KY UI, hardcoded Russian/English strings, Kyrgyz-only level names, pluralization, DE interface mixed content (AUD-010, AUD-018…020).
6. **Performance**: first Home load pulls all available level chunks; main bundle 733 kB; no route-level code splitting; per-render O(words × vocabulary) lookups in ReadingView (AUD-007).

### Critical risks

No confirmed security-critical or data-loss-critical defect was found in the current scope. The critical *product* risks are:

* a red test suite / unverified release state (CI failure);
* broken "Continue Learning" and wrong progress attribution in the primary learner flow;
* shipping a curriculum whose visible units are largely hollow and whose hidden legacy content silently feeds learner-facing pools;
* performance load on mobile (multi-megabyte initial JS) for a language-learning app intended for mobile use.

---

## B. Module-by-Module Assessment

### B1. Application shell, routing, navigation

**Status:** Working, with several UX inconsistencies.

**Works:**
* Hash router (`src/app/router.tsx`) with route parsing and query support; `useRoute` listens to `hashchange` and cleans up.
* Route table in `src/app/App.tsx` covers `/`, `/learn`, `/learn/unit/:id`, `/learn/unit/:id/vocabulary`, `/learn/unit/:id/merksaetze`, `/learn/topic/:id`, `/practice/*`, `/speak`, `/progress`, `/tutor`, `/vocabulary`, `/grammar`, `/grammar/:id`, `/profile`; unknown routes render `NotFound`.
* Level visibility is enforced in `routeAccess.ts` via `availableLevels(lang)`: A2/B1 are hidden from the German UI; direct A2/B1 routes return NotFound there (verified in browser: `/learn/unit/11` and `/learn/unit/201` on `de` → "Seite nicht gefunden").
* Lazy level loading with loading and retry-failed states (`App.tsx`, `LevelLoadStatus.tsx`); failed chunk loads can retry without reload; the catalog forgets failed loads.
* Desktop sidebar (≥1024 px) and mobile topbar + bottom nav switch without page overflow.
* Scroll-to-top on route change; page transition; `PwaPrompt` notice slot below 1024 px.

**Incomplete / broken:**
* All route screens/features are statically imported in `App.tsx` (no route-level code splitting).
* Home resume bugs (AUD-002/003/004) are rooted in navigation data passed from screens.
* Legacy hidden units remain routable (`/learn/unit/2`, `/learn/unit/11`, `/learn/unit/21` all render, verified in browser); topic tests for those units are listed and runnable.
* `LevelTabs` (level switch) exists on Reading/Listening/Writing/Speaking lists only — not on Vocabulary, Grammar, Progress or Tests screens (active level must be changed from Learn folder or a Lab).
* Back button uses `history.length > 1` (`router.tsx` `goBack`) to decide between app history and fallback; opening a deep link in a fresh tab can navigate out of the app instead of to the fallback.

**Evidence:** `src/app/App.tsx`, `src/app/router.tsx`, `src/app/routeAccess.ts`, `src/components/LevelTabs.tsx`; browser sweep (routes above, 6 viewports).

### B2. Learning system (Home, Learn, Unit, Topic flow)

**Status:** Partially working; core flow has confirmed defects for curriculum-v2 units.

**Works:**
* Learn screen: six CEFR summits (locked levels are inert divs, not links); level folder lists visible units in curriculum order with `unitNumber` and progress bars; Beta notice for A2/B1.
* Unit screen: 9-section list (`SECTIONS` in `src/data/units.ts`), correct completion checkmarks, `unitNumber` display, empty-section inert cards for gated units, beta notice, progress bar; writing extra tasks.
* Topic flow: 7-step model (Discover → Understand → Practice → Apply → Speak → Test → Review) in `TopicScreen`; step navigation only forward/visited; exercises via `QuizRunner`; Speaking prompt; summary with weaknesses; finish completion.
* `MerksaetzeScreen`: approved sentence pairs + completion attempt.
* Unit vocabulary study (`VocabStudy`): sequential cards with progress bar and review link.
* `useAttempt` creates per-attempt id at start, reuses for idempotent finish, renews on retry.

**Incomplete / broken:**
* **Home resume grammar step** always included, even when the current unit has no grammar concept → `to: /learn/topic/undefined` (AUD-002). Affects 21 A1 + 30 A2 visible units.
* **Home resume listening/speaking/test steps** fall back to the first level content when the current unit lacks it: e.g. A1 unit 102 → listening `li01` (unit 1) and scenario `restaurant` (unit 4); A2 201 → `a2-li-11-01` and `a2-sp-11-01`; B1 301 → `b1-li-21-01` and `b1-sp-21-01` (AUD-003).
* **Grammar completion attribution**: `TopicScreen` uses `unitById(concept.unit)` when `?unit=` is absent; Home's grammar link and Grammar Lab links omit `?unit=`. For reused legacy concepts, finishing completes the legacy unit key (`3:grammar`) instead of the visible unit key (`103:grammar`). Verified: `/learn/topic/regular-verbs` shows "Юнит 3 · A1"; with `?unit=103` the UI label is still "Юнит 3" (display number), but the completion key differs (AUD-004).
* **No unit locking/progression gating**: all visible units of an available level are open from the start; only whole levels are gated by availability. No "locked content" semantics exist inside a level.
* **Multi-topic grammar units**: Unit 1's Grammar link opens only `grammarIds[0]` (`articles`); the other three legacy grammar concepts (`sein-haben`, `questions`, `nominativ`) are only reachable through the TopicScreen "next" link or Grammar Lab; completing `1:grammar` requires all four `topic:` completions.
* `VocabStudy` shows the raw internal id in its header (`Юнит 102`, `src/screens/UnitScreen.tsx:173`), while UnitScreen shows `Юнит 02` — inconsistent unit numbering (AUD-017).
* `HomeScreen` shows "10 новых слов" (`Math.min(10, words.length)`), even when the unit has 25 words.
* `VocabStudy` does not update SRS mastery (AUD-012), and does not guard against `words.length === 0` (risk for future empty containers).
* `TopicScreen` practice/test quizzers have no retry after completion (only the final finish); the result step is not added to completion if the learner leaves before clicking Finish.

**Evidence:** `src/screens/HomeScreen.tsx:23-56,77`, `src/screens/TopicScreen.tsx:48-59`, `src/screens/UnitScreen.tsx:30-37,156-183`, `src/features/progress/stats.ts:92-135`; browser probes at `/learn/unit/201`, `/learn/unit/301`, `/learn/topic/undefined`; vite-node simulation of Home draft steps.

### B3. Vocabulary

**Status:** Rich presentation and content; data integrity gaps and SRS integration gap.

**Works:**
* 3,981 vocabulary items in total (A1 1,151; A2 1,450; B1 1,380), all with `de`, `ru`, `ky`, example, exampleRu; A2/B1 have exampleKy everywhere, A1 v2 has it (1,151 − 226 legacy = 925 A1 items with exampleKy).
* Word card (`WordCard.tsx`): article badge, plural, meaning (strict for A2+ by learner language, RU/KY both for A1), TTS, case forms (Nom/Akk/Dat for nouns), example + TTS, related chips with navigation, save toggle, speak input with typed fallback.
* Vocabulary screen: search across de/ru/ky, mastery stage bar, unit chips, sheet with full card, saved words filter, article-confusion notice → article drill.
* SRS (Leitner 0…5) with due dates; quiz answers call `answerVocab`; saved words and mastery persisted in the progress record.

**Incomplete / broken:**
* `VocabularyScreen` and `stageCounts`/`dueWordIds` use `vocabularyOf(level)`, which includes hidden legacy units' vocabulary: A1 shows 1,151 items though visible units hold 948; A2 shows 1,450 vs 1,073 visible; B1 shows 1,380 vs 900 visible (verified in browser: chips 1–36/43 while rows 1,380/1,450) (AUD-005).
* Duplicate headwords in visible units: A1 170 groups / 388 entries; A2 97 groups / 215 entries; 34 groups per level have conflicting `ru`/`ky`/POS; duplicates get separate IDs and separate SRS mastery (AUD-008). Examples: `die Veränderung` in 201/229/242; `sie` in 102/123/126; `sein` as verb "быть" (v1-23, v121-25) and possessive "его" (v116-22).
* Duplicate translations within the same POS (A1 220 value groups, A2 136, B1 46) cause duplicate quiz option texts; simulated `vocabQuestion` generation found 17 A1 / 10 A2 / 3 B1 questions with repeated option text and 12/5/1 with more than one option equal to the answer (AUD-009).
* Vocabulary study (`VocabStudy`) and `WordCard` spoken practice do **not** call `answerVocab`; mastery/stage/SRS remain "new" until a quiz question is answered (AUD-012). There is no explicit "review new words" mode; `dueWordIds` requires `seen > 0`.
* `saved` count chip uses global `state.saved.length` while the list is filtered to the active level's `words`.
* No LevelTabs on Vocabulary screen; level must be switched elsewhere.
* `WordCard` shows hardcoded Russian "Скажите слово:" for non-German UI (`WordCard.tsx:129`).
* A1 legacy units 2–10 (and A2/B1 legacy) keep 226/377/480 words reachable only via the "All words" list, because unit chips only show visible units (legacy leak).
* `pluralOnly` is misapplied to regular plural forms in A1 v2: `Kinder`, `Zähne`, `Haare`, `Schuhe`, `Blumen` are flagged `pluralOnly: true` (`src/data/vocabulary.ts`), while legacy `Eltern` (v2-4) is not flagged (`v104-4` is). 53/109/153 nouns have no plural metadata (some legitimate mass nouns).
* `caseForms` derives only Nom/Akk/Dat from the dictionary headword; it handles pluralOnly dat `-n`, but does not handle weak nouns or irregular declensions.

**Evidence:** `src/features/vocabulary/WordCard.tsx`, `src/screens/VocabularyScreen.tsx`, `src/data/vocabulary.ts`, `src/data/a2/vocabulary.ts`, `src/data/b1/v2-vocabulary-*.ts`; data scripts listed in section E; browser `/vocabulary` (A1/A2/B1).

### B4. Grammar

**Status:** Substantial legacy content; curriculum mapping and localization gaps.

**Works:**
* Grammar Lab (`GrammarScreen`) with interactive CaseLab (gender/article switches, case chain, tabs, auto-play, TTS), category filters, concept cards and detail screen with WHY notes, examples, mistakes, real-life examples, visual labs (sentence blocks, conjugation, prepositions, timeline, negation, plural, articles).
* `TopicScreen` 7-step lesson for concepts from unit paths; `GrammarDetail` opens the topic.
* 112 grammar concepts total: A1 20, A2 27, B1 65 (29 legacy units 21–32 + 36 curriculum-v2 lessons for units 301–336).
* Validator reports 0 errors/warnings in authoring mode; curriculum topics are mostly mapped at B1 (36/36) and partially at A1 (16/38) / A2 (13/43).

**Incomplete / broken:**
* All A1/A2 grammar concepts live on hidden legacy units (units 1–10 / 11–20); visible v2 units reference them. Grammar Lab lists all 20 A1 / 27 A2 concepts regardless of the visible curriculum: A1 v2 21/38 units have no grammar link, A2 30/43 have no grammar link, and A1 unit 1 displays legacy grammar topics that do not match approved topics 1–2 (AUD-005/006).
* Home/Grammar Lab topic links omit `?unit=`, causing wrong unit attribution on completion and back navigation (AUD-004).
* Localization: 766/846 grammar+exercise L10n strings have no Kyrgyz text (release-validator INFO); all 20 A1 grammar concepts lack `examples[].ky`, `dialogue[].ky` and `speakPrompt.ky`; all 27 A2 and 65 B1 `why.de` are absent. `ExampleList` with `strict=false` shows only `e.ru` for A1 even for Kyrgyz users.
* Hardcoded Russian in labs (`src/features/grammar/Labs.tsx:157,193,229-230,289`): "Положение, нет движения…", "Perfekt = … (2-е место)…", negation tree, article hint. `CaseLab` labels/aria are partly English ("variant", "article", "mode").
* `GrammarScreen` marks unavailable category chips with "· B1+" even when the active level is B2/B1-style or the category has no content; A2 has no concept for many categories.
* Concept visual: `'none'` falls back to sentence blocks or nothing; A2/B1 v2 lessons depend on `SENTENCE_LABS`/`CASE_BY_CONCEPT` availability (needs spot check per concept).
* No exercise retry in `TopicScreen`; no attempt renewal in steps.

**Evidence:** `src/data/a1-curriculum.ts`, `src/data/a2/curriculum.ts`, `src/data/b1/curriculum.ts`, `src/data/b1/grammar-v2/*`, `src/screens/GrammarScreen.tsx`, `src/features/grammar/*`; validator release INFO; browser `/grammar` (A1/A2/B1).

### B5. Reading

**Status:** Works; content includes hidden legacy texts and visible v2 texts.

**Works:**
* 161 reading texts (A1 38, A2 63, B1 60). Every visible unit has one reading (A1 38/38, A2 43/43, B1 36/36) plus legacy extras.
* Reading list with level tabs, completion chips, empty "coming soon"; reader with clickable words, TTS, word-count chip, gloss sheet (meaning/example/grammar/related), vocabulary fallback, "ask tutor" link.
* Comprehension questions with per-attempt shuffled options (seeded), feedback, result, retry; completion key `${unit}:reading`; scoring added to `scores.reading`.
* Strict localization for non-A1 glosses/questions (no RU fallback for KY).

**Incomplete / broken:**
* `readingOf(level)` includes legacy units: A2 list shows 63 cards (20 legacy units 11–20 + 43 v2), B1 60 (24 legacy + 36 v2); cards display raw unit numbers (`Юнит 11`, `Юнит 102`, …) instead of display numbers (AUD-005/017).
* `ReadingView` calls `lookup(text, w)` twice per word on every render while rendering one `<button>` per word (`ReadingLab.tsx:89-92`); with 3,981 vocabulary items and long texts this is O(words × vocabulary) per render/click (AUD-007).
* Answer matching is exact text after light normalization; no alternate answers/umlaut normalization; only single-choice questions (all reading questions are 3-option choice per validator INFO; no multi-select).
* `ReadingList` shows the level chip from the active level; no explicit content-language label per text.
* A1 reading text content was changed in Merksätze commit; the UI test for ReadingView now fails (AUD-001).

**Evidence:** `src/features/reading/ReadingLab.tsx`, `src/data/reading.ts`, `src/data/a2/a2-lesetexte.ts`, `src/data/b1/b1-lesetexte.ts`; data counts; browser lists.

### B6. Writing

**Status:** Feedback flow works for A1/A2; B1 checklist; drafts not persisted.

**Works:**
* 49 writing tasks: A1 10 (units 1–10, legacy), A2 10 (units 11–20, legacy), B1 29 (units 21–32 legacy + micro-tasks); visible v2 units have none.
* `WritingEditor`: task prompt, required elements (with `explain` for B1), textarea with German lang/spellcheck off, live word count, min-word indicator, analyse only when ≥3 words.
* A1/A2: heuristic scores (6 dimensions), checks, errors/spelling/missing, sample answer, tips, addScore writing, complete `${unit}:writing`, mistakes recorded.
* B1+: `usesChecklistFeedback` switches to transparent checklist + `WritingSelfAssessment` (no numeric scores, `evidence: 'self-reported'`), completion still recorded.
* Feedback-mode switch is level-driven and documented.

**Incomplete / broken:**
* **No persistence of the learner's written text**: `useState('')` only (`WritingLab.tsx:46`); navigating away or reloading loses the response; no saved writing history (AUD-013).
* Feedback messages in `services/analysis.ts` are hardcoded Russian for all users (AUD-010).
* Writing list has no empty state (currently hidden by legacy content; future levels would show blank).
* Writing list shows raw unit IDs; no LevelTabs on editor; no level switch inside list? `WritingList` has LevelTabs; cards display raw `w.unit`.
* Only legacy units have writing; visible A2/B1 v2 units lack writing sections (AUD-006).

**Evidence:** `src/features/writing/WritingLab.tsx:46-65`, `src/services/analysis.ts`, `src/services/feedback-mode.ts`, `src/features/feedback/SelfAssessment.tsx`; browser writing list (A2: 10 legacy cards).

### B7. Listening

**Status:** Works where content exists; absent from v2 visible units; accessibility fallback gap.

**Works:**
* 65 listening exercises (A1 21, A2 20, B1 24). Audio is Web Speech TTS (no audio files); play-all/slow/normal/stop; line progress; three-phase player (listen → questions → transcript).
* Questions with per-attempt option shuffle, strict A2/B1 translations, transcript with tap-word TTS and keyword chips (linked to vocabulary), retry with new seed, completion `${unit}:listening`, score recorded.
* `useKeepActive` counts playback as active time; `SpeakButton` stops audio on unmount.
* `ListeningList` warns when speech synthesis is unsupported.

**Incomplete / broken:**
* **All listening exercises belong to hidden legacy units** (A1 21 on units 1–10; A2 20 on units 11–20; B1 24 on units 21–32). Visible v2 units 102–138 / 201–243 / 301–336 have zero listening (AUD-005/006).
* If `ttsSupported()` is false (or no German voice) the Play button is disabled, but there is **no transcript before the questions**: transcript is only reachable after answering; `qs` strips `audio` (`ListeningLab.tsx:64`), so `QuizRunner`'s audio-unavailable notice never appears in the questions phase (AUD-014).
* `germanVoiceStatus` distinguishes `missing` German voice, but `ListeningPlayer` only checks `ttsSupported()` and does not warn for "no German voice"; browser may read German with a non-German voice.
* No real audio assets, no listening assessment in B1 level test (part D intentionally absent); offline TTS depends on device voices.
* `ListeningList` shows raw unit numbers, no empty state issue (has `comingSoon`).

**Evidence:** `src/features/listening/ListeningLab.tsx:27,64,90,117-166`, `src/services/speech.ts`, `src/data/listening.ts`, `src/data/a2/listening.ts`, `src/data/b1/unit*/texts.ts`; data maps.

### B8. Speaking

**Status:** Functional simulation; heuristic scoring; localized partially; no real AI.

**Works:**
* 33 speaking scenarios (A1 11, A2 10, B1 12); visible v2 units have zero unit speaking scenarios (only legacy units 1–10 / 11–20 / 21–32 via `UNIT_SPEAKING` arrays).
* `SpeakingSession`: turns, AI text with TTS, optional translation toggle, hints, voice input (Web Speech recognition) with typed fallback, per-turn feedback cards (A1/A2), end-of-session result, retry, completion `speak:${id}` and `unit:speaking`, mistakes.
* B1+ checklist + self-assessment (`usesChecklistFeedback`), coverage of expected words instead of numeric score; no numeric score recorded for B1.
* `TopicScreen` and `DailyScreen` have speaking prompts with `analyseSpeaking` heuristic and score recording.
* `SpeakingList` with LevelTabs; 10/10/12 cards currently legacy-only.

**Incomplete / broken:**
* Speaking scenarios only exist on hidden legacy units; visible v2 units have none (AUD-006).
* `SpeakingSession` retry button calls `window.location.reload()` (`SpeakingLab.tsx:220`) instead of resetting state — full page reload; the `setTimeout(() => speak(...), 250)` in `next` is not cleaned up (`SpeakingLab.tsx:120`).
* Heuristic `analyseSpeaking` produces Russian-only corrections/tips and uses only `e.why.ru` (`services/analysis.ts:41-43`); hints can be clicked as answers, giving high scores/completions (self-study heuristic limitation).
* Pronunciation measurement depends on browser speech recognition; confidence is miscalibrated as 0.8 fallback; no real speech analysis.

**Evidence:** `src/features/speaking/SpeakingLab.tsx`, `src/features/speaking/SpeakInput.tsx`, `src/services/analysis.ts`, `src/data/speaking.ts`, `src/data/a2/speaking.ts`, `src/data/b1/*/texts.ts`; browser `/speak` counts.

### B9. Tests and assessments

**Status:** Runner and policies work; question-type and data-quality constraints; curriculum tests are legacy-only.

**Works:**
* `QuizRunner` handles choice, fill (rendered as options), order (word bank), article; per-question feedback with why/concept link; progress; pass rules by activity kind (`assessment`/`review` = 70 % threshold).
* `QuizPage` result card with score ring, strengths/weaknesses, weak concept links, retry (verified in browser on `/practice/tests/unit-11`: retry resets to question 1/15).
* **B1 level assessment** (`level-b1`, 60 items, parts A/B/C/E, no listening by design) with `evaluateLevel` bands (`reached/almost/repeat`), per-part thresholds, no CEFR claim; stored parts/outcome/blueprint; `LevelResultCard`.
* A1 tests: placement (12), level-a1 (15), grammar (12), vocabulary (15), listening (8), unit-1…10 (8 each); A2: unit-11…20 authored final tests 15 each; B1: unit-21…32 final tests 15 each.
* Answer-position randomisation with per-attempt seed; source answer distribution now balanced for A1/A2/B1 reading (34/34/32, etc. per validator INFO).
* `PassNote` claims only when threshold reached; completions only when passed.

**Incomplete / broken:**
* **No multiple-choice / multi-select question type** anywhere: `Question.type` is `'choice' | 'fill' | 'order' | 'article'`; `answer` is a single string. "Fill" never accepts free text — it renders option buttons from `q.options`; if options are absent, no answer control is rendered (all current fill data has options — checked 0 missing across A1/A2/B1).
* Answer validation is exact after `normalize` (lowercase, punctuation, whitespace); no umlaut/ß folding, no alternative accepted answers.
* `TestsList` only renders test definitions present in `testsOf(level)`: A1 shows 4 general + level-a1 + 10 topic tests (topics 2–10 are hidden legacy units); A2 shows only 10 topic tests for legacy units 11–20, no level/vocabulary/grammar/listening tests (empty "level tests" heading); B1 shows `level-b1` + 12 legacy topic tests. Verified in browser on A2 (10 cards).
* A2 has **no level test** (`unit-minimum A2` release error), no A2 placement; `placement` is empty for A2/B1.
* B1 level test omits listening (part D absent by design/documentation); only `parts A/B/C/E` exist; no speaking/writing assessment.
* `buildTest` for vocabulary/level mixes `articleDrill(4, ...)`; A2/B1 have zero article exercises, so any future A2/B1 vocabulary/level test would silently have fewer questions than `def.size` (currently no such defs).
* Tests list topic tests include hidden legacy units; direct `/practice/tests/unit-2` works (verified).
* `QuizRunner` option buttons use `key={o}`; duplicate option texts produce duplicate React keys (AUD-009).
* A1 question prompts (`questions.ts:196,210,241`) and A1 quiz hints are hardcoded Russian for Kyrgyz learners.
* No retry in `TopicScreen` practice/test; `RealLife` challenge cannot retry after a wrong answer; `TestsList` no empty state.

**Evidence:** `src/features/tests/*`, `src/screens/PracticeScreens.tsx:134-172`, `scripts/content-validate` output; browser A2 `/practice/tests`; data integrity scripts.

### B10. Real-life (`features/reallife`)

**Status:** Working A1-only feature; not localized to Kyrgyz.

**Works:** List + topic view with vocabulary, phrases, dialogue, mini challenge, optional speaking scenario link, completion, mistake on wrong answer, TTS.
**Incomplete:** Only A1 (10 topics; `REAL_LIFE` no level field); content is RU-only (`titleRu`, `v.ru`, `p.ru`), no Kyrgyz; wrong answer ends the challenge with no retry; no LevelTabs.

**Evidence:** `src/features/reallife/RealLife.tsx`, `src/data/reallife.ts`; browser `/practice/real`.

### B11. Progress tracking, SRS, resume, persistence

**Status:** Engine and persistence strong; some selectors include hidden content and resume issues.

**Works:**
* `progress/engine.ts`: validation of untrusted results, idempotency by resultId/tombstone, first-time credit ledger, completion derived from policy threshold, bounded history, active-day tracking, pure core update.
* Policy table: 70 % pass for assessment/review; lesson 20 XP, writing 15, speaking 20, daily 25, word-practice 3/incorrect 1, repeat none; assisted factor; no XP inflation on replay.
* `ActiveTimeTracker`: visible + idle-window active time, flushed on result/visibility/pagehide; `useKeepActive` during audio.
* `storage/persistence.ts`: v2 keys (`bilup-deutsch:v2:de-general`, prefs, tutor, results, backups, quarantine), layout migration, exact-byte backups, quarantine before repair, candidate recovery, future-version read-only, cross-tab epochs/merge, reset snapshot, storage-failure notices; localStorage KV adapter with verified writes.
* SRS Leitner boxes 0–5 (`services/srs.ts`), due/seen/wrong; `stageCounts`, `masteredCount`, `dueWordIds`.
* Level-scoped progress helpers and extensive tests for isolation, cross-tab, recovery, fuzzing.

**Incomplete / broken:**
* `stageCounts`, `dueWordIds`, `VocabularyScreen`, and daily/test pools use `vocabularyOf(level)` which includes hidden legacy words; A1/A2/B1 SRS/progress counts are inflated by hidden content (AUD-005).
* Vocabulary study and spoken word practice do not update mastery (AUD-012).
* `levelProgress`/`unitProgress` use `requiredSections` derived from present content — truthful denominators, but for v2 units they are only 4–5 of 9 sections (AUD-006); passing no test/assessment section is possible because none exists.
* `ProgressScreen` shows `completedTopics(state)` globally (not level-scoped) while other stats are level-scoped; day labels `Mo Di Mi …` hardcoded German; "Lv" hardcoded; `weekActivity`/`vocabStages`/`noData`/`badges` missing Kyrgyz (AUD-010).
* `currentUnit` uses "has vocabulary" as authored-unit proxy; old tests expected last authored A1 = 110 and now get 138 (AUD-001); this is behavioural change, not a runtime crash.
* Home resume bugs and wrong grammar completion (AUD-002…004).
* Writing responses not persisted (AUD-013).

**Evidence:** `src/progress/*`, `src/storage/*`, `src/features/progress/*`, `src/app/store.tsx`, `src/screens/ProgressScreen.tsx`, `src/data/catalog.ts`; tests.

### B12. Tutor and analysis

**Status:** Rule-based mock; works as demo; robustness/localization gaps.

**Works:** `TutorService` interface; keyword → grammar concept answers, WHY lookup, error correction, quiz prompt, examples; chat UI stores messages in progress (cap 60), typing indicator, suggestions, clear chat, timestamps monotonic; `Rich` renders **bold** without `dangerouslySetInnerHTML`; mock disclaimer shown.
**Incomplete / broken:** module-level `let pending` (`services/tutor.ts:43`) is shared across sessions and not cleared by `clearTutor`; `TutorChat.ask` awaits `tutor.reply` without try/catch (`TutorChat.tsx:35-46`) — a real API implementation that rejects would leave `busy` stuck and cause an unhandled rejection; responses/starters are Russian-only; `GRAMMAR` is A1-only regardless of active level; `ctx.level` only changes example count; `TutorChat` starters hardcoded Russian; test `wissen/kennen` notes Russian; no server/LLM (documented limitation).

**Evidence:** `src/services/tutor.ts:43,100-108`, `src/features/ai/TutorChat.tsx:35-55`, `src/data/errorPatterns.ts`; browser `/tutor`.

### B13. PWA and offline

**Status:** Implemented and tested at unit level; copy/README discrepancies.

**Works:** `sw-core.ts` classify gate (GET, same-origin, scope, not sensitive path, no auth/range), versioned shell cache, atomic install, cleanup of old caches, network-first navigation with timeout/fallback, cache-first precached assets, lazy chunk caching only after successful JS response, `SKIP_WAITING` message; registration handles `?pwa=off/on`, remote `pwa-config.json` kill switch, build-time disable/kill; update/install prompts with portal/inline layout; never registered in dev; no learner data in SW.
**Incomplete:** PWA message says "Уроки по-прежнему требуют подключения к интернету" (`src/pwa/messages.ts:28`) and README says lessons are not available offline beyond loaded JS, but A1 content is in the main bundle and A2/B1 chunks are cached on first successful use — messaging is inaccurate. No offline verification was run in this audit (service worker disabled in dev; no production offline test in repo). The SW precaches all public brand images (~0.5 MB), including large 512 icons, on install.

**Evidence:** `src/pwa/*`, `scripts/pwa/vite-plugin.ts`, `public/manifest.webmanifest`, `README.md:30`; build output.

### B14. Localization

**Status:** Russian source complete; Kyrgyz incomplete with silent fallback; German UI only for A1 and content mostly RU.

**Verified findings:**
* `ky.ts` spreads `...ru`; `run` comparison shows **72 of 320 UI keys still identical to Russian** (test baseline 72). Examples: `profileTitle`, `resetData`, `dataLocal`, `theme`, `theme_light`, `theme_dark`, `noData`, `weekActivity`, `vocabStages`, `badges`, `nav_practice`, `nav_grammar`, `nav_profile`, `sk_grammar`, `sk_spelling`, `sk_style`, `sk_speaking`, `hoursShort`/`minutesShort`, `tutorTitle/Sub/Mock/Thinking`, badge labels, `casesLab`, `casesLabSub`, category labels.
* Even where keys exist in `ky`, some glosses mix Russian borrowings (A2 `сюрприз кечеси`, `src/data/a2/vocabulary.ts:251`; B1 unit 21 `күтүлбөгөн окуя, сюрприз`, `src/data/b1/unit21/vocabulary.ts:80`; validator `l10n-ky-equals-ru-short` 11 flags; the failing A2 localization test reports Russian gloss "сюрприз" because it is a substring of "сюрприз кечеси").
* `de.ts` has all 320 keys with 11 identical to Russian (test baseline 11); German UI is only offered A1. German A1 vocabulary list shows Russian glosses ("Hallo привет"), `TopicScreen` examples show Russian ("Я хотел бы кофе"), and `tr()` falls back to RU for content without `de`.
* Validator release INFO: **766 / 846 grammar+exercise L10n strings have no Kyrgyz text**; all 20 A1 grammar concepts lack example/dialogue/speakPrompt KY; all 27 A2 + 65 B1 `why.de` missing.
* Hardcoded Russian/English in source outside dictionaries: `Labs.tsx` (5 Russian lines), `TutorChat.tsx` starters, `services/tutor.ts`, `services/analysis.ts`, `WordCard.tsx:129`, `questions.ts:196,210,241`, `ui.tsx` `aria-label="Back"/"Close"`, `Grammar Lab`, `Reading Lab`, `Writing Lab`, `Listening Lab`, `Speaking Lab`, `XP`, `Lv`, `Mo Di …`, "Sie"/"du", `Verb`/`Adj.` badges, `levelNames` etc.
* Pluralization: Russian `words`/`examples` not inflected; rendered "23 слов", "5 Примеры", "1 слов" possible; `tests` "вопросов" works for current sizes; `words` count "1380 сөз" fine for KY.
* `LEVEL_NAMES` (`features/progress/journey.ts:137-144`) are Kyrgyz in **all** three languages, including `C1: 'Ленин чокусу'`; shown on RU and DE Home/Learn.
* Language switching works for UI dictionaries and level availability (verified RU → KY → DE → RU in browser); switching while on a quiz/review screen keeps questions built in the old language until remount (QuizPage `useState(build)`), an edge case when language changes cross-tab.

**Evidence:** `src/i18n/ru.ts`, `ky.ts`, `de.ts`, `tests/i18n.test.ts`, `scripts/content-validate` INFO, `src/features/grammar/Labs.tsx`, `src/services/*`, browser KY/DE probes.

### B15. UX/UI and responsive design

**Verified via browser (Chromium dev server) at 320, 360, 390, 768, 1280, 1440 px:**
* No document-level horizontal overflow on Home, Learn, Unit 1/102, Topic, Practice, Vocabulary, Grammar, Progress, Profile, Tests, Reading, Listening, Writing, Speaking, RealLife, Topic A2, Grammar B1, B1 level test, Tutor.
* At 320–390 px the Grammar Lab's segmented controls (gender/article selector, case tabs) extend beyond the viewport (e.g. button right edges 392/407/549 px at 320) but live inside `overflow-x:auto` containers; they are horizontally scrollable/clipped, no page overflow. This is a discoverability/usability issue.
* Small typography: many labels 0.68–0.72 rem (≈10.9–11.5 px): nav labels, eyebrows, step labels, stats captions; below common readability guidance (12 px+).
* Touch targets: most ≥ 24 px; `.btn--sm` min-height 38 px, `.speakbtn--sm` 32 px, `.chip` ≈ 27 px, logo anchor 22 px, profile slider 16 px — below the 44 px recommendation.
* Contrast (computed): dark `ink-3` on surface 5.33, `ink-2` 6.72, primary 5.64, light `ink-3` 5.92, `ink-2` 7.03 — acceptable for text; `--muted` used only for strokes/borders, not text; `primary` on `surface-2` dark 4.35 (slightly below 4.5 if used for normal text).
* `@media (prefers-reduced-motion: reduce)` in `base.css:234` disables CSS animations/transitions, but JS Web Animations (`Labs.tsx` `useFlip` `el.animate`), smooth `scrollIntoView`/`scrollTo` (TutorChat, SpeakingSession, TopicScreen) and CaseLab auto-play still run.
* `Sheet` dialog (`ui.tsx:110-127`): Escape and backdrop close, `role=dialog`, `aria-modal`; **no focus move/trap**, no body scroll lock; keyboard can tab behind the overlay; close/back aria-labels hardcoded English.
* `Segmented` uses `role=tablist`/`tab` without tabpanel/aria-controls; `CaseLab` similar; `role="tablist"` for segmented controls that are not tab panels.
* Modal-free flow, `details` hints; no dropdowns.
* Empty states: many screens have them; missing on `ArticlesScreen` A2 (blank page — AUD-011), `WritingList` (list is never empty today), `TestsList` empty section headings; loading states exist for lazy level chunks, tutor typing; error states exist for level load/speech/storage.
* `jsx-a11y` warnings: 8 warnings (non-interactive click handlers in `ui.tsx:120-121`, label control associations in `WritingLab.tsx:90/93` and `ProfileScreen.tsx:17/19`); 0 lint errors.

**Evidence:** browser measurements recorded in section E; `src/styles/base.css`, `src/styles/features.css`, `src/components/ui.tsx`, `src/features/grammar/Labs.tsx`; `npm run lint`.

### B16. Technical architecture, security, data integrity

**Works / strengths:**
* Strict TS (`tsconfig`), no `any`-heavy data; layered data/features/screens separation; lazy level modules; design-system primitives.
* No `dangerouslySetInnerHTML`, no `eval`, no `innerHTML`; tutor markdown rendered with safe splitting.
* No secrets, no `.env` files, no API keys found; network calls limited to PWA `pwa-config.json` and same-origin assets.
* Storage validation never throws; fuzz test 500 random records; salvage/drop reporting; quarantine before repair; cross-tab merge; future-version protection; recovery UI; `setVerified` read-back.
* Engine validates all result inputs (times, score, items, course id, kinds) and is idempotent.
* PWA intercepts only safe same-origin GETs, refuses sensitive paths/auth/range; lazy chunks cached only on successful JS 200.

**Weaknesses / risks:**
* 5 boundary violations (report-only): `features/{listening,reading,reallife,speaking,writing}` import `screens/NotFound.tsx` (rank 4 → 5); `boundaries:report` exits 0 because not enforced. `scripts/check-boundaries.mjs`.
* 5.4 MB of tracked temporary artifacts: 86 `.playwright-mcp/*` files (including 1.7 MB console logs), 19 `docx_extracted/*` files, `b1-units-extracted.json` (4,574 lines), all tracked in git; repo has 801 tracked files, ~5.4 MB are these artifacts.
* `store.tsx` `actions.record` computes `preview` from `coreRef.current` before the queued state update; multiple record calls in one tick can return stale `RecordOutcome` (state application itself is correct); callers currently ignore outcome mostly.
* `TutorChat.ask` unhandled rejection risk; `useAttempt` levelId uses active preference (not route owner), so attempts recorded by direct URL to another level carry the wrong `levelId` metadata (not used for XP).
* `VocabStudy` would crash for a unit with zero words (`w.id`) — risk for future empty containers (currently all units have vocabulary).
* `window.history` back logic may leave the app on first deep-link entry (low).
* No authentication/authorization/cloud: by design for MVP; progress is local-only and can be edited or lost by clearing browser storage (documented; not a bug, but a product limitation). No server-side validation/backup.
* `PWA` manifest uses absolute `/` scope/start_url; hosting under a subpath would need adjustment (deployment risk; not tested).
* No database; no API integration yet; `TutorService` and analysis interfaces are ready for backend swap.

**Evidence:** `src/storage/*`, `src/progress/*`, `src/app/store.tsx`, `package.json`, `tsconfig.json`, `.github/workflows/ci.yml`, `git ls-files`, `scripts/check-boundaries.mjs`; command results.

### B17. Performance

**Measured build (production, `npm run build:ci`):**

| Asset | Raw | Gzip |
|---|---:|---:|
| `assets/index-*.js` | 733.61 kB | 255.90 kB |
| `assets/index-*.css` | 48.56 kB | 10.39 kB |
| `assets/a2-content-*.js` | 893.89 kB | 333.61 kB |
| `assets/b1-content-*.js` | 1,442.46 kB | 544.37 kB |

Vite reports chunks >500 kB warning.

**Findings:**
* **Home loads all available levels**: `HomeScreen.tsx:23-29` calls `loadLevelContent` for every available level not yet loaded (A2 and B1 for RU/KY). Browser reload on `/` requested both `/src/data/a2/a2-content.ts` and `/src/data/b1/b1-content.ts` in dev; production equivalents are the 894 kB + 1.44 MB chunks. Initial Home visit is ~3.07 MB raw / ~1.13 MB gzip JS for RU/KY (plus CSS) — high for mobile.
* **No route/feature code splitting**: `App.tsx` statically imports all screens/features; only the two level data modules are dynamic. Main bundle is 733.61 kB despite A1 data being the only A1 content.
* **ReadingView**: for each word, `lookup()` twice per render (`ReadingLab.tsx:89-92`), scanning glosses and all vocabulary (`allVocabulary` 3,981 items after all levels load); re-rendered on every word selection; O(words × vocabulary).
* **VocabularyScreen** renders 1,450 (A2) / 1,380 (B1) word rows at once with no virtualisation; DOM/text body measured ~44 kB for A2.
* **A1 data in main**: A1 vocabulary 225 kB source, grammar 59 kB, reading 44 kB, merksaetze 29 kB etc. contribute to main bundle size; A2/B1 data are lazy but still all-or-nothing per level.
* **PWA precache** includes all ~0.5 MB of public brand images on install (including 512 px icons), though only avatar/hero are used during learning.
* Positive: mascot images use WebP srcset and lazy loading; content is static typed data (no runtime parsing of content); lazy level load has loading/failure states.

**Evidence:** `npm run build:ci` output, `src/screens/HomeScreen.tsx:23-29`, `src/app/App.tsx` imports, `src/features/reading/ReadingLab.tsx:89-92`, `src/screens/VocabularyScreen.tsx`, `scripts/pwa/vite-plugin.ts`; browser resource entries.

### B18. Testing and QA infrastructure

**Works:**
* 134 Vitest files / 3,468 tests, jsdom + Testing Library; coverage config for pure modules; storage fuzzing; PWA unit tests; content-validator tests; B1 unit integration tests (including real app render); regression baselines.
* Content validation pipeline with schema, references, localization parity, CEFR heuristics, answer distribution, B1 profile; boundary report; PWA build artifact tests; CI workflow runs typecheck, lint, format:check, test, content:validate, boundaries:report, build:ci, npm audit.

**Broken / missing:**
* Current failures: 12 tests in 8 files (section E) and 40 unformatted files; CI test step would fail. Tests were partially updated in the Merksätze commit but not after the B1 vocabulary commit; several tests encode outdated assumptions (empty A2, 16 grammar-only A1 v2 units, biased A1 source options, old reading/option counts, legacy word counts).
* No Playwright/E2E or visual regression tests are configured in the repository (`package.json` has no Playwright; `tests/` only Vitest/jsdom). `.playwright-mcp` contains only captured logs/screens from earlier manual sessions, tracked accidentally.
* No automated responsive/accessibility/contrast/lighthouse checks; no real-device audio/TTS test; no PWA offline end-to-end test in repo.
* Several recently identified bugs (Home `/learn/topic/undefined`, fallback listening/speaking, Articles A2 blank, duplicate quiz options, unit IDs) are not covered by tests.
* Existing content validator does not flag hidden legacy leakage, duplicate vocabulary headwords, duplicate quiz options, or unit display-number inconsistencies (authoring result 0 errors/0 warnings).

**Evidence:** `.github/workflows/ci.yml`, `vitest.config.ts`, `tests/`, `package.json`; test run output; `content:validate` output.

---

## C. Findings Register

**Type** distinguishes **Confirmed** (observed in code/data/browser/tests) from **Risk** (potential/conditional, not reproduced as a live defect).

| ID | Category | Severity | Type | Description | Evidence | Impact | Recommendation |
|---|---|---|---|---|---|---|---|
| AUD-001 | Technical / QA | High | Confirmed | Test suite is red: 12 failing tests in 8 files; format check fails on 40 files. | `npm test`: 8 failed files / 126 passed, 12 failed tests / 3,456 passed; `npm run format:check`: 40 files; failing files listed in section E; `.github/workflows/ci.yml` runs both. | CI cannot pass; releases are unverified; developers cannot distinguish new breakage from known noise. | Fix stale tests/expectations against current content (or revert content changes until reconciled), run Prettier on the configured scope, make `npm test` + `format:check` green before merging. |
| AUD-002 | Functional | High | Confirmed | Home "Continue Learning" includes a Grammar step even when the current unit has no grammar concept; link is `/learn/topic/undefined` → NotFound. | `HomeScreen.tsx:44-49` (unconditional grammar step, `to: /learn/topic/${conceptId}`); `unit.grammarIds` empty for 21/38 A1 and 30/43 A2 visible units; `/learn/topic/undefined` renders NotFound (browser). | Learners following Continue can hit a dead-end instead of the next real activity (after vocabulary is completed). | Omit the grammar step when `unit.grammarIds` is empty (like listening/speaking); add a test for units 102/202. |
| AUD-003 | Functional | High | Confirmed | Home resume falls back to the first level's listening/speaking (and generic tests) when the current v2 unit has none; steps point to unrelated legacy units. | `HomeScreen.tsx:38-39` (`listeningForUnit(unit.id)[0] ?? listeningOf(unitLevel)[0]`, `speakingIndex.get(...) ?? speakingOf(unitLevel)[0]`); simulation: A1 102→`li01`(u1)/`restaurant`(u4); A2 201→`a2-li-11-01`(u11)/`a2-sp-11-01`(u11); B1 301→`b1-li-21-01`(u21)/`b1-sp-21-01`(u21); step 05 test generic `/practice/tests`. | Continue suggests completing another (hidden) unit's activities; wrong completion keys; progress for the current unit stays incomplete. | Render a step only when the current unit owns the content; never substitute another unit's activity; show an explicit "more content coming" state or skip. |
| AUD-004 | Functional | High | Confirmed | Grammar completion attribution uses the legacy concept-owning unit unless `?unit=` is present; Home and Grammar Lab links omit `?unit=`. | `TopicScreen.tsx:48-49,56-59`; `HomeScreen.tsx:46` (`to: /learn/topic/${conceptId}`); `UnitScreen.tsx:31` includes `?unit=`; `/learn/topic/regular-verbs` shows `Юнит 3 · A1`; concept `regular-verbs` is unit 3 (legacy), visible unit 103 should get `103:grammar`; same for 13 A2 links (legacy units 11–20). | Finishing a lesson from Home/Grammar Lab credits the hidden legacy unit (`3:grammar`), not the visible unit (`103:grammar`/`201:grammar`); learners may never complete visible grammar sections. | Resolve the target unit from the visible curriculum (unit owning the concept via `grammarIds`) or persist the chosen unit; include `?unit=` in Home/Grammar Lab links when a concept is referenced by a visible unit; add completion tests. |
| AUD-005 | Content / Functional | High | Confirmed | Hidden legacy units' content is still reachable, listed and mixed into visible learner flows. | Data: A1 legacy units 2–10 hold 203 vocab, 191 exercises, 19 listening, 9 writing, 9 speaking, 16 grammar concepts, 9 tests; A2 legacy 11–20 hold 377 vocab, 80 exercises, 27 grammar, 20 listening, 10 writing, 10 speaking, 10 tests, 20 readings; B1 legacy 21–32 hold 480 vocab, 120 exercises, 29 grammar, 24 listening, 29 writing, 12 speaking, 12 tests, 24 readings, level test. Browser: `/learn/unit/2|11|21` render; A2 TestsList shows 10 unit tests 11–20; A2 vocab 1,450 rows / chips 1–43; A1 tests list shows unit-2…10; Grammar Lab A2 lists 27 legacy concepts; direct `/practice/tests/unit-2` works. | Curriculum integrity broken: learners see/answer content outside the visible 38/43/36 curriculum; SRS and progress pools include hidden words; tests target invisible units. | Treat legacy content consistently: either exclude hidden-unit items from all visible selectors (vocab/listening/writing/speaking/tests/grammar/question pools) or expose them as an explicit "legacy/extra" section with clear UX; add visible-unit filters to selectors and tests. |
| AUD-006 | Content | High | Confirmed | Visible curriculum-v2 units are largely incomplete in skill sections after the November additions. | Coverage per visible unit (data script): A1 38 units: vocab 38, grammar 17, merksatz 38, listening 1, reading 38, speaking 1, writing 1, review 38, test 1; A2 43: vocab 43, grammar 13, merksatz 43, listening 0, reading 43, speaking 0, writing 0, test 0, exercises 0; B1 36: vocab 36, grammar 36, merksatz 36, listening 0, reading 36, speaking 0, writing 0, test 0, exercises 288. Average sections 4.55 / 4.30 / 5.00 of 9. Browser unit 201/301 show 4 empty sections (`listening`, `speaking`, `writing`, `test`). | Visible units are "hollow" for the majority of skills; progress denominators omit missing skills (meaning 100% is achievable without listening/speaking/writing/tests); product promise of a complete curriculum is not met. | Author missing sections/tests for visible v2 units or explicitly downgrade/limit level visibility and progress wording until complete; define a per-level coverage gate in the validator. |
| AUD-007 | Performance | High | Confirmed | Home requests all available level chunks on first load; large main bundle; no route splitting. | `HomeScreen.tsx:23-29` loads A2+B1 for RU/KY; build:ci sizes index 733.61 kB / gzip 255.90, A2 893.89/333.61, B1 1,442.46/544.37 (sum ≈3.07 MB / 1.13 MB gzip); browser resource entries on `/` include both lazy modules; `App.tsx` static imports all screens; Vite >500 kB warning. | Slow first load on mobile/3G; unnecessary data transfer for A1 learners (A2/B1 chunks downloaded before they are opened). | Load journey data lazily/on demand or compute level pct without loading all content; split routes/features with dynamic imports; reduce main bundle; add a bundle-size budget/check. |
| AUD-008 | Content | High | Confirmed | Duplicate vocabulary headwords within visible units split into independent items with conflicting metadata. | Data script: A1 visible 948 items, 170 duplicate case-sensitive groups affecting 388 entries (e.g. `sie` 102/123/126, `sein` verb vs possessive v1-23/v116-22, `sprechen` v1/v105/v109); A2 visible 1,073 items, 97 groups / 215 entries (e.g. `Veränderung` 201/229/242); 34 groups per level conflict on ru/ky/POS. | Same word is learned/credited/SRS-tracked multiple times; conflicting translations confuse learners; vocabulary list is cluttered. | Deduplicate visible vocabulary (one canonical item per lemma+meaning, cross-reference units), or make shared items with multi-unit links; add duplicate detection to content validator. |
| AUD-009 | Content / Assessment | Medium | Confirmed | Duplicate translations produce duplicate quiz options and ambiguous answers; duplicate React keys. | Data: duplicate translation values within same POS: A1 220 groups (max 6), A2 136 (max 6), B1 46 (max 3); simulated `vocabQuestion` generation: 17 A1 / 10 A2 / 3 B1 questions with duplicate option text; 12/5/1 with >1 option equal to the answer; `QuizRunner` `key={o}` and `normalize(opt) === normalize(q.answer)` mark any matching option correct. | Learners can see two identical options; clicking a "wrong" duplicate can be scored correct; React key warnings. | Exclude distractors whose normalized text equals the answer or another option; add a question-level generation guard/test; clean duplicate translations. |
| AUD-010 | Localization | Medium | Confirmed | Kyrgyz localization has widespread visible Russian fallbacks and hardcoded strings; pluralization wrong. | `i18n` script: 72/320 RU keys identical in KY (`profileTitle`, `resetData`, `dataLocal`, `theme*`, `noData`, `weekActivity`, `vocabStages`, `badges`, `nav_practice/grammar/profile`, `sk_grammar/spelling/style`, etc.); validator release INFO 766/846 grammar+exercise L10n strings lack KY; all 20 A1 grammar concepts lack example/dialogue/speakPrompt KY; hardcoded RU in `Labs.tsx:157,193,229-230,289`, `TutorChat.tsx:49`, `tutor.ts`, `analysis.ts:41,43,90,95-98,115`, `WordCard.tsx:129`, `questions.ts:196,210,241`; English "Grammar Lab/Reading Lab/Writing Lab/Listening Lab/Speaking Lab", "Back", "Close", "XP", "Lv"; browser KY screens show "Пока нет данных — пройдите первое упражнение", "АКТИВНОСТЬ НЕДЕЛИ", "СЛОВА ПО СТАДИЯМ", Russian category chips, Russian "Профиль"/data messages; "23 слов", "5 Примеры". | Kyrgyz learners see mixed Russian/English interfaces and wrong grammar; the localization promise is not met; native-review gate not met. | Complete KY dictionary overrides, replace hardcoded strings with dictionary/content keys, use pluralization helpers, add a validator/CI ratchet for untranslated values and hardcoded strings; native review before release. |
| AUD-011 | Functional | Medium | Confirmed | A2 "Articles training" (`/practice/articles`) is a dead blank page. | A2 exercises contain 0 `article` type (`articlesOf('A2')` empty); `ArticlesScreen` builds `articleDrill(10, ..., 'A2')` → `[]`; `QuizPage` returns `null` when questions empty (no empty state). Browser `/practice/articles` with A2 active: header + one sentence, no quiz, no button. | Learners following the Practice tile see a broken screen with no way forward. | Hide/disable the tile or show an explicit "available at A1" message; make `QuizPage`/`ArticlesScreen` render an empty state; add tests for each level. |
| AUD-012 | Functional | Medium | Confirmed | Vocabulary study and spoken word practice do not update SRS/mastery; new words cannot be reviewed. | `VocabStudy` only calls `attempt.finish` (`UnitScreen.tsx:169`); `WordCard.onHeard` only `attempt.finish` (`WordCard.tsx:26-34`); `answerVocab` is called only from `QuizRunner` (`QuizRunner.tsx` `finishQuestion`); `dueWordIds` requires `seen>0`. Browser after vocabulary study: stages remain new/due 0. | Completing a unit's vocabulary does not create mastery or due reviews; "Review" says no due words; SRS is disconnected from the main vocabulary-learning step. | Call `answerVocab` (or a dedicated "mark learned/review" action) from `VocabStudy` and WordCard self-check; define initial SRS state on first study; test stage transitions. |
| AUD-013 | Functional | Medium | Confirmed | Writing responses are not saved or persisted anywhere. | `WritingEditor` uses `useState('')` (`WritingLab.tsx:46`); no storage write, no draft history; navigating away/reload loses text; only the attempt/completion and heuristic scores persist. | Learners lose written work; no way to return to a draft or review writing progress; contrary to "Saving user responses" requirement. | Persist a per-task draft (and optionally submitted text) in the progress/storage model with validation/caps; restore on revisit; add tests. |
| AUD-014 | Functional / Accessibility | Medium | Confirmed | Without TTS or a German voice, listening exercises have no transcript before the questions; audio-unavailable notice is stripped. | `ListeningPlayer` disables Play when `!ttsSupported()`; phases are listen→questions→transcript; transcript only after `onDone`; `qs` maps `audio: undefined` (`ListeningLab.tsx:64`), so `QuizRunner`'s `audioUnavailable` branch never triggers; no German-voice check in player. | Learners on devices without German TTS cannot hear the dialogue and cannot read it before answering; exercise is effectively unusable. | In the listen phase show a warning and allow opening the transcript (or a "no audio: read the dialogue" fallback); use `germanVoiceStatus()`; keep the audio-unavailable notice in questions when audio is unavailable. |
| AUD-015 | Functional / Assessment | Medium | Confirmed | No multiple-choice/multi-select question support; fill questions are option buttons; answer matching has no alternate answers/umlaut folding. | `Question.type` in `questions.ts:28-50`; `QuizRunner.tsx` options map and fill branch; data check: all current fill exercises have options (0 missing), so no crash today; `normalize` in `utils/text.ts` lowercases/strips punctuation only. | Task requirement "Single-choice and multiple-choice support" is unmet; future free-text/alternate-answer content cannot be rendered or accepted. | Add explicit question type(s) and multi-select/free-text rendering with normalized comparison options; add tests. |
| AUD-016 | Content / QA | Medium | Confirmed | Release validation fails with 67 errors; authoring has 166 review flags; A2 has no level test; CEFR/locale reviews missing. | `npm run content:validate:release`: 67 errors (44 `release-gate-review`, 22 `cefr-signoff-missing`, 1 `unit-minimum A2`), 99 review flags; authoring: 0 errors, 0 warnings, 166 review flags (44 beta-review-pending, 22 cefr-signoff-missing, 14 curriculum-decision-open, CEFR structure flags genitiv/relativsatz/konj-b1/etc., 11 l10n-ky-equals-ru-short, 9 b1-expert-review-pending, 2 sentence length); INFO: 766/846 grammar+exercise l10n missing KY; A2 no placement. | Levels cannot be released as stable; CEFR and Kyrgyz/Russian quality claims are unverified; A2 assessment missing. | Keep beta labels; schedule expert CEFR + native RU/KY review; author A2 level test; resolve open decisions and structural flags; only run release validation after gates are met. |
| AUD-017 | UI / Content | Medium | Confirmed | Internal unit IDs (102–138, 201–243, 301–336) are displayed to learners in many places while other screens use display numbers 01–38/01–43/01–36. | `HomeScreen.tsx:49,77` (`Юнит 301`, `A2 · Юнит 201`); `UnitScreen.tsx:173` (`Юнит 102`); `ReadingLab.tsx:35,81`, `ListeningLab.tsx:41,102`, `WritingLab.tsx:33` show raw `unit`; `PracticeScreens.tsx:92`; contrast `UnitScreen.tsx:47` and `TopicScreen.tsx:78` use `unitNumber`. Browser Home showed "B1 · Юнит 301", Unit screen showed "ЮНИТ 01". | Confusing numbering; "Юнит 301" looks like a missing unit; inconsistent with curriculum (unit 01–36). | Use `unitNumber(unit)` (and subtitle helper) everywhere; add tests for v2 unit displays. |
| AUD-018 | Localization / UX | Medium | Confirmed | Level names are Kyrgyz-only in all three interface languages, including politically/historically odd "Ленин чокусу". | `src/features/progress/journey.ts:137-144`: all `ru`/`ky`/`de` values are identical Kyrgyz strings (`Мугалим чокусу`, `Жигит чокусу`, `Корумду чокусу`, `Хан-Теңири`, `Ленин чокусу`, `Жеңиш чокусу`); browser RU/DE Home and Learn show these. | Russian/German users see untranslated, potentially inappropriate names; localization completeness issue. | Provide proper RU/DE/KY names (or neutral mountain names) and review with product/native speakers; localize in dictionaries/content. |
| AUD-019 | Localization / UX | Medium | Confirmed | German interface is offered for A1 but learning glosses/examples remain Russian/Kyrgyz and some UI text is mixed. | Browser after switching to Deutsch: `/vocabulary` rows "Hallo привет • Guten Morgen доброе утро"; `/learn/topic/akkusativ` shows "Ich möchte einen Kaffee. Я хотел бы кофе."; `availableLevels('de')` returns A1 only; `ExampleList` A1 always shows `e.ru`; `WordCard` A1 shows `ru / ky`. | German-interface learners get German UI but Russian/Kyrgyz definitions, reducing usability; the "de" locale is UI-only by design but not disclosed in the UI. | Either hide German interface until an explanation language is available, or add German glosses/notes for A1, or show an explicit explanation-language selector/notice. |
| AUD-020 | Localization / Content | Medium | Confirmed | Russian pluralization and label grammar are wrong in visible UI. | Browser `/learn/unit/1`: "23 слов"; `/learn/unit/1` merksaetze row "5 Примеры"; `UnitScreen.tsx:30` `${count} ${t('words')}`, `:33` `${count} ${t('examples')}`; `words`/`examples` are fixed strings. | Visible grammar errors in the primary Russian UI (and mixed "Примеры" capitalization) undermine quality perception. | Add pluralization helpers (1/2–4/5+ and gender/case) for RU/KY/DE; use "Merksätze" label content separately; add tests for counts 1,2,5,21,22,23,25. |
| AUD-021 | Technical / Content | Medium | Confirmed | Vocabulary and grammar quiz content is polluted by hidden legacy pools; A2 tests list only legacy tests; A2/B1 tests screens have empty level section. | `testsOf('A2')` = 10 unit-11…20; `testsOf('B1')` = 12 unit-21…32 + level-b1; `TestsList` renders `levelTests` empty heading; `vocabularyOf`/`exercisesOf` include legacy; `unitReviewQuestions`/`daily`/`buildTest` draw from those pools. Browser A2 `/practice/tests` 10 cards; A2 `/grammar` 27 legacy concepts. | Assessment coverage does not match visible curriculum; hidden content is tested; visible units have no tests. | Re-scope pools/tests to visible units; add visible v2 tests; filter legacy content out of tests list; document any deliberate legacy section. |
| AUD-022 | Technical / Robustness | Medium | Confirmed | Tutor has shared mutable module state and no error handling around async reply; it is A1-only and Russian-first. | `services/tutor.ts:43` `let pending` module-level (not cleared by `clearTutor`); `TutorChat.tsx:35-46` awaits `tutor.reply` without try/catch/finally (busy stuck on rejection); `services/tutor.ts:100-108` searches only A1 `GRAMMAR` regardless of `ctx.level`; responses/starters Russian. | Cross-session/answers leak; future API implementation can hang the UI; A2/B1 learners get A1 explanations; Kyrgyz users get Russian. | Make tutor state instance/session-scoped and reset on clear; wrap `ask` in try/finally with error UI; scope grammar lookup to active level; localize templates. |
| AUD-023 | Accessibility / UX | Medium | Confirmed | Dialog focus management and reduced-motion gaps; hardcoded English aria labels; small text/targets; horizontal scroll discoverability. | `ui.tsx:110-127` Sheet has no focus trap/move/body lock; `ui.tsx:75,127` aria-label "Back"/"Close"; JS animations in `Labs.tsx` (`el.animate`), smooth scroll `scrollIntoView`/`scrollTo` ignore `prefers-reduced-motion` (only CSS rule at `base.css:234`); 0.68–0.72 rem text; `.btn--sm` 38 px / `.speakbtn--sm` 32 px; CaseLab segmented widgets extend beyond 320–390 viewport inside scroll container; `jsx-a11y` 8 warnings. | Keyboard/screen-reader users can tab into background content, motion-sensitive users still see JS animations, small text is hard to read, mobile users may not notice off-screen tabs. | Add focus trap/restore + inert background + body lock to Sheet; honor reduce-motion in JS (`matchMedia`) and smooth scroll; localize aria labels; raise small text/targets; add visible scroll affordance or wrap grammar controls; fix lint warnings. |
| AUD-024 | Content / Docs | Medium | Confirmed | Documentation and comments contradict the code; previous content counts/audit are stale and the 2,923-entry claim cannot be reproduced (closest current metric: 2,921 visible-unit vocabulary; 5,740 total content records). | Current counts: vocabulary 3,981; + grammar 112 + exercises 1,184 + listening 65 + reading 161 + speaking 33 + writing 49 + merksatze 117 + tests 38 = 5,740 entries (plus 100 why notes, 22 final tests); README says "progress stored locally `bilup-deutsch:v1`" (line 73), "A2–C1 locked" (line 81), "content-validate SKELETON" (line 20), PWA "not cached" (line 30) — all outdated; `src/data/b1/registry.ts:6-13` says B1 planned/empty while `course.ts` status beta and 36 units have content; PWA install message says lessons require internet (`src/pwa/messages.ts:28`) though A1 is bundled and lazy chunks are cached; `docs/BILUP_CONTENT_AUDIT_A1_C2.md` (2026-11-23) describes v2 units as empty, which was superseded by commits 2026-11-24/25. | Misleads maintainers/reviewers; 2,923 figure is not a valid basis for content-volume reporting; stale docs may cause wrong decisions. | Update README, registry/content comments, PWA copy and prior audit status; record the exact current counts and the date/commit of measurement; remove/archive outdated reports with a notice. |
| AUD-025 | Process / Repository | Low | Confirmed | 5.4 MB of temporary/generated artifacts are committed at the repository root. | `git ls-files`: 86 `.playwright-mcp/*` files (including 1.7 MB console log), 19 `docx_extracted/*` files (XML extraction of a docx), `b1-units-extracted.json`; combined ~5,455 KB of 801 tracked files. | Repository bloat, noise in diffs, potential leak of browser logs/URLs, confusing for contributors. | Remove from git and add to `.gitignore`; regenerate if needed in a temp directory outside the repo. |
| AUD-026 | Architecture | Low | Confirmed | Module-boundary check reports 5 upward imports (`features/* → screens/NotFound`) but is report-only. | `npm run boundaries:report`: 5 violations, 0 cycles; `ListeningLab`, `ReadingLab`, `RealLife`, `SpeakingLab`, `WritingLab` import `screens/NotFound.tsx` (rank 4 → 5); `check-boundaries.mjs` exits 0 without `--strict`. | Architectural drift; feature modules coupled to screen layer; CI does not prevent new violations. | Move `NotFound`/shared placeholder to components or a low-rank module; make boundaries check strict in CI. |
| AUD-027 | Functional / UX | Low | Confirmed | Several secondary flows lack retry/reset/cleanup and use expensive reload. | `SpeakingSession` retry uses `window.location.reload()` (`SpeakingLab.tsx:220`); `SpeakingSession` `setTimeout` in `next` not cleared (`:120`); `TopicScreen` practice/test no retry; `RealLifeTopic` challenge no retry after wrong answer; `DailyRunner` partial progress lost on reload; `ReadingLab`/`ListeningLab` have proper retry. | Minor friction and potential speech continuing after navigation; inconsistent retry behaviour across modules. | Add in-place reset for speaking session, track/clear timers, add retry to topic/real-life/quiz surfaces, persist daily partial or note it. |
| AUD-028 | Function / Content | Low | Confirmed | Content metadata inconsistencies: duplicate merksatz sentences; duplicate unit title across levels; `pluralOnly` misuse; many nouns lack plural metadata. | A1 duplicate merksatz: "Wie heißt du?" 102/108, "Woher kommst du?" 102/108, "Ich bin neunzehn Jahre alt." 102/104; unit title "Geschichten und Erlebnisse erzählen" in A2 210 and B1 301; `pluralOnly` on `Kinder/Zähne/Haare/Schuhe/Blumen` while `Eltern` (v2-4) is not flagged; nouns without plural: A1 53, A2 109, B1 153; A1 5 nouns without article (Deutsch, Russisch, Kirgisisch, Deutschland, Hamburg — legitimate). | Content quality/deduplication issues; metadata consumers (caseForms, plural display) can be wrong. | Deduplicate merksätze/titles where appropriate; fix pluralOnly flags/plural data; add validator rules for noun metadata completeness. |
| AUD-029 | Functional / UX | Low | Confirmed | Level switching and saved-word count inconsistencies across screens. | `LevelTabs` only on Reading/Listening/Writing/Speaking; `VocabularyScreen`/`GrammarScreen`/`ProgressScreen`/`TestsList` have no level switch; `VocabularyScreen` saved chip uses global `state.saved.length` while list is filtered to active-level `words`. | Extra navigation to change level; saved count can disagree with visible rows. | Place LevelTabs consistently on level-scoped screens; compute saved count per active level or label "all levels". |
| AUD-030 | Testing / QA | Medium | Confirmed | No browser E2E/visual/responsive/a11y automation in the repository; current red tests encode stale expectations. | `package.json` has no Playwright; `tests/` only Vitest/jsdom; `.playwright-mcp` contains only logs; 12 failing tests (AUD-001); bugs above have no regression tests. | Regressions reach main undetected (as happened after the Nov 24/25 content commits); manual QA burden high. | Add targeted Playwright/E2E tests for critical flows (route access, Home Continue, Unit/Topic completion, level switch, PWA offline), visual smoke at breakpoints, and make the test suite baseline green first. |
| AUD-031 | Risk / Functional | Low | Risk | Potential direct-URL crash/blank states for future empty units or tests. | `VocabStudy` accesses `w.id` without a zero-word guard (`UnitScreen.tsx:156-183`); `QuizPage` returns null for empty questions (only `ReviewScreen`/`ArticlesScreen` context; A2 articles reproduces blank); `LevelLoadFailed` retry tested. | Future content gaps could crash or blank; not observed for current units (all have vocabulary). | Guard zero-length lists with explicit empty states in `VocabStudy`, `QuizPage`, `WritingList`, `ListeningList`, `ReadingList`, `SpeakingList`. |
| AUD-032 | Deployment / Risk | Low | Risk | PWA manifest/hosting paths and offline assumptions not verified for subpath deployment; no service worker offline test in repo. | `public/manifest.webmanifest` start_url/scope `/`, icons `/brand/...`; `registerPwa` uses `BASE_URL` for sw/config but manifest is static; `main.tsx`/`sw` tests cover logic only; dev disables SW. | Subpath hosting (e.g. GitHub Pages) could break icons/start_url/scope; offline behavior unverified. | Verify deployment target; make manifest paths relative/configurable; add a production preview offline smoke test. |

---

## D. Prioritized Roadmap

### P0 — Critical / release-blocking

| # | Action | Findings | Complexity |
|---|---|---|---|
| P0-1 | Restore a green baseline: reconcile the 12 failing tests with the new content or revert the inconsistent content changes; run Prettier on configured scope; make `npm test` and `format:check` pass. | AUD-001, AUD-030 | Medium |
| P0-2 | Fix Home "Continue Learning": omit the grammar step when no concept; remove cross-unit listening/speaking/test fallbacks; use `?unit=` for grammar links (or resolve visible unit ownership). | AUD-002, AUD-003, AUD-004 | Small |
| P0-3 | Fix TopicScreen/grammar attribution so finishing a lesson completes the visible unit's `:grammar` key (not legacy unit 3/11 etc.) and back links point to the visible unit. | AUD-004 | Small |
| P0-4 | Resolve hidden legacy content policy: filter legacy units out of visible vocabulary, exercises, listening/writing/speaking, tests, grammar pools and direct routes (or intentionally expose a clearly labelled legacy section). | AUD-005, AUD-021 | Large |
| P0-5 | Fix A2 Articles blank screen and add empty-state guards. | AUD-011, AUD-031 | Small |
| P0-6 | Decide the curriculum scope: either author the missing listening/speaking/writing/tests/exercises for visible A1/A2/B1 units or change the product presentation/progress promise; add validator coverage gates. | AUD-006 | Large |

### P1 — High priority (core functionality & data quality)

| # | Action | Findings | Complexity |
|---|---|---|---|
| P1-1 | Deduplicate visible vocabulary and fix conflicting translations/POS; ensure SRS identity is per canonical lemma/meaning. | AUD-008 | Large/Medium |
| P1-2 | Fix quiz option generation (exclude duplicate/answer-equal distractors) and add tests. | AUD-009 | Small |
| P1-3 | Connect vocabulary study/word practice to SRS mastery and make review of new words possible. | AUD-012 | Medium |
| P1-4 | Persist writing drafts/responses in storage with validation; add restore/cap policy. | AUD-013 | Medium |
| P1-5 | Listening accessibility fallback: transcript before questions when TTS/German voice is unavailable; use `germanVoiceStatus`. | AUD-014 | Small |
| P1-6 | Complete Kyrgyz localization: override all remaining dictionary keys, translate grammar/exercise L10n, replace hardcoded RU/EN strings, fix pluralization; native review. | AUD-010, AUD-018, AUD-020 | Large |
| P1-7 | Performance: stop Home loading all level chunks; lazy-load heavy screens/data; optimize ReadingView lookup (precomputed map/Set) and vocabulary list rendering. | AUD-007 | Medium |
| P1-8 | Content release gates: CEFR sign-offs, RU/KY reviews, A2 level test, open decisions; keep beta labelling until passed. | AUD-016 | Large |
| P1-9 | Add multi-select/free-text question support and robust answer normalization (alternate answers, umlauts/ß). | AUD-015 | Medium |

### P2 — Important improvements

| # | Action | Findings | Complexity |
|---|---|---|---|
| P2-1 | Use `unitNumber` consistently across Home/VocabStudy/Reading/Listening/Writing/Review; add display tests. | AUD-017 | Small |
| P2-2 | Fix level names/localization in `LEVEL_NAMES` and review politically sensitive content. | AUD-018 | Small |
| P2-3 | Clarify/handle German UI content language (explanations, glosses) or gate the locale appropriately. | AUD-019 | Medium |
| P2-4 | Fix `TestsList` per level (no empty headings; visible-unit tests; remove legacy-only lists). | AUD-021 | Small/Medium |
| P2-5 | Harden tutor: session state, error handling, level-scoped content, localization. | AUD-022 | Medium |
| P2-6 | Accessibility: Sheet focus trap/restore, reduced-motion in JS, aria labels, tab semantics, typography/target sizes, grammar scroll affordance, fix lint warnings. | AUD-023 | Medium |
| P2-7 | Update stale docs/README/comments; publish current verified content counts and archive old audits; fix PWA copy. | AUD-024, AUD-019 | Small |
| P2-8 | Add Playwright E2E/visual/responsive/offline tests for critical flows. | AUD-030 | Medium/Large |

### P3 — Optimization and polish

| # | Action | Findings | Complexity |
|---|---|---|---|
| P3-1 | Remove tracked temp artifacts and extend `.gitignore`. | AUD-025 | Small |
| P3-2 | Enforce module boundaries (`--strict` in CI) and move `NotFound` to a shared component. | AUD-026 | Small |
| P3-3 | Add retries/cleanup to Speaking/Topic/RealLife; clean timers; persist or disclose daily partial progress. | AUD-027 | Small |
| P3-4 | Clean merksatz duplicates, unit title duplication, `pluralOnly` misuse, missing plural metadata; validator rules. | AUD-028 | Medium |
| P3-5 | Add consistent LevelTabs/saved counts. | AUD-029 | Small |
| P3-6 | Verify subpath deployment/PWA manifest; add production offline smoke test. | AUD-032 | Small/Medium |
| P3-7 | Add zero-length empty state guards (`VocabStudy`, `QuizPage`, lists). | AUD-031 | Small |

---

## E. Test Results

### Executed commands and results

All commands were run against the unmodified working tree (commit `363390e`), Windows PowerShell 7, Node 22, Vitest 2.1.9, Vite 5.4.21.

| Command | Exit | Result |
|---|---:|---|
| `npm run typecheck` | 0 | `tsc --noEmit` clean |
| `npm run lint` | 0 | 0 errors, 8 jsx-a11y warnings (`ui.tsx:120-121`, `WritingLab.tsx:90,93`, `ProfileScreen.tsx:17,19`) |
| `npm run format:check` | 1 | **40 files** fail Prettier check (e.g. `scripts/content-validate/bundle.ts`, `scripts/content-validate/rules/b1.ts`, numerous `tests/**`, `src/pwa/PwaPrompt.tsx`, `tests/data/a2-vocabulary-*.test.ts`, `tests/navigation/*.test.tsx`) |
| `npm test` | 1 | **134 test files: 126 passed, 8 failed; 3,468 tests: 3,456 passed, 12 failed**; duration 353.01 s |
| `npm run content:validate` | 0 | Authoring: **0 error(s), 0 warning(s), 166 review flag(s)** |
| `npm run content:validate:release` | 1 | Release: **67 error(s), 0 warning(s), 99 review flag(s)** — 44 `release-gate-review`, 22 `cefr-signoff-missing`, 1 `unit-minimum` (A2 level test missing) |
| `npm run boundaries:report` | 0 | 273 files, 984 internal imports; **5 violations**, 0 cycles (report-only) |
| `npm run build:ci` | 0 | `tsc --noEmit && vite build --outDir .tmp-build`: 284 modules; index JS 733.61 kB (gzip 255.90), CSS 48.56 kB (gzip 10.39), `a2-content` 893.89 kB (gzip 333.61), `b1-content` 1,442.46 kB (gzip 544.37); Vite >500 kB warning; built in 4.41 s |
| `npm run check` | not run as one command | Equivalent steps would fail at `npm test` (and `format:check` is not included in `check`; CI runs it separately) |

### Failing tests (all 12)

1. `tests/b1/p1-remediation.test.ts` (2 failed):
   * clause-linking floor: `b1-re-326-01: 2.3255813953488373` expected `>= 3`;
   * RU/KY glossary consistency: expected `['v21-11','v21-27',…(3)]`, got a 374-entry list `['v102-14','v102-19',…(373)]` (stale expectation after A1/A2 v2 vocabulary).
2. `tests/b1/p2-remediation.test.ts` (2 failed):
   * "legacy vocabulary is unchanged and the first thirty-six curriculum-v2 units add 900 words": `Grund: expected true to be false`;
   * `seenIn` check: `Folge` expected `[]` deeply equal, got `['b1-re-335-01','v332-25',…(2)]`.
3. `tests/answer-order.test.ts` (1 failed): "authored source IS biased…" — `firstShare(READING)` expected `> 0.7`, got `0.3421` (A1 reading source is now balanced; validator INFO confirms A1 13/13/12 for reading).
4. `tests/answer-order-ui.test.tsx` (1 failed): ReadingView test — `TestingLibraryElementError: Unable to find a button with name /Продолжить/` (UI flow changed/data updated; test handshake with current reading content is stale).
5. `tests/assessment/learning-localization.test.tsx` (2 failed):
   * A2 vocabulary list (Kyrgyz learner): Russian gloss `"сюрприз"` found in A2 vocabulary output;
   * Home screen with A2 active: expected `'A1 ·'` (old "empty A2" assumption), got A2 unit 201 (`A2 · Бөлүм 201`) — the test predates A2 v2 vocabulary.
6. `tests/navigation/a2-beta-readiness.test.tsx` (2 failed):
   * Unit 201 section rows: expected 8, got 9 (new content added: vocabulary/reading/merksatz sections now render);
   * partial-match unit row count: expected 8, got 5.
7. `tests/progress/level-scoping-empty.test.ts` (1 failed): `currentUnit(doneEverythingInA1).id` expected `110`, got `138` (A1 v2 units 102–138 now have vocabulary, so the last authored A1 unit is 138).
8. `tests/progress/unit-denominators.test.ts` (1 failed): expected `16` A1 v2 grammar-only units with no vocabulary, got `0` (all 37 v2 units now have vocabulary).

### Content validation details

* Authoring review flags (166): `beta-review-pending` 44; `cefr-signoff-missing` 22; `curriculum-decision-open` 14; `cefr-structure-genitiv` 13; `cefr-structure-relativsatz` 12; `l10n-ky-equals-ru-short` 11; `cefr-structure-konj-b1` 10; `b1-expert-review-pending` 9; `cefr-structure-trotzdem` 7; `cefr-structure-passiv-perfekt` 7; `cefr-structure-plusquam` 6; `cefr-structure-konjunktiv1` 5; `cefr-structure-konj2-past` 2; `cefr-sentence-length` 2; `cefr-structure-konj2-vergangenheit` 1; `beta-level-test-missing` 1.
* Release errors (67): 44 `release-gate-review` (A2/B1 RU/KY unit reviews), 22 `cefr-signoff-missing`, 1 `unit-minimum` ("A2: no A2 level test definition (kind 'level')").
* Release INFO: `l10n-coverage grammar+exercises: 766/846 L10n strings have no Kyrgyz text`; `answer-distribution listening A1: 17/17/1` (measured only for legacy A1, shuffled at runtime), A2/B1 balanced; reading A1/A2/B1 balanced; `placement-empty A2`.

### Content counts measured (vite-node scripts against current data)

| Collection | A1 | A2 | B1 | Total |
|---|---:|---:|---:|---:|
| Visible units (`unitsOfLevel`) | 38 | 43 | 36 | 117 |
| Hidden legacy units | 9 (2–10) | 10 (11–20) | 12 (21–32) | 31 |
| Vocabulary (all, including legacy) | 1,151 | 1,450 | 1,380 | 3,981 |
| Vocabulary in visible units | 948 | 1,073 | 900 | 2,921 |
| Grammar concepts (all) | 20 | 27 | 65 | 112 |
| Exercises (all) | 696 | 80 | 408 | 1,184 |
| Exercises in visible units | 505 | 0 | 288 | 793 |
| Listening (all) | 21 | 20 | 24 | 65 |
| Reading (all) | 38 | 63 | 60 | 161 |
| Speaking (all) | 11 | 10 | 12 | 33 |
| Writing (all) | 10 | 10 | 29 | 49 |
| Merksätze (all) | 38 | 43 | 36 | 117 |
| Tests (definitions) | 15 | 10 | 13 | 38 |
| Why notes | 12 | 43 | 45 | 100 |
| Final tests | 0 | 10 | 12 | 22 |
| **Total content entries** (vocab+grammar+exercises+listening+reading+speaking+writing+merksatz+tests, incl. legacy) | 2,000 | 1,713 | 2,027 | **5,740** |

* **Previous claim "2,923 entries" is not reproducible from the current repository**: total vocabulary is 3,981; visible-unit vocabulary is 2,921 (very close to the old figure, but the old figure's definition is not recorded anywhere in the repository); total content records are 5,740 by the broadest consistent count. The claim should be retired or re-defined with an explicit metric (visible vocabulary, all vocabulary, or total records) and a measurement date/commit.
* Visible unit section coverage (units with content / 9 sections): A1 `vocab 38, grammar 17, merksatz 38, listening 1, reading 38, speaking 1, writing 1, review 38, test 1`; A2 `43, 13, 43, 0, 43, 0, 0, 43, 0`; B1 `36, 36, 36, 0, 36, 0, 0, 36, 0`.

### Browser checks (integrated Chromium, dev server `npm run dev -- --host 127.0.0.1 --port 5180 --strictPort`)

* 11 routes (`/`, `/learn`, `/learn/unit/1`, `/learn/unit/102`, `/learn/topic/akkusativ`, `/practice`, `/vocabulary`, `/grammar`, `/progress`, `/profile`, `/practice/tests`) × 6 viewports (320, 360, 390, 768, 1280, 1440): **no document-level horizontal overflow**; the only elements extending beyond the viewport were the horizontally scrollable `.segmented` buttons in `Grammar Lab` at 320–390 px (scroll container `overflow-x:auto`).
* 12 feature routes × 3 viewports (320, 768, 1280): all rendered; no document overflow. A2 `/practice/articles` is a confirmed blank/dead screen.
* Verified in rendered UI: A2 `/learn?level=A2` → 43 units; `/learn/unit/201` → 9 section rows with `listening/speaking/writing/test` empty; A2 `/vocabulary` → 1,450 rows/chips 1–43; A2 `/practice/tests` → 10 legacy unit tests; A2 `/practice/reading` → 63 cards; A2 `/practice/listening` → 20 cards; B1 `/learn?level=B1` → 36 units; B1 `/learn/unit/301` → 9 sections, 4 empty; `/learn/unit/2`, `/learn/unit/11`, `/learn/unit/21` → hidden legacy units load; `/learn/topic/undefined` → NotFound; `/learn/topic/regular-verbs` → "Юнит 3 · A1"; RU/KY/DE switching works; German UI locks A2/B1 direct routes; Kyrgyz UI shows Russian fallbacks and Russian profile texts.
* Content/quiz simulation checks (vite-node): 0 fill exercises without options; 0 invalid answer indices in reading/listening; 0 broken grammar/why/test references; duplicate/option findings as in AUD-008/009.

### Tests/checks not executed

* `npm ci` (dependencies already present; no dependency changes made).
* `npm audit` (network-dependent; not required for this audit).
* `npm run preview` / production PWA offline behaviour (service worker disabled in dev; no browser offline test run).
* Real-device mobile/audio/TTS/speech-recognition checks; screen-reader testing; automated axe/Lighthouse; visual regression.
* No destructive security testing or external-system access was attempted.

---

## F. Final Product Readiness Assessment

### Internal testing

**Assessment: Not ready as a clean baseline — usable only for controlled exploratory testing with known defects.**

Reasons: the repository's own CI would fail (`npm test` 12 failures, `format:check` 40 files, AUD-001); core flows contain reproducible broken paths (AUD-002…004), hidden content leakage (AUD-005) and the A2 Articles dead end (AUD-011). Internal testers can explore A1 unit 1 and individual A2/B1 grammar/vocabulary/reading flows, but any pass/fail signal is compromised until the suite is green and the Home/attribution defects are fixed.

### Closed beta

**Assessment: Not ready — only suitable for a narrow, explicitly supervised A1/A2/B1 beta with known limitations disclosed.**

Reasons: A2/B1 are already marked Beta and visible to RU/KY, but visible v2 units lack listening/speaking/writing/tests (AUD-006), legacy content leaks and duplicates (AUD-005/008), Kyrgyz beta content lacks translation coverage (AUD-010), and the Home resume path can misdirect learners. Closed beta could proceed only after P0 fixes (CI green, home/grammar attribution, hidden-legacy policy, A2 articles) and an explicit beta scope/feedback plan; the existing BetaNotice is a good foundation.

### Public beta

**Assessment: Not ready.**

Reasons: in addition to the closed-beta blockers, public beta would expose 3.07 MB raw JS on first Home load (AUD-007), incomplete KY localization (72 dictionary keys + 766/846 grammar/exercise strings + hardcoded strings), German UI content language mismatch (AUD-019), duplicate quiz options (AUD-009), wrong unit numbering (AUD-017), and missing A2 level test / CEFR reviews (AUD-016). Public beta should wait for P0 and P1 completion plus automated E2E/accessibility coverage.

### Production launch

**Assessment: Not ready.**

Reasons: release validation reports 67 errors and 99 review flags (no CEFR sign-offs, no RU/KY unit reviews, no A2 level test); visible curriculum completeness is far from the 38/43/36 promise; localization/terminology has not passed native review; performance and accessibility work items remain; and the documentation still describes an older state. Production launch requires P0–P2 completion, a green CI gate with release-mode content validation, performance budgets on mobile, and explicit product/CEFR review sign-off.

---

## Appendix — Quick Reference: Verified Command Output Digest

* Typecheck: clean (`EXIT:0`).
* Lint: 0 errors, 8 warnings (`EXIT:0`).
* Format check: 40 files (`EXIT:1`).
* Tests: 8 failed / 126 passed files; 12 failed / 3,456 passed tests (`EXIT:1`, 353.01 s).
* Content authoring: 0 errors / 0 warnings / 166 review flags (`EXIT:0`).
* Content release: 67 errors / 0 warnings / 99 review flags (`EXIT:1`).
* Boundaries: 5 violations, 0 cycles (`EXIT:0`, report-only).
* Build: `index` 733.61 kB (gzip 255.90), CSS 48.56 kB (gzip 10.39), `a2-content` 893.89 kB (gzip 333.61), `b1-content` 1,442.46 kB (gzip 544.37); build success (`EXIT:0`) with >500 kB chunk warning.
* Browser: no document horizontal overflow across 23 route/viewport combinations (11 A1 routes × 6 viewports + 12 feature routes × 3 viewports); verified content counts, hidden-unit routes, A2 blank Articles screen, unit numbering, localization fallbacks, `/learn/topic/undefined` NotFound.
