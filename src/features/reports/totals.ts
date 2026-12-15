import { fromTiyin, toTiyin } from '@/lib/money'

/** Exact money total of a column (decimal strings, BigInt tiyin). */
export function sumMoney<T>(rows: T[], get: (r: T) => string | null | undefined): string {
  return fromTiyin(rows.reduce((s, r) => s + toTiyin(get(r) ?? '0'), 0n))
}

/** Bar length relative to the largest value (0..100); display only. */
export function pctOf(value: string, max: number): number {
  return max > 0 ? Math.max(0, Math.min(100, (Number(value) / max) * 100)) : 0
}
