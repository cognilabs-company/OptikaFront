import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { useBranches } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import {
  lastPricesQuery,
  type POLine,
  type PurchaseOrder,
  type Receipt,
  useCancelPO,
  useConfirmPO,
  useLastPrices,
  usePOReceipts,
  usePurchaseOrder,
  useReceivePO,
  useReturnPO,
  useSavePO,
  useSupplierOptions,
  useVariantNames,
} from '@/api/purchase'
import type { Variant } from '@/api/types'
import { AmountField, AmountInput } from '@/components/AmountInput'
import { DateField } from '@/components/DateField'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { IconCheck, IconReceipt, IconTruck } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  DefinitionList,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSpinner,
  TextAreaField,
  TextField, DeleteButton } from '@/components/ui'
import { ErrorAlert, FormFooter, PrintLink } from '@/features/accounting/common'
import { apiUrl, moneyIn, useBranchNames } from '@/features/accounting/helpers'
import { CELL_INPUT } from '@/features/stock/styles'
import { VariantPicker } from '@/features/stock/VariantPicker'
import { confirmAction } from '@/lib/confirm'
import { todayIso } from '@/lib/dates'
import { formatDate, formatQty } from '@/lib/format'
import { QTY, fromTiyin, isDecimal, lineTotal, normalizeAmount, normalizeQty, toInputDecimal, toMilli, fromMilli } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'
import { useUnsavedGuard } from '@/lib/unsaved'
import { useHiddenPage } from '@/lib/viewMode'

import { PO_STATUS_LABEL, PO_STATUS_TONE } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

const CURRENCIES = ['UZS', 'USD', 'EUR', 'CNY', 'RUB']
const CRUMBS = [{ label: 'Xarid', to: '/purchase' }]

export function PurchaseOrderPage() {
  const { id } = useParams()
  const order = usePurchaseOrder(id)
  if (!id) return <PurchaseOrderView po={undefined} />
  if (order.isPending) return <PageSpinner />
  if (order.isError) return <ErrorState message={errorMessage(order.error)} onRetry={() => void order.refetch()} />
  return <PurchaseOrderView key={order.data.id} po={order.data} />
}

function PurchaseOrderView({ po }: { po: PurchaseOrder | undefined }) {
  const me = useMe().data
  const canManage = hasPerm(me, 'purchase.manage')
  const editable = po === undefined ? canManage : canManage && po.status === 'draft'
  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader
        crumbs={[...CRUMBS, { label: po ? po.number : 'Yangi buyurtma' }]}
        title={po ? `Xarid buyurtmasi ${po.number}` : 'Yangi xarid buyurtmasi'}
        actions={po ? <Badge tone={PO_STATUS_TONE[po.status]}>{PO_STATUS_LABEL[po.status]}</Badge> : undefined}
      />
      {editable ? <PoEditor po={po} /> : po ? <PoReadOnly po={po} /> : null}
      {po && <PoActions po={po} />}
      {po && <Receipts po={po} />}
    </div>
  )
}

interface Row {
  key: string
  variantId: string
  name: string
  qty: string
  price: string
}

const rowTotal = (r: Row): bigint => {
  try {
    return QTY.test(normalizeQty(r.qty)) && isDecimal(normalizeAmount(r.price))
      ? lineTotal(normalizeAmount(r.price), normalizeQty(r.qty), '0')
      : 0n
  } catch {
    return 0n
  }
}

