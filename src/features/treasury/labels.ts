import type { DocStatus, FinAccountType, FlowType } from '@/api/treasury'
import type { BadgeTone } from '@/components/ui'

export const FIN_TYPE_LABEL: Record<FinAccountType, string> = {
  cash: 'Naqd kassa',
  safe: 'Seyf',
  bank: 'Bank',
  card: 'Terminal',
  wallet: 'Hamyon',
}

export const DOC_STATUS_LABEL: Record<DocStatus, string> = {
  draft: 'Qoralama',
  confirmed: 'Tasdiqlangan',
  cancelled: 'Bekor qilingan',
}
export const DOC_STATUS_TONE: Record<DocStatus, BadgeTone> = { draft: 'neutral', confirmed: 'ok', cancelled: 'danger' }

export const FLOW_LABEL: Record<FlowType, string> = { income: 'Daromad', expense: 'Xarajat' }
export const FLOW_TONE: Record<FlowType, BadgeTone> = { income: 'ok', expense: 'warn' }

export const CURRENCIES = ['UZS', 'USD', 'EUR', 'CNY', 'RUB']

/** Journal-entry source types the cash book can show (backend SOURCE_NAMES). */
export const SOURCE_LABEL: Record<string, string> = {
  pos_order: 'POS sotuv/qaytarish',
  debt_payment: "Nasiya to'lovlari",
  cash_move: 'Kassa kirim/chiqim',
  pos_session: 'Kassa farqi',
  fin_transfer: "O'tkazma",
  commission_payout: "Komissiya to'lovi",
  receipt: 'Xarid',
  fin_tx: 'Daromad/xarajat',
}
