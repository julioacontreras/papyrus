import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppRoutes } from './routes'
import { renderApp } from '@/test/render'
import { ApiError } from '@/lib/api-error'
import type { Api } from '@/lib/api'
import type { Session } from '@/lib/types'

const user = (isSubscriber: boolean): Session => ({
  user: { id: 'u1', email: 'alice@example.com', createdAt: '2026-01-01T00:00:00Z' },
  subscription: isSubscriber
    ? {
        status: 'active',
        priceId: 'price_1',
        currentPeriodEnd: '2026-08-01T00:00:00Z',
        cancelAtPeriodEnd: false,
      }
    : null,
  isSubscriber,
})

function stubApi(overrides: Partial<Api> = {}): Api {
  return {
    register: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    me: vi.fn().mockResolvedValue(null),
    startCheckout: vi.fn().mockResolvedValue({ url: '/billing/success?session_id=cs_1' }),
    openBillingPortal: vi.fn(),
    reconcileCheckout: vi.fn(),
    listDocuments: vi.fn().mockResolvedValue([]),
    createDocument: vi.fn(),
    getDocument: vi.fn(),
    updateDocument: vi.fn(),
    deleteDocument: vi.fn(),
    track: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('/app access', () => {
  it('sends an anonymous visitor to the login page', async () => {
    renderApp(<AppRoutes />, { api: stubApi(), route: '/app' })

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
  })

  it('shows the empty state to a free user with no documents', async () => {
    const api = stubApi({ me: vi.fn().mockResolvedValue(user(false)) })
    renderApp(<AppRoutes />, { api, route: '/app' })

    expect(
      await screen.findByRole('heading', { name: 'Nothing written yet' }),
    ).toBeInTheDocument()
  })

  it('opens their document for a free user who has one', async () => {
    const api = stubApi({
      me: vi.fn().mockResolvedValue(user(false)),
      listDocuments: vi
        .fn()
        .mockResolvedValue([
          { id: 'd1', title: 'My free note', updatedAt: '2026-07-20T10:00:00Z' },
        ]),
      getDocument: vi.fn().mockResolvedValue({
        id: 'd1',
        title: 'My free note',
        contentJson: '{"type":"doc","content":[]}',
        createdAt: '2026-07-01T10:00:00Z',
        updatedAt: '2026-07-20T10:00:00Z',
      }),
    })
    renderApp(<AppRoutes />, { api, route: '/app' })

    expect(
      await screen.findByRole('textbox', { name: 'Document title' }),
    ).toHaveValue('My free note')
    // At the limit, the sidebar's New button is dimmed rather than hidden.
    expect(await screen.findByRole('button', { name: /New/ })).toBeDisabled()
  })

  it('shows the empty state to a subscriber with no documents', async () => {
    const api = stubApi({ me: vi.fn().mockResolvedValue(user(true)) })
    renderApp(<AppRoutes />, { api, route: '/app' })

    expect(
      await screen.findByRole('heading', { name: 'Nothing written yet' }),
    ).toBeInTheDocument()
  })

  it('opens the most recent document for a subscriber who has some', async () => {
    const api = stubApi({
      me: vi.fn().mockResolvedValue(user(true)),
      listDocuments: vi
        .fn()
        .mockResolvedValue([
          { id: 'd1', title: 'Q3 Positioning Memo', updatedAt: '2026-07-20T10:00:00Z' },
        ]),
      getDocument: vi.fn().mockResolvedValue({
        id: 'd1',
        title: 'Q3 Positioning Memo',
        contentJson: '{"type":"doc","content":[]}',
        createdAt: '2026-07-01T10:00:00Z',
        updatedAt: '2026-07-20T10:00:00Z',
      }),
    })
    renderApp(<AppRoutes />, { api, route: '/app' })

    expect(
      await screen.findByRole('textbox', { name: 'Document title' }),
    ).toHaveValue('Q3 Positioning Memo')
  })

  it('explains a document that belongs to someone else without leaking it', async () => {
    const api = stubApi({
      me: vi.fn().mockResolvedValue(user(true)),
      getDocument: vi.fn().mockRejectedValue(new ApiError(404, 'nope')),
    })
    renderApp(<AppRoutes />, { api, route: '/app/someone-elses-doc' })

    expect(
      await screen.findByRole('heading', { name: "That document doesn't exist" }),
    ).toBeInTheDocument()
  })
})

describe('subscribe CTA', () => {
  it('routes an anonymous visitor to register instead of checkout', async () => {
    const api = stubApi()
    renderApp(<AppRoutes />, { api, route: '/' })

    // The hero and the closing section share this label; either is the flow.
    const [subscribe] = await screen.findAllByRole('button', {
      name: /Subscribe — \$12\/month/,
    })
    await userEvent.click(subscribe)

    expect(
      await screen.findByRole('heading', { name: 'Create your account' }),
    ).toBeInTheDocument()
    expect(api.startCheckout).not.toHaveBeenCalled()
  })

  it('starts checkout for a signed-in non-subscriber', async () => {
    const api = stubApi({ me: vi.fn().mockResolvedValue(user(false)) })
    renderApp(<AppRoutes />, { api, route: '/' })

    // The hero and the closing section share this label; either is the flow.
    const [subscribe] = await screen.findAllByRole('button', {
      name: /Subscribe — \$12\/month/,
    })
    await userEvent.click(subscribe)

    await waitFor(() => expect(api.startCheckout).toHaveBeenCalledOnce())
  })
})

describe('register form', () => {
  it('rejects a short password before calling the API', async () => {
    const api = stubApi()
    renderApp(<AppRoutes />, { api, route: '/register' })

    await userEvent.type(await screen.findByLabelText('Email'), 'alice@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'short')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Use at least 12 characters.',
    )
    expect(api.register).not.toHaveBeenCalled()
  })

  it('surfaces the server error message on a duplicate email', async () => {
    const api = stubApi({
      register: vi
        .fn()
        .mockRejectedValue(
          new ApiError(409, 'An account with that email already exists.'),
        ),
    })
    renderApp(<AppRoutes />, { api, route: '/register' })

    await userEvent.type(await screen.findByLabelText('Email'), 'alice@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'long-enough-password')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An account with that email already exists.',
    )
  })
})
