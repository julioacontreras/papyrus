import { Navigate, useNavigate } from 'react-router-dom'
import { FilePlus2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/misc'
import {
  useCreateDocument,
  useDocuments,
} from '@/features/documents/use-documents'
import { ApiError } from '@/lib/api-error'
import UpgradePrompt from './upgrade-gate'

/**
 * `/app`: the empty state (screen 05) when there is nothing yet, otherwise
 * straight into the most recently edited document.
 */
export default function WorkspaceIndex() {
  const navigate = useNavigate()
  const documents = useDocuments()
  const create = useCreateDocument()

  if (documents.isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center p-s8">
        <Skeleton className="h-40 w-full max-w-[440px]" />
      </div>
    )
  }

  if (documents.isError) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-s4 p-s8 text-center">
        <h1 className="font-display text-2xl font-bold text-ink">
          We couldn't load your documents
        </h1>
        <p className="max-w-[440px] text-[15px] leading-[1.6] text-ink-muted">
          The request didn't get through. Your documents are safe — this is a
          loading problem, not a data one.
        </p>
        <Button variant="secondary" onClick={() => documents.refetch()}>
          Try again
        </Button>
      </div>
    )
  }

  const first = documents.data?.[0]
  if (first) return <Navigate to={`/app/${first.id}`} replace />

  // Defensive: the list said "empty" but the server still refused the create
  // (stale cache). The cap is the server's call, so render the upgrade path.
  if (create.error instanceof ApiError && create.error.isDocumentLimit) {
    return (
      <div className="flex flex-1 items-center justify-center p-s6 md:p-s8">
        <UpgradePrompt source="doc_limit_empty_state" />
      </div>
    )
  }

  return (
    <div className="flex flex-1 items-center justify-center p-s6 md:p-s8">
      <div className="flex w-full max-w-[440px] flex-col items-center gap-s4 text-center">
        <span className="flex size-[60px] items-center justify-center rounded-lg bg-accent-soft">
          <FilePlus2 size={26} className="text-accent-ink" aria-hidden />
        </span>
        <h1 className="font-display text-[clamp(1.6rem,4vw,34px)] leading-[1.15] font-bold text-ink">
          Nothing written yet
        </h1>
        <p className="text-[15px] leading-[1.6] text-ink-muted">
          Create your first document and it opens straight into the editor. It
          saves itself as you type.
        </p>
        {create.isError && (
          <p role="alert" className="text-sm text-danger">
            We couldn't create that document. Try again.
          </p>
        )}
        <Button
          size="lg"
          disabled={create.isPending}
          onClick={() =>
            create.mutate(undefined, {
              onSuccess: (doc) => navigate(`/app/${doc.id}`),
            })
          }
        >
          {create.isPending ? 'Creating…' : 'Create your first document'}
        </Button>
      </div>
    </div>
  )
}
