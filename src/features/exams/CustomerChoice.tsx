import { useId, useState } from 'react'

import { errorMessage } from '@/api/errors'
import { useCreateCustomer } from '@/api/exams'
import { useCustomerSearch } from '@/api/pos'
import type { Customer } from '@/api/types'
import { Alert, Button, TextField } from '@/components/ui'
import { useDebounce } from '@/lib/useDebounce'

/** Who is examined: an existing customer (name or phone) or a new one typed in on the spot. */
export function CustomerChoice({
  value,
  onChange,
}: {
  value: Customer | null
  onChange: (c: Customer | null) => void
}) {
  const id = useId()
  const [text, setText] = useState('')
  const [adding, setAdding] = useState(false)
  const q = useDebounce(text.trim(), 300)
  const search = useCustomerSearch(q)
  const results = q.length >= 2 ? (search.data ?? []) : []

  if (value) {
    return (
      <div className="flex items-start justify-between gap-2 rounded-md border border-line bg-surface p-3">
        <div>
          <div className="text-xs text-muted">Mijoz</div>
          <div className="font-medium text-ink">{value.full_name}</div>
          {value.phone && <div className="text-sm text-muted">{value.phone}</div>}
        </div>
        <Button variant="ghost" className="px-2 py-1" onClick={() => onChange(null)}>
          O'zgartirish
        </Button>
      </div>
    )
  }
  if (adding) return <NewCustomer initialName={text.trim()} onDone={onChange} onCancel={() => setAdding(false)} />

  return (
    <div className="flex flex-col gap-2 rounded-md border border-line bg-surface p-3">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        Mijoz: ism yoki telefon
      </label>
      <input
        id={id}
        name="customer-q"
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        className="rounded-md border border-field px-3 py-2 text-sm"
      />
      {search.isError && <Alert>{errorMessage(search.error)}</Alert>}
      {results.length > 0 && (
        <ul className="max-h-56 overflow-auto" aria-label="Topilgan mijozlar">
          {results.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onChange(c)}
                className="w-full rounded px-2 py-1.5 text-left text-sm hover:bg-coat-soft"
              >
                <span className="font-medium">{c.full_name}</span>
                {c.phone && <span className="text-muted"> · {c.phone}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {q.length >= 2 && search.isSuccess && results.length === 0 && (
        <p className="text-sm text-muted">Mijoz topilmadi</p>
      )}
      <Button variant="secondary" className="self-start" onClick={() => setAdding(true)}>
        Yangi mijoz
      </Button>
    </div>
  )
}

function NewCustomer({
  initialName,
  onDone,
  onCancel,
}: {
  initialName: string
  onDone: (c: Customer) => void
  onCancel: () => void
}) {
  const create = useCreateCustomer()
  const digits = /^[\d+]/.test(initialName)
  const [name, setName] = useState(digits ? '' : initialName)
  const [phone, setPhone] = useState(digits ? initialName : '')
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    create.mutate(
      { full_name: name.trim(), phone: phone.trim() || null, lang: 'uz', credit_limit: '0' },
      { onSuccess: onDone },
    )
  }
  return (
    <form
      onSubmit={submit}
      aria-label="Yangi mijoz"
      className="flex flex-col gap-3 rounded-md border border-line bg-surface p-3"
    >
      <TextField
        label="F.I.Sh."
        name="full_name"
        autoComplete="off"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
      />
      <TextField
        label="Telefon"
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
      />
      {create.error && <Alert>{errorMessage(create.error)}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" loading={create.isPending} disabled={!name.trim()}>
          Mijozni qo'shish
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={create.isPending}>
          Bekor
        </Button>
      </div>
    </form>
  )
}
