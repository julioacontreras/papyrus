import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import { Providers } from './app/providers'
import { AppRoutes } from './app/routes'
import { ServerWakeGate } from './app/server-wake-gate'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Providers>
      <ServerWakeGate>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </ServerWakeGate>
    </Providers>
  </StrictMode>,
)
