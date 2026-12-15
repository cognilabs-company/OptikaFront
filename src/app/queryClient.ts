import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'

import { isAxiosError } from 'axios'

import { AUTH_FORM_URLS, meKey } from '@/api/auth'
import { httpStatus } from '@/api/errors'

/** Any 401 (session expired / logged out elsewhere) ends the session in the UI: RequireAuth then sends to /login.
 * Not for the auth forms themselves: a wrong password/PIN is a 401 too, and must not log the terminal out. */
function onError(err: unknown) {
  if (httpStatus(err) !== 401) return
  const url = isAxiosError(err) ? err.config?.url : undefined
  if (url && (AUTH_FORM_URLS as readonly string[]).includes(url)) return
  queryClient.setQueryData(meKey, null)
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // retry network errors / 5xx a little; never 4xx (auth, validation, not found)
      retry: (count, err) => {
        const s = httpStatus(err)
        return (s === undefined || s >= 500) && count < 2
      },
    },
  },
})