function PoEditor({ po }: { po: PurchaseOrder | undefined }) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const branches = useBranches().data ?? []
  const suppliers = useSupplierOptions().data ?? []
  const save = useSavePO()
  const names = useVariantNames(po?.lines.map((l) => l.variant_id) ?? []).data
  const [supplierId, setSupplierId] = useState(po?.supplier_id ?? '')
  const [branchId, setBranchId] = useState(po?.branch_id ?? '')
  const [currency, setCurrency] = useState(po?.currency ?? 'UZS')
  const [rate, setRate] = useState('')
  const [orderDate, setOrderDate] = useState(po?.order_date ?? todayIso())
  const [expected, setExpected] = useState(po?.expected_date ?? '')
  const [note, setNote] = useState(po?.note ?? '')
  const [added, setAdded] = useState<Row[]>([])
  const [edited, setEdited] = useState<Record<string, Partial<Row>>>({})
  const [removed, setRemoved] = useState<string[]>([])
  const [dirty, setDirty] = useState(false)
  useUnsavedGuard(dirty && !save.isSuccess)

  const activeSupplierId = po?.supplier_id ?? supplierId
  const activeCurrency = po?.currency ?? currency
  const activeRef = useRef({ supplierId: activeSupplierId, currency: activeCurrency })
  useEffect(() => {
    activeRef.current = { supplierId: activeSupplierId, currency: activeCurrency }
  }, [activeSupplierId, activeCurrency])

  // existing lines come from the order; names are looked up (the API sends only ids)
  const rows: Row[] = [
    ...(po?.lines ?? [])
      .filter((l) => !removed.includes(l.id))
      .map((l) => ({
        key: l.id,
        variantId: l.variant_id,
        name: names?.get(l.variant_id)?.name ?? '…',
        qty: l.qty,
        price: l.unit_price,
        ...edited[l.id],
      })),
    ...added.map((r) => ({ ...r, ...edited[r.key] })),
  ]
  const lastPrices = useLastPrices(
    activeSupplierId,
    rows.map((r) => r.variantId),
  )

  const fillLastPrices = async (targetSupplierId: string, variantIds: string[], targetCurrency: string) => {
    if (!targetSupplierId || variantIds.length === 0) return
    try {
      const prices = await qc.fetchQuery(lastPricesQuery(targetSupplierId, variantIds))
      // Ignore stale responses if the user switched supplier or currency while the request was in flight
      if (activeRef.current.supplierId !== targetSupplierId || activeRef.current.currency !== targetCurrency) return
      const targets = new Map<string, string>()
      for (const vid of variantIds) {
        const lp = prices.get(vid)
        if (lp && lp.currency === targetCurrency) targets.set(vid, toInputDecimal(lp.unit_price))
      }
      if (targets.size === 0) return
      const poLinesByKey = new Map((po?.lines ?? []).map((l) => [l.id, l]))
      setEdited((prev) => {
        let next: Record<string, Partial<Row>> | null = null
        for (const r of rows) {
          const fill = targets.get(r.variantId)
          if (!fill) continue
          const basePrice = poLinesByKey.get(r.key)?.unit_price ?? ''
          const currentPrice = prev[r.key]?.price ?? basePrice
          if (currentPrice !== '') continue
          next ??= { ...prev }
          next[r.key] = { ...next[r.key], price: fill }
        }
        // Also check newly added rows that were appended in the same event tick
        for (const vid of variantIds) {
          const fill = targets.get(vid)
          if (!fill) continue
          const newKey = `new-${vid}`
          if (rows.some((r) => r.variantId === vid)) continue
          const currentPrice = prev[newKey]?.price ?? ''
          if (currentPrice !== '') continue
          next ??= { ...prev }
          next[newKey] = { ...next[newKey], price: fill }
        }
        return next ?? prev
      })
    } catch {
      // Price hint query already surfaces errors gracefully; auto-fill must never block order entry
    }
  }

  const touch = () => setDirty(true)
  const patch = (key: string, p: Partial<Row>) => {
    touch()
    setEdited((e) => ({ ...e, [key]: { ...e[key], ...p } }))
  }
  const remove = (r: Row) => {
    touch()
    if (added.some((a) => a.key === r.key)) setAdded((a) => a.filter((x) => x.key !== r.key))
    else setRemoved((x) => [...x, r.key])
  }
  const addVariant = (v: Variant) => {
    touch()
    const same = rows.find((r) => r.variantId === v.id)
    if (same) return patch(same.key, { qty: String(Number(normalizeQty(same.qty) || '0') + 1) })
    setAdded((a) => [...a, { key: `new-${v.id}`, variantId: v.id, name: v.name, qty: '1', price: '' }])
    if (activeSupplierId) void fillLastPrices(activeSupplierId, [v.id], activeCurrency)
  }

  const total = rows.reduce((s, r) => s + rowTotal(r), 0n)
  const rowsOk =
    rows.length > 0 && rows.every((r) => QTY.test(normalizeQty(r.qty)) && toMilli(normalizeQty(r.qty)) > 0n && isDecimal(normalizeAmount(r.price)))
  const rateOk = rate === '' || (isDecimal(normalizeAmount(rate)) && Number(normalizeAmount(rate)) > 0)
  const valid = rowsOk && rateOk && (po !== undefined || (supplierId !== '' && branchId !== ''))
  const lines = rows.map((r) => ({ variant_id: r.variantId, qty: normalizeQty(r.qty), unit_price: normalizeAmount(r.price) }))

  const submit = () => {
    const onSuccess = (saved: PurchaseOrder) => {
      setDirty(false)
      // the refetched order now holds these lines: drop the local edits or they would show (and save) twice
      setAdded([])
      setEdited({})
      setRemoved([])
      void navigate(`/purchase/${saved.id}`, { replace: !po })
    }
    if (po) {
      save.mutate(
        { id: po.id, update: { rate: rate === '' ? undefined : normalizeAmount(rate), expected_date: expected || null, note: note.trim() || null, lines } },
        { onSuccess },
      )
    } else {
      save.mutate(
        {
          create: {
            supplier_id: supplierId,
            branch_id: branchId,
            currency,
            rate: rate === '' ? null : normalizeAmount(rate),
            order_date: orderDate,
            expected_date: expected || null,
            note: note.trim() || null,
            lines,
          },
        },
        { onSuccess },
      )
    }
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) submit()
      }}
    >
      <Card>
        <CardHeader title="Buyurtma ma'lumotlari" />
        <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
          {po ? (
            <DefinitionList
              items={[
                { label: 'Yetkazib beruvchi', value: suppliers.find((s) => s.id === po.supplier_id)?.name ?? '…' },
                { label: 'Filial', value: branches.find((b) => b.id === po.branch_id)?.name ?? '…' },
                { label: 'Valyuta', value: po.currency },
                { label: 'Sana', value: formatDate(po.order_date) },
              ]}
            />
          ) : (
            <>
              <Select
                label="Yetkazib beruvchi"
                value={supplierId}
                onChange={(v) => {
                  touch()
                  setSupplierId(v)
                  const s = suppliers.find((x) => x.id === v)
                  const nextCurrency = s ? s.currency : currency
                  if (s) setCurrency(s.currency)
                  activeRef.current = { supplierId: v, currency: nextCurrency }
                  if (rows.length > 0) void fillLastPrices(v, rows.map((r) => r.variantId), nextCurrency)
                }}
                options={suppliers.filter((s) => s.is_active).map((s) => ({ value: s.id, label: s.name }))}
              />
              <Select
                label="Filial (qabul qiluvchi)"
                value={branchId}
                onChange={(v) => {
                  touch()
                  setBranchId(v)
                }}
                options={branches.map((b) => ({ value: b.id, label: b.name }))}
              />
              <Select label="Valyuta" value={currency} onChange={(v) => { touch(); setCurrency(v) }} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
              <DateField label="Buyurtma sanasi" value={orderDate} onChange={(v) => { touch(); setOrderDate(v) }} />
            </>
          )}
          {(po ? po.currency : currency) !== 'UZS' && (
            <AmountField
              label={`Kurs (1 ${po ? po.currency : currency} = ? so'm)`}
              hint={po ? `Hozirgi kurs: ${formatQty(po.rate)}. Bo'sh = o'zgarmaydi` : "Bo'sh = CBU kursi"}
              value={rate}
              onChange={(e) => { touch(); setRate(e.target.value) }}
              error={rateOk ? undefined : "Kurs musbat son bo'lsin"}
            />
          )}
          <DateField label="Kutilgan sana" value={expected} onChange={(v) => { touch(); setExpected(v) }} />
          <div className="sm:col-span-2 xl:col-span-3">
            <TextAreaField label="Izoh" value={note} onChange={(e) => { touch(); setNote(e.target.value) }} />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Qatorlar" icon={<IconReceipt size={16} />} />
        <div className="flex flex-col gap-3 p-4">
          <VariantBranchPicker branchId={po?.branch_id ?? branchId} onPick={addVariant} />
          {rows.length === 0 ? (
            <EmptyState icon={<IconReceipt size={22} />} title="Qator yo'q" hint="Mahsulotni nomi yoki shtrix-kodi bilan qo'shing. Xizmatlar xaridga qo'shilmaydi." />
          ) : (
            <ScrollArea className={WRAP}>
              <table className={TABLE}>
                <thead>
                  <tr>
                    <th className={TH}>Mahsulot</th>
                    <th className={`${TH} ${NUM}`}>Soni</th>
                    <th className={`${TH} ${NUM}`}>Narx ({po?.currency ?? currency})</th>
                    <th className={`${TH} ${NUM}`}>Summa</th>
                    <th className={TH}><span className="sr-only">O'chirish</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const lp = lastPrices.data?.get(r.variantId)
                    const otherCurrency = lp && lp.currency !== activeCurrency
                    return (
                    <tr key={r.key}>
                      <td className={`${TD} font-medium`}>{r.name}</td>
                      <td className={`${TD} ${NUM}`}>
                        <AmountInput aria-label={`${r.name}: soni`} className={`${CELL_INPUT} w-24`} value={r.qty} aria-invalid={!QTY.test(normalizeQty(r.qty)) || undefined} onChange={(e) => patch(r.key, { qty: e.target.value })} />
                      </td>
                      <td className={`${TD} ${NUM}`}>
                        <div className="flex flex-col items-end gap-1">
                          <AmountInput aria-label={`${r.name}: narxi`} className={`${CELL_INPUT} w-32`} value={r.price} aria-invalid={!isDecimal(normalizeAmount(r.price)) || undefined} onChange={(e) => patch(r.key, { price: e.target.value })} />
                          {lp && (
                            <span className={`text-xs whitespace-nowrap ${otherCurrency ? 'text-warn' : 'text-muted'}`}>
                              Oxirgi narx: {moneyIn(lp.unit_price, lp.currency)}, {formatDate(lp.order_date)} ({lp.po_number})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className={`${TD} ${NUM}`}>{moneyIn(fromTiyin(rowTotal(r)), activeCurrency)}</td>
                      <td className={`${TD} text-right`}>
                        <DeleteButton aria-label={`${r.name}ni olib tashlash`} onClick={() => remove(r)} />
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td className={`${TD} font-semibold`} colSpan={3}>Jami</td>
                    <td className={`${TD} ${NUM} font-semibold`}>{moneyIn(fromTiyin(total), po?.currency ?? currency)}</td>
                    <td className={TD} />
                  </tr>
                </tfoot>
              </table>
            </ScrollArea>
          )}
        </div>
      </Card>
      <ErrorAlert error={save.error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => void navigate(po ? `/purchase/${po.id}` : '/purchase')}>
          Bekor qilish
        </Button>
        <Button type="submit" loading={save.isPending} disabled={!valid}>
          {po ? 'Saqlash' : 'Qoralamani saqlash'}
        </Button>
      </div>
    </form>
  )
}

/** The variant search needs a branch (price list); until one is chosen the field is off. */
function VariantBranchPicker({ branchId, onPick }: { branchId: string; onPick: (v: Variant) => void }) {
  const first = useBranches().data?.[0]?.id ?? ''
  return <VariantPicker branchId={branchId || first} onPick={onPick} label="Mahsulot qo'shish: shtrix-kod (Enter) yoki nom" />
}

function PoReadOnly({ po }: { po: PurchaseOrder }) {
  const suppliers = useSupplierOptions().data ?? []
  const branchName = useBranchNames()
  const names = useVariantNames(po.lines.map((l) => l.variant_id)).data
  return (
    <>
      <Card>
        <CardHeader title="Buyurtma ma'lumotlari" />
        <div className="p-4">
          <DefinitionList
            items={[
              { label: 'Yetkazib beruvchi', value: suppliers.find((s) => s.id === po.supplier_id)?.name ?? '…' },
              { label: 'Filial', value: branchName(po.branch_id) },
              { label: 'Valyuta', value: po.currency === 'UZS' ? po.currency : `${po.currency} (kurs ${formatQty(po.rate)})` },
              { label: 'Sana', value: formatDate(po.order_date) },
              { label: 'Kutilgan sana', value: po.expected_date ? formatDate(po.expected_date) : '—' },
              { label: 'Izoh', value: po.note ?? '—' },
            ]}
          />
        </div>
      </Card>
      <Card>
        <CardHeader title="Qatorlar" icon={<IconReceipt size={16} />} />
        <div className="p-4">
          <ScrollArea className={WRAP}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Mahsulot</th>
                  <th className={`${TH} ${NUM}`}>Buyurtma</th>
                  <th className={`${TH} ${NUM}`}>Qabul qilindi</th>
                  <th className={`${TH} ${NUM}`}>Qaytarildi</th>
                  <th className={`${TH} ${NUM}`}>Narx</th>
                  <th className={`${TH} ${NUM}`}>Summa</th>
                </tr>
              </thead>
              <tbody>
                {po.lines.map((l) => (
                  <tr key={l.id}>
                    <td className={`${TD} font-medium`}>{names?.get(l.variant_id)?.name ?? '…'}</td>
                    <td className={`${TD} ${NUM}`}>{formatQty(l.qty)}</td>
                    <td className={`${TD} ${NUM}`}>{formatQty(l.qty_received)}</td>
                    <td className={`${TD} ${NUM}`}>{formatQty(l.qty_returned)}</td>
                    <td className={`${TD} ${NUM}`}>{moneyIn(l.unit_price, po.currency)}</td>
                    <td className={`${TD} ${NUM}`}>{moneyIn(fromTiyin(lineTotal(l.unit_price, l.qty, '0')), po.currency)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className={`${TD} font-semibold`} colSpan={5}>Jami</td>
                  <td className={`${TD} ${NUM} font-semibold`}>{moneyIn(po.amount_total, po.currency)}</td>
                </tr>
              </tfoot>
            </table>
          </ScrollArea>
        </div>
      </Card>
    </>
  )
}

function PoActions({ po }: { po: PurchaseOrder }) {
  const me = useMe().data
  const confirmPO = useConfirmPO()
  const cancelPO = useCancelPO()
  const [receiving, setReceiving] = useState(false)
  const [returning, setReturning] = useState(false)
  const status = po.status
  const canManage = hasPerm(me, 'purchase.manage')
  const canReceive = hasPerm(me, 'purchase.receive') && (status === 'confirmed' || status === 'partial')
  const canReturn = canManage && po.lines.some((l) => Number(l.qty_received) - Number(l.qty_returned) > 0)
  const busy = confirmPO.isPending || cancelPO.isPending

  const onConfirm = async () => {
    if (await confirmAction({ title: `${po.number} buyurtmasini tasdiqlash`, message: "Tasdiqlangan buyurtmani tahrirlab bo'lmaydi.", confirmLabel: 'Tasdiqlash' })) confirmPO.mutate(po.id)
  }
  const onCancel = async () => {
    if (await confirmAction({ title: `${po.number} buyurtmasini bekor qilish`, message: "Bekor qilingan buyurtmani qayta ochib bo'lmaydi.", confirmLabel: 'Bekor qilish', tone: 'danger' })) cancelPO.mutate(po.id)
  }

  return (
    <section aria-label="Amallar" className="flex flex-col gap-3">
      <ErrorAlert error={confirmPO.error ?? cancelPO.error} />
      <div className="flex flex-wrap items-center gap-2">
        {canManage && status === 'draft' && (
          <Button icon={<IconCheck size={16} />} loading={confirmPO.isPending} disabled={busy} onClick={() => void onConfirm()}>
            Tasdiqlash
          </Button>
        )}
        {canReceive && (
          <Button icon={<IconTruck size={16} />} onClick={() => setReceiving(true)}>
            Qabul qilish
          </Button>
        )}
        {canReturn && (
          <Button variant="secondary" onClick={() => setReturning(true)}>
            Yetkazib beruvchiga qaytarish
          </Button>
        )}
        {canManage && (status === 'draft' || status === 'confirmed') && (
          <Button variant="danger" loading={cancelPO.isPending} disabled={busy} onClick={() => void onCancel()}>
            Bekor qilish
          </Button>
        )}
        <span className="sm:ml-auto">
          <PrintLink href={apiUrl(`/purchase-orders/${po.id}/print`, {})} />
        </span>
      </div>
      {receiving && <ReceiveModal po={po} onClose={() => setReceiving(false)} />}
      {returning && <ReturnModal po={po} onClose={() => setReturning(false)} />}
    </section>
  )
}

const remaining = (l: POLine) => fromMilli(toMilli(l.qty) - toMilli(l.qty_received))
const returnable = (l: POLine) => fromMilli(toMilli(l.qty_received) - toMilli(l.qty_returned))

function ReceiveModal({ po, onClose }: { po: PurchaseOrder; onClose: () => void }) {
  const receive = useReceivePO(po.id)
  const names = useVariantNames(po.lines.map((l) => l.variant_id)).data
  const open = po.lines.filter((l) => toMilli(remaining(l)) > 0n)
  const [date, setDate] = useState(todayIso())
  const [rate, setRate] = useState('')
  const [note, setNote] = useState('')
  const [qty, setQty] = useState<Record<string, string>>(() => Object.fromEntries(open.map((l) => [l.id, remaining(l)])))
  const [lot, setLot] = useState<Record<string, { name: string; expiry: string }>>({})
  const q = (l: POLine) => normalizeQty(qty[l.id] ?? '0')
  const bad = (l: POLine) => !QTY.test(q(l)) || toMilli(q(l)) > toMilli(remaining(l))
  const chosen = open.filter((l) => !bad(l) && toMilli(q(l)) > 0n)
  const lotMissing = (l: POLine) => names?.get(l.variant_id)?.track_lot && !(lot[l.id]?.name ?? '').trim()
  const valid = chosen.length > 0 && open.every((l) => !bad(l)) && chosen.every((l) => !lotMissing(l)) && (rate === '' || isDecimal(normalizeAmount(rate))) && names !== undefined // lot tracking known

  const submit = async () => {
    if (!(await confirmAction({ title: `${po.number}: tovarni qabul qilish`, message: "Qabul qilingan tovar omborga kirim bo'ladi va provodka yoziladi.", confirmLabel: 'Qabul qilish' }))) return
    receive.mutate(
      {
        date,
        rate: rate === '' ? null : normalizeAmount(rate),
        note: note.trim() || null,
        lines: chosen.map((l) => ({
          po_line_id: l.id,
          qty: q(l),
          lot_name: names?.get(l.variant_id)?.track_lot ? lot[l.id]?.name.trim() : undefined,
          lot_expiry: names?.get(l.variant_id)?.track_lot ? lot[l.id]?.expiry || null : undefined,
        })),
      },
      { onSuccess: onClose },
    )
  }

  return (
    <Modal open onClose={onClose} size="xl" title={`Qabul qilish: ${po.number}`} footer={<FormFooter formId="receive-form" onCancel={onClose} loading={receive.isPending} disabled={!valid} label="Qabul qilish" />}>
      <form id="receive-form" className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (valid) void submit() }}>
        <div className="grid gap-3 sm:grid-cols-3">
          <DateField label="Qabul sanasi" value={date} onChange={setDate} />
          {po.currency !== 'UZS' && <AmountField label="Kurs" hint={`Bo'sh = buyurtma kursi (${formatQty(po.rate)})`} value={rate} onChange={(e) => setRate(e.target.value)} />}
          <TextField label="Izoh" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Mahsulot</th>
                <th className={`${TH} ${NUM}`}>Qoldi</th>
                <th className={`${TH} ${NUM}`}>Kelgan soni</th>
                <th className={TH}>Partiya</th>
                <th className={TH}>Yaroqlilik muddati</th>
              </tr>
            </thead>
            <tbody>
              {open.map((l) => {
                const v = names?.get(l.variant_id)
                return (
                  <tr key={l.id}>
                    <td className={`${TD} font-medium`}>{v?.name ?? '…'}</td>
                    <td className={`${TD} ${NUM}`}>{formatQty(remaining(l))}</td>
                    <td className={`${TD} ${NUM}`}>
                      <AmountInput aria-label={`${v?.name ?? 'Qator'}: kelgan soni`} className={`${CELL_INPUT} w-24`} value={qty[l.id] ?? ''} aria-invalid={bad(l) || undefined} onChange={(e) => setQty({ ...qty, [l.id]: e.target.value })} />
                    </td>
                    <td className={TD}>
                      {v?.track_lot ? (
                        <input aria-label={`${v.name}: partiya`} className={`${CELL_INPUT} w-36 text-left`} value={lot[l.id]?.name ?? ''} aria-invalid={Boolean(lotMissing(l)) || undefined} onChange={(e) => setLot({ ...lot, [l.id]: { name: e.target.value, expiry: lot[l.id]?.expiry ?? '' } })} />
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className={TD}>
                      {v?.track_lot ? (
                        <div className="w-44">
                          <DateField label={`${v.name}: muddati`} hideLabel value={lot[l.id]?.expiry ?? ''} onChange={(iso) => setLot({ ...lot, [l.id]: { name: lot[l.id]?.name ?? '', expiry: iso } })} />
                        </div>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </ScrollArea>
        <p className="text-xs text-muted">Buyurtmadagidan ko'p qabul qilib bo'lmaydi. Qisman qabulda qolgan qismi keyin qabul qilinadi.</p>
        <ErrorAlert error={receive.error} />
      </form>
    </Modal>
  )
}

function ReturnModal({ po, onClose }: { po: PurchaseOrder; onClose: () => void }) {
  const ret = useReturnPO(po.id)
  const names = useVariantNames(po.lines.map((l) => l.variant_id)).data
  const back = po.lines.filter((l) => toMilli(returnable(l)) > 0n)
  const [note, setNote] = useState('')
  const [qty, setQty] = useState<Record<string, string>>({})
  const q = (l: POLine) => normalizeQty(qty[l.id] ?? '')
  const bad = (l: POLine) => q(l) !== '' && (!QTY.test(q(l)) || toMilli(q(l)) > toMilli(returnable(l)))
  const chosen = back.filter((l) => q(l) !== '' && !bad(l) && toMilli(q(l)) > 0n)
  const valid = chosen.length > 0 && back.every((l) => !bad(l))
  const submit = async () => {
    if (!(await confirmAction({ title: `${po.number}: yetkazib beruvchiga qaytarish`, message: "Tovar ombordan chiqadi va provodka yoziladi. Buni qaytarib bo'lmaydi.", confirmLabel: 'Qaytarish', tone: 'danger' }))) return
    ret.mutate({ note: note.trim() || null, lines: chosen.map((l) => ({ po_line_id: l.id, qty: q(l) })) }, { onSuccess: onClose })
  }
  return (
    <Modal open onClose={onClose} size="lg" title={`Yetkazib beruvchiga qaytarish: ${po.number}`} footer={<FormFooter formId="return-form" onCancel={onClose} loading={ret.isPending} disabled={!valid} label="Qaytarish" />}>
      <form id="return-form" className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (valid) void submit() }}>
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Mahsulot</th>
                <th className={`${TH} ${NUM}`}>Qaytarish mumkin</th>
                <th className={`${TH} ${NUM}`}>Qaytariladi</th>
              </tr>
            </thead>
            <tbody>
              {back.map((l) => (
                <tr key={l.id}>
                  <td className={`${TD} font-medium`}>{names?.get(l.variant_id)?.name ?? '…'}</td>
                  <td className={`${TD} ${NUM}`}>{formatQty(returnable(l))}</td>
                  <td className={`${TD} ${NUM}`}>
                    <AmountInput aria-label={`${names?.get(l.variant_id)?.name ?? 'Qator'}: qaytariladigan soni`} className={`${CELL_INPUT} w-24`} value={qty[l.id] ?? ''} aria-invalid={bad(l) || undefined} onChange={(e) => setQty({ ...qty, [l.id]: e.target.value })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
        <TextField label="Izoh" value={note} onChange={(e) => setNote(e.target.value)} />
        <p className="text-xs text-muted">Qaytarish FIFO bo'yicha, eng eski partiyadan hisoblanadi.</p>
        <ErrorAlert error={ret.error} />
      </form>
    </Modal>
  )
}

function Receipts({ po }: { po: PurchaseOrder }) {
  const receipts = usePOReceipts(po.id)
  const hidden = useHiddenPage()
  const names = useVariantNames((receipts.data ?? []).flatMap((r) => r.lines.map((l) => l.variant_id))).data
  if (po.status === 'draft') return null
  return (
    <Card>
      <CardHeader title="Qabul va qaytarish hujjatlari" icon={<IconTruck size={16} />} />
      <div className="p-4">
        {receipts.isPending && <PageSpinner compact />}
        {receipts.isError && <ErrorState message={errorMessage(receipts.error)} onRetry={() => void receipts.refetch()} />}
        {receipts.data && receipts.data.length === 0 && (
          <EmptyState icon={<IconTruck size={22} />} title="Hujjat yo'q" hint="Qabul qilingan yoki qaytarilgan tovar shu yerda ko'rinadi." />
        )}
        {receipts.data && receipts.data.length > 0 && (
          <div className="flex flex-col gap-4">
            {receipts.data.map((r: Receipt) => (
              <div key={r.id}>
                <div className="mb-1.5 flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-semibold text-ink">{r.number}</span>
                  <Badge tone={r.is_return ? 'warn' : 'ok'}>{r.is_return ? 'Qaytarish' : 'Qabul'}</Badge>
                  <span className="text-muted">
                    {formatDate(r.date)} · kurs {formatQty(r.rate)} · qiymati {moneyIn(r.value_uzs, 'UZS')}
                  </span>
                  {r.note && <span className="text-muted">· {r.note}</span>}
                </div>
                <ScrollArea className={WRAP}>
                  <table className={TABLE}>
                    <thead>
                      <tr>
                        <th className={TH}>Mahsulot</th>
                        <th className={`${TH} ${NUM}`}>Soni</th>
                        <th className={`${TH} ${NUM}`}>Tannarx (so'm)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.lines.map((l) => (
                        <tr key={`${l.po_line_id}-${l.lot_id ?? ''}`}>
                          <td className={TD}>{names?.get(l.variant_id)?.name ?? '…'}</td>
                          <td className={`${TD} ${NUM}`}>{formatQty(l.qty)}</td>
                          <td className={`${TD} ${NUM}`}>{moneyIn(l.unit_cost_uzs, 'UZS')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollArea>
              </div>
            ))}
          </div>
        )}
        {!hidden('/purchase/customs') && (
          <p className="mt-3 text-xs text-muted">
            <Link className="text-coat hover:underline" to={`/purchase/customs?po=${po.id}`}>
              Shu buyurtmaning ГТД lari
            </Link>
          </p>
        )}
      </div>
    </Card>
  )
}
