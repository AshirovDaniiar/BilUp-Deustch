import { useRef, useState } from 'react'
import { Unit102Overview } from './Unit102Overview'
import { DRAFT_BADGE, MerksaetzeExercise } from './MerksaetzeExercise'
import { UNIT_102_EXERCISES } from '../merksaetze-prototype/unit102-exercises'
import './unit102-design.css'

/**
 * DEVELOPMENT-ONLY design preview of the new Unit 102 experience. Rendered only by `design-entry.tsx`, which is loaded only by
 * `dev-unit-102.html` (never part of the production build). Local component state only: no router, no store, no storage.
 */
export function Unit102Design() {
  const [view, setView] = useState<'overview' | 'merksaetze'>('overview')
  const switched = useRef(false)
  const go = (v: 'overview' | 'merksaetze') => {
    switched.current = true
    setView(v)
  }
  return (
    <div className="uu">
      <div className="uu-dev" role="note" data-testid="dev-banner">
        DEV-VORSCHAU · kein Fortschritt wird gespeichert · machine-proposed
      </div>
      <main>
        {view === 'overview' ? (
          <Unit102Overview onOpenMerksaetze={() => go('merksaetze')} focusHeading={switched.current} />
        ) : (
          <MerksaetzeExercise exercises={UNIT_102_EXERCISES} title="Merksätze · Übung zu Einheit 02" resultTitle="Merksätze · Ergebnis" badge={DRAFT_BADGE} onExit={() => go('overview')} />
        )}
      </main>
    </div>
  )
}
