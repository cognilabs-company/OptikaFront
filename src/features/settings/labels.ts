import type { BadgeTone } from '@/components/ui'

export const POSITION_LABEL: Record<string, string> = {
  seller: 'Sotuvchi',
  master: 'Usta',
  optometrist: 'Optometrist',
  consultant: 'Maslahatchi',
  cashier: 'Kassir',
  manager: 'Menejer',
  stock: 'Omborchi',
  accountant: 'Buxgalter',
  other: 'Boshqa',
}

export const METHOD_TYPE_LABEL: Record<string, string> = {
  cash: 'Naqd',
  card: 'Karta',
  credit: 'Nasiya',
  other: 'Boshqa',
}

export const LOCATION_USAGE_LABEL: Record<string, string> = {
  internal: 'Ichki (ombor)',
  transit: "Yo'lda",
  supplier: 'Yetkazib beruvchi',
  customer: 'Mijoz',
  inventory: 'Inventarizatsiya',
  scrap: 'Spisanie',
}

export const ACTIVE_TONE: Record<'true' | 'false', BadgeTone> = { true: 'ok', false: 'neutral' }

/** Permission sections (prefix before the first dot) in Uzbek. Unknown prefixes show the prefix itself. */
export const PERMISSION_SECTION: Record<string, string> = {
  org: 'Tashkilot',
  audit: 'Audit',
  customer: 'Mijozlar',
  exam: "Ko'riklar",
  doctor: 'Shifokorlar',
  catalog: 'Katalog',
  price: 'Narxlar',
  cost: 'Tannarx',
  stock: 'Ombor',
  transfer: "O'tkazmalar",
  purchase: 'Xarid',
  supplier: 'Yetkazib beruvchilar',
  pos: 'Kassa (POS)',
  workshop: 'Ustaxona',
  accounting: 'Buxgalteriya',
  treasury: "G'aznachilik",
  commission: 'Komissiya',
  kpi: 'KPI',
  crm: 'Call-center',
  report: 'Hisobotlar',
}

export const AUDIT_ACTION_LABEL: Record<string, string> = {
  create: 'Yaratildi',
  update: "O'zgartirildi",
  delete: "O'chirildi",
  password: 'Parol almashtirildi',
}

export const JOB_INFO: Record<string, { title: string; hint: string }> = {
  lens_reminders: {
    title: 'Linza eslatmalari',
    hint: "Muddati tugayotgan linzalar uchun mijozlarga eslatma xabarlarini navbatga qo'yadi.",
  },
  outbox: {
    title: 'Xabarlarni yuborish',
    hint: 'Navbatdagi (pending) Telegram/SMS xabarlarini hozir yuboradi.',
  },
  daily_revenue: {
    title: 'Kunlik tushum hisoboti',
    hint: 'Bugungi tushum hisobotini sozlangan Telegram chatga yuboradi.',
  },
  cbu_rates: {
    title: 'Valyuta kurslari (MB)',
    hint: 'Markaziy bank kurslarini yangilaydi.',
  },
  commission: {
    title: 'Komissiyani hisoblash',
    hint: 'Hali hisoblanmagan kunlar uchun komissiyani bugungacha hisoblaydi (qulf sanasigacha qayta hisoblanmaydi).',
  },
}
