import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { ButtonLink } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Skeleton } from '@/components/ui/misc'
import { SpellCheck } from '@/features/documents/spell-check'
import { SpellSuggestions } from '@/features/documents/spell-suggestions'
import { useAutosave } from '@/features/documents/use-autosave'
import {
  useDeleteDocument,
  useDocument,
  useUpdateDocument,
} from '@/features/documents/use-documents'
import { ApiError } from '@/lib/api-error'
import { relativeTime } from '@/lib/utils'
import { EditorBar } from './editor-bar'

export default function DocumentEditor() {
  const { docId } = useParams<{ docId: string }>()
  const navigate = useNavigate()
  const query = useDocument(docId)
  const doc = query.data

  const autosave = useAutosave(docId ?? '')
  const rename = useUpdateDocument(docId ?? '')
  const remove = useDeleteDocument()

  const [title, setTitle] = useState('')
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  const discardTitleEdit = useRef(false)

  const editor = useEditor(
    {
      // The ignored-word list is scoped to this document, so the extension
      // needs the id it is stored under.
      extensions: [StarterKit, SpellCheck.configure({ documentId: docId ?? null })],
      editorProps: {
        attributes: {
          class: 'prose-papyrus min-h-[40vh] text-ink',
          'aria-label': 'Document body',
          lang: 'en',
          // The SpellCheck extension owns the underlining here — the native
          // checker would double up on it, and it skips loaded content anyway.
          spellcheck: 'false',
        },
      },
      onUpdate: ({ editor }) => {
        autosave.save({ contentJson: JSON.stringify(editor.getJSON()) })
      },
    },
    // Rebuilt per document so the undo history doesn't leak across documents.
    [docId],
  )

  // Load server content into the editor once per document. Every autosave
  // writes the response back into the query cache, so re-running `setContent`
  // on each `doc` change would rewrite the document mid-typing and drop the
  // cursor. Tracked per (editor, doc) pair: when `docId` changes, useEditor
  // destroys the old instance and hands us the new one an effect-tick later,
  // so the destroyed instance must be skipped and the load re-done on the
  // replacement.
  const loaded = useRef<{ editor: unknown; docId: string } | null>(null)
  useEffect(() => {
    if (!doc || !editor || editor.isDestroyed) return
    if (loaded.current?.editor === editor && loaded.current.docId === doc.id) return
    loaded.current = { editor, docId: doc.id }
    setTitle(doc.title)
    try {
      editor.commands.setContent(JSON.parse(doc.contentJson), { emitUpdate: false })
    } catch {
      // Unparseable content is still recoverable as plain text rather than
      // dropping the user into a blank document.
      editor.commands.setContent(doc.contentJson, { emitUpdate: false })
    }
  }, [doc, editor])

  // Keep the title in step when it changes server-side (e.g. after a rename).
  useEffect(() => {
    if (doc) setTitle(doc.title)
  }, [doc?.title])

  // Don't lose the last debounced keystrokes when navigating away. Runs on
  // unmount only — `autosave` is a fresh object each render, so depending on
  // it would flush (and re-render) on every keystroke.
  const saveNowRef = useRef(autosave.saveNow)
  saveNowRef.current = autosave.saveNow
  useEffect(() => () => saveNowRef.current(), [])

  if (query.isLoading) return <EditorSkeleton />

  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.isNotFound
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-s4 p-s8 text-center">
        <h1 className="font-display text-2xl font-bold text-ink">
          {notFound ? "That document doesn't exist" : "We couldn't open this document"}
        </h1>
        <p className="max-w-[420px] text-[15px] leading-[1.6] text-ink-muted">
          {notFound
            ? 'It may have been deleted, or it belongs to another account.'
            : 'The request failed. Check your connection and try again.'}
        </p>
        {notFound ? (
          <ButtonLink to="/app" variant="secondary">
            Back to your documents
          </ButtonLink>
        ) : (
          <button
            type="button"
            onClick={() => query.refetch()}
            className="text-sm font-semibold text-accent-ink"
          >
            Try again
          </button>
        )}
      </div>
    )
  }

  if (!doc) return null

  function commitTitle() {
    // Escape sets this before blurring; without it the blur handler would
    // still see the pre-revert value in its closure and save it anyway.
    if (discardTitleEdit.current) {
      discardTitleEdit.current = false
      setTitle(doc!.title)
      return
    }
    const next = title.trim()
    if (!next || next === doc!.title) {
      setTitle(doc!.title)
      return
    }
    rename.mutate({ title: next })
  }

  return (
    <>
      <EditorBar
        editor={editor}
        status={autosave.status}
        onRetry={autosave.retry}
        onRename={() => titleRef.current?.focus()}
        onDelete={() => setConfirmingDelete(true)}
      />

      <div className="flex-1 overflow-y-auto px-s5 py-s7 md:px-s6 md:py-s8">
        <div className="mx-auto flex w-full max-w-[680px] flex-col gap-s4">
          {/* Rename is inline on the title, as in the design — no modal. */}
          <input
            ref={titleRef}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={commitTitle}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
              if (event.key === 'Escape') {
                discardTitleEdit.current = true
                event.currentTarget.blur()
              }
            }}
            aria-label="Document title"
            lang="en"
            spellCheck
            maxLength={200}
            className="font-display bg-transparent text-[clamp(1.75rem,4vw,44px)] leading-[1.15] font-bold text-ink focus:outline-none"
          />
          <p className="text-[13px] text-ink-faint">
            {relativeTime(doc.updatedAt, 'Last edited')}
          </p>
          <EditorContent editor={editor} />
          <SpellSuggestions editor={editor} />
        </div>
      </div>

      <ConfirmDialog
        open={confirmingDelete}
        title={`Delete “${doc.title}”?`}
        body="This removes the document and its contents from your account. It can't be undone."
        confirmLabel="Delete document"
        pending={remove.isPending}
        error={remove.isError ? "We couldn't delete that document. Try again." : null}
        onCancel={() => setConfirmingDelete(false)}
        onConfirm={() =>
          remove.mutate(doc.id, {
            onSuccess: () => {
              setConfirmingDelete(false)
              navigate('/app', { replace: true })
            },
          })
        }
      />
    </>
  )
}

function EditorSkeleton() {
  return (
    <div className="flex-1 px-s6 py-s8">
      <div className="mx-auto flex w-full max-w-[680px] flex-col gap-s4">
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
      </div>
    </div>
  )
}
