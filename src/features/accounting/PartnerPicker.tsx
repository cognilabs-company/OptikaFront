import { PARTNER_TYPES } from '@/api/accounting'
import { Select } from '@/components/Select'
import { TextField } from '@/components/ui'

import { PARTNER_TYPE_LABEL } from './labels'
import { usePartnerSearch } from './usePartnerSearch'

/** Partner kind + the partner itself. Customers are looked up by at least 2 letters. */
export function PartnerPicker({
  type,
  id,
  onChange,
  types = PARTNER_TYPES,
  label = 'Hamkor',
  required = false,
}: {
  type: string
  id: string
  onChange: (type: string, id: string) => void
  types?: readonly string[]
  label?: string
  required?: boolean
}) {
  const { search, ...list } = usePartnerSearch(type, id)
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <div className="sm:w-52">
        <Select
          label={`${label}: turi`}
          value={type}
          onChange={(v) => {
            list.reset()
            onChange(v, '')
          }}
          options={[...(required ? [] : [{ value: '', label: "Yo'q" }]), ...types.map((t) => ({ value: t, label: PARTNER_TYPE_LABEL[t] ?? t }))]}
        />
      </div>
      {search && (
        <div className="sm:w-56">
          <TextField label={search.label} value={search.text} maxLength={64} onChange={(e) => search.setText(e.target.value)} placeholder={search.placeholder} />
        </div>
      )}
      {type !== '' && (
        <div className="min-w-0 sm:w-72">
          <Select
            label={label}
            value={id}
            onChange={(v) => {
              list.remember(v)
              onChange(type, v)
            }}
            placeholder={list.isLoading ? 'Yuklanmoqda…' : list.needsText ? 'Avval qidiring' : 'Tanlang'}
            options={list.options}
            hint={list.isError ? "Ro'yxat yuklanmadi" : undefined}
          />
        </div>
      )}
    </div>
  )
}
