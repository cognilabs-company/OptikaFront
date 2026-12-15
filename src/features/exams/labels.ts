import type { ExamStatus } from '@/api/types'
import type { BadgeTone } from '@/components/ui'

export const EXAM_STATUS: Record<ExamStatus, string> = {
  draft: 'Qoralama',
  confirmed: 'Tasdiqlangan',
  cancelled: 'Bekor qilingan',
}

export const EXAM_STATUS_TONE: Record<ExamStatus, BadgeTone> = {
  draft: 'warn',
  confirmed: 'ok',
  cancelled: 'muted',
}
