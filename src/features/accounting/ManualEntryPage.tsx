import { useState } from 'react'

import { type EntryIn, useCreateEntry, useGlAccounts, useJournals } from '@/api/accounting'
import { useBranches } from '@/api/branches'
import { DateField } from '@/components/DateField'
import { Select } from '@/components/Select'
import { IconPlus, IconTrash } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Button, Card, CardHeader, TextField } from '@/components/ui'
import { CELL_INPUT } from '@/features/stock/styles'
import { confirmAction } from '@/lib/confirm'
import { todayIso } from '@/lib/dates'
import { formatMoney } from '@/lib/format'
import { fromTiyin, normalizeAmount, toTiyin } from '@/lib/money'
import { useUnsavedGuard } from '@/lib/unsaved'

import { ErrorAlert } from './common'
import { PartnerPicker } from './PartnerPicker'

interface Line {
  key: number
  account: string
  debit: string
  credit: string
  branchId: string
  partnerType: string
  partnerId: string
}
let seq = 0
const blank = (): Line => ({ key: ++seq, account: '', debit: '', credit: '', branchId: '', partnerType: '', partnerId: '' })

const MONEY2 = /^\d+(\.\d{1,2})?$/ // so'm with at most 2 decimals: the balance check is exact in tiyin
const amount = (s: string): bigint => (s.trim() !== '' && MONEY2.test(normalizeAmount(s)) ? toTiyin(normalizeAmount(s)) : 0n)
const badAmount = (s: string) => s.trim() !== '' && !MONEY2.test(normalizeAmount(s))

