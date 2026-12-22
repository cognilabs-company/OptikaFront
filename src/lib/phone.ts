/**
 * Phone numbers. Stored compact ("+998901234567", what the API keeps), shown as "+998 90 123 45 67".
 * The country code is implied while typing; a number that starts with another "+" code is kept as it is.
 */
export const PHONE_PREFIX = '+998'
const NATIONAL = 9

const digitsOf = (s: string) => s.replace(/\D/g, '')

/** "901234567" -> "90 123 45 67" (also while incomplete: "9012" -> "90 12"). */
export function formatNational(digits: string): string {
  return [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 7), digits.slice(7)].filter(Boolean).join(' ')
}

/** A saved or pasted number in the compact form; null when it is not a single phone number. */
export function parsePhone(raw: string): string | null {
  const t = raw.trim()
  if (t === '') return ''
  const d = digitsOf(t)
  if (!d || /[^\d\s()+.-]/.test(t)) return null
  if (d.startsWith('998') && (t.startsWith('+') || d.length > NATIONAL)) return d.length <= 12 ? `+${d}` : null
  if (t.startsWith('+')) return d.length <= 15 ? `+${d}` : null
  if (d.length === NATIONAL) return `${PHONE_PREFIX}${d}`
  return d.length > NATIONAL && d.length <= 15 ? `+${d}` : null
}

/** What the field shows for a value: Uzbek digits next to the fixed +998, or the whole text for anything else. */
export function phoneView(value: string): { national: boolean; text: string } {
  const p = parsePhone(value)
  if (p === '') return { national: true, text: '' }
  if (p?.startsWith(PHONE_PREFIX)) return { national: true, text: formatNational(p.slice(PHONE_PREFIX.length)) }
  return { national: false, text: p ?? value }
}

/**
 * A stored number for reading: "+998901234567" -> "+998 90 123 45 67" (non-breaking spaces: it never wraps).
 * Other countries' and old free-form values are shown as stored. Use the raw value for `tel:` links.
 */
export function formatPhone(value: string): string {
  const p = parsePhone(value)
  if (p?.length !== PHONE_PREFIX.length + NATIONAL || !p.startsWith(PHONE_PREFIX)) return value
  return `${PHONE_PREFIX} ${formatNational(p.slice(PHONE_PREFIX.length))}`.replace(/ /g, '\u00a0')
}

/** Search text for the API: a phone number typed or copied with spaces ("+998 90 123 45 67") becomes plain digits. */
export function searchText(q = ''): string {
  const t = q.trim()
  const d = digitsOf(t)
  return d.length >= 5 && /^\+?[\d\s()-]+$/.test(t) ? d : q
}

/** The new compact value after the user typed or pasted `text` over `prev`. */
export function typePhone(text: string, prev = ''): string {
  const plus = text.indexOf('+')
  if (plus >= 0) {
    const d = digitsOf(text.slice(plus))
    if (!d.startsWith('998')) return `+${d.slice(0, 15)}`
    const national = d.slice(3, 3 + NATIONAL)
    return national && `${PHONE_PREFIX}${national}`
  }
  const d = digitsOf(text)
  if (!d) return ''
  if (d.length <= NATIONAL) return `${PHONE_PREFIX}${d}`
  if (d.length === 12 && d.startsWith('998')) return `+${d}`
  if (!prev) return parsePhone(text) ?? `${PHONE_PREFIX}${d.slice(0, NATIONAL)}` // pasted into an empty field
  // one digit too many in a complete number: keep the number instead of pushing its last digit out
  if (prev.length === PHONE_PREFIX.length + NATIONAL && d.length === NATIONAL + 1) return prev
  return `${PHONE_PREFIX}${d.slice(0, NATIONAL)}`
}

/** Error text for a number that was started but not finished; an empty field is fine (phones are optional). */
export function phoneError(value: string): string | undefined {
  if (!/^\+\d*$/.test(value)) return undefined // empty, or an old free-form value the user did not touch
  const d = value.slice(1)
  const ok = d.startsWith('998') ? d.length === 12 : d.length >= 10 && d.length <= 15
  return ok ? undefined : "Raqamni to'liq kiriting: +998 90 123 45 67"
}
