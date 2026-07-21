import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAutosave } from './use-autosave'
import { ApiProvider } from '@/lib/api-context'
import type { Api } from '@/lib/api'

function wrapper(api: Api) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  })
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ApiProvider api={api}>{children}</ApiProvider>
    </QueryClientProvider>
  )
}

function stubApi(updateDocument: Api['updateDocument']): Api {
  return { updateDocument } as unknown as Api
}

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }))
afterEach(() => vi.useRealTimers())

describe('useAutosave', () => {
  it('coalesces rapid edits into one request', async () => {
    const updateDocument = vi.fn().mockResolvedValue({})
    const { result } = renderHook(() => useAutosave('d1'), {
      wrapper: wrapper(stubApi(updateDocument)),
    })

    act(() => {
      result.current.save({ contentJson: 'a' })
      result.current.save({ contentJson: 'ab' })
      result.current.save({ contentJson: 'abc' })
    })

    expect(result.current.status).toBe('dirty')
    expect(updateDocument).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(800)
    })

    // One request, carrying the latest content — not three.
    expect(updateDocument).toHaveBeenCalledOnce()
    expect(updateDocument).toHaveBeenCalledWith('d1', { contentJson: 'abc' })
    await waitFor(() => expect(result.current.status).toBe('saved'))
  })

  it('reports a failed save instead of silently dropping it', async () => {
    const updateDocument = vi.fn().mockRejectedValue(new Error('offline'))
    const { result } = renderHook(() => useAutosave('d1'), {
      wrapper: wrapper(stubApi(updateDocument)),
    })

    act(() => result.current.save({ contentJson: 'a' }))
    await act(async () => {
      vi.advanceTimersByTime(800)
    })

    await waitFor(() => expect(result.current.status).toBe('error'))
  })

  it('retries the same unsaved content after a failure', async () => {
    const updateDocument = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({})
    const { result } = renderHook(() => useAutosave('d1'), {
      wrapper: wrapper(stubApi(updateDocument)),
    })

    act(() => result.current.save({ contentJson: 'important words' }))
    await act(async () => {
      vi.advanceTimersByTime(800)
    })
    await waitFor(() => expect(result.current.status).toBe('error'))

    await act(async () => {
      result.current.retry()
    })

    await waitFor(() => expect(result.current.status).toBe('saved'))
    expect(updateDocument).toHaveBeenLastCalledWith('d1', {
      contentJson: 'important words',
    })
  })

  it('merges a title change and a content change into one patch', async () => {
    const updateDocument = vi.fn().mockResolvedValue({})
    const { result } = renderHook(() => useAutosave('d1'), {
      wrapper: wrapper(stubApi(updateDocument)),
    })

    act(() => {
      result.current.save({ contentJson: 'body' })
      result.current.save({ title: 'New title' })
    })
    await act(async () => {
      vi.advanceTimersByTime(800)
    })

    expect(updateDocument).toHaveBeenCalledWith('d1', {
      contentJson: 'body',
      title: 'New title',
    })
  })
})
