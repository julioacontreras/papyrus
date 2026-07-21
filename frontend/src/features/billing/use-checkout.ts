import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useApi } from '@/lib/api-context'
import { useSession } from '@/features/auth/use-session'
import type { AnalyticsEvent } from '@/lib/types'

/**
 * The single "Subscribe" behaviour used by every CTA in the product, so the
 * landing page, the pricing card and the upgrade gate can never disagree:
 *
 *   anonymous          → /register (pay after there's an account to attach to)
 *   signed in, no sub  → Stripe Checkout
 *   subscriber         → /app
 */
export function useSubscribeCta(source: string) {
  const api = useApi()
  const navigate = useNavigate()
  const { session, isSubscriber, isAuthenticated } = useSession()

  const checkout = useMutation({
    mutationFn: () => api.startCheckout(),
    onSuccess: ({ url }) => {
      // Relative URL only in the mock; Stripe returns an absolute one.
      if (url.startsWith('/')) navigate(url)
      else window.location.assign(url)
    },
  })

  function onClick() {
    void api.track('cta_clicked' satisfies AnalyticsEvent, {
      source,
      authenticated: isAuthenticated,
      subscriber: isSubscriber,
    })

    if (!session) return navigate('/register')
    if (isSubscriber) return navigate('/app')
    checkout.mutate()
  }

  return {
    onClick,
    isPending: checkout.isPending,
    error: checkout.error,
    label: isSubscriber ? 'Open the editor' : 'Subscribe — $12/month',
  }
}
