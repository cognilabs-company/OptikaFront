import { isAxiosError } from 'axios'

/** Field errors of a 422: FastAPI puts them in `detail[{loc, msg}]`; the field is the last path part. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!isAxiosError(err)) return {}
  const data: unknown = err.response?.data
  const detail = (data as { detail?: unknown } | undefined)?.detail
  if (!Array.isArray(detail)) return {}
  const out: Record<string, string> = {}
  for (const d of detail as { loc?: (string | number)[]; msg?: string }[]) {
    const field = d.loc?.[d.loc.length - 1]
    if (typeof field === 'string' && d.msg && !(field in out)) out[field] = d.msg
  }
  return out
}

/** "" → null for optional text columns. */
export const orNull = (v: string): string | null => (v.trim() === '' ? null : v.trim())

/** A decimal typed by the user ("1 250,5") as the string the API takes ("1250.5"); null when not a number. */
export function decimalOrNull(v: string): string | null {
  const t = v.trim().replace(/\s/g, '').replace(',', '.')
  return /^-?\d+(\.\d+)?$/.test(t) ? t : null
}
