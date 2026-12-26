import { useEffect, useRef } from 'react'
import { Bi } from './Bi'
import { PROTOTYPE_TEXT as TEXT, useMerksaetzeCheck } from '../merksaetze-prototype/MerksaetzeCheckPrototype'
import type { PrototypeExercise, PrototypeKind } from '../merksaetze-prototype/unit102-exercises'

/**
 * DESIGN PREVIEW — the presentation of the isolated Merksätze exercises. It reuses `useMerksaetzeCheck` unchanged (same answer logic, same fixed
 * option order); only the markup and styling are new. Nothing here belongs to a particular unit: the host passes the exercises, the page heading
 * (`title`), the optional draft badge and, if wanted, its own interface strings (`labels`). Component state only: nothing is stored and no
 * progress API is touched.
 */

/** every interface string of the exercise chrome; `{k}`, `{n}` and `{pos}` are replaced by numbers */
export interface ExerciseLabels {
  back: string
  backToOverview: string
  taskRegion: string
  taskCounter: string
  optionsGroup: string
  optionRight: string
  optionWrong: string
  gap: string
  progressLabel: string
  progressValue: string
  resultHeading: string
  resultSolved: string
  resultFirstTry: string
  scoreLabel: string
  recapLabel: string
  recapFirst: string
  recapRetry: string
  recapOpen: string
  kinds: Record<PrototypeKind, string>
}

/** the German chrome of the draft (the exercise content itself is German; no other language set has been authored) */
export const DEFAULT_EXERCISE_LABELS: ExerciseLabels = {
  back: '‹ Übersicht',
  backToOverview: 'Zur Übersicht',
  taskRegion: 'Aufgabe',
  taskCounter: 'Aufgabe {pos} von {n}',
  optionsGroup: 'Antwortmöglichkeiten',
  optionRight: 'richtig',
  optionWrong: 'falsch',
  gap: 'Lücke',
  progressLabel: 'Fortschritt in dieser Übung',
  progressValue: '{k} von {n} gelöst',
  resultHeading: 'Ergebnis',
  resultSolved: 'Richtig gelöst: {k} / {n}',
  resultFirstTry: 'Beim ersten Versuch: {k} / {n}',
  scoreLabel: '{k} von {n} richtig gelöst',
  recapLabel: 'Rückblick',
  recapFirst: 'Beim ersten Versuch richtig',
  recapRetry: 'Nach Wiederholung richtig',
  recapOpen: 'Noch offen',
  kinds: { 'response-choice': 'Antwort wählen', 'question-choice': 'Frage wählen', 'verb-form-choice': 'Verbform wählen' },
}

/** badge text used by the machine-proposed drafts; a host passes it as `badge` (no badge is shown when it is omitted) */
export const DRAFT_BADGE = 'machine-proposed — not approved'
const KEYS = ['A', 'B', 'C', 'D']
const FB_ID = 'uu-feedback'
const fmt = (tpl: string, v: { k?: number; n?: number; pos?: number }) =>
  tpl.replace('{k}', String(v.k ?? '')).replace('{n}', String(v.n ?? '')).replace('{pos}', String(v.pos ?? ''))

/** renders the prompt; a `___` gap becomes a visible blank (the text stays in the DOM for assistive technology and tests) */
function Prompt({ text, gap }: { text: string; gap: string }) {
  const parts = text.split('___')
  return (
    <p className="uu-prompt" data-testid="proto-prompt" lang="de">
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 && (
            <span className="uu-blank" role="img" aria-label={gap}>
              ___
            </span>
          )}
        </span>
      ))}
    </p>
  )
}

