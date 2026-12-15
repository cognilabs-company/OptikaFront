import type { CategoryKind, LensDesign, ProductType } from '@/api/catalog'

export const TYPE_LABEL: Record<ProductType, string> = {
  stock: 'Ombor',
  service: 'Xizmat',
  consumable: 'Sarf',
}

export const KIND_LABEL: Record<CategoryKind, string> = {
  frame: 'Ramka',
  spectacle_lens: 'Oyna (linza)',
  contact_lens: 'Kontakt linza',
  solution: 'Eritma',
  service: 'Xizmat',
  lab: 'Laboratoriya',
  accessory: 'Aksessuar',
  sunglasses: "Quyosh ko'zoynagi",
  other: 'Boshqa',
}

export const DESIGN_LABEL: Record<LensDesign, string> = {
  single: 'Monofokal',
  bifocal: 'Bifokal',
  progressive: 'Progressiv',
  astigmatic: 'Astigmatik',
  office: 'Ofis',
}
