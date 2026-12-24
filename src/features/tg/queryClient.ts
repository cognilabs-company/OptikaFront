import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'

import { httpStatus } from '@/api/errors'
import { toastMutationError } from '@/api/mutationErrors'
import { tgKeys } from '@/api/tg'

/** Signed out or unlinked while the app was open: ask who this is again, the whole app then shows the right screen. */
function onAccessLost(err: unknown) {
  const status = httpStatus(err)
  if (status === 401 || status === 403) void tgQueryClient.invalidateQueries({ queryKey: tgKeys.me })
}

export const tgQueryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (err, query) => {
      if (query.queryKey[1] !== tgKeys.me[1]) onAccessLost(err)
    },
  }),
  mutationCache: new MutationCache({
    onError: (err, _vars, _ctx, mutation) => {
      onAccessLost(err)
      toastMutationError(err, mutation.meta)
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: true, // back from the chat: the list may have changed
      retry: (count, err) => {
        const s = httpStatus(err)
        return (s === undefined || s >= 500) && count < 2
      },
    },
  },
})
