/** Linking an employee (any position: the bot itself decides what each role sees) to the Telegram bot. */
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { api } from '@/api/client'
import type { Schemas } from '@/api/types'

/** The code is shown once (the server cannot give it again); `link` is null while the bot's name is not configured. */
export type TelegramCode = Schemas['TelegramCodeOut']

/**
 * Refreshes the employee list also after an error: a 422 means the card was changed meanwhile.
 * gcTime 0: the one-time code leaves the memory together with the dialog.
 */
function useEmployeeBotAction<R>(send: (employeeId: string) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: send,
    gcTime: 0,
    onSettled: () => qc.invalidateQueries({ queryKey: ['settings', 'employees'] }),
  })
}

/** A new one-time code; the previous one stops working. */
export const useTelegramCode = () =>
  useEmployeeBotAction(async (id) => (await api.post<TelegramCode>(`/employees/${id}/telegram-code`)).data)

export const useTelegramUnlink = () =>
  useEmployeeBotAction(async (id) => {
    await api.delete(`/employees/${id}/telegram`)
  })
