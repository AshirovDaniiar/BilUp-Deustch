import { A1_MERKSATZE } from '../../data/a1-merksaetze'

/**
 * ISOLATED PROTOTYPE DATA — A1 Unit 102 ("Wer bin ich?"), Merksätze check items. Revision 2 (pedagogical review of the first draft).
 *
 * Every exercise is `machine-proposed`: a DRAFT derived mechanically from the six existing Merksätze of Unit 102. None of it is
 * pedagogically reviewed or approved. No German, Russian or grammar content is invented: every German string an exercise shows is
 * read from the source sentences by index (`de(i)`) or is a single word of one of them, so a change to the source cannot silently
 * diverge from the exercises (the tests compare them). No Russian or Kyrgyz text is used. The ids are prototype ids and are NOT the
 * permanent `msc-` ids of the architecture; nothing here is registered, persisted or counted.
 *
 * Source sentences (index: de):
 *   0 Wie heißt du?            2 Woher kommst du?          4 Wie alt bist du?
 *   1 Ich heiße Aibek.         3 Ich komme aus Kirgisistan. 5 Ich bin neunzehn Jahre alt.
 *
 * REVIEW OF THE FIRST DRAFT (what changed and why)
 *   - Three "question → answer" items (old 1–3) tested one skill three times and were solvable by elimination → reduced to ONE
 *     question → answer item (the "woher" pair) plus ONE reversed item (answer → question), which asks for a different thing.
 *   - The cloze "aus" (old 4) had implausible distractors ("Jahre", "alt"); the source has no second preposition, so it was dropped
 *     instead of being filled with unrelated words.
 *   - The Russian-translation item (old 5) was dropped: it tests recognising a Russian line, not German competence.
 *   - New: three verb-form items. The source itself contains the contrast ich/du for three verbs (heiße/heißt, komme/kommst,
 *     bin/bist). Every distractor is a REAL form from another source sentence: either the same verb with the wrong person ending or
 *     a different verb, both of which make the sentence ungrammatical in context. No rule is stated; the learner chooses a form.
 *   - "bin" is never offered as a distractor for "Ich ___ aus Kirgisistan." and "bist" is not offered for "Woher ___ du?", because
 *     "Ich bin aus Kirgisistan." and "Woher bist du?" are also correct German and the answer would be ambiguous.
 */

export type PrototypeStatus = 'machine-proposed'
export type PrototypeKind = 'response-choice' | 'question-choice' | 'verb-form-choice'

export interface PrototypeOption {
  text: string
  correct: boolean
}

export interface PrototypeExercise {
  /** prototype id, never a permanent identity */
  id: string
  status: PrototypeStatus
  kind: PrototypeKind
  /** the language skill the item is meant to test (for reviewers; not shown to learners) */
  skill: string
  /** indices into the six source sentences this exercise is derived from */
  sourceIndices: number[]
  /** the instruction shown to the learner (task type only; no new content) */
  instruction: string
  /** the prompt: a source sentence, or a source sentence with one word hidden as `___` */
  prompt: string
  /** exactly three options in a FIXED order; exactly one is correct */
  options: PrototypeOption[]
  /** for reviewers: how the exercise was derived and why it is useful at A1 (not shown to learners) */
  derivation: string
}

const UNIT = 102
const source = A1_MERKSATZE.find(u => u.unit === UNIT)
if (!source || source.sentences.length !== 6) throw new Error('prototype: Unit 102 must have exactly six Merksätze')
const sentences = source.sentences
const de = (i: number): string => sentences[i].de

/** the sentence `i` with its word `word` hidden; the word must occur exactly once in it */
const blank = (i: number, word: string): string => {
  if (de(i).split(word).length !== 2) throw new Error(`prototype: "${word}" must occur exactly once in source sentence ${i}`)
  return de(i).replace(word, '___')
}

const PICK_ANSWER = 'Welche Antwort passt? / Какой ответ подходит?'
const PICK_QUESTION = 'Welche Frage passt zur Antwort? / Какой вопрос подходит к ответу?'
const PICK_FORM = 'Welche Form passt? / Какая форма подходит?'

