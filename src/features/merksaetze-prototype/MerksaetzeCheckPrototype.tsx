import { useState } from 'react'
import { Button, Card, ProgressBar } from '../../components/ui'
import { UNIT_102_EXERCISES, type PrototypeExercise } from './unit102-exercises'

/**
 * ISOLATED PROTOTYPE — Merksätze check for A1 Unit 102. Not routed, not linked, not part of any unit or progress.
 * State lives only in React component state (`useState`): nothing is written to any store, to localStorage or to any progress API,
 * and no completion key or activity result exists. The learner-facing strings are prototype text only.
 *
 * Flow: one exercise at a time with a fixed option order. A chosen option is checked immediately. A wrong answer shows feedback and
 * offers "retry" (the same exercise, the wrong option stays marked) or "skip". The summary counts the exercises that were
 * completed correctly (and how many on the first try); unfinished ones can be repeated.
 *
 * The logic lives in `useMerksaetzeCheck`; it is presentation-free so a different visual design can reuse it unchanged
 * (`MerksaetzeCheckPrototype` below is the first, plain view of it).
 */

export const PROTOTYPE_TEXT = {
  draft: 'machine-proposed · Entwurf, nicht geprüft / черновик, не проверено',
  title: 'Merksätze-Check · Einheit 102 (Prototyp)',
  right: 'Richtig! / Верно!',
  wrong: 'Nicht richtig. / Неверно.',
  retry: 'Nochmal versuchen / Ещё раз',
  skip: 'Weiter / Дальше',
  next: 'Weiter / Дальше',
  finish: 'Ergebnis / Результат',
  repeat: 'Offene Aufgaben wiederholen / Повторить нерешённые',
  restart: 'Von vorn / Сначала',
}
const TEXT = PROTOTYPE_TEXT

export interface MerksaetzeCheckState {
  exercises: readonly PrototypeExercise[]
  total: number
  /** the exercise indices in the current round (all five, or only the unsolved ones in a repeat round) */
  queue: number[]
  /** position within the queue */
  pos: number
  /** index of the current exercise in `exercises` (meaningful while not `done`) */
  exIndex: number
  ex: PrototypeExercise
  lastInQueue: boolean
  /** options already chosen wrongly in the current exercise */
  wrongPicks: number[]
  answeredRight: boolean
  hasWrong: boolean
  solved: number[]
  firstTry: number[]
  missed: number[]
  done: boolean
  /** exercises not solved correctly yet */
  open: number[]
  choose: (optionIndex: number) => void
  /** leave the current exercise (after a correct answer, or skipping after a wrong one) */
  advance: () => void
  repeatOpen: () => void
  restart: () => void
}

export function useMerksaetzeCheck(exercises: readonly PrototypeExercise[] = UNIT_102_EXERCISES): MerksaetzeCheckState {
  const all = () => exercises.map((_e, i) => i)
  const [queue, setQueue] = useState<number[]>(all)
  const [pos, setPos] = useState(0)
  const [wrongPicks, setWrongPicks] = useState<number[]>([])
  const [solved, setSolved] = useState<number[]>([])
  const [firstTry, setFirstTry] = useState<number[]>([])
  const [missed, setMissed] = useState<number[]>([]) // exercises that had at least one wrong pick
  const [answeredRight, setAnsweredRight] = useState(false)
  const [done, setDone] = useState(false)

  const exIndex = queue[pos]
  const ex = exercises[exIndex]
  const lastInQueue = pos === queue.length - 1
  const open = all().filter(i => !solved.includes(i))

  const advance = () => {
    if (lastInQueue) setDone(true)
    else setPos(pos + 1)
    setWrongPicks([])
    setAnsweredRight(false)
  }

  const choose = (optionIndex: number) => {
    if (answeredRight || wrongPicks.includes(optionIndex)) return
    if (ex.options[optionIndex].correct) {
      setAnsweredRight(true)
      setSolved(s => (s.includes(exIndex) ? s : [...s, exIndex]))
      if (wrongPicks.length === 0 && !missed.includes(exIndex)) setFirstTry(f => (f.includes(exIndex) ? f : [...f, exIndex]))
    } else {
      setWrongPicks(w => [...w, optionIndex])
      setMissed(m => (m.includes(exIndex) ? m : [...m, exIndex]))
    }
  }

  const repeatOpen = () => {
    setQueue(open)
    setPos(0)
    setWrongPicks([])
    setAnsweredRight(false)
    setDone(false)
  }

  const restart = () => {
    setQueue(all())
    setPos(0)
    setWrongPicks([])
    setSolved([])
    setFirstTry([])
    setMissed([])
    setAnsweredRight(false)
    setDone(false)
  }

  return {
    exercises,
    total: exercises.length,
    queue,
    pos,
    exIndex,
    ex,
    lastInQueue,
    wrongPicks,
    answeredRight,
    hasWrong: wrongPicks.length > 0 && !answeredRight,
    solved,
    firstTry,
    missed,
    done,
    open,
    choose,
    advance,
    repeatOpen,
    restart,
  }
}

