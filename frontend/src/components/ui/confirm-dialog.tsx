import { useEffect, useRef } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from './button'

interface ConfirmDialogProps {
  open: boolean
  title: string
  body: string
  confirmLabel: string
  cancelLabel?: string
  pending?: boolean
  error?: string | null
  onConfirm: () => void
  onCancel: () => void
}

/**
 * Delete confirmation (screen 08). Uses the native <dialog> element so focus
 * trapping, Escape, and inertness of the page behind come from the platform
 * instead of being reimplemented.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel = 'Cancel',
  pending,
  error,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
      aria-labelledby="confirm-dialog-title"
      className="m-auto w-[min(460px,calc(100vw-2rem))] rounded-lg bg-surface p-s6 text-ink shadow-[0_24px_60px_-12px_#17150f59] backdrop:bg-[#17150fa6]"
    >
      <div className="flex flex-col gap-s5">
        <div className="flex gap-s4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-danger-soft">
            <Trash2 size={19} className="text-danger" aria-hidden />
          </span>
          <div className="flex flex-col gap-s2">
            <h2 id="confirm-dialog-title" className="text-[19px] font-bold text-ink">
              {title}
            </h2>
            <p className="text-sm leading-[1.6] text-ink-muted">{body}</p>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-s3">
          <Button
            variant="secondary"
            className="text-sm"
            onClick={onCancel}
            disabled={pending}
          >
            {cancelLabel}
          </Button>
          <Button
            variant="destructive"
            className="text-sm"
            onClick={onConfirm}
            disabled={pending}
          >
            {pending ? 'Deleting…' : confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  )
}
