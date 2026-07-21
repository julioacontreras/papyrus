import { createContext, use, type ReactNode } from 'react'
import { httpApi, type Api } from './api'
import { mockApi } from './mock-api'

/**
 * Which backend the app talks to is decided once, here. Screens and hooks only
 * ever see the `Api` interface, which keeps the mock swappable for the real
 * services and lets tests inject a stub without touching `fetch`.
 */
export const defaultApi: Api =
  import.meta.env.VITE_USE_MOCK_API === 'false' ? httpApi : mockApi

const ApiContext = createContext<Api>(defaultApi)

export function ApiProvider({
  api = defaultApi,
  children,
}: {
  api?: Api
  children: ReactNode
}) {
  return <ApiContext value={api}>{children}</ApiContext>
}

export function useApi(): Api {
  return use(ApiContext)
}