export interface MerksaetzeCheckPrototypeProps {
  /** defaults to the five Unit 102 drafts; tests may pass others */
  exercises?: readonly PrototypeExercise[]
}

export function MerksaetzeCheckPrototype({ exercises = UNIT_102_EXERCISES }: MerksaetzeCheckPrototypeProps) {
  const s = useMerksaetzeCheck(exercises)
  const { total, solved, firstTry, open, ex, pos, queue, wrongPicks, answeredRight, hasWrong, lastInQueue } = s

  if (s.done) {
    return (
      <div className="stack" data-testid="proto-summary">
        <Card tone="blue">
          <small data-testid="proto-draft">{TEXT.draft}</small>
          <h3>{TEXT.title}</h3>
          <p data-testid="proto-result">
            Richtig gelöst: {solved.length} / {total} · Результат: {solved.length} из {total}
          </p>
          <p data-testid="proto-first-try">
            Beim ersten Versuch: {firstTry.length} / {total} · С первой попытки: {firstTry.length}
          </p>
        </Card>
        {open.length > 0 && <Button onClick={s.repeatOpen}>{TEXT.repeat}</Button>}
        <Button variant="soft" onClick={s.restart}>
          {TEXT.restart}
        </Button>
      </div>
    )
  }

  return (
    <div className="stack" data-testid="proto-root">
      <Card tone="neutral">
        <small data-testid="proto-draft">{TEXT.draft}</small>
        <h3>{TEXT.title}</h3>
        <ProgressBar value={Math.round((solved.length / total) * 100)} label={`${solved.length} / ${total}`} />
      </Card>
      <Card>
        <p data-testid="proto-counter">
          Aufgabe {pos + 1} von {queue.length}
        </p>
        <p className="muted">{ex.instruction}</p>
        <p>
          <b className="de" data-testid="proto-prompt">
            {ex.prompt}
          </b>
        </p>
        <div className="stack">
          {ex.options.map((o, i) => {
            const picked = wrongPicks.includes(i)
            const showRight = answeredRight && o.correct
            return (
              <Button
                key={i}
                variant={showRight ? 'primary' : 'soft'}
                block
                data-testid={`proto-option-${i}`}
                data-state={showRight ? 'correct' : picked ? 'wrong' : 'open'}
                disabled={answeredRight || picked}
                onClick={() => s.choose(i)}
              >
                {o.text}
              </Button>
            )
          })}
        </div>
        <div role="status" aria-live="polite" data-testid="proto-feedback">
          {answeredRight && <p>{TEXT.right}</p>}
          {hasWrong && <p>{TEXT.wrong}</p>}
        </div>
        {hasWrong && (
          <div className="stack">
            <p className="muted">{TEXT.retry}</p>
            <Button variant="ghost" data-testid="proto-skip" onClick={s.advance}>
              {TEXT.skip}
            </Button>
          </div>
        )}
        {answeredRight && (
          <Button data-testid="proto-next" onClick={s.advance}>
            {lastInQueue ? TEXT.finish : TEXT.next}
          </Button>
        )}
      </Card>
    </div>
  )
}
