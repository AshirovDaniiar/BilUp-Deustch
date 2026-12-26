import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Unit102Preview } from './Unit102Preview'
import '../../styles/base.css'
import '../../styles/features.css'

// DEVELOPMENT-ONLY entry of dev-merksaetze-102.html. Never imported by the application; not reachable from index.html.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Unit102Preview />
  </StrictMode>,
)
