import { useState } from 'react'

import { useAddRate, useRates } from '@/api/accounting'
import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { AmountField } from '@/components/AmountInput'
import { DateField } from '@/components/DateField'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { IconCoins, IconPlus } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { FilterCard } from '@/features/reports/Filters'
import { todayIso } from '@/lib/dates'
import { formatDate, formatQty } from '@/lib/format'
import { isDecimal, normalizeAmount } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'

import { ErrorAlert, FormFooter } from './common'
import { useUrlParam } from './helpers'
import { ScrollArea } from '@/components/ScrollArea'

const CURRENCIES = ['USD', 'EUR', 'CNY', 'RUB']
const SOURCE_LABEL: Record<string, string> = { cbu: 'CBU (avtomatik)', manual: "Qo'lda" }

export function RatesPage() {
  const me = useMe().data
  const [currency, setCurrency] = useUrlParam('currency')
  const rates = useRates(currency)
  const [adding, setAdding] = useState(false)
  const data = rates.data ?? []
  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <div className="w-full sm:w-48">
          <Select label="Valyuta" value={currency} onChange={setCurrency} options={[{ value: '', label: 'Hammasi' }, ...CURRENCIES.map((c) => ({ value: c, label: c }))]} />
        </div>
        {hasPerm(me, 'accounting.manage') && (
          <Button className="sm:ml-auto" icon={<IconPlus size={16} />} onClick={() => setAdding(true)}>
            Kurs qo'shish
          </Button>
        )}
      </FilterCard>
      {rates.isError && <ErrorState message={errorMessage(rates.error)} onRetry={() => void rates.refetch()} />}
      {rates.isPending && <SkeletonRows />}
      {rates.data && data.length === 0 && <EmptyState icon={<IconCoins size={22} />} title="Kurs yo'q" hint="Kurslar CBU'dan avtomatik olinadi; qo'lda ham kiritish mumkin." />}
      {data.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Sana</th>
                <th className={TH}>Valyuta</th>
                <th className={`${TH} ${NUM}`}>Kurs (so'm)</th>
                <th className={TH}>Manba</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={`${r.currency}-${r.date}`}>
                  <td className={`${TD} whitespace-nowrap`}>{formatDate(r.date)}</td>
                  <td className={`${TD} font-medium`}>{r.currency}</td>
                  <td className={`${TD} ${NUM}`}>{formatQty(r.rate)}</td>
                  <td className={TD}>
                    <Badge tone={r.source === 'manual' ? 'warn' : 'neutral'}>{SOURCE_LABEL[r.source] ?? r.source}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {adding && <RateModal onClose={() => setAdding(false)} />}
    </div>
  )
}

function RateModal({ onClose }: { onClose: () => void }) {
  const add = useAddRate()
  const [currency, setCurrency] = useState('USD')
  const [date, setDate] = useState(todayIso())
  const [rate, setRate] = useState('')
  const valid = isDecimal(normalizeAmount(rate)) && Number(normalizeAmount(rate)) > 0 && date !== ''
  return (
    <Modal open onClose={onClose} size="sm" title="Valyuta kursini kiritish" footer={<FormFooter formId="rate-form" onCancel={onClose} loading={add.isPending} disabled={!valid} />}>
      <form
        id="rate-form"
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) add.mutate({ currency, date, rate: normalizeAmount(rate) }, { onSuccess: onClose })
        }}
      >
        <Select label="Valyuta" value={currency} onChange={setCurrency} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
        <DateField label="Sana" value={date} onChange={setDate} />
        <AmountField label="Kurs (1 birlik = ? so'm)" value={rate} onChange={(e) => setRate(e.target.value)} required />
        <ErrorAlert error={add.error} />
      </form>
    </Modal>
  )
}
