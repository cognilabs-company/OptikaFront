import { isAxiosError } from 'axios'

interface DomainErrorBody {
  error?: { code?: string; message?: string; details?: Record<string, unknown> }
  detail?: { loc?: (string | number)[]; msg?: string }[] | string
}

export function httpStatus(err: unknown): number | undefined {
  return isAxiosError(err) ? err.response?.status : undefined
}

/**
 * A money action whose answer was lost and whose outcome could not be checked: it may have happened.
 * The form must not offer the same submit again; the cashier looks at the refreshed order first.
 */
export class UncertainResult extends Error {
  constructor() {
    super("Javob kelmadi: amal bajarilgan bo'lishi mumkin. Buyurtma holatini tekshiring, keyin qayta urinib ko'ring")
  }
}

/** A user-facing Uzbek message for any API/network error. */
export function errorMessage(err: unknown): string {
  if (err instanceof UncertainResult) return err.message
  if (!isAxiosError<DomainErrorBody>(err)) return "Kutilmagan xato yuz berdi"
  if (!err.response) {
    return err.code === 'ECONNABORTED' ? "Server javob bermadi (vaqt tugadi)" : "Server bilan aloqa yo'q"
  }
  const body = err.response.data
  // the proxy in front of the API (Vercel, nginx) could not reach it: its own English text helps nobody
  if (err.response.status === 502 || err.response.status === 504 || err.response.headers['x-vercel-error']) {
    return "Server bilan aloqa yo'q: API serveri javob bermayapti. Keyinroq urinib ko'ring"
  }
  if (body?.error?.message) return body.error.message
  if (Array.isArray(body?.detail)) {
    const first = body.detail[0]
    const field = first?.loc?.filter((p) => p !== 'body').join('.')
    return field ? `Ma'lumot noto'g'ri: ${field}` : "Ma'lumot noto'g'ri"
  }
  if (err.response.status >= 500) return "Serverda xato yuz berdi. Keyinroq urinib ko'ring"
  return `So'rov bajarilmadi (${err.response.status})`
}
