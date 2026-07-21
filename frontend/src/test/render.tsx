import type { ReactElement } from 'react'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient } from '@tanstack/react-query'
import { Providers } from '@/app/providers'
import type { Api } from '@/lib/api'

/** Mounts a tree with the real providers, an injectable Api, and a router
 *  seeded at `route`. Retries are off so failure paths assert immediately. */
export function renderApp(
  ui: ReactElement,
  { api, route = '/' }: { api: Api; route?: string },
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  return render(
    <Providers api={api} queryClient={queryClient}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </Providers>,
  )
}
