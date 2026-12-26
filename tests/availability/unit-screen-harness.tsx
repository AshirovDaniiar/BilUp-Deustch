// Shared by the step-5 unit-page tests: render the real app at a unit page and read what the learner sees.
import { act, cleanup, render } from '@testing-library/react'
import { AppProvider } from '../../src/app/store'
import { App } from '../../src/app/App'
import { defaultProgress } from '../../src/storage/defaults'
import { KEY } from '../helpers'

export interface Row {
  label: string
  href: string | null
  inert: boolean
  num: string
  done: boolean
  sub: string
}
export interface PageSnapshot {
  eyebrow: string
  title: string
  progress: string
  rows: Row[]
  extra: string[]
}

/** Renders the unit page and leaves it mounted (the caller reads the DOM and cleans up). */
export async function openUnit(id: number, completed: readonly string[], lang: 'ru' | 'ky' | 'de' = 'ru'): Promise<void> {
  localStorage.clear()
  localStorage.setItem(KEY, JSON.stringify({ ...defaultProgress(), lang, completed: [...completed] }))
  window.location.hash = `#/learn/unit/${id}`
  render(
    <AppProvider>
      <App />
    </AppProvider>,
  )
  await act(async () => {
    await new Promise(r => setTimeout(r, 20))
  })
}

export async function pageOf(id: number, completed: readonly string[], lang: 'ru' | 'ky' | 'de' = 'ru'): Promise<PageSnapshot> {
  await openUnit(id, completed, lang)
  // CURRENT units render the universal unit overview (U1): read its cards into the same snapshot shape. Legacy units keep the historical page below.
  if (document.querySelector('[data-testid="unit-overview"]')) {
    const text = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim()
    const cards = [...document.querySelectorAll('[data-testid^="area-"], [data-testid^="row-"]')]
    const snapNew = {
      eyebrow: text(document.querySelector('.uu-eyebrow')),
      title: text(document.querySelector('h1')),
      progress: text(document.querySelector('.uu-ringbox span')) + ' ' + text(document.querySelector('.uu-ringbox b')),
      rows: cards.map(r => ({
        label: text(r.querySelector('h3')),
        href: r.querySelector('a')?.getAttribute('href') ?? null,
        inert: r.getAttribute('data-state') === 'notReady',
        num: '',
        done: !!r.querySelector('.uu-chip--done'),
        sub: text(r.querySelector('.uu-facts')),
      })),
      extra: [...document.querySelectorAll('[data-testid="extra-writing"] a')].map(a => a.getAttribute('href') ?? ''),
    }
    cleanup()
    return snapNew
  }
  const rows = [...document.querySelectorAll('.sections .secrow')].map(r => ({
    label: r.querySelector('b')?.textContent ?? '',
    href: r.getAttribute('href'),
    inert: r.hasAttribute('data-empty-section'),
    num: r.querySelector('.secrow__num')?.textContent ?? '',
    done: r.classList.contains('is-done'),
    sub: (r.querySelector('.grow')?.lastElementChild?.textContent ?? '').trim(),
  }))
  const snap = {
    eyebrow: document.querySelector('.eyebrow')?.textContent ?? '',
    title: document.querySelector('h1')?.textContent ?? '',
    progress: (document.querySelector('.card .row--between')?.textContent ?? '').trim(),
    rows,
    extra: [...document.querySelectorAll('[data-testid="extra-writing"] a')].map(a => a.getAttribute('href') ?? ''),
  }
  cleanup()
  return snap
}
