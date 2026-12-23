import { useQueryClient } from '@tanstack/react-query'

import { type Job, type JobStatus, workshopKeys } from '@/api/workshop'
import { confirmAction } from '@/lib/confirm'
import { formatMoney } from '@/lib/format'
import { toast } from '@/lib/toast'

import { amountDue } from './labels'

/**
 * Asks before the moves that are hard to undo: cancelling, handing over, and "ready" (the customer is told at once).
 * An unpaid order is not handed over: say how much is left now, not after the confirmation as a server error.
 */
export function useConfirmMove() {
  const qc = useQueryClient()
  return async (to: JobStatus, job: Job): Promise<boolean> => {
    if (to === 'cancelled') {
      return confirmAction({
        title: 'Ishni bekor qilasizmi?',
        message: `${job.number} bekor qilinadi. Bu amalni qaytarib bo'lmaydi.`,
        confirmLabel: 'Ha, bekor qilish',
        tone: 'danger',
      })
    }
    if (to === 'ready') {
      return confirmAction({
        title: "Ko'zoynak tayyormi?",
        message: `${job.number} tayyor deb belgilanadi. Buyurtmada mijoz bo'lsa, unga "tayyor" degan xabar yuboriladi.`,
        confirmLabel: 'Ha, tayyor',
        tone: 'primary',
      })
    }
    if (to === 'delivered') {
      if (!job.order_paid) {
        const due = amountDue(job)
        toast.warning(
          due
            ? `${job.number}: avval kassada qolgan ${formatMoney(due)} to'lansin`
            : `${job.number}: avval buyurtma kassada yakunlansin`,
        )
        void qc.invalidateQueries({ queryKey: workshopKeys.all }) // it may have been paid a moment ago
        return false
      }
      return confirmAction({
        title: 'Mijozga topshirildimi?',
        message: `${job.number} topshirildi deb belgilanadi va ish yopiladi.`,
        confirmLabel: 'Ha, topshirildi',
        tone: 'primary',
      })
    }
    return true
  }
}
