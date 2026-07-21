import { Navigate, useLocation } from 'react-router-dom'
import { Spinner } from '@/components/ui/misc'
import { useSession } from '@/features/auth/use-session'
import UpgradeGate from '@/pages/workspace/upgrade-gate'

/**
 * Route guards are a *navigation* convenience, not a security boundary: they
 * only decide what to render. Every protected read and write is authorized
 * again on the server, which is what actually stops a non-subscriber.
 */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const { session, isLoading } = useSession()

  if (isLoading) return <FullPageSpinner />
  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  return <>{children}</>
}

/** Signed in but unsubscribed renders the upgrade gate in place of the app. */
export function RequireSubscription({ children }: { children: React.ReactNode }) {
  const { isSubscriber, isLoading } = useSession()

  if (isLoading) return <FullPageSpinner />
  if (!isSubscriber) return <UpgradeGate />
  return <>{children}</>
}

export function FullPageSpinner() {
  return (
    <div className="flex flex-1 items-center justify-center p-s8">
      <Spinner size={40} />
    </div>
  )
}
