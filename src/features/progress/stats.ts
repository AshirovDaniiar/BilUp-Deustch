import {
  currentConceptIds,
  currentUnitIds,
  isSectionAvailable,
  isUnitKnown,
  requiredSectionsOf,
  unitHasContent as availabilityHasContent,
  unitSectionProgress,
} from '../../data/availability'
import { unitIdentitiesOf } from '../../data/registry/selectors'
import { CEFR_LEVELS } from '../../data/registry/types'
import type { SectionId } from '../../data/units'
import { allVocabulary, grammarIndex, levelOfUnit, unitsOfLevel, vocabularyIndex, vocabularyOf } from '../../data/catalog'
import { DEFAULT_LEVEL, resolveActiveLevel } from '../../data/course'
import type { LanguageLevel, LearningUnit, MasteryStage, Mistake, SkillName, UserProgress } from '../../data/types'
import { isDue, stageOf, STAGES } from '../../services/srs'
import { currentWeek, streakOf } from '../../utils/date'
import { pct } from '../../utils/text'
import type { TKey } from '../../i18n'
import type { JourneyLevelSpec } from './journey-peak'

export const SKILLS: SkillName[] = ['vocabulary', 'grammar', 'listening', 'reading', 'writing', 'speaking']
const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null)

/** Average of the 8 most recent results per skill; null when never practised. */
export const skillPct = (s: UserProgress, k: SkillName) => avg(s.scores[k].slice(-8))

/**
 * The level the learner is working in. The stored preference is never rewritten; a planned/unknown level simply cannot be active
 * (see resolveActiveLevel). Application code passes this to every level-scoped function below.
 */
export const activeLevel = (s: UserProgress): LanguageLevel => resolveActiveLevel(s.level, s.lang)

// Level-scoped functions take the level as an explicit last parameter. The default (DEFAULT_LEVEL = A1) keeps the pre-A2 call style
// meaning "A1" — it is NOT "whatever content exists". Application code must always pass the level (enforced by a test).

export function stageCounts(s: UserProgress, level: LanguageLevel = DEFAULT_LEVEL): Record<MasteryStage, number> {
  const out = Object.fromEntries(STAGES.map(x => [x, 0])) as Record<MasteryStage, number>
  for (const v of vocabularyOf(level)) out[stageOf(s.mastery[v.id])]++
  return out
}

export const dueWordIds = (s: UserProgress, level: LanguageLevel = DEFAULT_LEVEL) =>
  vocabularyOf(level)
    .filter(v => isDue(s.mastery[v.id]))
    .map(v => v.id)
export const masteredCount = (s: UserProgress, level: LanguageLevel = DEFAULT_LEVEL) =>
  vocabularyOf(level).filter(v => ['strong', 'mastered'].includes(stageOf(s.mastery[v.id]))).length
/** Strong/mastered words over every level — for global achievements (badges), not for level progress. */
const masteredAcrossLevels = (s: UserProgress) =>
  allVocabulary.filter(v => ['strong', 'mastered'].includes(stageOf(s.mastery[v.id]))).length

/**
 * Level a stored mistake belongs to, derived from ids it already carries (no stored level, so no migration).
 * Article drills resolve through the word, everything else through its grammar concept. Evidence that cannot be resolved
 * (legacy refs) belongs to DEFAULT_LEVEL — which is how every mistake has always been treated.
 */
const levelOfMistake = (m: Mistake): LanguageLevel => {
  const concept = m.concept ? grammarIndex.get(m.concept) : undefined
  const word = m.kind === 'article' ? vocabularyIndex.get(m.ref.replace('art-', '')) : undefined
  const unit = word?.unit ?? concept?.unit
  return (unit !== undefined ? levelOfUnit(unit) : undefined) ?? DEFAULT_LEVEL
}
const mistakesOf = (s: UserProgress, level: LanguageLevel) => s.mistakes.filter(m => levelOfMistake(m) === level)

/** Concepts with repeated recent mistakes, worst first. */
export function weakConcepts(s: UserProgress, min = 2, level: LanguageLevel = DEFAULT_LEVEL) {
  const counts: Record<string, number> = {}
  for (const m of mistakesOf(s, level).slice(-80)) if (m.concept) counts[m.concept] = (counts[m.concept] ?? 0) + 1
  return Object.entries(counts)
    .filter(([, n]) => n >= min)
    .sort((a, b) => b[1] - a[1])
    .map(([id, n]) => ({ id, n }))
}