export const UNIT_102_EXERCISES: readonly PrototypeExercise[] = [
  {
    id: 'proto-102-1',
    status: 'machine-proposed',
    kind: 'response-choice',
    skill: 'Understanding the question word "Woher" and choosing the fitting answer',
    sourceIndices: [2, 3, 1, 5],
    instruction: PICK_ANSWER,
    prompt: de(2),
    options: [
      { text: de(1), correct: false },
      { text: de(3), correct: true },
      { text: de(5), correct: false },
    ],
    derivation:
      'Question→answer pair of the source (2 → 3). The distractors are the source answers to the other two questions (1, 5): complete correct German sentences that answer a different question, so exactly one fits "Woher kommst du?". Useful at A1: the first thing a learner must do in a conversation is to hear which question word is asked. Limitation: a learner who knows the other two answers can solve it by elimination.',
  },
  {
    id: 'proto-102-2',
    status: 'machine-proposed',
    kind: 'question-choice',
    skill: 'Recognising from a German statement which question it answers (here: age, "Wie alt")',
    sourceIndices: [5, 4, 2, 0],
    instruction: PICK_QUESTION,
    prompt: de(5),
    options: [
      { text: de(2), correct: false },
      { text: de(0), correct: false },
      { text: de(4), correct: true },
    ],
    derivation:
      'The REVERSE of a question→answer pair (answer 5 → question 4). The distractors are the other two source questions (2, 0). It tests a different thing from exercise 1: the learner starts from the information given ("neunzehn Jahre alt") and must name the question that asks for it, which needs "alt" ↔ "Jahre alt". Useful at A1: understanding what a statement is an answer to.',
  },
  {
    id: 'proto-102-3',
    status: 'machine-proposed',
    kind: 'verb-form-choice',
    skill: 'Verb form after "ich": "heiße" (not "heißt" and not "kommst")',
    sourceIndices: [1, 0, 2],
    instruction: PICK_FORM,
    prompt: blank(1, 'heiße'),
    options: [
      { text: 'heiße', correct: true },
      { text: 'kommst', correct: false },
      { text: 'heißt', correct: false },
    ],
    derivation:
      'Source sentence 1 with "heiße" hidden. "heißt" (from sentence 0) is the SAME verb with the "du/er" ending, the most plausible wrong choice; "kommst" (from sentence 2) is another verb with the "du" ending. Neither gives a correct German sentence after "Ich … Aibek". Useful at A1: matching the verb ending to the pronoun in the learner\'s very first sentence.',
  },
  {
    id: 'proto-102-4',
    status: 'machine-proposed',
    kind: 'verb-form-choice',
    skill: 'Verb form after "ich": "komme" (not "kommst" and not "heiße")',
    sourceIndices: [3, 2, 1],
    instruction: PICK_FORM,
    prompt: blank(3, 'komme'),
    options: [
      { text: 'heiße', correct: false },
      { text: 'kommst', correct: false },
      { text: 'komme', correct: true },
    ],
    derivation:
      'Source sentence 3 with "komme" hidden. "kommst" (sentence 2) is the same verb with the "du" ending; "heiße" (sentence 1) is a verb with the correct "ich" ending but the wrong meaning in "… aus Kirgisistan". "bin" is deliberately NOT offered because "Ich bin aus Kirgisistan." is also correct German. Useful at A1: choosing the right verb AND the right ending together.',
  },
  {
    id: 'proto-102-5',
    status: 'machine-proposed',
    kind: 'verb-form-choice',
    skill: 'Verb form after "du": "bist" (not "bin" and not "heißt")',
    sourceIndices: [4, 5, 0],
    instruction: PICK_FORM,
    prompt: blank(4, 'bist'),
    options: [
      { text: 'bin', correct: false },
      { text: 'bist', correct: true },
      { text: 'heißt', correct: false },
    ],
    derivation:
      'Source sentence 4 with "bist" hidden. "bin" (sentence 5) is the same verb with the "ich" form, the most plausible wrong choice; "heißt" (sentence 0) has the correct "du" ending but is the wrong verb in "Wie alt … du?". Useful at A1: "sein" with du/ich is one of the first irregular verbs the learner meets.',
  },
]

/** reviewer-facing limitation notes (not shown to learners) */
export const UNIT_102_LIMITATIONS: readonly string[] = [
  'Only six sentences exist. Exercise 1 can be solved by elimination; only one item is a real question→answer item.',
  'Exercises 3–5 test the same skill (verb ending after ich/du) on three different verbs; they are practice of one skill, not three skills. A human may prefer to keep only two.',
  'Cloze items on "Wie ___ du?" (heißt/bist) and "Woher ___ du?" (kommst/bist) with "bist" as a distractor were not built: "Wie bist du?" and "Woher bist du?" are also valid German.',
  'The source has no second preposition, no article, no noun-gender material and no word-order variation, so no item on "aus", on articles or on word order is possible without inventing content.',
  'No Russian or Kyrgyz text is used; a learner who does not read German cannot solve any item. The instructions are bilingual only because the previous draft already was.',
  'All items remain machine-proposed; no pedagogical or language review has taken place.',
]