export function ManualEntryPage() {
  const accounts = useGlAccounts().data ?? []
  const journals = useJournals().data ?? []
  const branches = useBranches().data ?? []
  const create = useCreateEntry()
  const [journal, setJournal] = useState('')
  const [date, setDate] = useState(todayIso())
  const [branchId, setBranchId] = useState('')
  const [ref, setRef] = useState('')
  const [lines, setLines] = useState<Line[]>(() => [blank(), blank()])
  const [done, setDone] = useState<string | null>(null)
  const dirty = lines.some((l) => l.account || l.debit || l.credit) || ref !== ''
  useUnsavedGuard(dirty)

  const debit = lines.reduce((s, l) => s + amount(l.debit), 0n)
  const credit = lines.reduce((s, l) => s + amount(l.credit), 0n)
  const diff = debit - credit
  const balanced = debit === credit && debit > 0n
  const filled = lines.filter((l) => l.account)
  const lineOk = (l: Line) => l.account !== '' && !badAmount(l.debit) && !badAmount(l.credit) && amount(l.debit) + amount(l.credit) > 0n && !(amount(l.debit) > 0n && amount(l.credit) > 0n) && (l.partnerType === '' || l.partnerId !== '')
  const valid = balanced && filled.length >= 2 && filled.every(lineOk) && lines.every((l) => l.account || (!l.debit && !l.credit))
  const journalCode = journal || (journals.find((j) => j.code === 'MISC') ?? journals.find((j) => j.type === 'general'))?.code || 'MISC'

  const patch = (key: number, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)))

  const save = async (post: boolean) => {
    if (post && !(await confirmAction({ title: "Provodkani o'tkazish", message: `Debet va kredit: ${formatMoney(debit)}. O'tkazilgach tahrirlab bo'lmaydi, faqat storno qilinadi.`, confirmLabel: "O'tkazish" }))) return
    const body: EntryIn = {
      journal: journalCode,
      date,
      branch_id: branchId || null,
      ref: ref.trim() || null,
      post,
      lines: filled.map((l) => ({
        account: l.account,
        debit: normalizeAmount(l.debit) || '0',
        credit: normalizeAmount(l.credit) || '0',
        branch_id: l.branchId || null,
        partner_type: l.partnerType || null,
        partner_id: l.partnerId || null,
      })),
    }
    create.mutate(body, {
      onSuccess: (e) => {
        setDone(`${e.number} ${post ? "o'tkazildi" : 'qoralama sifatida saqlandi'}`)
        setLines([blank(), blank()])
        setRef('')
      },
    })
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
      }}
    >
      {done && <Alert tone="ok">{done}</Alert>}
      <Card>
        <CardHeader title="Provodka" />
        <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
          <Select label="Jurnal" value={journal || journalCode} onChange={setJournal} options={journals.map((j) => ({ value: j.code, label: j.name, hint: j.code }))} />
          <DateField label="Sana" value={date} onChange={setDate} />
          <Select label="Filial" value={branchId} onChange={setBranchId} options={[{ value: '', label: 'Belgilanmagan' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]} />
          <TextField label="Izoh" value={ref} onChange={(e) => setRef(e.target.value)} />
        </div>
      </Card>
      <Card>
        <CardHeader title="Qatorlar" />
        <div className="flex flex-col gap-3 p-4">
          <div className={WRAP}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Hisob</th>
                  <th className={`${TH} ${NUM}`}>Debet</th>
                  <th className={`${TH} ${NUM}`}>Kredit</th>
                  <th className={TH}>Filial</th>
                  <th className={TH}>Hamkor</th>
                  <th className={TH}><span className="sr-only">O'chirish</span></th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={l.key}>
                    <td className={`${TD} min-w-64`}>
                      <Select label={`${i + 1}-qator: hisob`} hideLabel value={l.account} onChange={(v) => patch(l.key, { account: v })} options={accounts.filter((a) => a.is_active).map((a) => ({ value: a.code, label: `${a.code} ${a.name}` }))} />
                    </td>
                    <td className={`${TD} ${NUM}`}>
                      <input aria-label={`${i + 1}-qator: debet`} inputMode="decimal" className={`${CELL_INPUT} w-36`} value={l.debit} aria-invalid={badAmount(l.debit) || undefined} onChange={(e) => patch(l.key, { debit: e.target.value })} />
                    </td>
                    <td className={`${TD} ${NUM}`}>
                      <input aria-label={`${i + 1}-qator: kredit`} inputMode="decimal" className={`${CELL_INPUT} w-36`} value={l.credit} aria-invalid={badAmount(l.credit) || undefined} onChange={(e) => patch(l.key, { credit: e.target.value })} />
                    </td>
                    <td className={`${TD} min-w-44`}>
                      <Select label={`${i + 1}-qator: filial`} hideLabel value={l.branchId} onChange={(v) => patch(l.key, { branchId: v })} options={[{ value: '', label: '—' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]} />
                    </td>
                    <td className={`${TD} min-w-80`}>
                      <PartnerPicker type={l.partnerType} id={l.partnerId} label={`${i + 1}-qator hamkori`} onChange={(t, id) => patch(l.key, { partnerType: t, partnerId: id })} />
                    </td>
                    <td className={`${TD} text-right`}>
                      <button type="button" aria-label={`${i + 1}-qatorni olib tashlash`} disabled={lines.length <= 2} className="rounded-md p-2 text-muted hover:bg-danger-soft hover:text-danger disabled:opacity-40" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                        <IconTrash size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className={`${TD} font-semibold`}>Jami</td>
                  <td className={`${TD} ${NUM} font-semibold`}>{formatMoney(debit)}</td>
                  <td className={`${TD} ${NUM} font-semibold`}>{formatMoney(credit)}</td>
                  <td className={TD} colSpan={3} />
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" icon={<IconPlus size={16} />} onClick={() => setLines((ls) => [...ls, blank()])}>
              Qator qo'shish
            </Button>
            <p role="status" className={`text-sm font-medium ${diff === 0n && debit > 0n ? 'text-ok' : 'text-danger'}`}>
              {debit === 0n && credit === 0n
                ? 'Summalarni kiriting'
                : diff === 0n
                  ? 'Debet = kredit: muvozanatda'
                  : `Muvozanat buzilgan: ${diff > 0n ? 'debet' : 'kredit'} ${formatMoney(fromTiyin(diff > 0n ? diff : -diff))} ko'p`}
            </p>
          </div>
        </div>
      </Card>
      <ErrorAlert error={create.error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" loading={create.isPending} disabled={!valid} onClick={() => void save(false)}>
          Qoralama sifatida saqlash
        </Button>
        <Button loading={create.isPending} disabled={!valid} onClick={() => void save(true)}>
          O'tkazish
        </Button>
      </div>
    </form>
  )
}
