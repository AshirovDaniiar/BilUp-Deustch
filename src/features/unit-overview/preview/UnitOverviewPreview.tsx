import { useEffect, useMemo, useRef, useState } from 'react'
import type { Lang } from '../../../data/types'
import { LANG_LABELS, makeT } from '../../../i18n'
import { DRAFT_BADGE, MerksaetzeExercise } from '../../unit102-design/MerksaetzeExercise'
import { UNIT_102_EXERCISES } from '../../merksaetze-prototype/unit102-exercises'
import { availabilityPort } from '../availability-adapter'
import { buildUnitView } from '../build-unit-view'
import type { CoreAreaKey } from '../types'
import { UnitOverviewView, type AreaOverlay } from '../ui/UnitOverviewView'
import '../../../styles/base.css'
import '../ui/unit-ui.css'
import './preview.css'

/**
 * DEVELOPMENT-ONLY preview of the generic unit overview. Rendered only by `preview-entry.tsx` (loaded only by `dev-unit-overview.html`, never part of
 * the production build). One component renders every unit: the preview only picks which unit / language / simulated progress to show.
 * No router, no store, no storage: completion keys are simulated in component state and nothing is written anywhere.
 *
 * The ONLY unit-specific content here is the isolated, unapproved Merksätze exercise draft of Unit 102 (machine-proposed). Unit 103 has no
 * exercises and none are invented: its Merksätze card offers the existing content only.
 */

const UNITS = [102, 103] as const
const LANGS: Lang[] = ['ru', 'ky', 'de']
type Progress = 'none' | 'some' | 'all'

const params = new URLSearchParams(window.location.search)
const initialUnit = (UNITS as readonly number[]).includes(Number(params.get('unit'))) ? Number(params.get('unit')) : 102
const initialLang = (LANGS as string[]).includes(params.get('lang') ?? '') ? (params.get('lang') as Lang) : 'ru'

export function UnitOverviewPreview() {
  const [unit, setUnit] = useState<number>(initialUnit)
  const [lang, setLang] = useState<Lang>(initialLang)
  const [theme, setTheme] = useState<'auto' | 'light' | 'dark'>((params.get('theme') as 'light' | 'dark' | null) ?? 'auto')
  const [progress, setProgress] = useState<Progress>('none')
  const [mode, setMode] = useState<'overview' | 'exercise'>('overview')
  const [nav, setNav] = useState('')
  const h1 = useRef<HTMLHeadingElement>(null)
  const returned = useRef(false)

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'auto') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)
  }, [theme])

  const completed = useMemo(() => {
    const req = availabilityPort.required(unit)
    const keys = progress === 'none' ? [] : progress === 'some' ? req.slice(0, 2) : req
    return keys.map(s => `${unit}:${s}`)
  }, [unit, progress])
  const view = useMemo(() => buildUnitView(unit, { availability: availabilityPort, completed }), [unit, completed])
  const t = useMemo(() => makeT(lang), [lang])

  useEffect(() => {
    if (mode === 'overview' && returned.current) h1.current?.focus()
  }, [mode])

  const overlays: Partial<Record<CoreAreaKey, AreaOverlay>> = unit === 102
    ? {
        merksaetze: {
          badge: 'machine-proposed — not approved',
          actionLabel: 'Übung ansehen (Entwurf)',
          note: `${UNIT_102_EXERCISES.length} Aufgaben im Entwurf`,
          onAction: () => setMode('exercise'),
        },
      }
    : {}

  return (
    <div className="uop">
      <div className="uop-bar" role="region" aria-label="Vorschau-Einstellungen">
        <strong role="note">DEV-VORSCHAU · nichts wird gespeichert</strong>
        <label htmlFor="uop-unit">
          Einheit
          <select id="uop-unit" value={unit} onChange={e => { setUnit(Number(e.target.value)); setMode('overview') }}>
            {UNITS.map(u => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor="uop-lang">
          Sprache
          <select id="uop-lang" value={lang} onChange={e => setLang(e.target.value as Lang)}>
            {LANGS.map(l => (
              <option key={l} value={l}>
                {LANG_LABELS[l]}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor="uop-theme">
          Theme
          <select id="uop-theme" value={theme} onChange={e => setTheme(e.target.value as 'auto' | 'light' | 'dark')}>
            <option value="auto">Auto</option>
            <option value="light">Hell</option>
            <option value="dark">Dunkel</option>
          </select>
        </label>
        <label htmlFor="uop-progress">
          Fortschritt (simuliert)
          <select id="uop-progress" value={progress} onChange={e => setProgress(e.target.value as Progress)}>
            <option value="none">keiner</option>
            <option value="some">zwei Pflichtbereiche</option>
            <option value="all">alle Pflichtbereiche</option>
          </select>
        </label>
      </div>
      <main>
        <p className="uop-nav" role="status" data-testid="preview-nav">
          {nav ? (
            <>
              Navigation ist in der Vorschau deaktiviert. Ziel in der App: <code>{nav}</code>
            </>
          ) : (
            'Links zeigen auf die bestehenden App-Routen; in dieser Vorschau wird nur das Ziel angezeigt.'
          )}
        </p>
        {!view ? (
          <p>Unbekannte Einheit.</p>
        ) : mode === 'exercise' ? (
          <div className="uu">
            <MerksaetzeExercise
              exercises={UNIT_102_EXERCISES}
              title={`${t('sec_merksaetze')} · ${view.titleDe}`}
              badge={DRAFT_BADGE}
              onExit={() => {
                returned.current = true
                setMode('overview')
              }}
            />
          </div>
        ) : (
          <UnitOverviewView view={view} lang={lang} t={t} onNavigate={setNav} overlays={overlays} headingRef={h1} />
        )}
      </main>
    </div>
  )
}
