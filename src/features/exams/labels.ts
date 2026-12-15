import type { ExamStatus } from '@/api/types'

export const EXAM_STATUS: Record<ExamStatus, string> = {
  draft: 'Qoralama',
  confirmed: 'Tasdiqlangan',
  cancelled: 'Bekor qilingan',
}

export const EXAM_STATUS_TONE: Record<ExamStatus, string> = {
  draft: 'bg-coat-soft text-coat-strong',
  confirmed: 'bg-ok-soft text-ok',
  cancelled: 'bg-line-soft text-muted',
}