function Score({ k, n, label }: { k: number; n: number; label: string }) {
  const r = 52
  const c = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 132 132" role="img" aria-label={fmt(label, { k, n })}>
      <circle className="uu-track" cx="66" cy="66" r={r} fill="none" strokeWidth="12" />
      <circle className={k === n ? 'uu-bar uu-bar--ok' : 'uu-bar'} cx="66" cy="66" r={r} fill="none" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(k / n) * c} ${c}`} transform="rotate(-90 66 66)" />
      <text x="66" y="68" textAnchor="middle" dominantBaseline="middle" fontSize="34">
        {k}/{n}
      </text>
    </svg>
  )
}

export interface MerksaetzeExerciseProps {
  /** the exercises to run (never defaulted: the component knows no unit) */
  exercises: readonly PrototypeExercise[]
  /** visually hidden page heading (h1) of the exercise, e.g. 'Merksätze · <unit title>' */
  title: string
  /** heading of the result page; defaults to '<title> · <resultHeading>' */
  resultTitle?: string
  /** optional badge next to the back button (e.g. DRAFT_BADGE); omitted → no badge */
  badge?: string
  /** overrides of the interface strings; anything missing falls back to DEFAULT_EXERCISE_LABELS */
  labels?: Partial<ExerciseLabels>
  onExit: () => void
}

export function MerksaetzeExercise({ onExit, exercises, title, resultTitle, badge, labels: custom }: MerksaetzeExerciseProps) {
  const L: ExerciseLabels = { ...DEFAULT_EXERCISE_LABELS, ...custom, kinds: { ...DEFAULT_EXERCISE_LABELS.kinds, ...custom?.kinds } }
  const s = useMerksaetzeCheck(exercises)
  const { total, solved, firstTry } = s
  const h1 = useRef<HTMLHeadingElement>(null)
  const counter = useRef<HTMLParagraphElement>(null)
  const nextBtn = useRef<HTMLButtonElement>(null)
  const optRefs = useRef<(HTMLButtonElement | null)[]>([])
  const lastTask = useRef(`${s.exIndex}:${s.pos}`)
  const wrongCount = s.wrongPicks.length

  // Focus management (the answered option becomes disabled, which would otherwise drop focus to <body>):
  //  - on entering the exercise / the result: the page heading; - on a new task: the task counter;
  //  - after a wrong pick: the first option that can still be chosen; - after the right pick: the continue button.
  useEffect(() => {
    h1.current?.focus()
  }, [s.done])
  useEffect(() => {
    const key = `${s.exIndex}:${s.pos}`
    if (lastTask.current !== key) {
      lastTask.current = key
      if (!s.done) counter.current?.focus()
    }
  }, [s.exIndex, s.pos, s.done])
  useEffect(() => {
    if (s.done) return
    if (s.answeredRight) nextBtn.current?.focus()
    else if (wrongCount > 0) optRefs.current.find(b => b && !b.disabled)?.focus()
  }, [wrongCount, s.answeredRight, s.done])

  if (s.done) {
    return (
      <div className="uu-result" data-testid="proto-summary">
        <h1 className="sr-only" ref={h1} tabIndex={-1}>
          {resultTitle ?? `${title} · ${L.resultHeading}`}
        </h1>
        <div className="uu-ex__bar">
          <button type="button" className="uu-btn uu-btn--soft uu-btn--sm" onClick={onExit}>
            {L.back}
          </button>
          {badge && (
            <span className="uu-badge" data-testid="proto-draft">
              {badge}
            </span>
          )}
        </div>
        <section className="uu-score">
          <Score k={solved.length} n={total} label={L.scoreLabel} />
          <h2>{L.resultHeading}</h2>
          <p data-testid="proto-result">
            {fmt(L.resultSolved, { k: solved.length, n: total })}
          </p>
          <p data-testid="proto-first-try">
            {fmt(L.resultFirstTry, { k: firstTry.length, n: total })}
          </p>
        </section>
        <ul className="uu-recap" aria-label={L.recapLabel}>
          {exercises.map((e, i) => {
            const kind = firstTry.includes(i) ? 'first' : solved.includes(i) ? 'retry' : 'open'
            return (
              <li key={e.id}>
                <span className={`uu-recap__ico uu-recap__ico--${kind}`} aria-hidden="true">
                  {kind === 'first' ? '✓' : kind === 'retry' ? '↻' : '–'}
                </span>
                <span>
                  <b lang="de">{e.prompt}</b>
                  <small>{kind === 'first' ? L.recapFirst : kind === 'retry' ? L.recapRetry : L.recapOpen}</small>
                </span>
              </li>
            )
          })}
        </ul>
        <div className="uu-actions" style={{ position: 'static', background: 'none', padding: 0 }}>
          {s.open.length > 0 && (
            <button type="button" className="uu-btn uu-btn--block" onClick={s.repeatOpen}>
              <Bi text={TEXT.repeat} />
            </button>
          )}
          <button type="button" className={`uu-btn uu-btn--block ${s.open.length > 0 ? 'uu-btn--soft' : ''}`} onClick={s.restart}>
            <Bi text={TEXT.restart} />
          </button>
          <button type="button" className="uu-btn uu-btn--ghost uu-btn--block" onClick={onExit}>
            {L.backToOverview}
          </button>
        </div>
      </div>
    )
  }

  const { ex, pos, queue, wrongPicks, answeredRight, hasWrong } = s
  return (
    <div className="uu-ex" data-testid="proto-root">
      <h1 className="sr-only" ref={h1} tabIndex={-1}>
        {title}
      </h1>
      <div className="uu-ex__bar">
        <button type="button" className="uu-btn uu-btn--soft uu-btn--sm" onClick={onExit}>
          {L.back}
        </button>
        {badge && (
          <span className="uu-badge" data-testid="proto-draft">
            {badge}
          </span>
        )}
      </div>

      <div>
        <div className="uu-steps" role="progressbar" aria-label={L.progressLabel} aria-valuemin={0} aria-valuemax={total} aria-valuenow={solved.length} aria-valuetext={fmt(L.progressValue, { k: solved.length, n: total })}>
          {exercises.map((e, i) => (
            <span key={e.id} className={`uu-step ${i === s.exIndex ? 'uu-step--now' : solved.includes(i) ? (firstTry.includes(i) ? 'uu-step--done' : 'uu-step--redo') : ''}`} />
          ))}
        </div>
        <p className="uu-count" data-testid="proto-counter" ref={counter} tabIndex={-1} style={{ marginTop: 8 }}>
          {fmt(L.taskCounter, { pos: pos + 1, n: queue.length })}
        </p>
      </div>

      <section className="uu-task" aria-label={L.taskRegion}>
        <span className="uu-kind">{L.kinds[ex.kind]}</span>
        <p className="uu-instr">{ex.instruction}</p>
        <Prompt text={ex.prompt} gap={L.gap} />
      </section>

      <div className="uu-opts" role="group" aria-label={L.optionsGroup}>
        {ex.options.map((o, i) => {
          const picked = wrongPicks.includes(i)
          const right = answeredRight && o.correct
          const state = right ? 'correct' : picked ? 'wrong' : 'open'
          return (
            <button
              key={i}
              ref={el => {
                optRefs.current[i] = el
              }}
              type="button"
              className="uu-opt"
              data-testid={`proto-option-${i}`}
              data-state={state}
              disabled={answeredRight || picked}
              onClick={() => s.choose(i)}
              aria-describedby={hasWrong && !answeredRight ? FB_ID : undefined}
              lang="de"
            >
              <span className="uu-opt__key" aria-hidden="true">
                {KEYS[i]}
              </span>
              <span className="uu-opt__text">{o.text}</span>
              {right && <span className="uu-opt__mark" aria-hidden="true">✓</span>}
              {picked && <span className="uu-opt__mark" aria-hidden="true">✕</span>}
              {right && <span className="sr-only">{L.optionRight}</span>}
              {picked && <span className="sr-only">{L.optionWrong}</span>}
            </button>
          )
        })}
      </div>

      <div className="uu-actions">
        <div className="uu-feedback" id={FB_ID} role="status" aria-live="polite" data-testid="proto-feedback">
          {answeredRight && (
            <div className="uu-fb uu-fb--ok">
              <span className="uu-fb__ico" aria-hidden="true">✓</span>
              <span>
                <Bi text={TEXT.right} />
              </span>
            </div>
          )}
          {hasWrong && (
            <div className="uu-fb uu-fb--no">
              <span className="uu-fb__ico" aria-hidden="true">✕</span>
              <span>
                <Bi text={TEXT.wrong} />
                <small>
                  <Bi text={TEXT.retry} />
                </small>
              </span>
            </div>
          )}
        </div>
        {answeredRight && (
          <button type="button" className="uu-btn uu-btn--block" data-testid="proto-next" ref={nextBtn} aria-describedby={FB_ID} onClick={s.advance}>
            <Bi text={s.lastInQueue ? TEXT.finish : TEXT.next} /> →
          </button>
        )}
        {hasWrong && (
          <button type="button" className="uu-btn uu-btn--ghost uu-btn--block" data-testid="proto-skip" onClick={s.advance}>
            <Bi text={TEXT.skip} />
          </button>
        )}
      </div>
    </div>
  )
}
