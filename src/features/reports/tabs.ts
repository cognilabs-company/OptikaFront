import { IconChart, IconCoins, IconLayers, IconTrendDown } from '@/components/icons'

/** Report tabs and the permissions that open them (mirror the backend `require`). */
export const REPORT_TABS = [
  { to: '/reports', end: true, label: 'Savdo', perms: ['report.read'], icon: IconChart },
  { to: '/reports/abc', label: 'ABC tahlil', perms: ['report.read'], icon: IconLayers },
  { to: '/reports/dead-stock', label: 'Sotilmayotgan tovarlar', perms: ['report.read'], icon: IconTrendDown },
  { to: '/reports/valuation', label: 'Ombor qiymati', perms: ['cost.view'], icon: IconCoins },
] as const
