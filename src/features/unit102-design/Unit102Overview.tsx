import { useEffect, useRef } from 'react'
import { Bi } from './Bi'
import { AREAS, OUTSIDE, READINESS, UNIT, type Area, type AreaState } from './unit102-facts'
import { AreaIcon } from './icons'

/**
 * DESIGN PREVIEW — the new Unit 102 overview. Presentation only: the facts come from `unit102-facts` (read from existing data), the
 * "Lernfortschritt" ring is a visual PLACEHOLDER fixed at 0 of 7 and nothing is stored. Cards are not links into the application;
 * only the Merksätze draft opens the isolated exercise preview.
 */

/** this prototype's own state names → the shared stylesheet's tones (a draft card keeps its tinted "draft" look; segments and dots use "partial") */
const CARD = { present: 'ready', draft: 'draft', planned: 'notReady' } as const
const TONE = { present: 'ready', draft: 'partial', planned: 'notReady' } as const
const STATE_LABEL: Record<AreaState, { glyph: string; text: string }> = {
  present: { glyph: '✓', text: 'Inhalt vorhanden · Доступно' },
  draft: { glyph: '✎', text: 'Entwurf · Черновик' },
  planned: { glyph: '○', text: 'Noch nicht bereit · Пока нет' },
}

function Ring({ done, total }: { done: number; total: number }) {
  const r = 32
  const c = 2 * Math.PI * r
  return (
    <svg className="uu-ring" viewBox="0 0 76 76" role="img" aria-label={`Lernfortschritt: ${done} von ${total} (Platzhalter)`}>
      <circle className="uu-track" cx="38" cy="38" r={r} fill="none" strokeWidth="8" />
      <circle className="uu-bar" cx="38" cy="38" r={r} fill="none" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(done / total) * c} ${c}`} transform="rotate(-90 38 38)" />
      <text x="38" y="39" textAnchor="middle" dominantBaseline="middle">
        {done}/{total}
      </text>
    </svg>
  )
}

function AreaCard({ area, onOpen }: { area: Area; onOpen?: () => void }) {
  const st = STATE_LABEL[area.state]
  return (
    <article className={`uu-card uu-card--${CARD[area.state]}`} data-testid={`area-${area.key}`} data-state={area.state}>
      <div className="uu-card__head">
        <span className="uu-ico">
          <AreaIcon name={area.key} />
        </span>
        <div>
          <div className="uu-card__no">BEREICH {area.no}</div>
          <h3 className="uu-card__name">{area.name}</h3>
        </div>
      </div>
      <span className="uu-pill">
        <span aria-hidden="true">{st.glyph}</span> <Bi text={st.text} />
      </span>
      <div className="uu-facts">
        {area.facts.map(f => (
          <span key={f} className="uu-fact">
            {f}
          </span>
        ))}
      </div>
      {area.note && <p className="uu-card__note">{area.note}</p>}
      {onOpen && (
        <div className="uu-card__foot">
          <button type="button" className="uu-btn uu-btn--block" data-testid="open-merksaetze" onClick={onOpen}>
            Übung ansehen →
          </button>
        </div>
      )}
    </article>
  )
}

export function Unit102Overview({ onOpenMerksaetze, focusHeading = false }: { onOpenMerksaetze: () => void; focusHeading?: boolean }) {
  const h1 = useRef<HTMLHeadingElement>(null)
  // coming back from the exercise: put keyboard / screen-reader focus on the page heading instead of losing it
  useEffect(() => {
    if (focusHeading) h1.current?.focus()
  }, [focusHeading])
  return (
    <div data-testid="unit-overview">
      <header className="uu-hero">
        <div>
          <div className="uu-eyebrow">
            {UNIT.level} · Einheit {String(UNIT.number).padStart(2, '0')}
          </div>
          <h1 className="uu-title" ref={h1} tabIndex={-1}>{UNIT.title}</h1>
          <p className="uu-topic">{UNIT.topic}</p>
          <div className="uu-meta">
            <span className="uu-tag">{READINESS.total} Lernbereiche</span>
            <span className="uu-tag uu-tag--draft">Design-Entwurf · nicht freigegeben</span>
          </div>
        </div>
        <div className="uu-ringbox">
          <Ring done={0} total={READINESS.total} />
          <div>
            <b>Lernfortschritt</b>
            <span>Platzhalter — es wird nichts gespeichert.</span>
          </div>
        </div>
      </header>

      <section className="uu-strip" aria-labelledby="uu-ready-h">
        <h2 id="uu-ready-h">Was in dieser Einheit schon da ist</h2>
        <div className="uu-segs" aria-hidden="true">
          {AREAS.map(a => (
            <span key={a.key} className={`uu-seg uu-seg--${TONE[a.state]}`} />
          ))}
        </div>
        <div className="uu-legend">
          <span>
            <i className="uu-dot uu-dot--ready" /> {READINESS.present} Inhalt vorhanden
          </span>
          <span>
            <i className="uu-dot uu-dot--partial" /> {READINESS.draft} Entwurf
          </span>
          <span>
            <i className="uu-dot uu-dot--notReady" /> {READINESS.planned} noch nicht bereit
          </span>
        </div>
      </section>

      <h2 className="uu-sec">Die sieben Lernbereiche</h2>
      <div className="uu-grid">
        {AREAS.map(a => (
          <AreaCard key={a.key} area={a} onOpen={a.key === 'merksaetze' ? onOpenMerksaetze : undefined} />
        ))}
      <p className="uu-outside" data-testid="outside-note">
        <span aria-hidden="true">⦸</span>
        <span>
          <b>{OUTSIDE.name}</b> — {OUTSIDE.note}
        </span>
      </p>
      </div>
    </div>
  )
}
