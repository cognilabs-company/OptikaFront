/**
 * Shared table classes: one table look across the app (44 px header on a paper tint, 56 px rows, hairline
 * dividers, a quiet hover tint — rows never move or scale). Every table sits in <ScrollArea className={WRAP}>.
 */
export const TABLE =
  'w-full min-w-[40rem] text-left text-sm tabular-nums [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-paper [&_tbody_tr:last-child>td]:border-b-0'
export const TH = 'h-11 border-b border-line bg-paper px-4 text-xs font-semibold tracking-[0.08em] whitespace-nowrap text-muted uppercase'
export const TD = 'h-14 border-b border-line-soft px-4 py-2 align-middle'
export const NUM = 'text-right tabular-nums'
export const WRAP = 'relative overflow-x-auto rounded-lg border border-line bg-surface shadow-card'
