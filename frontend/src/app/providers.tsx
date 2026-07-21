import { useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ApiProvider } from '@/lib/api-context'
import { ApiError } from '@/lib/api-error'
import type { Api } from '@/lib/api'

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // An expired session or a gated resource is an answer, not a fault —
        // retrying either just delays the UI that should be shown.
        retry: (count, error) =>
          !(
            error instanceof ApiError &&
            (error.isUnauthorized || error.isForbidden || error.isNotFound)
          ) && count < 2,
        refetchOnWindowFocus: true,
      },
    },
  })
}

export function Providers({
  children,
  api,
  queryClient,
}: {
  children: ReactNode
  api?: Api
  queryClient?: QueryClient
}) {
  const [client] = useState(() => queryClient ?? makeQueryClient())

  return (
    // The router is intentionally not part of this: tests mount the same
    // providers around a MemoryRouter.
    <QueryClientProvider client={client}>
      <ApiProvider api={api}>{children}</ApiProvider>
    </QueryClientProvider>
  )
}
