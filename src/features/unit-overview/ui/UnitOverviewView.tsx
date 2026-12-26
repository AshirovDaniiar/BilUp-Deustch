import type { ReactNode, Ref } from 'react'
import type { Lang } from '../../../data/types'
import type { TFn } from '../../../i18n'
import { tr } from '../../../utils/text'
import type { AreaState, AreaView, CoreAreaKey, SectionRow, UnitView } from '../types'
import { factText, STATE_GLYPH, STATE_KEY } from './format'
import { AreaIcon } from './icons'
import { overviewT, type OverviewT } from './strings'

/**
 * The generic unit overview. Presentation only: everything it shows comes from a `UnitView` (view model) and the dictionary; it knows no unit,
 * reads no storage and does not navigate by itself. Links point at the existing application routes (`#/…`, like the app's own links); a host
 * that cannot navigate (the dev preview) intercepts them with `onNavigate`. A host may attach an OVERLAY to an area (e.g. an unapproved draft
 * exercise) — the overlay is the host's content, never part of the unit data.
 */

export interface AreaOverlay {
  /** short badge on the card, e.g. "machine-proposed — not approved" */
  badge: string
  actionLabel: string
  onAction: () => void
  note?: string
}

export interface UnitOverviewProps {
  view: UnitView
  lang: Lang
  t: TFn
  onNavigate?: (to: string) => void
  overlays?: Partial<Record<CoreAreaKey, AreaOverlay>>
  headingRef?: Ref<HTMLHeadingElement>
}

const STATES: AreaState[] = ['ready', 'partial', 'optional', 'notReady', 'unknown']

function Pill({ state, u }: { state: AreaState; u: OverviewT }) {
  return (
    <span className="uu-pill">
      <span aria-hidden="true">{STATE_GLYPH[state]}</span> {u(STATE_KEY[state])}
    </span>
  )
}

function Open({ to, name, u, onNavigate }: { to: string; name: string; u: OverviewT; onNavigate?: (to: string) => void }) {
  return (
    <a
      className="uu-btn uu-btn--block"
      href={`#${to}`}
      aria-label={`${name}: ${u('open')}`}
      onClick={e => {
        if (!onNavigate) return
        e.preventDefault()
        onNavigate(to)
      }}
    >
      {u('open')} →
    </a>
  )
}

function AreaCard({ area, total, lang, t, u, onNavigate, overlay }: { area: AreaView; total: number; lang: Lang; t: TFn; u: OverviewT; onNavigate?: (to: string) => void; overlay?: AreaOverlay }) {
  const name = t(area.labelKey as 'sec_vocabulary')
  const facts = area.facts.map(f => factText(f, lang, t, u))
  const note = area.state === 'notReady' ? t('sec_empty') : area.state === 'partial' ? t('sec_partial') : undefined
  return (
    <article className={`uu-card uu-card--${area.state}${overlay ? ' uu-card--draft' : ''}`} data-testid={`area-${area.key}`} data-state={area.state}>
      <div className="uu-card__head">
        <span className="uu-ico">
          <AreaIcon name={area.key} />
        </span>
        <div>
          <div className="uu-card__no" aria-hidden="true">
            {area.no} / {total}
          </div>
          <h3 className="uu-card__name">{name}</h3>
        </div>
      </div>
      <div className="uu-chips">
        <Pill state={area.state} u={u} />
        {area.required && <span className="uu-chip">{u('required')}</span>}
        {area.done && (
          <span className="uu-chip uu-chip--done">
            <span aria-hidden="true">✓</span> {u('done')}
          </span>
        )}
      </div>
      {facts.length > 0 && (
        <div className="uu-facts">
          {facts.map((f, i) => (
            <span key={i} className="uu-fact" {...(f.lang ? { lang: f.lang } : {})}>
              {f.text}
            </span>
          ))}
        </div>
      )}
      {note && <p className="uu-card__note">{note}</p>}
      {area.key === 'review' && area.state !== 'notReady' && <p className="uu-card__note">{u('reviewDesc')}</p>}
      {overlay && (
        <>
          <span className="uu-card__badge" data-testid={`overlay-badge-${area.key}`}>
            {overlay.badge}
          </span>
          {overlay.note && <p className="uu-card__note">{overlay.note}</p>}
        </>
      )}
      {(area.target || overlay) && (
        <div className="uu-card__foot uu-card__actions">
          {area.target && <Open to={area.target} name={name} u={u} onNavigate={onNavigate} />}
          {overlay && (
            <button type="button" className="uu-btn uu-btn--soft uu-btn--block" data-testid={`overlay-action-${area.key}`} onClick={overlay.onAction}>
              {overlay.actionLabel}
            </button>
          )}
        </div>
      )}
    </article>
  )
}

