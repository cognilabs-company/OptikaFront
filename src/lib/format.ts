/**
 * The one place where numbers, money and dates become text: "1 250 000,5 so'm", "14.12.2026 17:05".
 *
 * Intl does the work (rounding, grouping, time zones), but the separators and the date order are fixed here:
 * browsers ship different (or no) data for uz-UZ. Chrome falls back to English ("1,250,000", month first),
 * which would make a comma mean thousands on one PC and decimals on another.
 * Money arrives as decimal strings and is handled in integer tiyin (lib/money); Intl formats the exact
 * decimal string, never a float.
 */
import { toTiyin } from '@/lib/money'

const TZ = 'Asia/Tashkent'
const GROUP = ' ' // non-breaking: a sum never wraps across lines
const DECIMAL = ','

type DecimalString = `${number}`

function number(fmt: Intl.NumberFormat, v: DecimalString): string {
  return fmt
    .formatToParts(v)
    .map((p) => (p.type === 'group' ? GROUP : p.type === 'decimal' ? DECIMAL : p.type === 'minusSign' ? '-' : p.value))
    .join('')
}

const whole = new Intl.NumberFormat('uz-UZ', { maximumFractionDigits: 0 })
const cents = new Intl.NumberFormat('uz-UZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const qty = new Intl.NumberFormat('uz-UZ', { maximumFractionDigits: 3 })

/** 125000000n tiyin or "1250000.00" -> "1 250 000 so'm"; cents only when there are any ("12,50"). */
export function formatMoney(v: string | bigint): string {
  const t = typeof v === 'bigint' ? v : toTiyin(v)
  const neg = t < 0n
  const a = neg ? -t : t
  const dec = `${neg ? '-' : ''}${a / 100n}.${(a % 100n).toString().padStart(2, '0')}` as DecimalString
  return `${number(a % 100n === 0n ? whole : cents, dec)}${GROUP}so'm`
}

const DECIMAL_RE = /^-?\d+(\.\d+)?$/

/** "2.500" -> "2,5"; "-0.000" -> "0"; anything that is not a decimal is shown as given (never "NaN"). */
export function formatQty(q: string): string {
  const t = q.trim()
  if (!DECIMAL_RE.test(t)) return t
  return number(qty, (/^-?[0.]+$/.test(t) ? '0' : t) as DecimalString)
}

const diopter = new Intl.NumberFormat('uz-UZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Lens power as opticians write it: "-1.25" -> "-1,25", "1" -> "+1,00", "0" -> "0,00"; none -> "—". */
export function formatDiopter(v: string | null | undefined): string {
  const t = (v ?? '').trim()
  if (!DECIMAL_RE.test(t)) return '—'
  const text = number(diopter, t as DecimalString)
  if (/^-?0,00$/.test(text)) return '0,00' // plano, also when a tiny value rounds to zero
  return t.startsWith('-') ? text : `+${text}`
}

const pct = new Intl.NumberFormat('uz-UZ', { maximumFractionDigits: 1 })

/** "12.30" -> "12,3%" (a percentage that is already a decimal string). */
export function formatPercent(p: string): string {
  const t = p.trim()
  return DECIMAL_RE.test(t) ? `${number(pct, t as DecimalString)}%` : t
}

function dateParts(fmt: Intl.DateTimeFormat, d: Date): Record<string, string> {
  return Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]))
}

const dayFmt = new Intl.DateTimeFormat('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
const instantFmt = new Intl.DateTimeFormat('uz-UZ', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: TZ,
})

/** "2026-12-14" (a calendar date) -> "14.12.2026" */
export function formatDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso
  const p = dateParts(dayFmt, new Date(`${iso}T00:00:00Z`))
  return `${p.day}.${p.month}.${p.year}`
}

const timeFmt = new Intl.DateTimeFormat('uz-UZ', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: TZ })

/** A moment as "17:05:09" in Tashkent time. */
export function formatTime(d: Date): string {
  const p = dateParts(timeFmt, d)
  return `${p.hour}:${p.minute}:${p.second}`
}

/** An instant (ISO with time) in Tashkent time -> "14.12.2026 17:05" */
export function formatDateTime(iso: string): string {
  if (Number.isNaN(Date.parse(iso))) return iso
  const p = dateParts(instantFmt, new Date(iso))
  return `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}`
}
