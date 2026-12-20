/**
 * Identity snapshot of the curriculum as it IS: unit ids and membership, lesson relations, level pools, reading ids, progress keys.
 * It describes current behaviour (legacy content included in pools), not the desired one.
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { A2_CONTENT } from '../../src/data/a2/a2-content'
import { B1_CONTENT } from '../../src/data/b1/b1-content'
import * as catalog from '../../src/data/catalog'
import { unitNumber } from '../../src/data/curriculum'
import { LEGACY_READING } from '../../src/data/reading'
import type { LanguageLevel } from '../../src/data/types'
import { requiredSections } from '../../src/features/progress/stats'
import {
  articleDrill,
  buildLevelDaily,
  buildTest,
  conceptQuestions,
  isTestAvailable,
  unitReviewQuestions,
} from '../../src/features/tests/questions'
import { COURSE_ID } from '../../src/storage/defaults'
import { KEYS, SCHEMA_VERSION } from '../../src/storage/persistence'

catalog.registerLevelContent('A2', A2_CONTENT)
catalog.registerLevelContent('B1', B1_CONTENT)

export const LEVELS_WITH_CONTENT: readonly LanguageLevel[] = ['A1', 'A2', 'B1']
const root = join(__dirname, '../..')
const sorted = <T>(xs: readonly T[]) => [...xs].sort()
const ids = (xs: readonly { id: string }[]) => sorted(xs.map(x => x.id))
const digest = (xs: readonly string[]) => ({ n: xs.length, sha: createHash('sha256').update(xs.join('\n')).digest('hex').slice(0, 16) })

const unitsOf = (level: LanguageLevel) => {
  const current = new Set(catalog.unitsOfLevel(level).map(u => u.id))
  return catalog.allUnits
    .filter(u => catalog.levelOfUnit(u.id) === level)
    .sort((a, b) => a.id - b.id)
    .map(u => ({
      id: u.id,
      key: u.key ?? null,
      number: unitNumber(u),
      title: u.title,
      membership: current.has(u.id) ? 'current' : 'legacy',
      lessons: u.grammarIds,
      sections: requiredSections(u.id).join(' '),
      speaking: catalog.speakingForUnit(u.id) ?? null,
      test: catalog.topicTestOfUnit(u.id)?.id ?? null,
    }))
}

const lessonsOf = (level: LanguageLevel) =>
  catalog.grammarOf(level).map(g => ({
    id: g.id,
    owner: g.unit,
    usedBy: catalog.allUnits
      .filter(u => u.grammarIds.includes(g.id))
      .map(u => u.id)
      .sort((a, b) => a - b),
  }))

export function identitySnapshot() {
  return Object.fromEntries(
    LEVELS_WITH_CONTENT.map(level => {
      const lessons = lessonsOf(level)
      return [
        level,
        {
          currentUnitOrder: catalog.unitsOfLevel(level).map(u => u.id),
          units: unitsOf(level),
          lessons,
          sharedLessons: lessons.filter(l => l.usedBy.length > 1).map(l => l.id),
          vocabularyPool: ids(catalog.vocabularyOf(level)),
          exercisePool: ids(catalog.exercisesOf(level)),
          listeningPool: ids(catalog.listeningOf(level)),
          writingPool: ids(catalog.writingOf(level)),
          speakingPool: ids(catalog.speakingOf(level)),
          tests: ids(catalog.testsOf(level)),
          readingIds: catalog.readingOf(level).map(r => `${r.id} @${r.unit}`),
        },
      ]
    }),
  )
}

export const legacyReadingIds = () => LEGACY_READING.map(r => `${r.id} @${r.unit}`)

/** Every place the app builds a progress / credit key, read from the source so a changed template is noticed. */
function keyTemplates() {
  const files = (readdirSync(join(root, 'src'), { recursive: true }) as string[])
    .map(f => f.replace(/\\/g, '/'))
    .filter(f => /\.tsx?$/.test(f) && /^(app|components|features|screens|progress|services)\//.test(f))
  const found = new Set<string>()
  for (const f of files.sort())
    for (const line of readFileSync(join(root, 'src', f), 'utf8').split('\n')) {
      if (!/activityId|completes|completionKey|itemRef|\bgive\(|state\.completed\.includes/.test(line)) continue
      for (const [literal] of line.matchAll(/`[^`]*\$\{[^`]*`|'[a-z-]+:[a-z-]+'/g)) found.add(`${f} ${literal}`)
    }
  return sorted([...found])
}

export const progressKeys = () => ({ courseId: COURSE_ID, schemaVersion: SCHEMA_VERSION, storage: KEYS, templates: keyTemplates() })

/** The ids each quiz can draw from. `calls` is filled by the test's wrapper around `pick`. */
export function quizPools(calls: string[][]) {
  const run = (build: () => readonly { id: string }[]) => {
    calls.length = 0
    const questions = build()
    // authored tests draw from no pool: then the questions themselves are the membership
    return calls.length ? calls.map(c => digest(sorted(c))) : [digest(sorted(questions.map(q => q.id)))]
  }
  return Object.fromEntries(
    LEVELS_WITH_CONTENT.map(level => [
      level,
      {
        tests: Object.fromEntries(
          catalog.testsOf(level).map(def => [def.id, isTestAvailable(def) ? run(() => buildTest(def, 'ru')) : 'unavailable']),
        ),
        unitReview: Object.fromEntries(catalog.unitsOfLevel(level).map(u => [u.id, run(() => unitReviewQuestions(u.id, 10, 'ru'))])),
        concepts: Object.fromEntries(catalog.grammarOf(level).map(g => [g.id, run(() => conceptQuestions(g.id))])),
        articleDrill: run(() => articleDrill(10, undefined, level)),
        daily: run(() => {
          const d = buildLevelDaily('2026-01-01', level, 'ru')
          return d ? [...d.vocab, ...d.grammar, ...d.listening] : []
        }),
      },
    ]),
  )
}
