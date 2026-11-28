import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

if (
  typeof window !== 'undefined' &&
  typeof HTMLButtonElement !== 'undefined' &&
  !('interestForElement' in HTMLButtonElement.prototype)
) {
  void import('interestfor')
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
