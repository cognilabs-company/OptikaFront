import { Fragment, useState } from 'react'

import { useMe } from '@/api/auth'
import { useBranches } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import { type FlowType, type Tx, useCreateTx, useFinAccounts, useTransactions, useTxAction, useTxCategories } from '@/api/treasury'
import { DateField } from '@/components/DateField'
import { Modal } from '@/components/Modal'
import { Pager } from '@/components/Pager'
import { Select } from '@/components/Select'
import { IconCheck, IconChevronDown, IconChevronRight, IconCoins, IconPlus, IconTrash } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Badge, Button, Checkbox, EmptyState, ErrorState, SkeletonRows, TextField } from '@/components/ui'
import { PartnerPicker } from '@/features/accounting/PartnerPicker'
import { ErrorAlert, FormFooter } from '@/features/accounting/common'
import { moneyIn, useBranchNames, useUrlParam } from '@/features/accounting/helpers'
import { FilterCard } from '@/features/reports/Filters'
import { CELL_INPUT } from '@/features/stock/styles'
import { confirmAction } from '@/lib/confirm'
import { todayIso } from '@/lib/dates'
import { formatDate } from '@/lib/format'
import { fromTiyin, isDecimal, normalizeAmount, toTiyin } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'
import { usePaging } from '@/lib/urlParams'

import { DOC_STATUS_LABEL, DOC_STATUS_TONE, FLOW_LABEL, FLOW_TONE } from './labels'

