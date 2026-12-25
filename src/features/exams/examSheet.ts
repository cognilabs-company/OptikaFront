import type { Branch, Exam, ExamEye } from '@/api/types'
import { EXAM_STATUS } from '@/features/exams/labels'
import { formatDateTime, formatDiopter, formatQty } from '@/lib/format'
import { formatPhone } from '@/lib/phone'
import { escapeHtml as h } from '@/lib/printHtml'

type Line = [label: string, value: string]

export const isZero = (v: string | null | undefined) => v === null || v === undefined || Number(v) === 0

function perEye(exam: Exam, value: (e: ExamEye) => string | null | undefined): string {
  return exam.eyes
    .map((e) => [e.eye, value(e)] as const)
    .filter(([, v]) => v)
    .map(([eye, v]) => `${eye} ${v}`)
    .join(' · ')
}

/** What the exam holds besides the main table, only what was filled in: the same on the screen and on paper. */
export function examFacts(exam: Exam): Line[] {
  const facts: [string, string | null | undefined][] = [
    ['Tekshirgan', exam.optometrist_name],
    ['Shifokor', exam.doctor_name],
    ['PD yaqin', perEye(exam, (e) => (isZero(e.pd_near) ? null : formatQty(e.pd_near ?? '')))],
    ["Ko'rish, uzoq", perEye(exam, (e) => e.va_far)],
    ["Ko'rish, yaqin", perEye(exam, (e) => e.va_near)],
    ['Segment', exam.segment_height && `${formatQty(exam.segment_height)} mm`],
    ['Verteks', exam.vertex_distance && `${formatQty(exam.vertex_distance)} mm`],
    ...exam.contact_lenses.map((c): Line => [
      `Linza ${c.eye}`,
      [
        formatDiopter(c.sph),
        c.cyl && `CYL ${formatDiopter(c.cyl)}`,
        c.axis != null && `${c.axis}°`,
        c.bc && `BC ${formatQty(c.bc)}`,
        c.dia && `DIA ${formatQty(c.dia)}`,
      ]
        .filter(Boolean)
        .join(' · '),
    ]),
  ]
  return facts.filter((f): f is Line => Boolean(f[1]))
}

/**
 * No margins on the page itself: that also drops the browser's own header (address, date). The sheet follows the
 * paper chosen in the print dialog: A4 and A5, or the narrow roll of a receipt printer.
 */
const STYLE = `
@page{margin:0}
*{box-sizing:border-box}
body{margin:0;padding:12mm;max-width:210mm;font:14px/1.45 Arial,sans-serif}
h1{font-size:20px;margin:0}
h2{font-size:16px;margin:16px 0 0}
p{margin:0}
table{width:100%;border-collapse:collapse;margin:16px 0;font-variant-numeric:tabular-nums}
th,td{border:1px solid;padding:7px 4px;text-align:center;font-size:20px;font-weight:bold;white-space:nowrap}
thead th,small{font-size:12px;font-weight:normal}
dl{display:grid;grid-template-columns:auto 1fr;gap:3px 14px;margin:10px 0 0}
dd{margin:0;font-weight:bold;overflow-wrap:anywhere}
.advice{margin-top:12px;white-space:pre-line;overflow-wrap:anywhere}
@media (max-width:110mm){
body{padding:3mm;font-size:12px}
h1{font-size:15px}
h2{font-size:13px;margin-top:8px}
table{margin:8px 0}
th,td{font-size:13px;padding:4px 1px}
thead th,small{font-size:10px}
th small{display:block}
}`

/** The customer's prescription on paper, as a document of its own. */
export function examSheetHtml(exam: Exam, company: string, branch: Branch | null): string {
  const { eyes } = exam
  const columns: { title: string; show: boolean; cell: (e: ExamEye) => string }[] = [
    { title: 'SPH', show: true, cell: (e) => formatDiopter(e.sph) },
    { title: 'CYL', show: eyes.some((e) => !isZero(e.cyl)), cell: (e) => formatDiopter(e.cyl) },
    { title: 'AX', show: eyes.some((e) => e.axis != null), cell: (e) => (e.axis == null ? '—' : `${e.axis}°`) },
    { title: 'ADD', show: eyes.some((e) => !isZero(e.add_power)), cell: (e) => formatDiopter(e.add_power) },
    { title: 'PD', show: eyes.some((e) => !isZero(e.pd_far)), cell: (e) => (isZero(e.pd_far) ? '—' : formatQty(e.pd_far ?? '')) },
  ]
  const shown = columns.filter((c) => c.show)
  const head = `<tr><th scope="col">Ko'z</th>${shown.map((c) => `<th scope="col">${c.title}</th>`).join('')}</tr>`
  const rows = eyes.map(
    (e) =>
      `<tr><th scope="row">${e.eye} <small>${e.eye === 'OD' ? "o'ng" : 'chap'}</small></th>` +
      `${shown.map((c) => `<td>${c.cell(e)}</td>`).join('')}</tr>`,
  )
  const who: Line[] = [
    ['Mijoz', exam.customer_name ?? '—'],
    ...(exam.customer_phone ? [['Telefon', formatPhone(exam.customer_phone)] satisfies Line] : []),
    ['Sana', formatDateTime(exam.exam_at)],
    ['Raqami', exam.number],
  ]
  const contact = [branch?.address, branch?.phone && formatPhone(branch.phone)].filter(Boolean).join(' · ')
  return `<!DOCTYPE html><html lang="uz"><head><meta charset="utf-8"><title>${h(exam.number)}</title><style>${STYLE}</style></head><body>
<h1>${h([company, branch?.name].filter(Boolean).join(' · '))}</h1>
${contact && `<p>${h(contact)}</p>`}
<h2>Ko'z tekshiruvi natijasi${exam.status === 'confirmed' ? '' : ` (${EXAM_STATUS[exam.status].toLowerCase()})`}</h2>
${list(who)}
${eyes.length > 0 ? `<table><thead>${head}</thead><tbody>${rows.join('')}</tbody></table>` : ''}
${list(examFacts(exam))}
${exam.recommendation ? `<p class="advice"><b>Tavsiya:</b> ${h(exam.recommendation)}</p>` : ''}
</body></html>`
}

const list = (lines: Line[]) =>
  lines.length > 0 ? `<dl>${lines.map(([k, v]) => `<dt>${h(k)}</dt><dd>${h(v)}</dd>`).join('')}</dl>` : ''
