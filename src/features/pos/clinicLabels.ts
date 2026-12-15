import type { DiagnosisType } from '@/api/types'

/** Why the doctor sent the customer (the commission rule can depend on it). */
export const DIAGNOSIS: Record<DiagnosisType, string> = {
  retsept: "Retsept (ko'zoynak)",
  inarodka: 'Inarodka',
  eye_disease: "Ko'z kasalligi",
  recheck: 'Qayta tekshiruv',
}