export function articleConfusion(s: UserProgress, level: LanguageLevel = DEFAULT_LEVEL) {
  const recent = mistakesOf(s, level)
    .slice(-40)
    .filter(m => m.kind === 'article')
  return { count: recent.length, ids: recent.map(m => m.ref.replace('art-', '')), active: recent.length >= 3 }
}

/**
 * Which sections a unit REQUIRES (V-06, 08 P1 scope (6)): the required-sections manifest (src/data/availability), NOT the content that happens to exist.
 * The manifest was generated from the verified behaviour (a section was required only if the unit had content for it, so unit 10 has no reading
 * text and can still reach 100 %), and it no longer moves with the content: adding a unit-10 reading text does not change any denominator until
 * the manifest is edited in a reviewed change (see docs/availability.md). The answer does not depend on which level is loaded.
 */
export const requiredSections = (unit: number): SectionId[] => [...requiredSectionsOf(unit)]

let journeySpecs: readonly JourneyLevelSpec[] | undefined
/**
 * What the Journey Map reconciles against (Phase 4): for EVERY level of the registry, its CURRENT units and what each requires. Identity and the
 * required-sections manifest only (via requiredSections): no loaded content, so A2 and B1 are judged the same whether or not their chunk was loaded,
 * and whether or not the interface offers the level (availability only affects what is shown, never what is remembered). Static data: built once.
 */
export const journeyLevelSpecs = (): readonly JourneyLevelSpec[] =>
  (journeySpecs ??= CEFR_LEVELS.map(level => ({
    level,
    units: unitIdentitiesOf(level, 'current').map(u => ({ id: u.id, required: requiredSections(u.id) })),
  })))
/**
 * True when the unit offers authored content in at least one section other than the (always separate) test. A unit whose level content is not loaded
 * yet is NOT known to be empty: this answers false for it, so ask `isUnitKnown` (data/availability) before treating false as "no content".
 */
export const unitHasContent = (unit: number): boolean => availabilityHasContent(unit)

/**
 * Section-level progress of a unit: required sections whose `<unit>:<section>` key is stored. A required section that is only PARTIAL (the manifest
 * expects more items than exist) never counts, and a section that cannot be judged because its level is not loaded counts only by its stored key
 * (and not at all when the manifest declares a threshold for it). Only the section key is read: there is no item-level progress.
 */
export const unitProgress = (s: UserProgress, unit: number) => {
  const p = unitSectionProgress(unit, s.completed)
  return { done: p.done, total: p.total, pct: p.pct }
}

/** Share of the level's required sections completed (0 for a level without units). Only that level's units count. */
export const levelProgress = (s: UserProgress, level: LanguageLevel = DEFAULT_LEVEL) => {
  const parts = unitsOfLevel(level).map(u => unitProgress(s, u.id))
  return pct(
    parts.reduce((a, p) => a + p.done, 0),
    parts.reduce((a, p) => a + p.total, 0),
  )
}

/**
 * First unfinished unit of the level, or its last unit when all are done. The legacy one-argument form is the A1 contract and
 * always returns a unit; for any other level the result is undefined when the level has no units (planned/empty).
 */
export function currentUnit(s: UserProgress): LearningUnit
export function currentUnit(s: UserProgress, level: LanguageLevel): LearningUnit | undefined
export function currentUnit(s: UserProgress, level: LanguageLevel = DEFAULT_LEVEL): LearningUnit | undefined {
  const units = unitsOfLevel(level)
  // Continue Learning needs a unit with words (they come first): its vocabulary section must be offered (ready, partial or optional). A unit that
  // offers none is an empty container (A1 curriculum v2) or a grammar-only unit (reachable from the Learn page), and is never "the current unit".
  // A unit whose level content is not loaded is UNKNOWN: it is neither empty nor completed, so it is skipped rather than judged. The list is the
  // CURRENT curriculum (unitsOfLevel), so a legacy unit is never selected.
  const authored = units.filter(u => isUnitKnown(u.id) && isSectionAvailable(u.id, 'vocabulary'))
  // undefined when the level has no authored unit yet (e.g. A2 v2 before its content is written)
  return authored.find(u => unitProgress(s, u.id).pct < 100) ?? authored[authored.length - 1]
}

