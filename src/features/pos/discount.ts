import type { CartLine } from '@/features/pos/cartStore'
import { fromTiyin, isDecimal, lineTotal, PCT, QTY, toTiyin } from '@/lib/money'

/** A sum as the backend takes it: so'm with up to 2 places. */
export const SUM = /^\d+(\.\d{1,2})?$/

/** price × qty before any discount, in tiyin. */
export function lineGross(l: Pick<CartLine, 'variant' | 'qty'>): bigint {
  return lineTotal(l.variant.price, l.qty, '0')
}

/**
 * What the line's discount fields mean, from the one the cashier typed:
 * `amount` off the line (tiyin), the line's `net` sum, and the percentage (exact: a number, for the limit check).
 * null when the typed value is not valid (bad number, more than the line, qty invalid).
 */
export function lineDiscount(l: CartLine): { amount: bigint; net: bigint; pct: number } | null {
  if (!QTY.test(l.qty) || Number(l.qty) <= 0 || !isDecimal(l.variant.price)) return null
  const gross = lineGross(l)
  const v = l.discount.trim()
  if (v === '') return { amount: 0n, net: gross, pct: 0 } // a cleared field = no discount (not "final sum 0")
  if (l.discountBy === 'pct') {
    if (!PCT.test(v) || Number(v) > 100) return null
    const net = lineTotal(l.variant.price, l.qty, v)
    return { amount: gross - net, net, pct: Number(v) }
  }
  if (!SUM.test(v)) return null
  const typed = toTiyin(v)
  const amount = l.discountBy === 'amount' ? typed : gross - typed
  if (amount < 0n || amount > gross) return null
  // rounded up: a sum just over the till's limit must not pass here and fail on the server
  const pct = gross > 0n ? Number((amount * 1_000_000n + gross - 1n) / gross) / 10_000 : 0
  return { amount, net: gross - amount, pct }
}

/** The text shown in a discount field the cashier did not type into (computed from the one they did). */
export function shownDiscount(l: CartLine, field: CartLine['discountBy']): string {
  if (l.discountBy === field) return l.discount
  const d = lineDiscount(l)
  if (!d) return ''
  if (field === 'pct') return trimZeros(d.pct.toFixed(2))
  return groupThousands(trimZeros(fromTiyin(field === 'amount' ? d.amount : d.net)))
}

/** "1200000.5" -> "1 200 000.5": computed sums are read at a glance (typing strips the spaces again). */
function groupThousands(s: string): string {
  const [int = '', frac] = s.split('.')
  const g = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return frac ? `${g}.${frac}` : g
}

/** The API line: an exact sum is sent as `discount_amount` (the backend derives the %), a percentage as is. */
export function lineDiscountField(l: CartLine): { discount_pct: string; discount_amount?: string } {
  const d = lineDiscount(l)
  if (!d || d.amount === 0n) return { discount_pct: '0' }
  if (l.discountBy === 'pct') return { discount_pct: l.discount.trim() }
  return { discount_pct: '0', discount_amount: fromTiyin(d.amount) }
}

/**
 * A discount on the whole receipt, spread over the lines in proportion to their sums (whole so'm per line when the
 * total is whole). No line goes over its own sum or the till's % limit: the rounding remainder is handed out one unit
 * at a time to lines that still have room. Returns line key -> sum off that line, or null if it does not fit.
 */
export function spreadDiscount(lines: CartLine[], total: bigint, maxPct: number | null): Record<string, string> | null {
  const bp = maxPct === null ? 10000n : BigInt(Math.round(maxPct * 100)) // limit in basis points
  const parts = lines.map((l) => {
    const g = lineGross(l)
    return { key: l.key, g, cap: (g * bp) / 10000n, d: 0n }
  })
  const all = parts.reduce((s, x) => s + x.g, 0n)
  if (all === 0n || total > parts.reduce((s, x) => s + x.cap, 0n)) return null
  let rest = total
  for (const unit of total % 100n === 0n ? [100n, 1n] : [1n]) {
    if (rest === 0n) break
    for (const x of parts) {
      const share = ((total * x.g) / all / unit) * unit
      const want = [share - x.d, x.cap - x.d, rest].reduce((a, b) => (b < a ? b : a))
      const take = want > 0n ? (want / unit) * unit : 0n
      x.d += take
      rest -= take
    }
    const byGross = [...parts].sort((a, b) => (b.g > a.g ? 1 : b.g < a.g ? -1 : 0))
    while (rest >= unit && byGross.some((x) => x.cap - x.d >= unit)) {
      for (const x of byGross) {
        if (rest < unit) break
        if (x.cap - x.d >= unit) {
          x.d += unit
          rest -= unit
        }
      }
    }
  }
  if (rest !== 0n) return null
  return Object.fromEntries(parts.map((x) => [x.key, trimZeros(fromTiyin(x.d))]))
}

function trimZeros(s: string): string {
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s
}
