/** Calendar dates as "YYYY-MM-DD" in the company's time zone (the backend's clock.today()). */
const TZ = 'Asia/Tashkent'
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    now,
  )
}

/** A real calendar date: "2026-02-30" is rejected (Date would silently roll it over to March). */
export function isIsoDate(v: string): boolean {
  if (!ISO_DATE.test(v)) return false
  const t = Date.parse(`${v}T00:00:00Z`)
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v
}

/** An ISO date moved by whole days. */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** First day of the month of an ISO date. */
export function monthStart(iso: string): string {
  return `${iso.slice(0, 7)}-01`
}

/** The last day of a month as the API groups by it: "2026-02" -> "2026-02-28" */
export function monthEnd(ym: string): string {
  return addDays(monthStart(addDays(`${ym}-01`, 31)), -1)
}

/** Monday of the week containing an ISO date. */
export function weekStart(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  const day = d.getUTCDay() // 0 = Sun, 1 = Mon, ...
  const diff = day === 0 ? -6 : 1 - day
  d.setUTCDate(d.getUTCDate() + diff)
  return d.toISOString().slice(0, 10)
}

/** The whole previous month of an ISO date. */
export function previousMonth(iso: string): [string, string] {
  const d = new Date(`${monthStart(iso)}T00:00:00Z`)
  d.setUTCDate(0) // last day of the previous month
  const last = d.toISOString().slice(0, 10)
  return [monthStart(last), last]
}

