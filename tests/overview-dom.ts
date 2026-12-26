// U1: readers for the production unit page (the universal overview). One card per area (`area-<key>`), review and extras as `row-<section>`.
export const cards = (root: ParentNode = document): HTMLElement[] => [...root.querySelectorAll<HTMLElement>('[data-testid^="area-"], [data-testid^="row-"]')]
/** the cards a learner can open: a card in the "not ready" state has no link */
export const openCards = (root: ParentNode = document): HTMLElement[] => cards(root).filter(c => c.querySelector('a'))
export const notReadyCards = (root: ParentNode = document): HTMLElement[] => cards(root).filter(c => c.getAttribute('data-state') === 'notReady')
export const cardHref = (c: Element | undefined): string | null => c?.querySelector('a')?.getAttribute('href') ?? null
export const cardLabel = (c: Element): string => c.querySelector('h3')?.textContent ?? ''
export const area = (key: string, root: ParentNode = document): HTMLElement | null => root.querySelector<HTMLElement>(`[data-testid="area-${key}"]`)
