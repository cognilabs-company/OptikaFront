/**
 * The one place where numbers, money and dates become text: "1 250 000,5 so'm", "12 Iyun 2026, 17:05".
 *
 * Intl does the work (rounding, grouping, time zones), but the separators and the date order are fixed here:
 * browsers ship different (or no) data for uz-UZ. Chrome falls back to English ("1,250,000", month first),
 * which would make a comma mean thousands on one PC and decimals on another.
 * Money arrives as decimal strings and is handled in integer tiyin (lib/money); Intl formats the exact
 * decimal string, never a float.
 */
import { toTiyin } from '@/lib/money'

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

/*
 * Dates are written by hand in Uzbek ("12 Iyun 2026", "12 Iyun 2026, 12:50"): browsers ship no or different
 * uz-UZ calendar data, so Intl is not used for them. Tashkent is UTC+5 all year (no daylight saving since 1992).
 */
const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr']
const MONTHS_SHORT = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek']
const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000

const pad2 = (n: number) => String(n).padStart(2, '0')

/** Wall-clock parts of an instant in Tashkent. */
function tashkent(d: Date) {
  const t = new Date(d.getTime() + TASHKENT_OFFSET_MS)
  return {
    y: t.getUTCFullYear(),
    m: t.getUTCMonth(),
    d: t.getUTCDate(),
    hh: pad2(t.getUTCHours()),
    mm: pad2(t.getUTCMinutes()),
    ss: pad2(t.getUTCSeconds()),
  }
}

function calendar(iso: string): { y: number; m: number; d: number } | null {
  const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!r) return null
  const m = Number(r[2]) - 1
  if (m < 0 || m > 11) return null
  return { y: Number(r[1]), m, d: Number(r[3]) }
}

/** "2026-06-12" (a calendar date) -> "12 Iyun 2026" */
export function formatDate(iso: string): string {
  const c = calendar(iso)
  return c ? `${c.d} ${MONTHS[c.m]} ${c.y}` : iso
}

/** A month as the API groups by it: "2026-06" -> "Iyun 2026" */
export function formatMonth(ym: string): string {
  const c = calendar(`${ym}-01`)
  return c ? `${MONTHS[c.m]} ${c.y}` : ym
}

/** Tight places (table cells, chips): "2026-06-12" -> "12 Iyn 2026" */
export function formatDateShort(iso: string): string {
  const c = calendar(iso)
  return c ? `${c.d} ${MONTHS_SHORT[c.m]} ${c.y}` : iso
}

/** A day under its own month's heading: "2026-06-12" -> "12 Iyn" */
export function formatDayMonth(iso: string): string {
  const c = calendar(iso)
  return c ? `${c.d} ${MONTHS_SHORT[c.m]}` : iso
}

/** A moment as "17:05:09" in Tashkent time. */
export function formatTime(d: Date): string {
  const p = tashkent(d)
  return `${p.hh}:${p.mm}:${p.ss}`
}

/** An instant (ISO with time) in Tashkent time -> "12 Iyun 2026, 12:50" */
export function formatDateTime(iso: string): string {
  if (Number.isNaN(Date.parse(iso))) return iso
  const p = tashkent(new Date(iso))
  return `${p.d} ${MONTHS[p.m]} ${p.y}, ${p.hh}:${p.mm}`
}

/** Tight places: "12 Iyn, 12:50" (the year only when it is not the current one: "12 Iyn 2025, 12:50"). */
export function formatDateTimeShort(iso: string, now = new Date()): string {
  if (Number.isNaN(Date.parse(iso))) return iso
  const p = tashkent(new Date(iso))
  const year = p.y === tashkent(now).y ? '' : ` ${p.y}`
  return `${p.d} ${MONTHS_SHORT[p.m]}${year}, ${p.hh}:${p.mm}`
}
