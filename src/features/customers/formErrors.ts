import { isAxiosError } from 'axios'

import { errorMessage } from '@/api/errors'

export interface FormFail {
  /** Per-field messages (422 with `details` or FastAPI's `detail[].loc`). */
  fields: Record<string, string>
  /** Everything else (or the whole message when no field is named). */
  message: string
}

/**
 * Splits an API error into field messages and a general message. The backend sends `error.details` (a map) for
 * domain errors and FastAPI's `detail: [{loc, msg}]` for body validation; both are read here, never invented.
 */
export function formFail(err: unknown): FormFail | null {
  if (!err) return null
  const fields: Record<string, string> = {}
  if (isAxiosError(err) && err.response?.status === 422) {
    const body = err.response.data as {
      error?: { details?: Record<string, unknown> }
      detail?: { loc?: (string | number)[]; msg?: string }[]
    }
    for (const [k, v] of Object.entries(body?.error?.details ?? {})) {
      if (typeof v === 'string') fields[k] = v
      else if (Array.isArray(v) && typeof v[0] === 'string') fields[k] = v[0]
    }
    if (Array.isArray(body?.detail)) {
      for (const d of body.detail) {
        const key = d.loc?.filter((p) => p !== 'body').at(-1)
        if (key !== undefined && d.msg) fields[String(key)] = d.msg
      }
    }
  }
  return { fields, message: errorMessage(err) }
}

/** Empty string -> null (an optional text field the API wants as null). */
export function orNull(v: string): string | null {
  const t = v.trim()
  return t === '' ? null : t
}
