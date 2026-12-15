import { type ReactNode, useId } from 'react'

import type { Exam } from '@/api/types'
import { IconChevronDown } from '@/components/icons'
import { NUM, TD, TH, WRAP } from '@/components/table'
import { formatDiopter, formatQty } from '@/lib/format'

import {
  CL_FIELDS,
  CL_LABEL,
  type ClField,
  type ClText,
  EYES,
  type EyeName,
  KERA_FIELDS,
  KERA_LABEL,
  type KeraField,
  type KeraText,
  clErrors,
  keraErrors,
} from './rx'
import { ScrollArea } from '@/components/ScrollArea'

const EYE_SIDE: Record<EyeName, string> = { OD: "o'ng", OS: 'chap' }
const INPUT =
  'h-9 w-[4.5rem] rounded-md border border-field bg-surface px-2 text-sm tabular-nums focus:border-coat focus-visible:outline-offset-0 aria-invalid:border-danger'

/** A collapsible block of the exam form (native <details>: keyboard and screen readers for free). */
function Section({ title, hint, defaultOpen, children }: { title: string; hint: string; defaultOpen: boolean; children: ReactNode }) {
  return (
    <details open={defaultOpen} className="group rounded-lg border border-line bg-surface">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
        <IconChevronDown size={16} className="text-muted transition-transform group-open:rotate-180" />
        {title}
        <span className="text-xs font-normal text-muted">{hint}</span>
      </summary>
      <div className="border-t border-line-soft">{children}</div>
    </details>
  )
}

