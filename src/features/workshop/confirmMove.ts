import type { JobStatus } from '@/api/workshop'
import { confirmAction } from '@/lib/confirm'

/** Only the moves that are hard to undo ask first: handing over and cancelling (a ready job can go back to work). */
export async function confirmMove(to: JobStatus, number: string): Promise<boolean> {
  if (to === 'cancelled') {
    return confirmAction({
      title: 'Ishni bekor qilasizmi?',
      message: `${number} bekor qilinadi. Bu amalni qaytarib bo'lmaydi.`,
      confirmLabel: 'Ha, bekor qilish',
      tone: 'danger',
    })
  }
  if (to === 'delivered') {
    return confirmAction({
      title: 'Mijozga topshirildimi?',
      message: `${number} topshirildi deb belgilanadi. Buyurtma to'liq to'langan bo'lishi kerak.`,
      confirmLabel: 'Ha, topshirildi',
    })
  }
  return true
}