/** Every finished lesson ever recorded (`topic:<id>`), legacy ones included: the global historical count shown on the progress page. Unchanged. */
export const completedTopics = (s: UserProgress) => s.completed.filter(c => c.startsWith('topic:')).length
/**
 * Finished lessons that belong to the CURRENT curriculum: the `topic:<id>` keys whose lesson at least one current unit references (a lesson shared
 * with other units, or owned by a legacy unit but referenced by a current one, counts; a lesson only legacy units use does not). Same counting as
 * `completedTopics`, restricted by that rule; the stored keys are only read. Used for the grammar badge, never for display of the global total.
 */
export const completedCurrentTopics = (s: UserProgress) => {
  const current = currentConceptIds()
  return s.completed.filter(c => c.startsWith('topic:') && current.has(c.slice('topic:'.length))).length
}

export const streak = (s: UserProgress) => streakOf(s.activeDates)
export const weekDone = (s: UserProgress) => currentWeek().filter(d => s.activeDates.includes(d)).length
export const xpLevel = (xp: number) => {
  const level = Math.floor(Math.sqrt(xp / 60)) + 1
  const base = 60 * (level - 1) ** 2
  const next = 60 * level ** 2
  return { level, pct: pct(xp - base, next - base), toNext: next - xp }
}

export interface Badge {
  id: string
  key: TKey
  icon: string
  earned: boolean
}
export function badges(s: UserProgress): Badge[] {
  const st = streak(s)
  return [
    { id: 'first', key: 'badge_first', icon: '🌱', earned: s.xp > 0 },
    { id: 'streak3', key: 'badge_streak3', icon: '🔥', earned: st >= 3 || s.activeDates.length >= 3 },
    { id: 'streak7', key: 'badge_streak7', icon: '🏅', earned: st >= 7 },
    { id: 'words25', key: 'badge_words25', icon: '🔤', earned: masteredAcrossLevels(s) >= 25 },
    { id: 'grammar5', key: 'badge_grammar5', icon: '🧪', earned: completedCurrentTopics(s) >= 5 },
    { id: 'speaker', key: 'badge_speaker', icon: '🎙️', earned: s.scores.speaking.length > 0 },
    { id: 'writer', key: 'badge_writer', icon: '✍️', earned: s.scores.writing.length > 0 },
    { id: 'unit', key: 'badge_unit', icon: '🎓', earned: currentUnitIds().some(id => unitProgress(s, id).pct === 100) }, // current units only: a finished legacy unit does not count,
  ]
}

export interface Recommendation {
  id: string
  icon: string
  key: TKey
  arg?: string
  to: string
}
export function recommendations(s: UserProgress, level: LanguageLevel = DEFAULT_LEVEL): Recommendation[] {
  const out: Recommendation[] = []
  if (articleConfusion(s, level).active) out.push({ id: 'articles', icon: '🔠', key: 'rec_articles', to: '/practice/articles' })
  // only lessons a CURRENT unit references are recommended (never one that exists only through legacy units); the order and the scoring of
  // the eligible ones are those of weakConcepts, so a legacy-only lesson simply gives its place to the next weak current one
  const current = currentConceptIds()
  for (const w of weakConcepts(s, 2, level)
    .filter(w => current.has(w.id))
    .slice(0, 2)) {
    const c = grammarIndex.get(w.id)
    if (c) out.push({ id: `weak-${w.id}`, icon: '🧪', key: 'rec_practice', arg: c.title.de ?? c.title.ru, to: `/learn/topic/${c.id}` })
  }
  const due = dueWordIds(s, level).length
  if (due > 0) out.push({ id: 'due', icon: '🔁', key: 'rec_due', arg: String(due), to: '/practice/review' })
  const listening = skillPct(s, 'listening')
  if (listening != null && listening >= 85) out.push({ id: 'lis', icon: '🎧', key: 'rec_listening', to: '/practice/listening' })
  return out
}
