import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { finishLogin } from './ai/openRouterReturn'
import { App } from './App'
import './index.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

// Here and not in a component, because React may run effects twice, and the code works once.
void finishLogin()

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
