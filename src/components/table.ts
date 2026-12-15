/**
 * Shared table classes: one table look across the app (header on a paper tint, hairline rows,
 * a quiet hover tint for orientation — rows never move or scale).
 */
export const TABLE =
  'w-full min-w-[40rem] text-left text-sm tabular-nums [&_tbody_tr:hover]:bg-paper [&_tbody_tr:last-child>td]:border-b-0'
export const TH = 'border-b border-line bg-paper px-3 py-2.5 text-xs font-semibold whitespace-nowrap text-muted'
export const TD = 'border-b border-line-soft px-3 py-2.5 align-middle'
export const NUM = 'text-right tabular-nums'
export const WRAP = 'relative overflow-x-auto rounded-lg border border-line bg-surface'
