import { useEffect, useState } from 'react'
import type { Editor } from '@tiptap/react'
import { activeMisspelling, spellCheckKey } from './spell-check'
import type { ActiveMisspelling } from './spell-check'

interface Placement {
  misspelling: ActiveMisspelling
  left: number
  top: number
}

/**
 * Correction popover for a misspelled word (see `SpellCheck`). Anchored to the
 * word itself with `coordsAtPos`, which reports viewport coordinates — hence
 * `position: fixed` and dismissal on scroll rather than a repositioning loop.
 */
export function SpellSuggestions({ editor }: { editor: Editor | null }) {
  const [placement, setPlacement] = useState<Placement | null>(null)

  useEffect(() => {
    if (!editor) return

    function sync() {
      // `editor` is captured non-null above; the guard is for the teardown gap
      // where TipTap has already destroyed the view.
      if (!editor || editor.isDestroyed) return setPlacement(null)
      const misspelling = activeMisspelling(editor.state)
      if (!misspelling) return setPlacement(null)
      try {
        const coords = editor.view.coordsAtPos(misspelling.from)
        setPlacement({ misspelling, left: coords.left, top: coords.bottom + 6 })
      } catch {
        // The position may not be laid out yet (or at all). This runs inside a
        // transaction handler, so throwing here would break the whole editor —
        // going without the popover is the lesser failure.
        setPlacement(null)
      }
    }

    editor.on('transaction', sync)
    return () => {
      editor.off('transaction', sync)
    }
  }, [editor])

  function dismiss() {
    setPlacement(null)
    if (editor && !editor.isDestroyed) {
      editor.view.dispatch(editor.state.tr.setMeta(spellCheckKey, { active: null }))
    }
  }

  useEffect(() => {
    if (!placement) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss()
    }
    window.addEventListener('keydown', onKeyDown)
    // The editor scrolls inside its own pane, so both listeners are needed.
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [placement])

  if (!placement || !editor) return null
  const { misspelling, left, top } = placement

  function apply(replacement: string) {
    editor!
      .chain()
      .focus()
      .insertContentAt({ from: misspelling.from, to: misspelling.to }, replacement)
      .run()
    setPlacement(null)
  }

  function ignore() {
    editor!.commands.ignoreSpelling(misspelling.word)
    setPlacement(null)
  }

  // Without a document to scope the list to, the command is a no-op — better to
  // hide the option than to offer one that does nothing.
  const canIgnore = editor.can().ignoreSpelling(misspelling.word)

  return (
    <div
      role="dialog"
      aria-label={`Spelling suggestions for “${misspelling.word}”`}
      style={{ left, top }}
      className="fixed z-50 flex min-w-[160px] flex-col gap-s1 rounded-md border border-border bg-surface p-s1 shadow-[0_12px_32px_-8px_#17150f40]"
    >
      {misspelling.suggestions.length === 0 ? (
        <p className="px-s2 py-s1 text-[13px] text-ink-faint">No suggestions</p>
      ) : (
        misspelling.suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            // Keeps the editor selection intact so `insertContentAt` still has
            // the right range to replace.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => apply(suggestion)}
            className="rounded-sm px-s2 py-s1 text-left text-sm text-ink hover:bg-surface-sunken"
          >
            {suggestion}
          </button>
        ))
      )}
      {canIgnore && (
        <>
          <div className="my-s1 h-px bg-border" role="none" />
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={ignore}
            className="rounded-sm px-s2 py-s1 text-left text-sm text-ink-muted hover:bg-surface-sunken"
          >
            Ignore word
          </button>
        </>
      )}
    </div>
  )
}
