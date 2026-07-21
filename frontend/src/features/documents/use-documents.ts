import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi } from '@/lib/api-context'
import { ApiError } from '@/lib/api-error'
import type { Doc, DocumentPatch, DocumentSummary } from '@/lib/types'

export const documentsKey = ['documents'] as const
export const documentKey = (id: string) => ['documents', id] as const

/** `enabled: false` for non-subscribers — the server would answer 403, and
 *  asking for a list we know is gated only produces noise. */
export function useDocuments({ enabled = true }: { enabled?: boolean } = {}) {
  const api = useApi()
  return useQuery({
    queryKey: documentsKey,
    queryFn: () => api.listDocuments(),
    enabled,
    // 403 means "not a subscriber" — a state to render, not a failure to retry.
    retry: (count, error) =>
      !(error instanceof ApiError && (error.isForbidden || error.isUnauthorized)) &&
      count < 2,
  })
}

export function useDocument(id: string | undefined) {
  const api = useApi()
  return useQuery({
    queryKey: documentKey(id ?? ''),
    queryFn: () => api.getDocument(id!),
    enabled: Boolean(id),
    retry: (count, error) =>
      !(error instanceof ApiError && error.isNotFound) && count < 2,
  })
}

export function useCreateDocument() {
  const api = useApi()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => api.createDocument(),
    onSuccess: (doc) => {
      queryClient.setQueryData(documentKey(doc.id), doc)
      queryClient.setQueryData<DocumentSummary[]>(documentsKey, (list = []) => [
        { id: doc.id, title: doc.title, updatedAt: doc.updatedAt },
        ...list,
      ])
    },
  })
}

export function useUpdateDocument(id: string) {
  const api = useApi()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (patch: DocumentPatch) => api.updateDocument(id, patch),
    onSuccess: (doc) => {
      queryClient.setQueryData(documentKey(id), doc)
      // Keep the sidebar's title and ordering in step without a refetch.
      queryClient.setQueryData<DocumentSummary[]>(documentsKey, (list = []) =>
        [...list]
          .map((item) =>
            item.id === id
              ? { id: doc.id, title: doc.title, updatedAt: doc.updatedAt }
              : item,
          )
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      )
    },
  })
}

export function useDeleteDocument() {
  const api = useApi()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => api.deleteDocument(id),
    onSuccess: (_result, id) => {
      queryClient.removeQueries({ queryKey: documentKey(id) })
      queryClient.setQueryData<DocumentSummary[]>(documentsKey, (list = []) =>
        list.filter((item) => item.id !== id),
      )
    },
  })
}

export type { Doc }
