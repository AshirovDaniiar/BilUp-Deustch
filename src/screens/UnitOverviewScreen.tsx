import { useMemo } from 'react'
import { A, goBack } from '../app/router'
import { useApp } from '../app/store'
import { BetaNotice } from '../components/BetaNotice'
import { writingForUnit } from '../data/catalog'
import type { LanguageLevel } from '../data/types'
import { NotFound } from './NotFound'
import { availabilityPort } from '../features/unit-overview/availability-adapter'
import { buildUnitView } from '../features/unit-overview/build-unit-view'
import { UnitOverviewView } from '../features/unit-overview/ui/UnitOverviewView'
import '../features/unit-overview/ui/unit-ui.css'

/**
 * Production host of the universal unit overview (U1): the route `#/learn/unit/:id` of every CURRENT unit. It adds nothing of its own to the
 * unit's data: the view comes from `buildUnitView` + the central availability port, completion keys are the stored `state.completed`, language
 * comes from the application state. Navigation is the application's own hash links. No Merksätze overlay is passed, so no draft exercise
 * system is reachable from here.
 */
export function UnitOverviewScreen({ id }: { id: number }) {
  const { state, t } = useApp()
  const view = useMemo(() => buildUnitView(id, { availability: availabilityPort, completed: state.completed }), [id, state.completed])
  if (!view) return <NotFound />
  // further short writing tasks of the unit (B1 micro-tasks): the overview card links to the first task only, so these stay reachable exactly as before
  const extraWriting = writingForUnit(id).slice(1)
  return (
    <div className="stack" data-testid="unit-screen-overview">
      <button type="button" className="pagehead__back" onClick={() => goBack('/learn')} aria-label={t('back')}>
        ←
      </button>
      <BetaNotice level={view.level as LanguageLevel} />
      <UnitOverviewView view={view} lang={state.lang} t={t} />
      {extraWriting.length > 0 && (
        <div className="sections" data-testid="extra-writing">
          {extraWriting.map(w => (
            <A key={w.id} to={`/practice/writing/${w.id}`} className="secrow card card--interactive">
              <span className="secrow__num">+</span>
              <span className="secrow__icon" aria-hidden>✍️</span>
              <span className="grow">
                <b>{t('sec_writing')}</b>
                <span className="muted small break" style={{ display: 'block' }}>{w.title}</span>
              </span>
              <span aria-hidden>→</span>
            </A>
          ))}
        </div>
      )}
    </div>
  )
}