export function ContactLensSection({
  value,
  onChange,
  defaultOpen,
}: {
  value: Record<EyeName, ClText>
  onChange: (eye: EyeName, f: ClField, v: string) => void
  defaultOpen: boolean
}) {
  const id = useId()
  return (
    <Section title="Kontakt linza moslash" hint="(bo'sh qator saqlanmaydi)" defaultOpen={defaultOpen}>
      <ScrollArea className="overflow-x-auto">
        <table className="w-full min-w-[30rem] text-left text-sm tabular-nums">
          <caption className="sr-only">Kontakt linza: har ko'z uchun</caption>
          <thead>
            <tr>
              <th scope="col" className={TH}>Ko'z</th>
              {CL_FIELDS.map((f) => (
                <th key={f} scope="col" className={TH} translate="no">{CL_LABEL[f]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {EYES.map((n) => {
              const errors = clErrors(value[n])
              return (
                <tr key={n} className="align-top">
                  <th scope="row" className={`${TD} text-left font-semibold text-ink`}>
                    <span translate="no">{n}</span>
                    <span className="block text-xs font-normal text-muted">{EYE_SIDE[n]}</span>
                  </th>
                  {CL_FIELDS.map((f) => {
                    const err = errors[f]
                    return (
                      <td key={f} className={TD}>
                        <input
                          aria-label={`Kontakt linza (${n}): ${CL_LABEL[f]}`}
                          aria-invalid={err ? true : undefined}
                          aria-describedby={err ? `${id}-${n}-${f}` : undefined}
                          inputMode={f === 'axis' ? 'numeric' : 'decimal'}
                          autoComplete="off"
                          spellCheck={false}
                          value={value[n][f]}
                          onChange={(e) => onChange(n, f, e.target.value)}
                          className={INPUT}
                        />
                        {err && (
                          <span id={`${id}-${n}-${f}`} className="mt-1 block max-w-[6rem] text-xs text-danger">
                            {err}
                          </span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </ScrollArea>
    </Section>
  )
}

export function KeratometrySection({
  value,
  onChange,
  onDominant,
  defaultOpen,
}: {
  value: Record<EyeName, KeraText>
  onChange: (eye: EyeName, f: KeraField, v: string) => void
  onDominant: (eye: EyeName, on: boolean) => void
  defaultOpen: boolean
}) {
  const id = useId()
  return (
    <Section title="Keratometriya" hint="K1/K2, shox parda diametri, yetakchi ko'z" defaultOpen={defaultOpen}>
      <ScrollArea className="overflow-x-auto">
        <table className="w-full min-w-[30rem] text-left text-sm tabular-nums">
          <caption className="sr-only">Keratometriya: har ko'z uchun</caption>
          <thead>
            <tr>
              <th scope="col" className={TH}>Ko'z</th>
              {KERA_FIELDS.map((f) => (
                <th key={f} scope="col" className={TH} translate="no">{KERA_LABEL[f]}</th>
              ))}
              <th scope="col" className={TH}>Yetakchi ko'z</th>
            </tr>
          </thead>
          <tbody>
            {EYES.map((n) => {
              const errors = keraErrors(value[n])
              return (
                <tr key={n} className="align-top">
                  <th scope="row" className={`${TD} text-left font-semibold text-ink`}>
                    <span translate="no">{n}</span>
                    <span className="block text-xs font-normal text-muted">{EYE_SIDE[n]}</span>
                  </th>
                  {KERA_FIELDS.map((f) => {
                    const err = errors[f]
                    return (
                      <td key={f} className={TD}>
                        <input
                          aria-label={`${n} ${KERA_LABEL[f]}`}
                          aria-invalid={err ? true : undefined}
                          aria-describedby={err ? `${id}-${n}-${f}` : undefined}
                          inputMode="decimal"
                          autoComplete="off"
                          spellCheck={false}
                          value={value[n][f]}
                          onChange={(e) => onChange(n, f, e.target.value)}
                          className={INPUT}
                        />
                        {err && (
                          <span id={`${id}-${n}-${f}`} className="mt-1 block max-w-[6rem] text-xs text-danger">
                            {err}
                          </span>
                        )}
                      </td>
                    )
                  })}
                  <td className={TD}>
                    <label className="flex h-9 cursor-pointer items-center gap-2 text-sm text-ink">
                      <input
                        type="checkbox"
                        className="size-4 accent-coat"
                        checked={value[n].dominant}
                        onChange={(e) => onDominant(n, e.target.checked)}
                      />
                      <span className="sr-only sm:not-sr-only">{n}</span>
                    </label>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </ScrollArea>
    </Section>
  )
}

/** Read-only rendering of both blocks on the exam view; a block with no data is not shown. */
export function ExamExtrasView({ exam }: { exam: Exam }) {
  const kera = exam.eyes.filter((e) => e.k1 || e.k2 || e.corneal_diameter || e.dominant)
  const lenses = exam.contact_lenses ?? []
  if (kera.length === 0 && lenses.length === 0) return null
  const num = (v: string | null | undefined) => (v ? formatQty(v) : '—')
  return (
    <>
      {lenses.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className="w-full min-w-[26rem] text-left text-sm tabular-nums">
            <caption className="border-b border-line-soft px-4 py-3 text-left text-sm font-semibold text-ink">
              Kontakt linza moslash
            </caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>Ko'z</th>
                {CL_FIELDS.map((f) => (
                  <th key={f} scope="col" className={`${TH} text-right`} translate="no">{CL_LABEL[f]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lenses.map((c) => (
                <tr key={c.eye}>
                  <th scope="row" className={`${TD} text-left font-semibold`}>
                    <span translate="no">{c.eye}</span>
                    <span className="block text-xs font-normal text-muted">{EYE_SIDE[c.eye]}</span>
                  </th>
                  <td className={`${TD} ${NUM}`}>{c.sph ? formatDiopter(c.sph) : '—'}</td>
                  <td className={`${TD} ${NUM}`}>{c.cyl ? formatDiopter(c.cyl) : '—'}</td>
                  <td className={`${TD} ${NUM}`}>{c.axis != null ? `${c.axis}°` : '—'}</td>
                  <td className={`${TD} ${NUM}`}>{num(c.bc)}</td>
                  <td className={`${TD} ${NUM}`}>{num(c.dia)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {kera.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className="w-full min-w-[26rem] text-left text-sm tabular-nums">
            <caption className="border-b border-line-soft px-4 py-3 text-left text-sm font-semibold text-ink">
              Keratometriya
            </caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>Ko'z</th>
                {KERA_FIELDS.map((f) => (
                  <th key={f} scope="col" className={`${TH} text-right`} translate="no">{KERA_LABEL[f]}</th>
                ))}
                <th scope="col" className={TH}>Yetakchi</th>
              </tr>
            </thead>
            <tbody>
              {kera.map((e) => (
                <tr key={e.eye}>
                  <th scope="row" className={`${TD} text-left font-semibold`}>
                    <span translate="no">{e.eye}</span>
                    <span className="block text-xs font-normal text-muted">{EYE_SIDE[e.eye]}</span>
                  </th>
                  <td className={`${TD} ${NUM}`}>{num(e.k1)}</td>
                  <td className={`${TD} ${NUM}`}>{num(e.k2)}</td>
                  <td className={`${TD} ${NUM}`}>{num(e.corneal_diameter)}</td>
                  <td className={TD}>{e.dominant ? 'Ha' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
    </>
  )
}
