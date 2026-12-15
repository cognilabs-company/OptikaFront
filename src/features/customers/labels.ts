import type { CallStatus } from '@/api/customers'
import type { BadgeTone } from '@/components/ui'

export const GENDER_LABEL = { m: 'Erkak', f: 'Ayol' } as const
export const LANG_LABEL = { uz: "O'zbekcha", ru: 'Ruscha', tg: 'Tojikcha' } as const

export const CALL_STATUS_LABEL: Record<CallStatus, string> = {
  none: "Qo'ng'iroq qilinmagan",
  called: "Qo'ng'iroq qilindi",
  no_answer: 'Javob bermadi',
  refused: 'Rad etdi',
  postponed: 'Keyinga qoldirildi',
  wrong_number: "Noto'g'ri raqam",
}

export const CALL_STATUS_TONE: Record<CallStatus, BadgeTone> = {
  none: 'muted',
  called: 'ok',
  no_answer: 'warn',
  refused: 'danger',
  postponed: 'coat',
  wrong_number: 'danger',
}
