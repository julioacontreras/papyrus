import type { Editor } from '@tiptap/react'
import {
  AlertTriangle,
  Bold,
  Check,
  Heading1,
  Heading2,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Pencil,
  Quote,
  Redo2,
  Strikethrough,
  Trash2,
  Undo2,
} from 'lucide-react'
import type { SaveStatus } from '@/features/documents/use-autosave'
import { cn } from '@/lib/utils'

interface EditorBarProps {
  editor: Editor | null
  status: SaveStatus
  onRetry: () => void
  onRename: () => void
  onDelete: () => void
  disabled?: boolean
}

/** Toolbar + save state + rename/delete, per screen 04. */
export function EditorBar({
  editor,
  status,
  onRetry,
  onRename,
  onDelete,
  disabled,
}: EditorBarProps) {
  const tools = editor
    ? ([
        { Icon: Bold, label: 'Bold', run: () => editor.chain().focus().toggleBold().run(), active: editor.isActive('bold') },
        { Icon: Italic, label: 'Italic', run: () => editor.chain().focus().toggleItalic().run(), active: editor.isActive('italic') },
        { Icon: Strikethrough, label: 'Strikethrough', run: () => editor.chain().focus().toggleStrike().run(), active: editor.isActive('strike') },
        { Icon: Heading1, label: 'Heading 1', run: () => editor.chain().focus().toggleHeading({ level: 1 }).run(), active: editor.isActive('heading', { level: 1 }) },
        { Icon: Heading2, label: 'Heading 2', run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(), active: editor.isActive('heading', { level: 2 }) },
        { Icon: List, label: 'Bullet list', run: () => editor.chain().focus().toggleBulletList().run(), active: editor.isActive('bulletList') },
        { Icon: ListOrdered, label: 'Numbered list', run: () => editor.chain().focus().toggleOrderedList().run(), active: editor.isActive('orderedList') },
        { Icon: Quote, label: 'Quote', run: () => editor.chain().focus().toggleBlockquote().run(), active: editor.isActive('blockquote') },
        { Icon: LinkIcon, label: 'Link', run: () => promptForLink(editor), active: editor.isActive('link') },
        { Icon: Undo2, label: 'Undo', run: () => editor.chain().focus().undo().run(), active: false },
        { Icon: Redo2, label: 'Redo', run: () => editor.chain().focus().redo().run(), active: false },
      ] as const)
    : []

  return (
    <div className="flex items-center justify-between gap-s4 border-b border-border px-s5 py-s3">
      <div
        className={cn(
          'flex gap-s3 overflow-x-auto sm:gap-s4',
          disabled && 'pointer-events-none opacity-35',
        )}
      >
        {tools.map(({ Icon, label, run, active }) => (
          <button
            key={label}
            type="button"
            onClick={run}
            aria-label={label}
            aria-pressed={active}
            className={cn(
              'shrink-0 text-ink-muted hover:text-ink',
              active && 'text-accent-ink',
            )}
          >
            <Icon size={16} />
          </button>
        ))}
      </div>

      <div className="flex shrink-0 items-center gap-s4">
        <SaveState status={status} onRetry={onRetry} />
        <button
          type="button"
          onClick={onRename}
          disabled={disabled}
          aria-label="Rename document"
          className="text-ink-muted hover:text-ink disabled:opacity-40"
        >
          <Pencil size={15} />
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={disabled}
          aria-label="Delete document"
          className="text-ink-muted hover:text-danger disabled:opacity-40"
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  )
}

function SaveState({
  status,
  onRetry,
}: {
  status: SaveStatus
  onRetry: () => void
}) {
  if (status === 'error') {
    return (
      <span className="flex items-center gap-s2 text-xs text-danger">
        <AlertTriangle size={14} aria-hidden />
        Couldn't save
        <button
          type="button"
          onClick={onRetry}
          className="font-semibold underline"
        >
          Retry
        </button>
      </span>
    )
  }

  // aria-live so the save outcome is announced, not only shown.
  return (
    <span
      aria-live="polite"
      className="flex items-center gap-s2 text-xs text-ink-muted"
    >
      {status === 'saved' && (
        <Check size={14} className="text-success" aria-hidden />
      )}
      {LABELS[status]}
    </span>
  )
}

const LABELS: Record<SaveStatus, string> = {
  idle: '',
  dirty: 'Unsaved changes',
  saving: 'Saving…',
  saved: 'Saved just now',
  error: "Couldn't save",
}

function promptForLink(editor: Editor) {
  const previous = editor.getAttributes('link').href as string | undefined
  const url = window.prompt('Link URL', previous ?? 'https://')
  if (url === null) return
  if (url === '') {
    editor.chain().focus().unsetLink().run()
    return
  }
  editor.chain().focus().setLink({ href: url }).run()
}
