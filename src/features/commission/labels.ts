import type { CommissionBase, CommissionRole } from '@/api/commission'

export const ROLE_LABEL: Record<CommissionRole, string> = { doctor: 'Shifokor', master: 'Usta', seller: 'Sotuvchi' }
export const BASE_LABEL: Record<CommissionBase, string> = { amount: 'Sotuv summasi', margin: 'Marja' }
export const BENEFICIARY_LABEL: Record<string, string> = { doctor: 'Shifokor', employee: 'Xodim' }
