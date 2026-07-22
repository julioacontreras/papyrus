import { useEffect, useRef, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { Check, Circle, Info, Loader } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Brand, Spinner } from '@/components/ui/misc'
import { sessionKey, useSession } from '@/features/auth/use-session'
import { useApi } from '@/lib/api-context'
import { cn } from '@/lib/utils'

const POLL_INTERVAL_MS = 2000
const FALLBACK_AFTER_MS = 20_000

/**
 * Screen 07 — the honest answer to "payment succeeded, webhook is late".
 *
 * Access is never granted from this page. It polls the server's own view of
 * the subscription, and if the webhook still hasn't landed after 20s it asks
 * the server to reconcile against the checkout session directly. Both paths
 * end with the server deciding.
 */
export default function BillingSuccessPage() {
  const api = useApi()
  const queryClient = useQueryClient()
  const { session, isSubscriber } = useSession()
  const [params] = useSearchParams()
  const checkoutSessionId = params.get('session_id')

  const [elapsed, setElapsed] = useState(0)
  const [reconcileFailed, setReconcileFailed] = useState(false)
  const reconcileAttempted = useRef(false)

  // Poll the session until the server says the subscription is active.
  useEffect(() => {
    if (isSubscriber) return
    const id = setInterval(() => {
      setElapsed((ms) => ms + POLL_INTERVAL_MS)
      void queryClient.invalidateQueries({ queryKey: sessionKey })
    }, POLL_INTERVAL_MS)
    return () => clearInterval(id)
  }, [isSubscriber, queryClient])

  // Fallback: ask the server to read the checkout session from Stripe.
  useEffect(() => {
    if (isSubscriber || elapsed < FALLBACK_AFTER_MS) return
    if (!checkoutSessionId || reconcileAttempted.current) return
    reconcileAttempted.current = true

    api
      .reconcileCheckout(checkoutSessionId)
      .then((next) => queryClient.setQueryData(sessionKey, next))
      .catch(() => setReconcileFailed(true))
  }, [api, checkoutSessionId, elapsed, isSubscriber, queryClient])

  if (isSubscriber) return <Navigate to="/app" replace />
  if (!session) return <Navigate to="/login" replace />

  const timedOut = elapsed >= FALLBACK_AFTER_MS
  const steps = [
    { label: 'Payment captured by Stripe', state: 'done' as const },
    { label: 'Checkout session completed', state: 'done' as const },
    { label: 'Waiting for webhook confirmation', state: 'active' as const },
    { label: 'Subscription activated', state: 'pending' as const },
  ]

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-s6 bg-bg px-6 py-s8">
      <Brand size={24} to={null} />

      <div className="flex w-full max-w-[560px] flex-col items-center gap-s5 rounded-lg border border-border bg-surface p-s6 md:p-s7">
        <Spinner size={56} />

        <h1 className="font-display text-center text-[clamp(1.6rem,4vw,34px)] leading-[1.15] font-bold text-ink">
          Confirming your payment
        </h1>

        <p className="text-center text-[15px] leading-[1.65] text-ink-muted">
          Stripe has your payment. We're waiting for its confirmation to reach
          our server — access is granted there, never from this page. This
          usually takes a second or two.
        </p>

        {/* Indeterminate progress: it reflects waiting, not a known duration. */}
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken"
          role="progressbar"
          aria-label="Waiting for confirmation"
        >
          <div className="h-full w-1/3 animate-pulse rounded-full bg-accent-ink" />
        </div>

        <ol className="flex w-full flex-col gap-s3 pt-s2" aria-live="polite">
          {steps.map(({ label, state }) => (
            <li key={label} className="flex items-center gap-s3">
              {state === 'done' && (
                <Check size={16} className="shrink-0 text-success" aria-hidden />
              )}
              {state === 'active' && (
                <Loader
                  size={16}
                  className="shrink-0 animate-spin text-accent-ink"
                  aria-hidden
                />
              )}
              {state === 'pending' && (
                <Circle size={16} className="shrink-0 text-ink-faint" aria-hidden />
              )}
              <span
                className={cn(
                  'text-sm',
                  state === 'pending' ? 'text-ink-faint' : 'text-ink',
                )}
              >
                {label}
              </span>
            </li>
          ))}
        </ol>

        <div className="flex w-full items-start gap-s3 rounded-md bg-surface-sunken p-s4">
          <Info size={16} className="mt-0.5 shrink-0 text-ink-muted" aria-hidden />
          <p className="text-[13px] leading-[1.6] text-ink-muted">
            {timedOut && reconcileFailed
              ? "We still can't confirm the subscription. Your payment is safe — open Papyrus again in a minute, or contact support@papyrus.app and we'll sort it out."
              : timedOut
                ? "Taking longer than expected. We're checking your subscription directly with Stripe now."
                : "Taking longer than 20 seconds? We'll check your subscription directly with Stripe and unlock it. You can safely close this page — nothing is lost."}
          </p>
        </div>

        {timedOut && (
          <Button
            variant="secondary"
            onClick={() => {
              reconcileAttempted.current = false
              setReconcileFailed(false)
              void queryClient.invalidateQueries({ queryKey: sessionKey })
            }}
          >
            Check again
          </Button>
        )}
      </div>
    </main>
  )
}
