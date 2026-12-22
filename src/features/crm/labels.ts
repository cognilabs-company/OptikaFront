import type { LensBucket, LensStatus, OutboxStatus } from '@/api/crm'
import type { BadgeTone } from '@/components/ui'

export const BUCKET_LABEL: Record<LensBucket, string> = {
  today: 'Bugun',
  tomorrow: 'Ertaga',
  week: 'Hafta',
  overdue: "Muddati o'tgan",
  not_contacted: 'Aloqa qilinmagan',
  in_stock: 'Omborda bor',
  all: 'Hammasi',
}

export const LENS_STATUS_LABEL: Record<LensStatus, string> = {
  active: 'Faol',
  replaced: 'Almashtirilgan',
  returned: 'Qaytarilgan',
  closed: 'Yopilgan',
}

export const OUTBOX_LABEL: Record<OutboxStatus, string> = {
  pending: 'Kutilmoqda',
  sent: 'Yuborildi',
  failed: 'Xato',
}

export const OUTBOX_TONE: Record<OutboxStatus, BadgeTone> = {
  pending: 'warn',
  sent: 'ok',
  failed: 'danger',
}

/** Notification kinds the backend produces (crm/service.py: enqueue). */
export const KIND_LABEL: Record<string, string> = {
  lens_reminder: 'Linza eslatmasi',
  order_ready: 'Buyurtma tayyor',
  daily_revenue: 'Kunlik tushum',
  staff_job: 'Ustaga yangi ish',
  staff_link: 'Xodimni botga ulash',
}

export const CHANNEL_LABEL = { telegram: 'Telegram', sms: 'SMS' } as const

/** Remaining days as a colour: late = red, within a week = amber, otherwise quiet. */
export function daysTone(days: number): string {
  if (days < 0) return 'text-danger font-semibold'
  if (days <= 7) return 'text-warn font-semibold'
  return 'text-ink'
}
