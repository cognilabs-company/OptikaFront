import type { Exam, ExamEyeIn, Schemas } from '@/api/types'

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
 * keratometry and the dominant eye are sent too (from `kera`; without it they are carried over from the saved exam).
 */
export function eyesBody(eyes: Record<EyeName, EyeText>, saved?: Exam, kera?: Record<EyeName, KeraText>): ExamEyeIn[] {
  const extras = (n: EyeName): KeraText => {
    if (kera) return kera[n]
    return keraText(saved)[n]
  }
  const hasExtras = (n: EyeName) => {
    const k = extras(n)
    return KERA_FIELDS.some((f) => k[f].trim() !== '') || k.dominant
  }
  // an eye with keratometry (or marked dominant) is kept even when its typed fields are cleared
  return EYES.filter((n) => !eyeIsEmpty(eyes[n]) || hasExtras(n)).map((n) => {
    const t = eyes[n]
    const k = extras(n)
    const num = (f: EyeField) => (normalizeRx(t[f]) === '' ? null : normalizeRx(t[f]))
    const kn = (f: KeraField) => (normalizeRx(k[f]) === '' ? null : normalizeRx(k[f]))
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
      k1: kn('k1'),
      k2: kn('k2'),
      corneal_diameter: kn('corneal_diameter'),
      dominant: k.dominant,
    }
  })
}

// ---- keratometry (K1/K2, corneal diameter, dominant eye) and contact-lens fitting: collapsible sections of the form

export const KERA_FIELDS = ['k1', 'k2', 'corneal_diameter'] as const
export type KeraField = (typeof KERA_FIELDS)[number]
export type KeraText = Record<KeraField, string> & { dominant: boolean }
export const KERA_LABEL: Record<KeraField, string> = { k1: 'K1', k2: 'K2', corneal_diameter: 'Shox parda diametri (mm)' }
const KERA_RULES: Record<KeraField, { lo: number; hi: number }> = {
  k1: { lo: 35, hi: 55 },
  k2: { lo: 35, hi: 55 },
  corneal_diameter: { lo: 9, hi: 14 },
}

export const CL_FIELDS = ['sph', 'cyl', 'axis', 'bc', 'dia'] as const
export type ClField = (typeof CL_FIELDS)[number]
export type ClText = Record<ClField, string>
export const CL_LABEL: Record<ClField, string> = { sph: 'SPH', cyl: 'CYL', axis: 'AX', bc: 'B.C', dia: 'DIA' }
const CL_RULES: Record<ClField, { lo: number; hi: number; step: number | null; int?: boolean }> = {
  sph: { lo: -30, hi: 30, step: 0.25 },
  cyl: { lo: -10, hi: 10, step: 0.25 },
  axis: { lo: 0, hi: 180, step: 1, int: true },
  bc: { lo: 7, hi: 10, step: 0.1 },
  dia: { lo: 12, hi: 16, step: 0.1 },
}

const plain = (v: string | number | null | undefined) =>
  v === null || v === undefined
    ? ''
    : String(v)
        .replace(/(\.\d*?)0+$/, '$1')
        .replace(/\.$/, '')

export const emptyKera = (): KeraText => ({ k1: '', k2: '', corneal_diameter: '', dominant: false })
export const emptyCl = (): ClText => ({ sph: '', cyl: '', axis: '', bc: '', dia: '' })

export function keraText(exam: Exam | undefined): Record<EyeName, KeraText> {
  const res: Record<EyeName, KeraText> = { OD: emptyKera(), OS: emptyKera() }
  for (const e of exam?.eyes ?? [])
    res[e.eye] = { k1: plain(e.k1), k2: plain(e.k2), corneal_diameter: plain(e.corneal_diameter), dominant: e.dominant }
  return res
}

export function clText(exam: Exam | undefined): Record<EyeName, ClText> {
  const res: Record<EyeName, ClText> = { OD: emptyCl(), OS: emptyCl() }
  for (const c of exam?.contact_lenses ?? [])
    res[c.eye] = { sph: plain(c.sph), cyl: plain(c.cyl), axis: plain(c.axis), bc: plain(c.bc), dia: plain(c.dia) }
  return res
}

export const clIsEmpty = (c: ClText) => CL_FIELDS.every((f) => c[f].trim() === '')

/** An eye with nothing typed is not sent (the server replaces all rows, so what is sent is what remains). */
export function clBody(cl: Record<EyeName, ClText>): Schemas['ExamContactLensIn'][] {
  return EYES.filter((n) => !clIsEmpty(cl[n])).map((n) => {
    const v = (f: ClField) => (normalizeRx(cl[n][f]) === '' ? null : normalizeRx(cl[n][f]))
    return { eye: n, sph: v('sph'), cyl: v('cyl'), axis: v('axis') === null ? null : Number(v('axis')), bc: v('bc'), dia: v('dia') }
  })
}

function rangeStepError(raw: string, rule: { lo: number; hi: number; step: number | null; int?: boolean }): string | null {
  const v = normalizeRx(raw)
  if (v === '') return null
  if (!NUMBER.test(v) || (rule.int && v.includes('.'))) return 'Son kiriting'
  const hundredths = Math.round(Number(v) * 100)
  if (hundredths < rule.lo * 100 || hundredths > rule.hi * 100) return `${rule.lo}…${rule.hi}`
  if (rule.step && hundredths % Math.round(rule.step * 100) !== 0) return `${String(rule.step).replace('.', ',')} qadam`
  return null
}

export function keraErrors(k: KeraText): Partial<Record<KeraField, string>> {
  const out: Partial<Record<KeraField, string>> = {}
  for (const f of KERA_FIELDS) {
    const e = rangeStepError(k[f], { ...KERA_RULES[f], step: null })
    if (e) out[f] = e
  }
  return out
}

export function clErrors(c: ClText): Partial<Record<ClField, string>> {
  const out: Partial<Record<ClField, string>> = {}
  for (const f of CL_FIELDS) {
    const e = rangeStepError(c[f], CL_RULES[f])
    if (e) out[f] = e
  }
  const cyl = normalizeRx(c.cyl)
  if (!out.cyl && cyl !== '' && Number(cyl) !== 0 && normalizeRx(c.axis) === '') out.axis = 'CYL bor: AX kerak'
  return out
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
