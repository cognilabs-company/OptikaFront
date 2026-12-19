import { useState } from 'react'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { type FinTransfer, useCreateFinTransfer, useFinAccounts, useFinTransferAction, useFinTransfers } from '@/api/treasury'
import { AmountField } from '@/components/AmountInput'
import { DateField } from '@/components/DateField'
import { Modal } from '@/components/Modal'
import { Pager } from '@/components/Pager'
import { Select } from '@/components/Select'
import { IconCheck, IconPlus, IconTruck } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Badge, Button, Checkbox, EmptyState, ErrorState, SkeletonRows, TextField } from '@/components/ui'
import { ErrorAlert, FormFooter } from '@/features/accounting/common'
import { moneyIn, useUrlParam } from '@/features/accounting/helpers'
import { FilterCard } from '@/features/reports/Filters'
import { confirmAction } from '@/lib/confirm'
import { todayIso } from '@/lib/dates'
import { formatDate } from '@/lib/format'
import { isDecimal, normalizeAmount, toTiyin } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'
import { usePaging } from '@/lib/urlParams'

import { DOC_STATUS_LABEL, DOC_STATUS_TONE } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

export function TransfersPage() {
  const me = useMe().data
  const canCreate = hasPerm(me, 'treasury.transaction') || hasPerm(me, 'treasury.cashier')
  const canConfirm = hasPerm(me, 'treasury.confirm')
  const [status, setStatus] = useUrlParam('status')
  const [accountId, setAccount] = useUrlParam('account')
  const [offset, setOffset] = usePaging()
  const accounts = useFinAccounts().data ?? []
  const list = useFinTransfers({ status, accountId, offset })
  const confirmT = useFinTransferAction('confirm')
  const cancelT = useFinTransferAction('cancel')
  const [creating, setCreating] = useState(false)
  const page = list.data
  const acc = (id: string) => accounts.find((a) => a.id === id)

  const onConfirm = async (t: FinTransfer) => {
    if (await confirmAction({ title: `${t.number} o'tkazmasini tasdiqlash`, message: "Pul harakati yoziladi.", confirmLabel: 'Tasdiqlash' })) confirmT.mutate(t.id)
  }
  const onCancel = async (t: FinTransfer) => {
    if (await confirmAction({ title: `${t.number} o'tkazmasini bekor qilish`, message: t.status === 'confirmed' ? 'Tasdiqlangan o‘tkazma storno qilinadi.' : "Qoralama bekor qilinadi.", confirmLabel: 'Bekor qilish', tone: 'danger' })) cancelT.mutate(t.id)
  }

  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <div className="w-full sm:w-44">
          <Select label="Holat" value={status} onChange={setStatus} options={[{ value: '', label: 'Hammasi' }, ...Object.entries(DOC_STATUS_LABEL).map(([value, label]) => ({ value, label }))]} />
        </div>
        <div className="w-full sm:w-56">
          <Select label="Hisob" value={accountId} onChange={setAccount} options={[{ value: '', label: 'Hammasi' }, ...accounts.map((a) => ({ value: a.id, label: a.name }))]} />
        </div>
        {canCreate && (
          <Button className="sm:ml-auto" icon={<IconPlus size={16} />} onClick={() => setCreating(true)}>
            Yangi o'tkazma
          </Button>
        )}
      </FilterCard>
      {(confirmT.error || cancelT.error) && <Alert>{errorMessage(confirmT.error ?? cancelT.error)}</Alert>}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && <EmptyState icon={<IconTruck size={22} />} title="O'tkazma yo'q" hint="Hisoblar orasidagi o'tkazma, ayirboshlash va filiallararo qarzni yopish shu yerda." />}
      {page && page.items.length > 0 && (
        <ScrollArea className={`${WRAP} ${list.isPlaceholderData ? 'opacity-60' : ''}`}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Raqam</th>
                <th className={TH}>Sana</th>
                <th className={TH}>Qayerdan → qayerga</th>
                <th className={`${TH} ${NUM}`}>Beriladi</th>
                <th className={`${TH} ${NUM}`}>Olinadi</th>
                <th className={`${TH} ${NUM}`}>Komissiya</th>
                <th className={TH}>Holat</th>
                {(canConfirm) && <th className={TH}><span className="sr-only">Amallar</span></th>}
              </tr>
            </thead>
            <tbody>
              {page.items.map((t) => {
                const from = acc(t.from_account_id)
                const to = acc(t.to_account_id)
                return (
                  <tr key={t.id}>
                    <td className={`${TD} font-medium whitespace-nowrap`}>{t.number}</td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDate(t.date)}</td>
                    <td className={TD}>
                      {from?.name ?? '…'} → {to?.name ?? '…'}
                      {t.settle && <span className="ml-2"><Badge tone="coat">Qarzni yopish</Badge></span>}
                    </td>
                    <td className={`${TD} ${NUM}`}>{moneyIn(t.amount, from?.currency)}</td>
                    <td className={`${TD} ${NUM}`}>{moneyIn(t.amount_to, to?.currency)}</td>
                    <td className={`${TD} ${NUM}`}>{toTiyin(t.fee) > 0n ? moneyIn(t.fee, from?.currency) : '—'}</td>
                    <td className={TD}><Badge tone={DOC_STATUS_TONE[t.status]}>{DOC_STATUS_LABEL[t.status]}</Badge></td>
                    {canConfirm && (
                      <td className={`${TD} text-right whitespace-nowrap`}>
                        <span className="inline-flex gap-2">
                          {t.status === 'draft' && (
                            <Button size="sm" icon={<IconCheck size={14} />} loading={confirmT.isPending && confirmT.variables === t.id} onClick={() => void onConfirm(t)}>
                              Tasdiqlash
                            </Button>
                          )}
                          {t.status !== 'cancelled' && (
                            <Button size="sm" variant="danger" loading={cancelT.isPending && cancelT.variables === t.id} onClick={() => void onCancel(t)}>
                              Bekor qilish
                            </Button>
                          )}
                        </span>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
      {creating && <TransferModal canConfirm={canConfirm} onClose={() => setCreating(false)} />}
    </div>
  )
}

function TransferModal({ canConfirm, onClose }: { canConfirm: boolean; onClose: () => void }) {
  const create = useCreateFinTransfer()
  const accounts = (useFinAccounts().data ?? []).filter((a) => a.is_active)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [amountTo, setAmountTo] = useState('')
  const [fee, setFee] = useState('')
  const [date, setDate] = useState(todayIso())
  const [settle, setSettle] = useState(false)
  const [note, setNote] = useState('')
  const [now, setNow] = useState(canConfirm) // backend default for transfers: confirm=true (when allowed)
  const a = accounts.find((x) => x.id === from)
  const b = accounts.find((x) => x.id === to)
  const exchange = Boolean(a && b && a.currency !== b.currency)
  const pos = (s: string) => isDecimal(normalizeAmount(s)) && toTiyin(normalizeAmount(s)) > 0n
  const valid = from !== '' && to !== '' && from !== to && pos(amount) && (!exchange || pos(amountTo)) && (fee === '' || isDecimal(normalizeAmount(fee)))
  const submit = () =>
    create.mutate(
      {
        from_account_id: from,
        to_account_id: to,
        amount: normalizeAmount(amount),
        amount_to: exchange ? normalizeAmount(amountTo) : null,
        fee: fee === '' ? '0' : normalizeAmount(fee),
        date,
        settle,
        note: note.trim() || null,
        // without treasury.confirm the backend only accepts a draft
        confirm: canConfirm && now,
      },
      { onSuccess: onClose },
    )
  const opts = accounts.map((x) => ({ value: x.id, label: x.name, hint: x.currency }))
  return (
    <Modal open onClose={onClose} size="md" title="Yangi o'tkazma" footer={<FormFooter formId="ft-form" onCancel={onClose} loading={create.isPending} disabled={!valid} label={canConfirm && now ? 'Saqlash va tasdiqlash' : 'Qoralama saqlash'} />}>
      <form id="ft-form" className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) submit() }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Qaysi hisobdan" value={from} onChange={setFrom} options={opts} />
          <Select label="Qaysi hisobga" value={to} onChange={setTo} options={opts.filter((o) => o.value !== from)} />
          <AmountField label={`Beriladigan summa${a ? ` (${a.currency})` : ''}`} value={amount} onChange={(e) => setAmount(e.target.value)} required />
          {exchange && b && <AmountField label={`Olinadigan summa (${b.currency})`} hint="Valyuta ayirboshlash: kurs farqi avtomatik hisoblanadi" value={amountTo} onChange={(e) => setAmountTo(e.target.value)} required />}
          <AmountField label="Komissiya" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="0" />
          <DateField label="Sana" value={date} onChange={setDate} />
        </div>
        <Checkbox label="Filiallararo qarzni yopish" hint="Eng eski qarzdan boshlab yopiladi" checked={settle} onChange={(e) => setSettle(e.target.checked)} />
        <TextField label="Izoh" value={note} onChange={(e) => setNote(e.target.value)} />
        {canConfirm ? (
          <Checkbox label="Darhol tasdiqlash" hint="O'chiq bo'lsa qoralama saqlanadi" checked={now} onChange={(e) => setNow(e.target.checked)} />
        ) : (
          <p className="text-sm text-muted">Tasdiqlash ruxsatingiz yo'q: o'tkazma qoralama sifatida saqlanadi.</p>
        )}
        <ErrorAlert error={create.error} />
      </form>
    </Modal>
  )
}
