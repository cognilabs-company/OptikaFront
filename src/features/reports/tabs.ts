/** Report tabs and the permissions that open them (mirror the backend `require`). */
export const REPORT_TABS = [
  { to: '/reports', label: 'Savdo', perms: ['report.read'] },
  { to: '/reports/abc', label: 'ABC tahlil', perms: ['report.read'] },
  { to: '/reports/dead-stock', label: 'Sotilmayotgan tovarlar', perms: ['report.read'] },
  { to: '/reports/valuation', label: 'Ombor qiymati', perms: ['cost.view'] },
] as const
