import type { Exam, ExamEyeIn } from '@/api/types'

/** Eye values as typed (text), one set per eye; empty = not measured. */
export const EYE_FIELDS = ['sph', 'cyl', 'axis', 'add_power', 'pd_far', 'pd_near', 'va_far', 'va_near'] as const
export type EyeField = (typeof EYE_FIELDS)[number]
export type EyeText = Record<EyeField, string>
export const EYES = ['OD', 'OS'] as const
export type EyeName = (typeof EYES)[number]

export const EMPTY_EYE: EyeText = {
  sph: '',
  cyl: '',
  axis: '',
  add_power: '',
  pd_far: '',
  pd_near: '',
  va_far: '',
  va_near: '',
}

export const FIELD_LABEL: Record<EyeField, string> = {
  sph: 'SPH',
  cyl: 'CYL',
  axis: 'AX',
  add_power: 'ADD',
  pd_far: 'PD uzoq',
  pd_near: 'PD yaqin',
  va_far: 'VA uzoq',
  va_near: 'VA yaqin',
}

/** The same limits the server checks (customers/schemas.py ExamEyeIn): value range and step. */
const RULES: Partial<Record<EyeField, { lo: number; hi: number; step: number | null; int?: boolean }>> = {
  sph: { lo: -30, hi: 30, step: 0.25 },
  cyl: { lo: -10, hi: 10, step: 0.25 },
  axis: { lo: 0, hi: 180, step: 1, int: true },
  add_power: { lo: 0, hi: 4, step: 0.25 },
  pd_far: { lo: 20, hi: 45, step: 0.5 },
  pd_near: { lo: 20, hi: 45, step: 0.5 },
}

/** "+1,25" / "-1.25" / " 2 " -> "1.25" / "-1.25" / "2"; anything else stays as typed (and fails the check). */
export function normalizeRx(raw: string): string {
  return raw
    .trim()
    .replace(',', '.')
    .replace(/^[\u2212\u2013]/, '-')
    .replace(/^\+/, '')
}

const NUMBER = /^-?\d+(\.\d{1,2})?$/ // the server keeps 2 decimals

/** An error for one field, or null. Values are compared in hundredths: no float steps like 0.1 + 0.2. */
export function fieldError(field: EyeField, raw: string): string | null {
  const v = normalizeRx(raw)
  if (v === '') return null
  if (field === 'va_far' || field === 'va_near') return v.length > 16 ? 'Juda uzun' : null
  const rule = RULES[field]
  if (!rule) return null
  if (!NUMBER.test(v) || (rule.int && v.includes('.'))) return 'Son kiriting'
  const hundredths = Math.round(Number(v) * 100)
  if (hundredths < rule.lo * 100 || hundredths > rule.hi * 100) return `${rule.lo}…${rule.hi}`
  if (rule.step && hundredths % Math.round(rule.step * 100) !== 0) return `${String(rule.step).replace('.', ',')} qadam`
  return null
}

/** Errors of one eye, also the cross-field rule: a cylinder needs its axis. */
export function eyeErrors(eye: EyeText): Partial<Record<EyeField, string>> {
  const out: Partial<Record<EyeField, string>> = {}
  for (const f of EYE_FIELDS) {
    const e = fieldError(f, eye[f])
    if (e) out[f] = e
  }
  const cyl = normalizeRx(eye.cyl)
  if (!out.cyl && cyl !== '' && Number(cyl) !== 0 && normalizeRx(eye.axis) === '') out.axis = 'CYL bor: AX kerak'
  return out
}

export const eyeIsEmpty = (eye: EyeText) => EYE_FIELDS.every((f) => eye[f].trim() === '')

/**
 * Typed values -> request body; an eye with nothing typed is not sent. The server replaces all eyes on save, so
 * what this form does not edit (keratometry, dominant eye) is carried over from the saved exam.
 */
export function eyesBody(eyes: Record<EyeName, EyeText>, saved?: Exam): ExamEyeIn[] {
  const hasExtras = (n: EyeName) => {
    const e = saved?.eyes.find((x) => x.eye === n)
    return Boolean(e && [e.k1, e.k2, e.corneal_diameter].some((v) => v !== null && v !== undefined))
  }
  // an eye with saved keratometry is kept even when its typed fields are cleared: a save must not erase it
  return EYES.filter((n) => !eyeIsEmpty(eyes[n]) || hasExtras(n)).map((n) => {
    const t = eyes[n]
    const keep = saved?.eyes.find((e) => e.eye === n)
    const num = (f: EyeField) => (normalizeRx(t[f]) === '' ? null : normalizeRx(t[f]))
    return {
      eye: n,
      sph: num('sph'),
      cyl: num('cyl'),
      axis: num('axis') === null ? null : Number(num('axis')),
      add_power: num('add_power'),
      pd_far: num('pd_far'),
      pd_near: num('pd_near'),
      va_far: t.va_far.trim() || null,
      va_near: t.va_near.trim() || null,
      k1: keep?.k1 ?? null,
      k2: keep?.k2 ?? null,
      corneal_diameter: keep?.corneal_diameter ?? null,
      dominant: keep?.dominant ?? false,
    }
  })
}

/** The server's values back as text for the form ("-1.25" stays "-1.25"; trailing zeros dropped). */
export function eyesText(exam: Exam | undefined): Record<EyeName, EyeText> {
  const res: Record<EyeName, EyeText> = { OD: { ...EMPTY_EYE }, OS: { ...EMPTY_EYE } }
  for (const e of exam?.eyes ?? []) {
    const t = (v: string | number | null | undefined) =>
      v === null || v === undefined
        ? ''
        : String(v)
            .replace(/(\.\d*?)0+$/, '$1')
            .replace(/\.$/, '')
    res[e.eye] = {
      sph: t(e.sph),
      cyl: t(e.cyl),
      axis: t(e.axis),
      add_power: t(e.add_power),
      pd_far: t(e.pd_far),
      pd_near: t(e.pd_near),
      va_far: e.va_far ?? '',
      va_near: e.va_near ?? '',
    }
  }
  return res
}
