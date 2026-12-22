import { toast } from '@/lib/toast'

/** Copies text and says so. The clipboard is missing on plain http and may be refused: then the user copies by hand. */
export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    toast.success('Nusxalandi')
  } catch {
    toast.error("Nusxalab bo'lmadi: matnni belgilab, qo'lda nusxalang")
  }
}
