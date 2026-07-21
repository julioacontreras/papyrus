import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import DocumentEditor from './document-editor'
import { renderApp } from '@/test/render'
import type { Api } from '@/lib/api'
import type { Doc } from '@/lib/types'

const doc: Doc = {
  id: 'd1',
  title: 'Q3 Positioning Memo',
  contentJson: '{"type":"doc","content":[]}',
  createdAt: '2026-07-01T10:00:00Z',
  updatedAt: '2026-07-20T10:00:00Z',
}

function stubApi(overrides: Partial<Api> = {}): Api {
  return {
    register: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    me: vi.fn().mockResolvedValue(null),
    startCheckout: vi.fn(),
    openBillingPortal: vi.fn(),
    reconcileCheckout: vi.fn(),
    listDocuments: vi.fn().mockResolvedValue([]),
    createDocument: vi.fn(),
    getDocument: vi.fn().mockResolvedValue(doc),
    updateDocument: vi.fn().mockImplementation((_id, patch) =>
      Promise.resolve({ ...doc, ...patch, updatedAt: new Date().toISOString() }),
    ),
    deleteDocument: vi.fn().mockResolvedValue(undefined),
    track: vi.fn(),
    ...overrides,
  }
}

function renderEditor(api: Api) {
  return renderApp(
    <Routes>
      <Route path="/app/:docId" element={<DocumentEditor />} />
      <Route path="/app" element={<p>Document list</p>} />
    </Routes>,
    { api, route: '/app/d1' },
  )
}

describe('rename', () => {
  it('saves a new title on blur', async () => {
    const api = stubApi()
    renderEditor(api)

    const title = await screen.findByRole('textbox', { name: 'Document title' })
    await userEvent.clear(title)
    await userEvent.type(title, 'Q4 plan')
    await userEvent.tab()

    await waitFor(() =>
      expect(api.updateDocument).toHaveBeenCalledWith('d1', { title: 'Q4 plan' }),
    )
  })

  it('does not send an empty title', async () => {
    const api = stubApi()
    renderEditor(api)

    const title = await screen.findByRole('textbox', { name: 'Document title' })
    await userEvent.clear(title)
    await userEvent.tab()

    expect(api.updateDocument).not.toHaveBeenCalled()
    // The field snaps back rather than leaving the document apparently untitled.
    expect(title).toHaveValue('Q3 Positioning Memo')
  })

  it('reverts on Escape', async () => {
    const api = stubApi()
    renderEditor(api)

    const title = await screen.findByRole('textbox', { name: 'Document title' })
    await userEvent.clear(title)
    await userEvent.type(title, 'Discarded{Escape}')

    expect(title).toHaveValue('Q3 Positioning Memo')
    expect(api.updateDocument).not.toHaveBeenCalled()
  })
})

describe('delete', () => {
  it('asks before deleting and does nothing on cancel', async () => {
    const api = stubApi()
    renderEditor(api)

    await userEvent.click(
      await screen.findByRole('button', { name: 'Delete document' }),
    )
    expect(
      screen.getByRole('heading', { name: 'Delete “Q3 Positioning Memo”?' }),
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(api.deleteDocument).not.toHaveBeenCalled()
  })

  it('deletes and returns to the list on confirm', async () => {
    const api = stubApi()
    renderEditor(api)

    await userEvent.click(
      await screen.findByRole('button', { name: 'Delete document' }),
    )
    // Scoped to the dialog: the toolbar trigger shares this label.
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Delete document',
      }),
    )

    await waitFor(() => expect(api.deleteDocument).toHaveBeenCalledWith('d1'))
    expect(await screen.findByText('Document list')).toBeInTheDocument()
  })

  it('keeps the dialog open and explains a failed delete', async () => {
    const api = stubApi({
      deleteDocument: vi.fn().mockRejectedValue(new Error('boom')),
    })
    renderEditor(api)

    await userEvent.click(
      await screen.findByRole('button', { name: 'Delete document' }),
    )
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Delete document',
      }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "We couldn't delete that document. Try again.",
    )
  })
})
