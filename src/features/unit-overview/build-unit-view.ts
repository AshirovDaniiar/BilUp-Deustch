import { grammarIndex, isCurrentUnitId, listeningForUnit, merksaetzeForUnit, readingForUnit, speakingForUnit, topicPath, topicTestOfUnit, unitById, vocabularyForUnit, writingForUnit } from '../../data/catalog'
import { unitIdentity } from '../../data/registry/selectors'
import { CORE_AREAS } from './areas'
import { SECTIONS } from '../../data/units'
import type { AreaFact, AreaState, AreaView, AvailabilityPort, PortStatus, SectionRow, UnitView } from './types'
import type { SectionId } from '../../data/units'

/**
 * Builds the view model of any registered unit. Pure: reads existing content through the catalog, what is required / present / done through
 * the injected availability port, writes nothing and decides no availability rule of its own. The learner-facing routes are the existing
 * application routes (same targets as the unit screen); a parity test compares them with the real screen for every current unit.
 */

const toState = (s: PortStatus): AreaState => (s === 'empty' ? 'notReady' : s)

function factsOf(section: SectionId, id: number): AreaFact[] {
  switch (section) {
    case 'vocabulary':
      return [{ kind: 'words', n: vocabularyForUnit(id).length }]
    case 'grammar': {
      const unit = unitById(id)
      const out: AreaFact[] = []
      for (const lessonId of unit?.grammarIds ?? []) {
        const lesson = grammarIndex.get(lessonId)
        if (!lesson) continue
        const partial = unit?.grammarPartial?.[lessonId]
        out.push({ kind: 'lesson', id: lessonId, title: lesson.title, ...(partial ? { partial } : {}) })
      }
      return out
    }
    case 'merksaetze': {
      const m = merksaetzeForUnit(id)[0]
      return m ? [{ kind: 'sentences', n: m.sentences.length }] : []
    }
    case 'reading': {
      const texts = readingForUnit(id)
      const first = texts[0]
      if (!first) return []
      return [
        { kind: 'texts', n: texts.length },
        ...(first.wordCount ? [{ kind: 'textWords' as const, n: first.wordCount }] : []),
        { kind: 'questions', n: first.questions.length },
      ]
    }
    case 'listening': {
      const e = listeningForUnit(id)[0]
      return e ? [{ kind: 'exercise', title: e.title }] : []
    }
    case 'writing': {
      const w = writingForUnit(id)[0]
      return w ? [{ kind: 'task', title: w.title, minWords: w.minWords }] : []
    }
    case 'test': {
      const t = topicTestOfUnit(id)
      return t ? [{ kind: 'questions', n: t.size }] : []
    }
    default:
      return []
  }
}

/** The existing application route of a section; the same targets the unit screen links to. */
function targetOf(section: SectionId, id: number): string | undefined {
  const unit = unitById(id)
  switch (section) {
    case 'vocabulary':
      return `/learn/unit/${id}/vocabulary`
    case 'grammar':
      return unit?.grammarIds[0] ? topicPath(unit.grammarIds[0], unit) : undefined
    case 'merksaetze':
      return `/learn/unit/${id}/merksaetze`
    case 'reading': {
      const r = readingForUnit(id)[0]
      return r ? `/practice/reading/${r.id}` : '/practice/reading'
    }
    case 'listening': {
      const e = listeningForUnit(id)[0]
      return e ? `/practice/listening/${e.id}` : '/practice/listening'
    }
    case 'writing': {
      const w = writingForUnit(id)[0]
      return w ? `/practice/writing/${w.id}` : '/practice/writing'
    }
    case 'speaking': {
      const s = speakingForUnit(id)
      return s ? `/speak/${s}` : undefined // never a link to "/speak/undefined" for a unit without a speaking session
    }
    case 'review':
      return `/practice/review?unit=${id}`
    case 'test': {
      const t = topicTestOfUnit(id)
      return t ? `/practice/tests/${t.id}` : '/practice/tests'
    }
    default:
      return undefined
  }
}

export interface BuildInput {
  availability: AvailabilityPort
  /** stored completion keys (`<unit>:<section>`), read only; default none */
  completed?: readonly string[]
}

/** Undefined for an id that is not a known unit (the unit screen shows "not found" for it too). */
export function buildUnitView(id: number, input: BuildInput): UnitView | undefined {
  const unit = unitById(id)
  const identity = unitIdentity(id)
  if (!unit || !identity) return undefined
  const { availability: av } = input
  const completed = input.completed ?? []
  const current = isCurrentUnitId(id)
  const required = new Set<SectionId>(av.required(id))

  const stateOf = (section: SectionId) => toState(av.status(id, section))
  // same rule as the unit screen: a partial section is never shown as finished; legacy units have no partial state. A section with no content
  // (notReady) is never shown as finished either, even if a stored key exists (display rule only: the stored keys and the progress count are untouched).
  const doneOf = (section: SectionId, state: AreaState) => state !== 'notReady' && !(current && state === 'partial') && completed.includes(`${id}:${section}`)

  const areas: AreaView[] = CORE_AREAS.map(def => {
    const state = stateOf(def.section)
    const target = state === 'notReady' ? undefined : targetOf(def.section, id)
    return {
      key: def.key,
      no: def.no,
      section: def.section,
      labelKey: def.labelKey,
      state,
      required: required.has(def.section),
      count: av.count(id, def.section),
      facts: state === 'notReady' ? [] : factsOf(def.section, id),
      ...(target ? { target } : {}),
      done: doneOf(def.section, state),
    }
  })

  // sections the structure does not list (Sprechen): shown only when the unit requires them or offers content, so the denominator is explained
  const listed = new Set<SectionId>(CORE_AREAS.map(d => d.section))
  const extras: SectionRow[] = SECTIONS.filter(s => !listed.has(s)).flatMap(section => {
    const state = stateOf(section)
    if (state === 'notReady' && !required.has(section)) return []
    const target = state === 'notReady' ? undefined : targetOf(section, id)
    return [{ section, labelKey: `sec_${section}`, state, required: required.has(section), count: av.count(id, section), ...(target ? { target } : {}), done: doneOf(section, state) }]
  })

  const readiness = { ready: 0, partial: 0, optional: 0, notReady: 0, unknown: 0, total: areas.length }
  for (const a of areas) readiness[a.state]++

  const topic = merksaetzeForUnit(id)[0]?.topic
  return {
    id,
    key: identity.key,
    level: identity.level,
    track: identity.track,
    number: identity.number,
    titleDe: identity.titleDe,
    subtitle: unit.subtitle,
    ...(topic ? { description: topic } : {}),
    areas,
    extras,
    progress: av.progress(id, completed),
    readiness,
  }
}
