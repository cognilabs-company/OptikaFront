import { useState } from 'react'

import { useBranches } from '@/api/branches'
import { usePay } from '@/api/commission'
import { useFinAccounts } from '@/api/treasury'
import { AmountField } from '@/components/AmountInput'
import { DateField } from '@/components/DateField'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { TextField } from '@/components/ui'
import { ErrorAlert, FormFooter } from '@/features/accounting/common'
import { usePartnerSearch } from '@/features/accounting/usePartnerSearch'
import { confirmAction } from '@/lib/confirm'
import { todayIso } from '@/lib/dates'
import { formatMoney } from '@/lib/format'
import { isDecimal, normalizeAmount, toTiyin } from '@/lib/money'

import { BENEFICIARY_LABEL } from './labels'

export interface PayPreset {
  type: string
  id: string
  name: string
  branchId: string
  /** owed to the person right now (a hint; the backend refuses more than the balance) */
  balance?: string
}

export function PayModal({ preset, onClose }: { preset?: PayPreset; onClose: () => void }) {
  const pay = usePay()
  const branches = useBranches().data ?? []
  // the cash / bank accounts need the treasury permission; without it the backend default (5010) is used
  const finAccounts = useFinAccounts()
  const [type, setType] = useState(preset?.type ?? 'doctor')
  const [id, setId] = useState(preset?.id ?? '')
  const [branchId, setBranchId] = useState(preset?.branchId ?? '')
  const [amount, setAmount] = useState('')
  const [finId, setFinId] = useState('')
  const [date, setDate] = useState(todayIso())
  const [note, setNote] = useState('')
  const { search, ...people } = usePartnerSearch(type, id, preset && { value: preset.id, label: preset.name })
  const valid = id !== '' && branchId !== '' && isDecimal(normalizeAmount(amount)) && toTiyin(normalizeAmount(amount)) > 0n

  const submit = async () => {
    const who = people.options.find((p) => p.value === id)?.label ?? ''
    const ok = await confirmAction({ title: "Komissiya to'lovi", message: `${who}ga ${formatMoney(normalizeAmount(amount))} to'lanadi. Pul kassadan/bankdan chiqadi.`, confirmLabel: "To'lash" })
    if (!ok) return
    pay.mutate(
      { beneficiary_type: type, beneficiary_id: id, branch_id: branchId, amount: normalizeAmount(amount), account: '5010', fin_account_id: finId || null, date, note: note.trim() || null },
      { onSuccess: onClose },
    )
  }

  return (
    <Modal open onClose={onClose} title="Komissiya to'lovi" description={preset?.balance ? `Qoldiq: ${formatMoney(preset.balance)}` : undefined} footer={<FormFooter formId="pay-form" onCancel={onClose} loading={pay.isPending} disabled={!valid} label="To'lash" />}>
      <form id="pay-form" className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) void submit() }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Kimga: turi" value={type} onChange={(v) => { setType(v); setId(''); people.reset() }} options={Object.entries(BENEFICIARY_LABEL).map(([value, label]) => ({ value, label }))} />
          {search && <TextField label={search.label} value={search.text} maxLength={64} onChange={(e) => search.setText(e.target.value)} placeholder={search.placeholder} />}
          <Select label="Kimga" value={id} onChange={(v) => { people.remember(v); setId(v) }} options={people.options} placeholder={people.isLoading ? 'Yuklanmoqda…' : 'Tanlang'} hint={people.isError ? "Ro'yxat yuklanmadi" : undefined} />
          <Select label="Filial" value={branchId} onChange={setBranchId} options={branches.map((b) => ({ value: b.id, label: b.name }))} />
          <AmountField label="Summa" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          {finAccounts.data && finAccounts.data.length > 0 && (
            <Select label="Kassa / bank hisobi" value={finId} onChange={setFinId} options={[{ value: '', label: 'Standart kassa (5010)' }, ...finAccounts.data.filter((a) => a.is_active && a.currency === 'UZS').map((a) => ({ value: a.id, label: a.name }))]} />
          )}
          <DateField label="Sana" value={date} onChange={setDate} />
        </div>
        <TextField label="Izoh" value={note} onChange={(e) => setNote(e.target.value)} />
        <ErrorAlert error={pay.error} />
      </form>
    </Modal>
  )
}
