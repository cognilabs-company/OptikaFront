import { isAxiosError } from 'axios'

import { AUTH_FORM_URLS } from '@/api/auth'
import { errorMessage, httpStatus, UncertainResult } from '@/api/errors'
import { focusInvalid } from '@/lib/formFeedback'
import { toast } from '@/lib/toast'

declare module '@tanstack/react-query' {
  interface Register {
    /** quietError: the screen shows this action's error itself, in its own words */
    mutationMeta: { quietError?: boolean }
  }
}

/** Is this the answer to a sign-in form? Wrong credentials are a 401 too, but not "the session ended". */
export function fromAuthForm(err: unknown): boolean {
  const url = isAxiosError(err) ? err.config?.url : undefined
  return url !== undefined && (AUTH_FORM_URLS as readonly string[]).includes(url)
}

/**
 * Every refused action is said in a toast, from here: forms do not draw it themselves (a line inside a form makes it
 * jump). Left out: an ended session (the sign-in page follows), an uncertain payment (it must stay on the screen
 * until the cashier has looked, so its form shows it) and actions marked `meta: { quietError: true }`.
 */
export function toastMutationError(err: unknown, meta?: { quietError?: boolean }) {
  if (meta?.quietError || err instanceof UncertainResult) return
  if (httpStatus(err) === 401 && !fromAuthForm(err)) return
  toast.error(errorMessage(err))
  if (httpStatus(err) === 422) focusInvalid() // the refused fields, when the form marks them
}
