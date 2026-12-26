import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { UnitOverviewPreview } from './UnitOverviewPreview'

// DEVELOPMENT-ONLY entry of dev-unit-overview.html. Never imported by the application; not reachable from index.html.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <UnitOverviewPreview />
  </StrictMode>,
)
