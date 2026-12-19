import { Fragment, useState } from 'react'
import { Link } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { type Decl, type PurchaseOrder, useConfirmDecl, useCreateDecl, useCustoms, usePoOptions, useVariantNames } from '@/api/purchase'
import { AmountField, AmountInput } from '@/components/AmountInput'
import { DateField } from '@/components/DateField'
import { Modal } from '@/components/Modal'
import { Pager } from '@/components/Pager'
import { Select } from '@/components/Select'
import { IconBook, IconCheck, IconChevronDown, IconChevronRight, IconPlus } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Badge, Button, Checkbox, EmptyState, ErrorState, SkeletonRows, TextField, DeleteButton } from '@/components/ui'
import { ErrorAlert, FormFooter } from '@/features/accounting/common'
import { useUrlParam } from '@/features/accounting/helpers'
import { FilterCard } from '@/features/reports/Filters'
import { confirmAction } from '@/lib/confirm'
import { todayIso } from '@/lib/dates'
import { formatDate, formatMoney, formatQty } from '@/lib/format'
import { isDecimal, normalizeAmount } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'
import { usePaging } from '@/lib/urlParams'

import { DECL_STATUS_LABEL, DECL_STATUS_TONE } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

export function CustomsPage() {
  const me = useMe().data
  const canManage = hasPerm(me, 'purchase.manage')
  const [poId, setPoId] = useUrlParam('po')
  const [offset, setOffset] = usePaging()
  const customs = useCustoms(offset, poId)
  const pos = usePoOptions()
  const confirmDecl = useConfirmDecl()
  const [creating, setCreating] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const page = customs.data
  const poNumber = (id: string) => pos.data?.find((p) => p.id === id)?.number ?? '…'
  const variantIds = (page?.items ?? []).filter((d) => d.id === open).flatMap((d) => d.lines.map((l) => l.variant_id))
  const names = useVariantNames(variantIds).data

  const askConfirmDecl = async (d: Decl) => {
    const ok = await confirmAction({
      title: `${d.number} ГТДni tasdiqlash`,
      message: "Tasdiqlanganda xarajatlar tannarxga taqsimlanadi (landed cost). Buni qaytarib bo'lmaydi.",
      confirmLabel: 'Tasdiqlash',
    })
    if (ok) confirmDecl.mutate(d.id)
  }

  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <div className="w-full sm:w-72">
          <Select
            label="Xarid buyurtmasi"
            value={poId}
            onChange={setPoId}
            options={[{ value: '', label: 'Hammasi' }, ...(pos.data ?? []).map((p) => ({ value: p.id, label: p.number }))]}
          />
        </div>
        {canManage && (
          <Button className="sm:ml-auto" icon={<IconPlus size={16} />} onClick={() => setCreating(true)}>
            Yangi ГТД
          </Button>
        )}
      </FilterCard>
      {confirmDecl.error && <Alert>{errorMessage(confirmDecl.error)}</Alert>}
      {customs.isError && <ErrorState message={errorMessage(customs.error)} onRetry={() => void customs.refetch()} />}
      {customs.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && (
        <EmptyState icon={<IconBook size={22} />} title="ГТД yo'q" hint="Bojxona deklaratsiyasi xarid buyurtmasiga bog'lanadi." />
      )}
      {page && page.items.length > 0 && (
        <ScrollArea className={`${WRAP} ${customs.isPlaceholderData ? 'opacity-60' : ''}`}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}><span className="sr-only">Qatorlar</span></th>
                <th className={TH}>Raqam</th>
                <th className={TH}>Buyurtma</th>
                <th className={TH}>Sana</th>
                <th className={TH}>Holat</th>
                <th className={`${TH} ${NUM}`}>Boj</th>
                <th className={`${TH} ${NUM}`}>Aksiz</th>
                <th className={`${TH} ${NUM}`}>QQS</th>
                <th className={`${TH} ${NUM}`}>Landed jami</th>
                {canManage && <th className={TH}><span className="sr-only">Amallar</span></th>}
              </tr>
            </thead>
            <tbody>
              {page.items.map((d) => (
                <Fragment key={d.id}>
                  <tr>
                    <td className={TD}>
                      <button
                        type="button"
                        aria-expanded={open === d.id}
                        aria-label={`${d.number} qatorlari`}
                        className="rounded-md p-1 text-muted hover:bg-line-soft hover:text-ink"
                        onClick={() => setOpen(open === d.id ? null : d.id)}
                      >
                        {open === d.id ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
                      </button>
                    </td>
                    <td className={`${TD} font-medium`}>{d.number}</td>
                    <td className={TD}>
                      <Link className="text-coat hover:underline" to={`/purchase/${d.po_id}`}>
                        {poNumber(d.po_id)}
                      </Link>
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDate(d.date)}</td>
                    <td className={TD}>
                      <Badge tone={DECL_STATUS_TONE[d.status]}>{DECL_STATUS_LABEL[d.status]}</Badge>
                    </td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(d.total_duty)}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(d.total_excise)}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(d.total_vat)}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(d.total_landed)}</td>
                    {canManage && (
                      <td className={`${TD} text-right`}>
                        {d.status === 'draft' && (
                          <Button size="sm" icon={<IconCheck size={14} />} loading={confirmDecl.isPending && confirmDecl.variables === d.id} onClick={() => void askConfirmDecl(d)}>
                            Tasdiqlash
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                  {open === d.id && (
                    <tr>
                      <td colSpan={canManage ? 10 : 9} className="border-b border-line-soft bg-paper px-3 py-3">
                        <div className="mb-2 text-xs text-muted">
                          CBU kursi: {formatQty(d.cbu_rate)} · yig'im: {formatMoney(d.fee)} · QQS qaytariladi: {d.vat_recoverable ? 'ha' : "yo'q"}
                        </div>
                        <div className={WRAP}>
                          <table className={TABLE}>
                            <thead>
                              <tr>
                                <th className={TH}>Mahsulot</th>
                                <th className={`${TH} ${NUM}`}>Soni</th>
                                <th className={`${TH} ${NUM}`}>Bojxona qiymati (UZS)</th>
                                <th className={`${TH} ${NUM}`}>Boj</th>
                                <th className={`${TH} ${NUM}`}>Aksiz</th>
                                <th className={`${TH} ${NUM}`}>QQS</th>
                                <th className={`${TH} ${NUM}`}>Yig'im ulushi</th>
                                <th className={`${TH} ${NUM}`}>Landed</th>
                              </tr>
                            </thead>
                            <tbody>
                              {d.lines.map((l) => (
                                <tr key={l.variant_id}>
                                  <td className={TD}>{names?.get(l.variant_id)?.name ?? '…'}</td>
                                  <td className={`${TD} ${NUM}`}>{formatQty(l.qty)}</td>
                                  <td className={`${TD} ${NUM}`}>{formatMoney(l.customs_value_uzs)}</td>
                                  <td className={`${TD} ${NUM}`}>{formatMoney(l.duty)}</td>
                                  <td className={`${TD} ${NUM}`}>{formatMoney(l.excise)}</td>
                                  <td className={`${TD} ${NUM}`}>{formatMoney(l.vat)}</td>
                                  <td className={`${TD} ${NUM}`}>{formatMoney(l.fee_share)}</td>
                                  <td className={`${TD} ${NUM}`}>{formatMoney(l.landed)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
      {creating && <DeclModal pos={pos.data ?? []} presetPo={poId} onClose={() => setCreating(false)} />}
    </div>
  )
}

interface DeclRow {
  variantId: string
  qty: string
  value: string
  duty: string
  excise: string
  vat: string
}

function DeclModal({ pos, presetPo, onClose }: { pos: PurchaseOrder[]; presetPo: string; onClose: () => void }) {
  const create = useCreateDecl()
  const [number, setNumber] = useState('')
  const [poId, setPoId] = useState(presetPo)
  const [date, setDate] = useState(todayIso())
  const [rate, setRate] = useState('')
  const [fee, setFee] = useState('0')
  const [recoverable, setRecoverable] = useState(false)
  const [rows, setRows] = useState<DeclRow[]>([])
  const po = pos.find((p) => p.id === poId)
  const names = useVariantNames(po?.lines.map((l) => l.variant_id) ?? []).data

  const pickPo = (id: string) => {
    setPoId(id)
    const p = pos.find((x) => x.id === id)
    setRows((p?.lines ?? []).map((l) => ({ variantId: l.variant_id, qty: l.qty, value: '', duty: '0', excise: '0', vat: '12' })))
  }
  const patch = (i: number, p: Partial<DeclRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)))
  const dec = (s: string) => isDecimal(normalizeAmount(s))
  const valid =
    number.trim() !== '' &&
    Boolean(po) &&
    rows.length > 0 &&
    dec(fee) &&
    (rate === '' || dec(rate)) &&
    rows.every((r) => dec(r.qty) && dec(r.value) && dec(r.duty) && dec(r.excise) && dec(r.vat))

  const submit = () =>
    create.mutate(
      {
        number: number.trim(),
        po_id: poId,
        date,
        cbu_rate: rate === '' ? null : normalizeAmount(rate),
        fee: normalizeAmount(fee),
        vat_recoverable: recoverable,
        lines: rows.map((r) => ({
          variant_id: r.variantId,
          qty: normalizeAmount(r.qty),
          customs_value: normalizeAmount(r.value),
          duty_pct: normalizeAmount(r.duty),
          excise_pct: normalizeAmount(r.excise),
          vat_pct: normalizeAmount(r.vat),
        })),
      },
      { onSuccess: onClose },
    )

  return (
    <Modal open onClose={onClose} size="xl" title="Yangi ГТД" footer={<FormFooter formId="decl-form" onCancel={onClose} loading={create.isPending} disabled={!valid} />}>
      <form
        id="decl-form"
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) submit()
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="ГТД raqami" value={number} onChange={(e) => setNumber(e.target.value)} required />
          <Select
            label="Xarid buyurtmasi"
            value={poId}
            onChange={pickPo}
            options={pos.filter((p) => p.status !== 'cancelled').map((p) => ({ value: p.id, label: p.number, hint: p.currency }))}
          />
          <DateField label="Sana" value={date} onChange={setDate} />
          <AmountField label="CBU kursi" hint="Bo'sh = sanadagi kurs" value={rate} onChange={(e) => setRate(e.target.value)} />
          <AmountField label="Yig'im (so'm)" value={fee} onChange={(e) => setFee(e.target.value)} />
          <div className="flex items-end pb-2">
            <Checkbox label="QQS qaytariladi" checked={recoverable} onChange={(e) => setRecoverable(e.target.checked)} />
          </div>
        </div>
        {!po && <p className="text-sm text-muted">Qatorlar xarid buyurtmasi tanlangach shu yerga tushadi.</p>}
        {rows.length > 0 && (
          <ScrollArea className={WRAP}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Mahsulot</th>
                  <th className={TH}>Soni</th>
                  <th className={TH}>Bojxona qiymati</th>
                  <th className={TH}>Boj %</th>
                  <th className={TH}>Aksiz %</th>
                  <th className={TH}>QQS %</th>
                  <th className={TH}><span className="sr-only">O'chirish</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.variantId}>
                    <td className={TD}>{names?.get(r.variantId)?.name ?? '…'}</td>
                    {(['qty', 'value', 'duty', 'excise', 'vat'] as const).map((k) => (
                      <td key={k} className={TD}>
                        {k === 'value' || k === 'qty' ? (
                          <AmountInput
                            aria-label={`${names?.get(r.variantId)?.name ?? 'Qator'}: ${k === 'value' ? 'bojxona qiymati' : 'soni'}`}
                            value={r[k]}
                            aria-invalid={!dec(r[k]) || undefined}
                            onChange={(e) => patch(i, { [k]: e.target.value })}
                            className={`h-9 ${k === 'value' ? 'w-28' : 'w-24'} rounded-md border border-field bg-surface px-2 text-right text-sm tabular-nums aria-invalid:border-danger`}
                          />
                        ) : (
                          <input
                            aria-label={`${names?.get(r.variantId)?.name ?? 'Qator'}: ${{ qty: 'soni', value: 'bojxona qiymati', duty: 'boj %', excise: 'aksiz %', vat: 'QQS %' }[k]}`}
                            inputMode="decimal"
                            value={r[k]}
                            aria-invalid={!dec(r[k]) || undefined}
                            onChange={(e) => patch(i, { [k]: e.target.value })}
                            className="h-9 w-24 rounded-md border border-field bg-surface px-2 text-right text-sm tabular-nums aria-invalid:border-danger"
                          />
                        )}
                      </td>
                    ))}
                    <td className={TD}>
                      <DeleteButton aria-label="Qatorni olib tashlash" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        )}
        <ErrorAlert error={create.error} />
      </form>
    </Modal>
  )
}
