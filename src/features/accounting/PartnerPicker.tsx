import { useState } from 'react'

import { PARTNER_TYPES, usePartnerOptions } from '@/api/accounting'
import { Select } from '@/components/Select'
import { TextField } from '@/components/ui'
import { useDebounce } from '@/lib/useDebounce'

import { PARTNER_TYPE_LABEL } from './labels'

/** Partner kind + the partner itself. Customers are looked up by name or phone (at least 2 letters). */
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
  const [text, setText] = useState('')
  const q = useDebounce(text.trim(), 300)
  const options = usePartnerOptions(type, q)
  const list = options.data ?? []
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <div className="sm:w-52">
        <Select
          label={`${label}: turi`}
          value={type}
          onChange={(v) => onChange(v, '')}
          options={[...(required ? [] : [{ value: '', label: "Yo'q" }]), ...types.map((t) => ({ value: t, label: PARTNER_TYPE_LABEL[t] ?? t }))]}
        />
      </div>
      {type === 'customer' && (
        <div className="sm:w-56">
          <TextField label="Mijozni qidirish" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ism yoki telefon" />
        </div>
      )}
      {type !== '' && (
        <div className="min-w-0 sm:w-72">
          <Select
            label={label}
            value={id}
            onChange={(v) => onChange(type, v)}
            placeholder={options.isPending && options.fetchStatus !== 'idle' ? 'Yuklanmoqda…' : type === 'customer' && q.length < 2 ? 'Avval qidiring' : 'Tanlang'}
            options={list}
            hint={options.isError ? "Ro'yxat yuklanmadi" : undefined}
          />
        </div>
      )}
    </div>
  )
}
