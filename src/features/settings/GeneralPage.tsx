import { useState } from 'react'

import { errorMessage } from '@/api/errors'
import { toast } from '@/lib/toast'
import { type Setting, useSaveSetting, useSettingRows } from '@/api/settings'
import { AmountField } from '@/components/AmountInput'
import { DateField } from '@/components/DateField'
import { Select } from '@/components/Select'
import { Alert, Button, Card, Checkbox, ErrorState, SkeletonRows, TextField } from '@/components/ui'

import { SectionBar } from './form'

type Value = Setting['value']

interface Def {
  key: string
  title: string
  hint: string
  kind: 'bool' | 'base' | 'date' | 'int' | 'money' | 'text'
  /** what the backend uses while the key is not set */
  fallback: Value
}

/** The six global keys the backend reads (docs/FRONTEND_QOLGAN_EKRANLAR.md §10). */
const DEFS: Def[] = [
  { key: 'catalog.auto_barcode', title: 'Shtrix-kod avtomatik', hint: 'Yangi variantga shtrix-kod o‘zi berilsin.', kind: 'bool', fallback: true },
  { key: 'commission.seller_base', title: 'Sotuvchi komissiyasi bazasi', hint: 'Komissiya savdo summasidan yoki marjadan hisoblanadi.', kind: 'base', fallback: 'amount' },
  { key: 'commission.lock_date', title: 'Komissiya qulf sanasi', hint: 'Shu sanagacha komissiya qayta hisoblanmaydi. Bo‘sh = qulf yo‘q.', kind: 'date', fallback: null },
  { key: 'commission.auto_lock_months', title: 'Avtomatik qulf (oy)', hint: 'Necha oy ochiq qoladi. 0 = o‘chiq.', kind: 'int', fallback: 2 },
  { key: 'crm.lens_reminder_days', title: 'Linza eslatmasi (kun)', hint: 'Linza muddati tugashiga necha kun qolganda mijozga eslatiladi.', kind: 'int', fallback: 3 },
  { key: 'customer.default_credit_limit', title: 'Standart nasiya limiti', hint: 'Yangi mijozga avtomatik beriladigan nasiya limiti (so‘m).', kind: 'money', fallback: 0 },
  { key: 'report.daily_revenue_chat_id', title: 'Kunlik tushum chati', hint: 'Kunlik tushum hisoboti yuboriladigan Telegram chat ID. Bo‘sh = yuborilmaydi.', kind: 'text', fallback: null },
]

export function GeneralPage() {
  const q = useSettingRows()
  return (
    <div className="flex flex-col gap-4">
      <SectionBar title="Umumiy sozlamalar" hint="Har bir sozlama alohida saqlanadi. Qiymat berilmagan bo‘lsa, standart qiymat ishlaydi." />
      {q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : q.isPending ? (
        <SkeletonRows />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {DEFS.map((d) => (
            <SettingCard key={`${d.key}-${q.dataUpdatedAt}`} def={d} row={q.data.find((r) => r.key === d.key && r.branch_id == null)} />
          ))}
        </div>
      )}
    </div>
  )
}

const asText = (v: Value | undefined) =>
  v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)

function SettingCard({ def, row }: { def: Def; row: Setting | undefined }) {
  const save = useSaveSetting()
  const stored: Value = row ? row.value : def.fallback
  const [text, setText] = useState(asText(stored))
  const [flag, setFlag] = useState(stored === true || stored === 'true')
  const [saved, setSaved] = useState(false)
  const [err, setErr] = useState('')

  const dirty = def.kind === 'bool' ? flag !== (stored === true || stored === 'true') : text !== asText(stored)

  const submit = () => {
    setErr('')
    setSaved(false)
    let value: Value
    if (def.kind === 'bool') value = flag
    else if (def.kind === 'int') {
      if (!/^\d{1,3}$/.test(text.trim())) return setErr('0 dan katta yoki teng butun son kiriting')
      value = Number(text)
    } else if (def.kind === 'money') {
      const cleaned = text.replace(/\s/g, '').replace(',', '.')
      if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return setErr('0 yoki undan katta summa kiriting')
      value = Number(cleaned)
    } else value = text.trim() === '' ? null : text.trim()
    save.mutate({ key: def.key, branch_id: null, value }, {
      onSuccess: () => {
        setSaved(true)
        toast.success('Sozlama saqlandi')
      },
    })
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div>
        <h3 className="text-sm font-semibold text-ink">{def.title}</h3>
        <p className="text-xs text-muted">{def.hint}</p>
        <p className="mt-0.5 font-mono text-xs text-muted">{def.key}</p>
      </div>
      {def.kind === 'bool' && <Checkbox label="Yoqilgan" checked={flag} onChange={(e) => setFlag(e.target.checked)} />}
      {def.kind === 'base' && (
        <Select label="Baza" value={text} onChange={setText} options={[{ value: 'amount', label: 'Savdo summasi (amount)' }, { value: 'margin', label: 'Marja (margin)' }]} />
      )}
      {def.kind === 'date' && <DateField label="Sana" value={text} onChange={setText} />}
      {def.kind === 'int' && <TextField label="Qiymat" value={text} onChange={(e) => setText(e.target.value)} inputMode="numeric" error={err} />}
      {def.kind === 'money' && <AmountField label="Summa (so'm)" value={text} onChange={(e) => setText(e.target.value)} error={err} />}
      {def.kind === 'text' && <TextField label="Chat ID" value={text} onChange={(e) => setText(e.target.value)} inputMode="text" />}
      {err && def.kind !== 'int' && def.kind !== 'money' && <Alert>{err}</Alert>}
      {save.error && <Alert>{errorMessage(save.error)}</Alert>}
      {saved && !dirty && <Alert tone="ok">Saqlandi</Alert>}
      <div className="flex items-center gap-3">
        <Button loading={save.isPending} disabled={!dirty} onClick={submit}>
          Saqlash
        </Button>
        {!row && <span className="text-xs text-muted">Hozir standart qiymat ishlayapti</span>}
      </div>
    </Card>
  )
}
