import type { QueryClient } from '@tanstack/react-query'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '@/api/client'
import { httpStatus } from '@/api/errors'
import type { LoginIn, Me, PasswordChangeIn, PinIn } from '@/api/types'
import { resetIdentityState } from '@/lib/identity'

export const meKey = ['auth', 'me'] as const

/** Auth endpoints answer bad credentials with 401: that is a form error, not "the session ended". */
export const AUTH_FORM_URLS = ['/auth/login', '/auth/pin', '/auth/logout', '/session'] as const // '/session': the mini app's PIN

export async function fetchMe(): Promise<Me | null> {
  try {
    return (await api.get<Me>('/auth/me')).data
  } catch (err) {
    if (httpStatus(err) === 401) return null
    throw err
  }
}

/** Drops every cached server response of the previous identity (user or PIN employee). */
export async function dropIdentityData(qc: QueryClient) {
  await qc.cancelQueries()
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' })
  resetIdentityState()
}

/** The session: the current user, or null when not logged in (401). Other errors stay errors. */
export function useMe() {
  return useQuery({
    queryKey: meKey,
    queryFn: fetchMe,
    staleTime: 5 * 60_000,
    retry: (count, err) => httpStatus(err) === undefined && count < 2,
  })
}

/**
 * True after the user pressed "Chiqish" (until the next login): the login page then starts the next person at home,
 * not at the page the previous user had open. An expired session keeps the return path.
 */
let loggedOut = false
export const wasLoggedOut = () => loggedOut

export function useLogin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: LoginIn) => {
      await api.post('/auth/login', body)
      const me = await fetchMe()
      if (!me) {
        // the server accepted the password but the browser didn't keep the Secure cookie (plain http on a LAN IP)
        throw new Error("Brauzer sessiya cookie'sini saqlamadi. Tizimni HTTPS orqali (yoki localhost'da) oching")
      }
      return me
    },
    onSuccess: async (me) => {
      await dropIdentityData(qc)
      loggedOut = false
      qc.setQueryData(meKey, me)
    },
  })
}

export function usePinLogin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: PinIn) => api.post('/auth/pin', body),
    onSuccess: async () => {
      await dropIdentityData(qc) // the employee may see different data than the previous one
      loggedOut = false
      await qc.invalidateQueries({ queryKey: meKey })
    },
  })
}

/**
 * The signed-in login's own password. The server renews this browser's cookie and ends the login's other sessions.
 * A request sent with the old cookie would now come back as 401 and throw the user out: none may be on its way.
 */
export function useChangePassword() {
  const qc = useQueryClient()
  return useMutation({
    onMutate: () => qc.cancelQueries(),
    mutationFn: (body: PasswordChangeIn) => api.post('/auth/password', body),
    onSettled: () => void qc.invalidateQueries(),
  })
}

/** Ends the session in the UI only when the server really cleared the cookie (or it was already gone). */
export function useLogout() {
  const qc = useQueryClient()
  const end = async () => {
    await dropIdentityData(qc)
    loggedOut = true
    qc.setQueryData(meKey, null)
  }
  return useMutation({
    meta: { quietError: true }, // the layout keeps "the session is still open" on the screen
    mutationFn: async () => {
      try {
        await api.post('/auth/logout')
      } catch (err) {
        if (httpStatus(err) !== 401) throw err
      }
    },
    onSuccess: end,
  })
}