export function TransactionsPage() {
  const me = useMe().data
  const canCreate = hasPerm(me, 'treasury.transaction') || hasPerm(me, 'treasury.cashier')
  const canConfirm = hasPerm(me, 'treasury.confirm')
  const [type, setType] = useUrlParam('type')
  const [status, setStatus] = useUrlParam('status')
  const [accountId, setAccount] = useUrlParam('account')
  const [categoryId, setCategory] = useUrlParam('category')
  const [dateFrom, setFrom] = useUrlParam('from')
  const [dateTo, setTo] = useUrlParam('to')
  const [offset, setOffset] = usePaging()
  const accounts = useFinAccounts().data ?? []
  const categories = useTxCategories().data ?? []
  const branchName = useBranchNames()
  const list = useTransactions({ type, status, accountId, categoryId, dateFrom, dateTo, offset })
  const confirmTx = useTxAction('confirm')
  const cancelTx = useTxAction('cancel')
  const [creating, setCreating] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const page = list.data
  const account = (id: string) => accounts.find((a) => a.id === id)
  const category = (id: string) => categories.find((c) => c.id === id)?.name ?? '—'

  const onConfirm = async (t: Tx) => {
    if (await confirmAction({ title: `${t.number} ni tasdiqlash`, message: `${FLOW_LABEL[t.type]}: ${moneyIn(t.amount_total, t.currency)}. Hisobdan pul harakati yoziladi.`, confirmLabel: 'Tasdiqlash' })) confirmTx.mutate(t.id)
  }
  const onCancel = async (t: Tx) => {
    const confirmed = t.status === 'confirmed'
    if (await confirmAction({ title: `${t.number} ni bekor qilish`, message: confirmed ? 'Tasdiqlangan hujjat storno qilinadi: teskari provodka yoziladi.' : "Qoralama bekor qilinadi.", confirmLabel: 'Bekor qilish', tone: 'danger' })) cancelTx.mutate(t.id)
  }

  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <div className="w-full sm:w-40">
          <Select label="Turi" value={type} onChange={setType} options={[{ value: '', label: 'Hammasi' }, ...Object.entries(FLOW_LABEL).map(([value, label]) => ({ value, label }))]} />
        </div>
        <div className="w-full sm:w-44">
          <Select label="Holat" value={status} onChange={setStatus} options={[{ value: '', label: 'Hammasi' }, ...Object.entries(DOC_STATUS_LABEL).map(([value, label]) => ({ value, label }))]} />
        </div>
        <div className="w-full sm:w-52">
          <Select label="Hisob" value={accountId} onChange={setAccount} options={[{ value: '', label: 'Hammasi' }, ...accounts.map((a) => ({ value: a.id, label: a.name }))]} />
        </div>
        <div className="w-full sm:w-52">
          <Select label="Toifa" value={categoryId} onChange={setCategory} options={[{ value: '', label: 'Hammasi' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]} />
        </div>
        <div className="w-full sm:w-44">
          <DateField label="Sanadan" value={dateFrom} max={dateTo || undefined} onChange={setFrom} />
        </div>
        <div className="w-full sm:w-44">
          <DateField label="Sanagacha" value={dateTo} min={dateFrom || undefined} onChange={setTo} />
        </div>
        {canCreate && (
          <Button className="sm:ml-auto" icon={<IconPlus size={16} />} onClick={() => setCreating(true)}>
            Yangi hujjat
          </Button>
        )}
      </FilterCard>
      {!canConfirm && canCreate && <Alert tone="info">Siz faqat qoralama yarata olasiz; tasdiqlashni g'aznachi bajaradi.</Alert>}
      {(confirmTx.error || cancelTx.error) && <Alert>{errorMessage(confirmTx.error ?? cancelTx.error)}</Alert>}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && <EmptyState icon={<IconCoins size={22} />} title="Hujjat topilmadi" hint="Daromad va xarajat hujjatlari shu yerda ko'rinadi." />}
      {page && page.items.length > 0 && (
        <div className={`${WRAP} ${list.isPlaceholderData ? 'opacity-60' : ''}`}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}><span className="sr-only">Qatorlar</span></th>
                <th className={TH}>Raqam</th>
                <th className={TH}>Sana</th>
                <th className={TH}>Turi</th>
                <th className={TH}>Hisob</th>
                <th className={TH}>Izoh</th>
                <th className={TH}>Holat</th>
                <th className={`${TH} ${NUM}`}>Summa</th>
                <th className={TH}><span className="sr-only">Amallar</span></th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((t) => (
                <Fragment key={t.id}>
                  <tr>
                    <td className={TD}>
                      <button type="button" aria-expanded={open === t.id} aria-label={`${t.number} qatorlari`} className="rounded-md p-1 text-muted hover:bg-line-soft hover:text-ink" onClick={() => setOpen(open === t.id ? null : t.id)}>
                        {open === t.id ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
                      </button>
                    </td>
                    <td className={`${TD} font-medium whitespace-nowrap`}>{t.number}</td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDate(t.date)}</td>
                    <td className={TD}><Badge tone={FLOW_TONE[t.type]}>{FLOW_LABEL[t.type]}</Badge></td>
                    <td className={TD}>{account(t.fin_account_id)?.name ?? '…'}</td>
                    <td className={TD}>{t.note ?? '—'}</td>
                    <td className={TD}><Badge tone={DOC_STATUS_TONE[t.status]}>{DOC_STATUS_LABEL[t.status]}</Badge></td>
                    <td className={`${TD} ${NUM}`}>{moneyIn(t.amount_total, t.currency)}</td>
                    <td className={`${TD} text-right whitespace-nowrap`}>
                      <span className="inline-flex gap-2">
                        {t.status === 'draft' && canConfirm && (
                          <Button size="sm" icon={<IconCheck size={14} />} loading={confirmTx.isPending && confirmTx.variables === t.id} onClick={() => void onConfirm(t)}>
                            Tasdiqlash
                          </Button>
                        )}
                        {t.status !== 'cancelled' && (t.status === 'draft' || canConfirm) && (
                          <Button size="sm" variant="danger" loading={cancelTx.isPending && cancelTx.variables === t.id} onClick={() => void onCancel(t)}>
                            Bekor qilish
                          </Button>
                        )}
                      </span>
                    </td>
                  </tr>
                  {open === t.id && (
                    <tr>
                      <td colSpan={9} className="border-b border-line-soft bg-paper px-3 py-3">
                        <div className={WRAP}>
                          <table className={TABLE}>
                            <thead>
                              <tr>
                                <th className={TH}>Toifa</th>
                                <th className={TH}>Filial</th>
                                <th className={TH}>Izoh</th>
                                <th className={`${TH} ${NUM}`}>Summa</th>
                              </tr>
                            </thead>
                            <tbody>
                              {t.lines.map((l) => (
                                <tr key={l.id}>
                                  <td className={TD}>{category(l.category_id)}</td>
                                  <td className={TD}>{branchName(l.branch_id)}</td>
                                  <td className={TD}>{l.note ?? '—'}</td>
                                  <td className={`${TD} ${NUM}`}>{moneyIn(l.amount, t.currency)}</td>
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
        </div>
      )}
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
      {creating && <TxModal canConfirm={canConfirm} onClose={() => setCreating(false)} />}
    </div>
  )
}

interface Line {
  key: number
  categoryId: string
  branchId: string
  amount: string
}
let seq = 0
const blank = (branchId: string): Line => ({ key: ++seq, categoryId: '', branchId, amount: '' })

function TxModal({ canConfirm, onClose }: { canConfirm: boolean; onClose: () => void }) {
  const create = useCreateTx()
  const accounts = (useFinAccounts().data ?? []).filter((a) => a.is_active)
  const categories = (useTxCategories().data ?? []).filter((c) => c.is_active)
  const branches = useBranches().data ?? []
  const [type, setType] = useState<FlowType>('expense')
  const [accountId, setAccountId] = useState('')
  const [date, setDate] = useState(todayIso())
  const [partnerType, setPartnerType] = useState('')
  const [partnerId, setPartnerId] = useState('')
  const [rate, setRate] = useState('')
  const [note, setNote] = useState('')
  const [now, setNow] = useState(false)
  const account = accounts.find((a) => a.id === accountId)
  const [lines, setLines] = useState<Line[]>(() => [blank('')])
  const typed = categories.filter((c) => c.type === type)
  const cat = (id: string) => categories.find((c) => c.id === id)
  const needPartner = lines.map((l) => cat(l.categoryId)?.partner_type).find((p) => p)
  // a partner chosen for another category's partner type no longer counts
  const ptype = needPartner ? (partnerType === needPartner ? partnerType : needPartner) : ''
  const partnerOk = partnerId !== '' && partnerType === needPartner
  const amountOk = (s: string) => isDecimal(normalizeAmount(s)) && toTiyin(normalizeAmount(s)) > 0n
  const total = lines.reduce((s, l) => s + (amountOk(l.amount) ? toTiyin(normalizeAmount(l.amount)) : 0n), 0n)
  const valid =
    accountId !== '' &&
    lines.length > 0 &&
    lines.every((l) => l.categoryId !== '' && amountOk(l.amount)) &&
    (!needPartner || partnerOk) &&
    (!account || account.currency === 'UZS' || rate === '' || (isDecimal(normalizeAmount(rate)) && toTiyin(normalizeAmount(rate)) > 0n))
  const patch = (key: number, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)))

  const submit = () =>
    create.mutate(
      {
        type,
        fin_account_id: accountId,
        date,
        partner_type: ptype || null,
        partner_id: ptype ? partnerId || null : null,
        rate: account && account.currency !== 'UZS' && rate !== '' ? normalizeAmount(rate) : null,
        note: note.trim() || null,
        confirm: canConfirm && now,
        lines: lines.map((l) => ({ category_id: l.categoryId, branch_id: l.branchId || null, amount: normalizeAmount(l.amount) })),
      },
      { onSuccess: onClose },
    )

  return (
    <Modal open onClose={onClose} size="xl" title="Yangi daromad / xarajat" footer={<FormFooter formId="tx-form" onCancel={onClose} loading={create.isPending} disabled={!valid} label={canConfirm && now ? 'Saqlash va tasdiqlash' : 'Qoralama saqlash'} />}>
      <form id="tx-form" className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (valid) submit() }}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Select label="Turi" value={type} onChange={(v) => { setType(v as FlowType); setLines([blank('')]) }} options={Object.entries(FLOW_LABEL).map(([value, label]) => ({ value, label }))} />
          <Select label={type === 'income' ? 'Qaysi hisobga' : 'Qaysi hisobdan'} value={accountId} onChange={setAccountId} options={accounts.map((a) => ({ value: a.id, label: a.name, hint: a.currency }))} />
          <DateField label="Sana" value={date} onChange={setDate} />
          {account && account.currency !== 'UZS' && <TextField label={`Kurs (1 ${account.currency} = ? so'm)`} hint="Bo'sh = CBU kursi" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />}
        </div>
        <div className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Toifa</th>
                <th className={TH}>Filial</th>
                <th className={`${TH} ${NUM}`}>Summa{account ? ` (${account.currency})` : ''}</th>
                <th className={TH}><span className="sr-only">O'chirish</span></th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={l.key}>
                  <td className={`${TD} min-w-56`}>
                    <Select label={`${i + 1}-qator: toifa`} hideLabel value={l.categoryId} onChange={(v) => patch(l.key, { categoryId: v })} options={typed.map((c) => ({ value: c.id, label: c.name }))} />
                  </td>
                  <td className={`${TD} min-w-44`}>
                    <Select label={`${i + 1}-qator: filial`} hideLabel value={l.branchId} onChange={(v) => patch(l.key, { branchId: v })} options={[{ value: '', label: 'Hisob filiali' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]} />
                  </td>
                  <td className={`${TD} ${NUM}`}>
                    <input aria-label={`${i + 1}-qator: summa`} inputMode="decimal" className={`${CELL_INPUT} w-36`} value={l.amount} aria-invalid={(l.amount !== '' && !amountOk(l.amount)) || undefined} onChange={(e) => patch(l.key, { amount: e.target.value })} />
                  </td>
                  <td className={`${TD} text-right`}>
                    <button type="button" aria-label={`${i + 1}-qatorni olib tashlash`} disabled={lines.length <= 1} className="rounded-md p-2 text-muted hover:bg-danger-soft hover:text-danger disabled:opacity-40" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                      <IconTrash size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className={`${TD} font-semibold`} colSpan={2}>Jami</td>
                <td className={`${TD} ${NUM} font-semibold`}>{moneyIn(fromTiyin(total), account?.currency)}</td>
                <td className={TD} />
              </tr>
            </tfoot>
          </table>
        </div>
        <div>
          <Button variant="secondary" size="sm" icon={<IconPlus size={14} />} onClick={() => setLines((ls) => [...ls, blank('')])}>
            Qator qo'shish
          </Button>
        </div>
        {needPartner && (
          <div>
            <p className="mb-2 text-sm text-muted">Bu toifada hamkor majburiy.</p>
            <PartnerPicker type={ptype} id={partnerId} required types={[needPartner]} onChange={(t, id) => { setPartnerType(t); setPartnerId(id) }} />
          </div>
        )}
        <TextField label="Izoh" value={note} onChange={(e) => setNote(e.target.value)} />
        {canConfirm ? (
          <Checkbox label="Darhol tasdiqlash" hint="O'chiq bo'lsa qoralama saqlanadi, keyin ro'yxatdan tasdiqlanadi" checked={now} onChange={(e) => setNow(e.target.checked)} />
        ) : (
          <p className="text-sm text-muted">Hujjat qoralama sifatida saqlanadi; g'aznachi tasdiqlaydi.</p>
        )}
        <ErrorAlert error={create.error} />
      </form>
    </Modal>
  )
}
