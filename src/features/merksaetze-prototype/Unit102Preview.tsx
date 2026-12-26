import { MerksaetzeCheckPrototype } from './MerksaetzeCheckPrototype'

/**
 * DEVELOPMENT-ONLY page body for the Unit 102 prototype preview. Only `preview-entry.tsx` (loaded by `dev-merksaetze-102.html`,
 * which the production build never includes) renders it. It adds a heading and the draft warning around the existing prototype
 * component and nothing else: no router, no store, no storage.
 */
export function Unit102Preview() {
  return (
    <main style={{ maxWidth: 560, margin: '0 auto', padding: '16px 12px 40px' }}>
      <h1 style={{ fontSize: '1.25rem', margin: '0 0 8px' }}>A1 · Unit 102 · Merksätze</h1>
      <p
        role="note"
        data-testid="preview-warning"
        style={{ margin: '0 0 16px', padding: '8px 12px', border: '2px solid #d33', borderRadius: 8, fontWeight: 700 }}
      >
        MACHINE-PROPOSED — NOT APPROVED
      </p>
      <MerksaetzeCheckPrototype />
    </main>
  )
}
