import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  BadgeCheck,
  FileText,
  Menu,
  Plus,
  Search,
  User,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge, Brand, Skeleton } from '@/components/ui/misc'
import { useLogout, useSession } from '@/features/auth/use-session'
import {
  useCreateDocument,
  useDocuments,
} from '@/features/documents/use-documents'
import { useSubscribeCta } from '@/features/billing/use-checkout'
import { useApi } from '@/lib/api-context'
import { ApiError } from '@/lib/api-error'
import { cn, initialsFromEmail, relativeTime } from '@/lib/utils'

/**
 * App chrome shared by screens 04/05/06/08: topbar + sidebar + outlet.
 * The sidebar is a fixed 290px rail on desktop and a slide-over on mobile
 * (the design only covers desktop).
 */
export default function WorkspaceLayout() {
  const { session, isSubscriber } = useSession()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="flex h-dvh flex-col bg-bg">
      <Topbar
        email={session?.user.email ?? ''}
        isSubscriber={isSubscriber}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        sidebarOpen={sidebarOpen}
      />

      <div className="flex min-h-0 flex-1">
        <Sidebar
          isSubscriber={isSubscriber}
          open={sidebarOpen}
          onNavigate={() => setSidebarOpen(false)}
        />
        <main className="flex min-w-0 flex-1 flex-col bg-surface">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

function Topbar({
  email,
  isSubscriber,
  onToggleSidebar,
  sidebarOpen,
}: {
  email: string
  isSubscriber: boolean
  onToggleSidebar: () => void
  sidebarOpen: boolean
}) {
  const api = useApi()
  const logout = useLogout()
  const [portalError, setPortalError] = useState<string | null>(null)

  async function openPortal() {
    setPortalError(null)
    try {
      const { url } = await api.openBillingPortal()
      if (url.startsWith('/')) setPortalError('Billing portal is not available yet.')
      else window.location.assign(url)
    } catch {
      setPortalError("Couldn't open the billing portal. Try again.")
    }
  }

  return (
    <header className="flex items-center justify-between border-b border-border bg-surface px-s5 py-s4">
      <div className="flex items-center gap-s3">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="text-ink-muted md:hidden"
          aria-label={sidebarOpen ? 'Close document list' : 'Open document list'}
          aria-expanded={sidebarOpen}
        >
          {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <Brand size={21} />
      </div>

      <div className="flex items-center gap-s4">
        {isSubscriber ? (
          <Badge className="bg-accent-soft text-accent-ink">
            <BadgeCheck size={14} aria-hidden />
            Pro — active
          </Badge>
        ) : (
          <Badge className="bg-surface-sunken text-ink-muted">
            <User size={14} aria-hidden />
            Free account
          </Badge>
        )}

        {isSubscriber && (
          <button
            type="button"
            onClick={openPortal}
            className="hidden text-[13px] text-ink-muted hover:text-ink sm:block"
          >
            Manage billing
          </button>
        )}

        <button
          type="button"
          onClick={() => logout.mutate()}
          disabled={logout.isPending}
          className="text-[13px] text-ink-muted hover:text-ink"
        >
          Log out
        </button>

        <span
          className="flex size-[30px] items-center justify-center rounded-full bg-surface-sunken text-xs font-semibold text-ink-muted"
          title={email}
        >
          {initialsFromEmail(email)}
        </span>
      </div>

      {portalError && (
        <p role="alert" className="sr-only">
          {portalError}
        </p>
      )}
    </header>
  )
}

function Sidebar({
  isSubscriber,
  open,
  onNavigate,
}: {
  isSubscriber: boolean
  open: boolean
  onNavigate: () => void
}) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const documents = useDocuments()
  const create = useCreateDocument()
  const upgrade = useSubscribeCta('doc_limit')

  const items = (documents.data ?? []).filter((doc) =>
    doc.title.toLowerCase().includes(query.trim().toLowerCase()),
  )

  // The list length gates the button as UX; the server re-checks on create.
  const atLimit = !isSubscriber && (documents.data?.length ?? 0) >= 1
  const limitHit =
    atLimit ||
    (create.error instanceof ApiError && create.error.isDocumentLimit)

  function onCreate() {
    create.mutate(undefined, {
      onSuccess: (doc) => {
        onNavigate()
        navigate(`/app/${doc.id}`)
      },
    })
  }

  return (
    <aside
      className={cn(
        'w-[290px] shrink-0 flex-col gap-s4 border-r border-border bg-surface-sunken p-s4',
        'max-md:absolute max-md:inset-y-0 max-md:top-[63px] max-md:z-20 max-md:shadow-lg',
        open ? 'flex' : 'hidden md:flex',
      )}
    >
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold tracking-[0.8px] text-ink-faint">
          DOCUMENTS
        </h2>
        <Button
          size="sm"
          onClick={onCreate}
          disabled={atLimit || create.isPending}
          // The design shows this dimmed rather than hidden at the limit: the
          // capability stays visible so the upgrade path is legible.
          title={
            atLimit
              ? 'Free accounts include one document — upgrade for unlimited'
              : 'New document'
          }
        >
          <Plus size={13} aria-hidden />
          New
        </Button>
      </div>

      {limitHit && (
        <div className="flex flex-col gap-s2 rounded-sm border border-border bg-surface p-s3">
          <p className="text-xs leading-[1.5] text-ink-muted">
            Free accounts include one document. Upgrade for unlimited.
          </p>
          <button
            type="button"
            onClick={upgrade.onClick}
            disabled={upgrade.isPending}
            className="self-start text-xs hover:underline font-semibold text-accent-ink"
          >
            {upgrade.isPending ? 'Opening checkout…' : 'Subscribe — $12/month'}
          </button>
        </div>
      )}

      <div className="flex items-center gap-s2 rounded-sm border border-border bg-surface px-s3 py-s2">
        <Search size={14} className="shrink-0 text-ink-faint" aria-hidden />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search documents"
          aria-label="Search documents"
          className="w-full bg-transparent text-[13px] text-ink placeholder:text-ink-faint focus:outline-none"
        />
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-s1 overflow-y-auto">
        {documents.isLoading ? (
          <>
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </>
        ) : documents.isError ? (
          <div className="flex flex-col items-start gap-s2 px-s3 py-s5">
            <p className="text-xs leading-[1.5] text-ink-muted">
              We couldn't load your documents.
            </p>
            <button
              type="button"
              onClick={() => documents.refetch()}
              className="text-xs font-semibold text-accent-ink"
            >
              Try again
            </button>
          </div>
        ) : items.length === 0 ? (
          <EmptyList
            note={
              query
                ? `No documents match “${query}”.`
                : 'Your documents will appear here.'
            }
          />
        ) : (
          items.map((doc) => (
            <NavLink
              key={doc.id}
              to={`/app/${doc.id}`}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex flex-col gap-0.5 rounded-sm border p-s3',
                  isActive
                    ? 'border-border bg-surface'
                    : 'border-transparent hover:bg-surface',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'truncate text-sm',
                      isActive
                        ? 'font-semibold text-ink'
                        : 'font-medium text-ink-muted',
                    )}
                  >
                    {doc.title}
                  </span>
                  <span className="text-[11px] text-ink-faint">
                    {relativeTime(doc.updatedAt)}
                  </span>
                </>
              )}
            </NavLink>
          ))
        )}
      </div>
    </aside>
  )
}

function EmptyList({ note }: { note: string }) {
  return (
    <div className="flex flex-col items-center gap-s2 px-s3 py-s5 text-center">
      <FileText size={20} className="text-ink-faint" aria-hidden />
      <p className="text-xs leading-[1.5] text-ink-faint">{note}</p>
    </div>
  )
}
