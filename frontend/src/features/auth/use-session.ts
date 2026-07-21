import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useApi } from '@/lib/api-context'
import type { Credentials, Session } from '@/lib/types'

export const sessionKey = ['session'] as const

/**
 * The session is server state, not client state: `GET /auth/me` is the only
 * authority on who you are and whether you may write. Nothing about auth is
 * stored in localStorage or decoded from a token in the browser.
 */
export function useSession() {
  const api = useApi()
  const query = useQuery({
    queryKey: sessionKey,
    queryFn: () => api.me(),
    // A 401 already resolves to null, so retrying only masks real outages.
    retry: 1,
    staleTime: 30_000,
  })

  return {
    session: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    /** Rendering hint only — every write is re-authorized server-side. */
    isSubscriber: query.data?.isSubscriber ?? false,
    isAuthenticated: query.data != null,
  }
}

export function useLogin() {
  return useSessionMutation((api, body: Credentials) => api.login(body))
}

export function useRegister() {
  return useSessionMutation((api, body: Credentials) => api.register(body))
}

function useSessionMutation<TVars>(
  fn: (api: ReturnType<typeof useApi>, vars: TVars) => Promise<Session>,
) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (vars: TVars) => fn(api, vars),
    onSuccess: (session) => {
      queryClient.setQueryData(sessionKey, session)
    },
  })
}

export function useLogout() {
  const api = useApi()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  return useMutation({
    mutationFn: () => api.logout(),
    onSettled: async () => {
      // Drop every cached query, not just the session: document lists and
      // bodies belong to the user who just left.
      queryClient.clear()
      navigate('/', { replace: true })
    },
  })
}
