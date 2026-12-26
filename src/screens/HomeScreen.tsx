import { useEffect, useState } from 'react'
import { navigate } from '../app/router'
import { useApp } from '../app/store'
import { Button, Card } from '../components/ui'
import { Mascot } from '../components/Mascot'
import { JourneyMap } from '../features/progress/JourneyMap'
import { isLevelContentLoaded, loadLevelContent, grammarIndex, levelOfUnit, listeningForUnit, merksaetzeForUnit, readingForUnit, speakingForUnit, speakingIndex, topicPath, topicTestOfUnit, vocabularyForUnit } from '../data/catalog'
import { isSectionAvailable } from '../data/availability'
import { DEFAULT_LEVEL, availableLevels } from '../data/course'
import { NotFound } from './NotFound'
import { activeLevel, currentUnit, levelProgress, streak, unitProgress, weekDone } from '../features/progress/stats'
import { buildJourney, JOURNEY_TEXT } from '../features/progress/journey'
import { greetingKey } from '../utils/date'
import { locStrict, tr } from '../utils/text'
import type { TKey } from '../i18n'
import type { SectionId } from '../data/units'

export function HomeScreen() {
  const { state, actions, t, lang, journey: savedJourney } = useApp()
  const level = activeLevel(state)
  // The journey needs EVERY available level's content to read saved progress truthfully (an unloaded level would count as 0 %). The
  // active level is already loaded by the router; the others load in the background and the mascot appears once they have.
  const [, setLoaded] = useState(0)
  useEffect(() => {
    const pending = availableLevels(state.lang).filter(l => !isLevelContentLoaded(l))
    if (pending.length === 0) return
    let live = true
    Promise.all(pending.map(l => loadLevelContent(l)))
      .then(() => live && setLoaded(n => n + 1))
      .catch(() => undefined) // the map still works; the mascot simply waits
    return () => { live = false }
  }, [state.lang])
  // a level whose units are all still empty containers has nothing to continue: Continue Learning then uses the default level's unit
  const unit = currentUnit(state, level) ?? currentUnit(state, DEFAULT_LEVEL)
  if (!unit) return <NotFound /> // a visible level always has units; never render a half-empty dashboard
  const unitLevel = levelOfUnit(unit.id) ?? DEFAULT_LEVEL
  const isDone = (section: SectionId) => state.completed.includes(`${unit.id}:${section}`)
  // the unit's first lesson not yet finished; when all are finished but the section is still open, the first one (finishing it credits the unit)
  const concepts = unit.grammarIds.flatMap(id => grammarIndex.get(id) ?? [])
  const concept = concepts.find(c => !state.completed.includes(`topic:${c.id}`)) ?? concepts[0]
  const merksatz = merksaetzeForUnit(unit.id)[0]
  const listening = listeningForUnit(unit.id)[0]
  const reading = readingForUnit(unit.id)[0]
  const scenario = speakingIndex.get(speakingForUnit(unit.id) ?? '')
  const unitTest = topicTestOfUnit(unit.id)
  const progress = levelProgress(state, level)

  type Step = { section: SectionId; label: TKey; title: string; sub: string; to: string }
  // Only what THIS unit offers, in the order of its sections: a section is suggested only when the availability module says it may be opened
  // (ready, partial or optional). An empty or unknown section is left out, and nothing is ever filled in from another unit.
  const offered = (section: SectionId) => isSectionAvailable(unit.id, section)
  const draft: (Step | false | undefined)[] = [
    offered('vocabulary') && { section: 'vocabulary', label: 'stepVocabulary', title: `${Math.min(10, vocabularyForUnit(unit.id).length)} ${t('newWords')}`, sub: unit.title, to: `/learn/unit/${unit.id}/vocabulary` },
    offered('grammar') && concept && { section: 'grammar', label: 'stepGrammar', title: tr(concept.title, lang), sub: tr(concept.summary, lang).slice(0, 56) + '…', to: topicPath(concept.id, unit) },
    offered('merksaetze') && merksatz && { section: 'merksaetze', label: 'sec_merksaetze', title: `${t('examples')}: ${merksatz.sentences.length}`, sub: unit.title, to: `/learn/unit/${unit.id}/merksaetze` },
    offered('listening') && listening && { section: 'listening', label: 'stepListening', title: listening.title, sub: `${unitLevel} · 🎧 ${listening.lines.length}`, to: `/practice/listening/${listening.id}` },
    offered('reading') && reading && { section: 'reading', label: 'sec_reading', title: reading.title, sub: '', to: `/practice/reading/${reading.id}` },
    offered('speaking') && scenario && { section: 'speaking', label: 'stepSpeaking', title: scenario.title, sub: scenario.level !== 'A1' ? locStrict(scenario.titleRu, scenario.titleKy, lang) ?? '' : scenario.titleRu, to: `/speak/${scenario.id}` },
    offered('review') && { section: 'review', label: 'sec_review', title: unit.title, sub: '', to: `/practice/review?unit=${unit.id}` },
    offered('test') && unitTest && { section: 'test', label: 'stepTest', title: `${unitTest.size} ${t('questionsN')}`, sub: `${t('unit')} ${unit.id}`, to: `/practice/tests/${unitTest.id}` },
  ]
  // nothing left to suggest (other sections, e.g. writing, may still be open): the unit overview shows them all
  const next = draft.filter((x): x is Step => !!x).find(s => !isDone(s.section))
  const resume = next ? { line: `${t(next.label)} · ${next.title}`, sub: next.sub, to: next.to } : { line: tr(JOURNEY_TEXT.unitOverview, lang), sub: '', to: `/learn/unit/${unit.id}` }

  const journey = buildJourney(state, savedJourney)
  const started = progress > 0
  const uProg = unitProgress(state, unit.id)

  return (
    <div className="stack home">
      <section className="hero">
        <div className="hero__top">
          <div className="hero__text">
            <div className="eyebrow">{t('tagline')}</div>
            <h1 className="h1">{t(greetingKey())}{state.name ? `, ${state.name}` : ''} 👋</h1>
          </div>
          <Mascot variant="cutout" size={96} eager className="hero__mascot" />
        </div>
        <div className="hero__stats">
          <div className="hstat"><span className="hstat__n">🔥 {streak(state)}</span><span className="hstat__l">{t('streak')} · {t('daysShort')}</span></div>
          <div className="hstat"><span className="hstat__n">{weekDone(state)} / 7</span><span className="hstat__l">{t('weekly')}</span></div>
          <div className="hstat"><span className="hstat__n">{state.xp}</span><span className="hstat__l">XP</span></div>
        </div>
      </section>

      <Card as="section" className="resume">
        <div className="eyebrow">{tr(JOURNEY_TEXT.resumeTitle, lang)}</div>
        <div className="resume__where">{unit.level} · {t('unit')} {unit.id} · {uProg.done}/{uProg.total}</div>
        <h2 className="h2 resume__title">{unit.title}</h2>
        <p className="resume__step muted">{resume.line}</p>
        {resume.sub && <p className="resume__step muted small break">{resume.sub}</p>}
        <p className="resume__step muted small">{tr(started ? JOURNEY_TEXT.resumeHint : JOURNEY_TEXT.startHint, lang)}</p>
        <div>
          <Button to={resume.to}>{tr(started ? JOURNEY_TEXT.resumeBtn : JOURNEY_TEXT.startBtn, lang)}</Button>
        </div>
      </Card>

      <JourneyMap
        journey={journey}
        lang={lang}
        onSelect={l => {
          if (l !== 'C2') actions.setProfile({ level: l })
          navigate('/learn')
        }}
      />
    </div>
  )
}