function Row({ row, t, u, onNavigate, sub }: { row: SectionRow; t: TFn; u: OverviewT; onNavigate?: (to: string) => void; sub?: string }) {
  const name = t(row.labelKey as 'sec_review')
  return (
    <article className={`uu-row uu-row--${row.state}`} data-testid={`row-${row.section}`} data-state={row.state}>
      <div className="uu-row__head">
        <span className="uu-ico">
          <AreaIcon name={row.section} />
        </span>
        <h3 className="uu-row__name">{name}</h3>
      </div>
      <div className="uu-chips">
        <Pill state={row.state} u={u} />
        {row.required && <span className="uu-chip">{u('required')}</span>}
        {row.done && (
          <span className="uu-chip uu-chip--done">
            <span aria-hidden="true">✓</span> {u('done')}
          </span>
        )}
      </div>
      {sub && row.state !== 'notReady' && <p className="uu-row__sub">{sub}</p>}
      {row.state === 'notReady' && <p className="uu-row__sub">{t('sec_empty')}</p>}
      {row.target && <Open to={row.target} name={name} u={u} onNavigate={onNavigate} />}
    </article>
  )
}

function Ring({ done, total, label }: { done: number; total: number; label: string }) {
  const r = 32
  const c = 2 * Math.PI * r
  const frac = total === 0 ? 0 : done / total
  return (
    <svg className="uu-ring" viewBox="0 0 76 76" role="img" aria-label={label}>
      <circle className="uu-track" cx="38" cy="38" r={r} fill="none" strokeWidth="8" />
      <circle className="uu-bar" cx="38" cy="38" r={r} fill="none" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${frac * c} ${c}`} transform="rotate(-90 38 38)" />
      <text x="38" y="39" textAnchor="middle" dominantBaseline="middle">
        {done}/{total}
      </text>
    </svg>
  )
}

export function UnitOverviewView({ view, lang, t, onNavigate, overlays, headingRef }: UnitOverviewProps): ReactNode {
  const u = overviewT(lang)
  const subtitle = view.description ?? tr(view.subtitle, lang)
  const progressLabel = `${view.progress.done} / ${view.progress.total} ${t('unitProgress')}`
  return (
    <div className="uu" data-testid="unit-overview" data-unit={view.id} lang={lang}>
      <header className="uu-hero">
        <div>
          <div className="uu-eyebrow">
            {t('unit')} {String(view.number).padStart(2, '0')} · {view.level}
          </div>
          <h1 className="uu-title" ref={headingRef} tabIndex={-1} lang="de">
            {view.titleDe}
          </h1>
          {subtitle && (
            <p className="uu-topic" {...(view.description ? { lang: 'de' } : {})}>
              {subtitle}
            </p>
          )}
        </div>
        <div className="uu-ringbox">
          <Ring done={view.progress.done} total={view.progress.total} label={progressLabel} />
          <div>
            <b>{view.progress.pct}%</b>
            <span>{progressLabel}</span>
          </div>
        </div>
      </header>

      <section className="uu-strip" aria-labelledby={`uu-ready-${view.id}`}>
        <h2 id={`uu-ready-${view.id}`}>{u('overview')}</h2>
        <div className="uu-segs" aria-hidden="true">
          {view.areas.map(a => (
            <span key={a.key} className={`uu-seg uu-seg--${a.state}`} />
          ))}
        </div>
        <div className="uu-legend">
          {STATES.filter(s => view.readiness[s] > 0).map(s => (
            <span key={s}>
              <i className={`uu-dot uu-dot--${s}`} /> {view.readiness[s]} {u(STATE_KEY[s])}
            </span>
          ))}
        </div>
      </section>

      <h2 className="uu-sec">{u('areas')}</h2>
      <div className="uu-grid">
        {view.areas.map(a => (
          <AreaCard key={a.key} area={a} total={view.areas.length} lang={lang} t={t} u={u} onNavigate={onNavigate} overlay={overlays?.[a.key]} />
        ))}
      </div>

      <h2 className="uu-sec">{u('extra')}</h2>
      <div className="uu-rows">
        {view.extras.map(e => (
          <Row key={e.section} row={e} t={t} u={u} onNavigate={onNavigate} />
        ))}
      </div>
    </div>
  )
}
