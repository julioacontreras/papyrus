import { useState, type ReactNode } from 'react'
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { ApiProvider } from '@/lib/api-context'
import { ApiError } from '@/lib/api-error'
import { sessionKey } from '@/features/auth/use-session'
import type { Api } from '@/lib/api'

export function makeQueryClient() {
  // A 403 means the server's view of the subscription no longer matches what
  // we rendered (expired, downgraded in another tab). Refetching the session
  // lets the UpgradeGate take over instead of surfacing a dead-end error.
  const resyncSessionOnForbidden = (error: unknown) => {
    if (error instanceof ApiError && error.isForbidden) {
      void client.invalidateQueries({ queryKey: sessionKey })
    }
  }

  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: resyncSessionOnForbidden }),
    mutationCache: new MutationCache({ onError: resyncSessionOnForbidden }),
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

  return client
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
