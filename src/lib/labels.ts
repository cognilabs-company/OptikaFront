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

/** Which eye an order line (a lens) is for. */
export const EYE_LABEL: Record<string, string> = { OD: "OD (o'ng)", OS: 'OS (chap)', OU: 'OU (ikkala)' }
