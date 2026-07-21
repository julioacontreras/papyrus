import { useCallback, useEffect, useRef, useState } from 'react'
import { useUpdateDocument } from './use-documents'
import type { DocumentPatch } from '@/lib/types'

export type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'

const DEBOUNCE_MS = 800

/**
 * Debounced autosave. Chosen over a manual Save button because the product
 * promise on the landing page is "saves as you type"; the trade-off is that a
 * failed save must be visible, so the status is surfaced in the editor bar
 * with an explicit retry rather than swallowed.
 */
export function useAutosave(docId: string) {
  const update = useUpdateDocument(docId)
  const [status, setStatus] = useState<SaveStatus>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** Last patch not yet acknowledged by the server — the retry payload. */
  const pending = useRef<DocumentPatch | null>(null)

  // react-query returns a new mutation object each render; hold it in a ref so
  // the callbacks below keep a stable identity and don't re-fire consumers'
  // effects on every render.
  const mutateRef = useRef(update.mutate)
  mutateRef.current = update.mutate

  const flush = useCallback(() => {
    const patch = pending.current
    if (!patch) return
    setStatus('saving')
    mutateRef.current(patch, {
      onSuccess: () => {
        // Only clear if nothing newer arrived while the request was in flight.
        if (pending.current === patch) {
          pending.current = null
          setStatus('saved')
        }
      },
      onError: () => setStatus('error'),
    })
  }, [])

  const save = useCallback(
    (patch: DocumentPatch) => {
      pending.current = { ...pending.current, ...patch }
      setStatus('dirty')
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(flush, DEBOUNCE_MS)
    },
    [flush],
  )

  /** Send immediately — used when leaving the document. */
  const saveNow = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    flush()
  }, [flush])

  // Switching documents must not carry the previous document's timer over.
  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [docId])

  // Unsaved edits shouldn't disappear silently on a tab close.
  useEffect(() => {
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (pending.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  return { status, save, saveNow, retry: flush }
}
