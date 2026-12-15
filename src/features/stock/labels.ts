import type { BadgeTone } from '@/components/ui'
import type { CountStatus, MoveType, TransferStatus } from '@/api/types'

export const MOVE_TYPE_LABEL: Record<MoveType, string> = {
  purchase: 'Xarid (kirim)',
  purchase_return: 'Yetkazuvchiga qaytarish',
  sale: 'Sotuv',
  sale_return: 'Mijoz qaytardi',
  transfer_out: "O'tkazma: jo'natildi",
  transfer_in: "O'tkazma: qabul qilindi",
  transfer_loss: "O'tkazmada yo'qoldi",
  adjust: 'Tuzatish',
  opening: "Boshlang'ich qoldiq",
  scrap: 'Spisanie',
  internal: 'Ichki ko\'chirish',
}

export const COUNT_STATUS_LABEL: Record<CountStatus, string> = {
  in_progress: 'Sanalmoqda',
  done: "Qo'llangan",
  cancelled: 'Bekor qilingan',
}

export const TRANSFER_STATUS_LABEL: Record<TransferStatus, string> = {
  draft: 'Qoralama',
  sent: "Yo'lda",
  received: 'Qabul qilindi',
  cancelled: 'Bekor qilingan',
}


export const MOVE_TYPE_TONE: Record<MoveType, BadgeTone> = {
  purchase: 'ok',
  purchase_return: 'warn',
  sale: 'coat',
  sale_return: 'warn',
  transfer_out: 'coat',
  transfer_in: 'ok',
  transfer_loss: 'danger',
  adjust: 'neutral',
  opening: 'neutral',
  scrap: 'danger',
  internal: 'muted',
}

export const COUNT_STATUS_TONE: Record<CountStatus, BadgeTone> = {
  in_progress: 'warn',
  done: 'ok',
  cancelled: 'muted',
}

export const TRANSFER_STATUS_TONE: Record<TransferStatus, BadgeTone> = {
  draft: 'neutral',
  sent: 'warn',
  received: 'ok',
  cancelled: 'muted',
}
