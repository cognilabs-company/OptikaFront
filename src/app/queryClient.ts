import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'

import { isAxiosError } from 'axios'

import { meKey } from '@/api/auth'
import { httpStatus } from '@/api/errors'
import { fromAuthForm, toastMutationError } from '@/api/mutationErrors'

/** Any 401 (session expired / logged out elsewhere) ends the session in the UI: RequireAuth then sends to /login.
 * Not for the auth forms themselves: a wrong password/PIN is a 401 too, and must not log the terminal out. */
function onError(err: unknown) {
  // the till's shift may have been opened or closed on another screen: ask the server which one is open now
  if (httpStatus(err) === 409 && isAxiosError(err) && err.config?.url?.startsWith('/pos/')) {
    void queryClient.invalidateQueries({ queryKey: ['pos', 'session-open'] })
  }
  if (httpStatus(err) !== 401) return
  if (fromAuthForm(err)) return
  queryClient.setQueryData(meKey, null)
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({
    onError: (err, _vars, _ctx, mutation) => {
      onError(err)
      toastMutationError(err, mutation.meta)
    },
  }),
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
