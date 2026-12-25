import { type AxiosRequestConfig, isAxiosError } from 'axios'

import { api } from '@/api/client'

/** An HTML document the server renders for paper (a statement, an order, price labels), as text. */
export async function fetchPrintable(request: AxiosRequestConfig): Promise<string> {
  try {
    return (await api.request<string>({ ...request, responseType: 'text', transformResponse: (d: string) => d })).data
  } catch (err) {
    // the body was kept as text: an error reply is JSON, put it back so errorMessage() can read it
    if (isAxiosError(err) && typeof err.response?.data === 'string') {
      try {
        err.response.data = JSON.parse(err.response.data) as unknown
      } catch {
        /* not JSON: leave the generic message */
      }
    }
    throw err
  }
}
