/** A clicked option is scored exactly: authored B1 exercises have options that differ only by a comma, and the comma is what is being asked. */
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AppProvider } from '../src/app/store'
import { B1_CONTENT } from '../src/data/b1/b1-content'
import { fromExercise } from '../src/features/tests/questions'
import { QuizRunner } from '../src/features/tests/QuizRunner'

afterEach(cleanup)

describe('options that differ only by punctuation', () => {
  for (const id of ['b1-ex-30-09', 'b1-ex-314-06', 'b1-ex-336-05']) {
    const question = fromExercise(B1_CONTENT.exercises.find(e => e.id === id)!)
    for (const option of question.options!)
      it(`${id}: "${option}" is ${option === question.answer ? 'right' : 'wrong'}`, async () => {
        const { container } = render(
          <AppProvider>
            <QuizRunner questions={[question]} activity={{ id: 'test:comma', kind: 'quiz' }} onDone={() => undefined} />
          </AppProvider>,
        )
        fireEvent.click([...container.querySelectorAll('.option')].find(e => e.textContent === option)!)
        await act(async () => {})
        expect(container.querySelector('.feedback--ok') !== null).toBe(option === question.answer)
        expect([...container.querySelectorAll('.option.is-right')].map(e => e.textContent)).toEqual([question.answer])
      })
  }
})
