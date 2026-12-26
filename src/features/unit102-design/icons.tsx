import type { AreaKey } from './unit102-facts'

/** minimal line icons (24×24, stroke = currentColor); decorative, so always aria-hidden */
const PATHS: Record<AreaKey, string> = {
  vocabulary: 'M6 4h12v16l-6-4-6 4z',
  grammar: 'M5 7h14M5 12h9M5 17h12',
  merksaetze: 'M7 7h4v5c0 3-2 4.5-4 5M14 7h4v5c0 3-2 4.5-4 5',
  reading: 'M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5V19.5',
  listening: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H4zM17 14h3v5h-3z',
  writing: 'M4 20l1-4L16 5l3 3L8 19z M14 7l3 3',
  test: 'M12 3l2.4 1.6 2.9-.2 1 2.7 2.4 1.7-.9 2.8.9 2.8-2.4 1.7-1 2.7-2.9-.2L12 21l-2.4-1.6-2.9.2-1-2.7L3.3 15l.9-2.8-.9-2.8 2.4-1.7 1-2.7 2.9.2zM9 12l2 2 4-4',
}

export function AreaIcon({ name }: { name: AreaKey }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  )
}
