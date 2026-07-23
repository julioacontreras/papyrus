import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Brand, Spinner } from '@/components/ui/misc'

/**
 * On Render's free tier the backend host sleeps after inactivity, and the first
 * request wakes it with a ~50s cold start. The whole backend runs on one host,
 * so once `/api/health` answers, all four services are up. This gate polls that
 * probe before letting the app make its first real call, and — only if the wait
 * is long enough to notice — shows a "waking the server" screen instead of a
 * wall of failed requests.
 *
 * A warm backend answers in well under a second, so the spinner is held back by
 * SPINNER_DELAY_MS: a warm load renders the app with no flash of loading UI.
 */

// The client only reaches the backend through the same-origin `/api` proxy
// (Netlify rewrite in prod, Vite proxy in dev); `/api/health` maps to the
// gateway's health handler. See service-api/src/app.ts.
const HEALTH_URL = '/api/health'
const ATTEMPT_TIMEOUT_MS = 4000
const SPINNER_DELAY_MS = 1000
const TOTAL_BUDGET_MS = 60_000
const MAX_BACKOFF_MS = 4000

// Mock mode has no backend to wake — the in-memory API answers everything.
const usesRealBackend = import.meta.env.VITE_USE_MOCK_API === 'false'

async function pingHealth(signal: AbortSignal): Promise<boolean> {
  const timeout = new AbortController()
  const abortOnParent = () => timeout.abort()
  signal.addEventListener('abort', abortOnParent)
  const timer = setTimeout(() => timeout.abort(), ATTEMPT_TIMEOUT_MS)
  try {
    const res = await fetch(HEALTH_URL, {
      // The probe carries no session; keep it a plain cross-nothing GET.
      credentials: 'omit',
      cache: 'no-store',
      signal: timeout.signal,
    })
    return res.ok
  } catch {
    return false
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', abortOnParent)
  }
}

type Status = 'checking' | 'ready' | 'error'

export function ServerWakeGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>(
    usesRealBackend ? 'checking' : 'ready',
  )
  const [showSpinner, setShowSpinner] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const runProbe = useCallback((signal: AbortSignal) => {
    const startedAt = performance.now()
    let tries = 0

    const loop = async () => {
      while (!signal.aborted) {
        tries += 1
        if (await pingHealth(signal)) {
          if (!signal.aborted) setStatus('ready')
          return
        }
        if (signal.aborted) return
        if (performance.now() - startedAt > TOTAL_BUDGET_MS) {
          setStatus('error')
          return
        }
        // Linear backoff capped at MAX_BACKOFF_MS: quick early retries while the
        // host is spinning up, then a steady poll through the rest of the wake.
        const wait = Math.min(tries * 1000, MAX_BACKOFF_MS)
        await new Promise((resolve) => setTimeout(resolve, wait))
      }
    }

    void loop()
  }, [])

  useEffect(() => {
    if (status !== 'checking') return
    const controller = new AbortController()
    // Hold the spinner back so a warm backend never flashes a loading screen.
    const spinnerTimer = setTimeout(() => setShowSpinner(true), SPINNER_DELAY_MS)
    runProbe(controller.signal)
    return () => {
      controller.abort()
      clearTimeout(spinnerTimer)
    }
  }, [status, attempt, runProbe])

  const retry = () => {
    setShowSpinner(false)
    setStatus('checking')
    setAttempt((n) => n + 1)
  }

  if (status === 'ready') return <>{children}</>

  if (status === 'error') {
    return (
      <GateShell>
        <p className="text-ink font-semibold">Couldn’t reach the server</p>
        <p className="text-ink-muted max-w-sm text-sm">
          The service may still be waking up on the free tier. Give it a moment
          and try again.
        </p>
        <Button variant="primary" onClick={retry}>
          Retry
        </Button>
      </GateShell>
    )
  }

  // 'checking' — silent until the spinner delay elapses.
  if (!showSpinner) return null
  return (
    <GateShell>
      <Spinner size={44} />
      <p className="text-ink font-semibold">Waking the server…</p>
      <p className="text-ink-muted max-w-sm text-sm">
        The free tier puts the backend to sleep when it’s idle. This first load
        can take up to a minute — it’s instant afterwards.
      </p>
    </GateShell>
  )
}

function GateShell({ children }: { children: ReactNode }) {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-s4 p-s8 text-center"
      role="status"
      aria-live="polite"
    >
      <Brand size={28} to={null} />
      {children}
    </div>
  )
}
