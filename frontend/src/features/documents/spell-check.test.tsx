import { describe, expect, it, vi } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { render, screen, waitFor, within } from '@testing-library/react'
import { SpellCheck, spellCheckKey } from './spell-check'
import { SpellSuggestions } from './spell-suggestions'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import DocumentEditor from '@/pages/workspace/document-editor'
import { renderApp } from '@/test/render'
import type { Api } from '@/lib/api'
import type { Doc } from '@/lib/types'

function paragraph(text: string) {
  return JSON.stringify({
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  })
}

function renderWithBody(text: string) {
  const doc: Doc = {
    id: 'd1',
    title: 'Memo',
    contentJson: paragraph(text),
    createdAt: '2026-07-01T10:00:00Z',
    updatedAt: '2026-07-20T10:00:00Z',
  }
  const api = {
    me: vi.fn().mockResolvedValue(null),
    listDocuments: vi.fn().mockResolvedValue([]),
    getDocument: vi.fn().mockResolvedValue(doc),
    updateDocument: vi.fn().mockResolvedValue(doc),
    deleteDocument: vi.fn(),
    track: vi.fn(),
  } as unknown as Api

  return renderApp(
    <Routes>
      <Route path="/app/:docId" element={<DocumentEditor />} />
    </Routes>,
    { api, route: '/app/d1' },
  )
}

function marked(container: HTMLElement) {
  return [...container.querySelectorAll('.spell-error')].map((el) => el.textContent)
}

// The dictionary is a ~540KB lazy chunk, so the first check takes a moment.
const settled = { timeout: 15000 }

describe('spell check', () => {
  it('flags misspellings in content loaded from the server', async () => {
    const { container } = renderWithBody('This sentense hass thre mispelled wrods.')

    await waitFor(
      () =>
        expect(marked(container)).toEqual([
          'sentense',
          'hass',
          'thre',
          'mispelled',
          'wrods',
        ]),
      settled,
    )
  })

  it('leaves correct English alone', async () => {
    // `dictionary-en` is US English, so this deliberately avoids British
    // spellings — those are flagged, correctly, as misspellings.
    const { container } = renderWithBody(
      "Don't flag contractions, proper nouns like Chicago, or ordinary prose.",
    )

    // Give the checker the same window it gets in the failing case, so a pass
    // here means "checked and found nothing", not "never ran".
    await new Promise((resolve) => setTimeout(resolve, 2000))
    expect(marked(container)).toEqual([])
  }, 20000)
})

describe('suggestion popover', () => {
  // ProseMirror maps a click to a document position with `elementFromPoint`,
  // which jsdom does not implement. These drive the plugin's own `handleClick`
  // at a known position instead, so everything downstream of the click — the
  // suggestion list, the replacement, the dismissal — is still covered.
  async function openPopoverOn(text: string, documentId: string | null = null) {
    const editor = new Editor({
      element: document.createElement('div'),
      extensions: [StarterKit, SpellCheck.configure({ documentId })],
      content: `<p>${text}</p>`,
    })

    const decorations = await vi.waitFor(() => {
      const found = spellCheckKey.getState(editor.state)!.decorations.find()
      expect(found.length).toBeGreaterThan(0)
      return found
    }, settled)

    // jsdom does no layout, so ProseMirror's `coordsAtPos` throws. Only the
    // popover's anchor position depends on it.
    vi.spyOn(editor.view, 'coordsAtPos').mockReturnValue({
      left: 10,
      right: 60,
      top: 30,
      bottom: 44,
    })

    const view = render(<SpellSuggestions editor={editor} />)
    editor.view.someProp('handleClick', (handler) =>
      handler(editor.view, decorations[0].from + 1, new MouseEvent('click')),
    )

    return { editor, ...view }
  }

  it('offers at most two corrections and applies the chosen one', async () => {
    const { editor } = await openPopoverOn('The quick brown fox jumpd over it.')

    const popover = await screen.findByRole('dialog')
    expect(popover).toHaveAccessibleName('Spelling suggestions for “jumpd”')

    const options = within(popover).getAllByRole('button')
    expect(options).toHaveLength(2)
    expect(options[0]).toHaveTextContent('jumps')

    await userEvent.click(options[0])

    expect(editor.getText()).toBe('The quick brown fox jumps over it.')
    expect(screen.queryByRole('dialog')).toBeNull()
    editor.destroy()
  }, 25000)

  it('dismisses on Escape without changing the text', async () => {
    const { editor } = await openPopoverOn('The quick brown fox jumpd over it.')

    await screen.findByRole('dialog')
    await userEvent.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(editor.getText()).toBe('The quick brown fox jumpd over it.')
    editor.destroy()
  }, 25000)

  it('ignores a word for the document and remembers the choice', async () => {
    localStorage.clear()
    const { editor } = await openPopoverOn('The quick brown fox jumpd over it.', 'd1')

    const popover = await screen.findByRole('dialog')
    await userEvent.click(within(popover).getByRole('button', { name: 'Ignore word' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    // Unflagged immediately, and the text is left exactly as written.
    expect(spellCheckKey.getState(editor.state)!.decorations.find()).toHaveLength(0)
    expect(editor.getText()).toBe('The quick brown fox jumpd over it.')
    expect(JSON.parse(localStorage.getItem('papyrus:ignored-words:d1')!)).toEqual([
      'jumpd',
    ])
    editor.destroy()
  }, 25000)

  it('does not offer ignoring when there is no document to scope it to', async () => {
    const { editor } = await openPopoverOn('The quick brown fox jumpd over it.')

    const popover = await screen.findByRole('dialog')
    expect(within(popover).queryByRole('button', { name: 'Ignore word' })).toBeNull()
    editor.destroy()
  }, 25000)
})

describe('ignored words', () => {
  it('stay unflagged after a reload, without silencing other misspellings', async () => {
    localStorage.clear()
    localStorage.setItem('papyrus:ignored-words:d1', JSON.stringify(['jumpd']))

    const { container } = renderWithBody('The fox jumpd over a mispelled word.')

    await waitFor(() => expect(marked(container)).toEqual(['mispelled']), settled)
  }, 25000)

  it('are scoped to their own document', async () => {
    localStorage.clear()
    localStorage.setItem('papyrus:ignored-words:other', JSON.stringify(['jumpd']))

    const { container } = renderWithBody('The fox jumpd over it.')

    await waitFor(() => expect(marked(container)).toEqual(['jumpd']), settled)
  }, 25000)
})
