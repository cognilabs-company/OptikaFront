import type { POStatus } from '@/api/purchase'
import type { BadgeTone } from '@/components/ui'

export const PO_STATUS_LABEL: Record<POStatus, string> = {
  draft: 'Qoralama',
  confirmed: 'Tasdiqlangan',
  partial: 'Qisman qabul',
  received: 'Qabul qilindi',
  cancelled: 'Bekor qilingan',
}

export const PO_STATUS_TONE: Record<POStatus, BadgeTone> = {
  draft: 'neutral',
  confirmed: 'coat',
  partial: 'warn',
  received: 'ok',
  cancelled: 'danger',
}

export const DECL_STATUS_LABEL: Record<string, string> = {
  draft: 'Qoralama',
  confirmed: 'Tasdiqlangan',
  cancelled: 'Bekor qilingan',
}

export const DECL_STATUS_TONE: Record<string, BadgeTone> = { draft: 'neutral', confirmed: 'ok', cancelled: 'danger' }
