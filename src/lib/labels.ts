import type { Schemas } from '@/api/types'

export const POSITION_LABEL: Record<Schemas['Position'], string> = {
  seller: 'Sotuvchi',
  master: 'Optik usta',
  optometrist: 'Optometrist',
  consultant: 'Maslahatchi',
  cashier: 'Kassir',
  manager: 'Menejer',
  stock: 'Omborchi',
  accountant: 'Buxgalter',
  other: 'Boshqa',
}
