/**
 * Money arrives from the API as decimal strings ("125000.00"). Arithmetic is done in integer tiyin (BigInt), never
 * in floating point. Display: "1 250 000 so'm".
 */
const DEC = /^-?\d+(\.\d+)?$/

export function isDecimal(s: string): boolean {
  return DEC.test(s.trim())
}

/** "1250.5" -> 125050n (tiyin, 2 places, half-up). */
export function toTiyin(s: string): bigint {
  const t = s.trim()
  if (!isDecimal(t)) throw new Error(`Noto'g'ri summa: ${s}`)
  const neg = t.startsWith('-')
  const [int = '0', frac = ''] = t.replace('-', '').split('.')
  let v = BigInt(int) * 100n + BigInt((frac + '00').slice(0, 2))
  if ((frac[2] ?? '0') >= '5') v += 1n
  return neg ? -v : v
}

export function fromTiyin(v: bigint): string {
  const neg = v < 0n
  const a = neg ? -v : v
  return `${neg ? '-' : ''}${a / 100n}.${(a % 100n).toString().padStart(2, '0')}`
}

/** qty (up to 3 places) * price * (100 - discount%) / 100, rounded half-up like the backend's money(). */
export function lineTotal(price: string, qty: string, discountPct: string): bigint {
  const p = toTiyin(price)
  const q = scaled(qty, 3)
  const d = scaled(discountPct, 2)
  const num = p * q * (10000n - d)
  const den = 1000n * 10000n
  return (num * 2n + den) / (2n * den)
}

/** amount * percent / 100 in tiyin, rounded half-up like the backend's money(): "30000.00", "80.000" -> 2400000n. */
export function percentOf(amount: string, percent: string): bigint {
  const den = 100n * 1000n
  return (toTiyin(amount) * scaled(percent, 3) * 2n + den) / (2n * den)
}

/** "1.5" + 1 -> "2.5" (exact, 3 places); null if the qty isn't a valid decimal. */
export function addQty(qty: string, delta: number): string | null {
  if (!QTY.test(qty.trim())) return null
  const v = scaled(qty, 3) + BigInt(delta) * 1000n
  const s = `${v / 1000n}.${(v % 1000n).toString().padStart(3, '0')}`
  return s.replace(/\.?0+$/, '')
}

/** Mirrors the backend fields: qty Decimal(…,3), percentages Decimal(…,2). */
export const QTY = /^\d+(\.\d{1,3})?$/
export const PCT = /^\d+(\.\d{1,2})?$/

/** Quantity (3 places) as an exact integer: "1.5" -> 1500n. */
export function toMilli(q: string): bigint {
  return scaled(q, 3)
}

/** 1500n -> "1.5" */
export function fromMilli(m: bigint): string {
  const f = (m % 1000n).toString().padStart(3, '0').replace(/0+$/, '')
  return f ? `${m / 1000n}.${f}` : `${m / 1000n}`
}

function scaled(s: string, places: number): bigint {
  const [int = '0', frac = ''] = s.trim().split('.')
  return BigInt(int) * 10n ** BigInt(places) + BigInt((frac + '0'.repeat(places)).slice(0, places) || '0')
}



/** "1 250 000,5" -> "1250000.5" (spaces and a comma decimal separator are common input). */
export function normalizeAmount(raw: string): string {
  return raw.replace(/[\s\u00a0]/g, '').replace(',', '.')
}

/** Drops the decimals typed past `places`: ("12,345", 2) -> "12,34". */
export function limitDecimals(raw: string, places: number): string {
  const at = raw.search(/[.,]/)
  return at < 0 ? raw : raw.slice(0, at + 1 + places)
}

const INPUT_NUM_RE = /^(-?)(\d*)([.,]\d*)?$/

/** "5000000" -> "5 000 000", "1250000,5" -> "1 250 000,5". Leaves invalid text untouched so validation shows errors. */
export function formatAmountInput(raw: string): string {
  const clean = raw.replace(/[\s\u00a0]/g, '')
  const m = INPUT_NUM_RE.exec(clean)
  if (!m) return raw
  const [, sign = '', intPart = '', fracPart = ''] = m
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return `${sign}${grouped}${fracPart}`
}

/** Caret index in `formatted` matching the same count of non-space chars before `rawCaret` in `raw`. */
export function caretAfterAmountFormat(raw: string, rawCaret: number, formatted: string): number {
  const before = raw.slice(0, rawCaret).replace(/[\s\u00a0]/g, '').length
  if (before === 0) return 0
  let seen = 0
  for (let i = 0; i < formatted.length; i++) {
    const ch = formatted[i]
    if (ch !== ' ' && ch !== '\u00a0') {
      seen++
      if (seen === before) return i + 1
    }
  }
  return formatted.length
}

/** Quantity typed on a phone keypad: "2,5" -> "2.5" (spaces dropped). */
export function normalizeQty(raw: string): string {
  return raw.replace(/\s/g, '').replace(',', '.')
}

/** Exact sum of signed decimal quantities (3 places) -> "12.5". */
export function sumQtys(values: string[]): string {
  const total = values.reduce((s, v) => {
    const t = v.trim()
    return t.startsWith('-') ? s - scaled(t.slice(1), 3) : s + scaled(t, 3)
  }, 0n)
  const neg = total < 0n
  const a = neg ? -total : total
  const s = `${a / 1000n}.${(a % 1000n).toString().padStart(3, '0')}`.replace(/\.?0+$/, '')
  return `${neg ? '-' : ''}${s}`
}

/** An API decimal shown in an input: "10.000" -> "10", "12.50" -> "12,5", null -> fallback. Reading it back:
 * normalizeAmount / decimalOrNull accept the comma. Display only; no arithmetic. */
export function toInputDecimal(v: string | null | undefined, fallback = ''): string {
  if (v == null || !/^-?\d+(\.\d+)?$/.test(v.trim())) return v ?? fallback
  const t = v.trim().includes('.') ? v.trim().replace(/0+$/, '').replace(/\.$/, '') : v.trim()
  return t.replace('.', ',')
}
