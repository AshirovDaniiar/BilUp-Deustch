import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Unit102Design } from './Unit102Design'
import '../../styles/base.css'

// DEVELOPMENT-ONLY entry of dev-unit-102.html. Never imported by the application; not reachable from index.html.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Unit102Design />
  </StrictMode>,
)
