/** Renders a bilingual "Deutsch / Русский" string unchanged, but marks the Russian part with lang="ru" for assistive technology. */
export function Bi({ text }: { text: string }) {
  const m = /^(.*?)(\s[/·]\s)([\u0400-\u04FF].*)$/.exec(text)
  if (!m) return <>{text}</>
  return (
    <span>
      {m[1]}
      {m[2]}
      <span lang="ru">{m[3]}</span>
    </span>
  )
}
