/** minimal line icons (24×24, stroke = currentColor); decorative, so always aria-hidden */
const PATHS: Record<string, string> = {
  vocabulary: 'M6 4h12v16l-6-4-6 4z',
  grammar: 'M5 7h14M5 12h9M5 17h12',
  merksaetze: 'M7 7h4v5c0 3-2 4.5-4 5M14 7h4v5c0 3-2 4.5-4 5',
  reading: 'M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5V19.5',
  listening: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H4zM17 14h3v5h-3z',
  writing: 'M4 20l1-4L16 5l3 3L8 19z M14 7l3 3',
  test: 'M12 3l2.4 1.6 2.9-.2 1 2.7 2.4 1.7-.9 2.8.9 2.8-2.4 1.7-1 2.7-2.9-.2L12 21l-2.4-1.6-2.9.2-1-2.7L3.3 15l.9-2.8-.9-2.8 2.4-1.7 1-2.7 2.9.2zM9 12l2 2 4-4',
  review: 'M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5',
  speaking: 'M12 4a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v3',
}

export function AreaIcon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name] ?? PATHS.test} />
    </svg>
  )
}
