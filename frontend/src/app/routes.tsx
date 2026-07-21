import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ButtonLink } from '@/components/ui/button'
import { FullPageSpinner, RequireAuth, RequireSubscription } from './guards'

// The editor pulls in TipTap/ProseMirror; keeping it out of the landing
// bundle matters because the landing page is the conversion surface.
const LandingPage = lazy(() => import('@/pages/landing'))
const BillingSuccessPage = lazy(() => import('@/pages/billing-success'))
const WorkspaceLayout = lazy(() => import('@/pages/workspace/workspace-layout'))
const WorkspaceIndex = lazy(() => import('@/pages/workspace/workspace-index'))
const DocumentEditor = lazy(() => import('@/pages/workspace/document-editor'))

import { LoginPage, RegisterPage } from '@/pages/auth'

export function AppRoutes() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />

        <Route
          path="/billing/success"
          element={
            <RequireAuth>
              <BillingSuccessPage />
            </RequireAuth>
          }
        />

        <Route
          path="/app"
          element={
            <RequireAuth>
              <WorkspaceLayout />
            </RequireAuth>
          }
        >
          <Route
            index
            element={
              <RequireSubscription>
                <WorkspaceIndex />
              </RequireSubscription>
            }
          />
          <Route
            path=":docId"
            element={
              <RequireSubscription>
                <DocumentEditor />
              </RequireSubscription>
            }
          />
        </Route>

        <Route path="/billing/portal-unavailable" element={<Navigate to="/app" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}

function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-s4 px-6 text-center">
      <h1 className="font-display text-4xl font-bold text-ink">
        This page doesn't exist
      </h1>
      <p className="max-w-[420px] text-[15px] leading-[1.6] text-ink-muted">
        The link may be out of date. Everything else is where you left it.
      </p>
      <ButtonLink to="/" variant="secondary">
        Back to home
      </ButtonLink>
    </main>
  )
}
