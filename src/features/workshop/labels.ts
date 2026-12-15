import type { JobStatus } from '@/api/workshop'
import type { BadgeTone } from '@/components/ui'

export const JOB_LABEL: Record<JobStatus, string> = {
  new: 'Yangi',
  in_progress: 'Ishda',
  out_of_stock: "Tovar yo'q",
  special_order: 'Maxsus buyurtma',
  ready: 'Tayyor',
  delivered: 'Topshirildi',
  cancelled: 'Bekor',
}

export const JOB_TONE: Record<JobStatus, BadgeTone> = {
  new: 'coat',
  in_progress: 'coat',
  out_of_stock: 'warn',
  special_order: 'warn',
  ready: 'ok',
  delivered: 'muted',
  cancelled: 'muted',
}

/** Button text for the move INTO a status (an action, not the state's name). */
export const JOB_ACTION: Record<JobStatus, string> = {
  new: 'Yangiga qaytarish',
  in_progress: 'Ishga olish',
  out_of_stock: "Tovar yo'q",
  special_order: 'Maxsus buyurtma',
  ready: 'Tayyor',
  delivered: 'Topshirildi',
  cancelled: 'Bekor qilish',
}

const OPEN: readonly JobStatus[] = ['new', 'in_progress', 'out_of_stock', 'special_order']

/** Past its due date and not finished (ready jobs wait for the customer, they are not late). */
export function isOverdue(status: JobStatus, dueDate: string | null, today: string): boolean {
  return dueDate !== null && dueDate < today && OPEN.includes(status)
}
