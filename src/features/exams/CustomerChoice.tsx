import { useId, useState } from 'react'

import { errorMessage } from '@/api/errors'
import { useCreateCustomer } from '@/api/exams'
import { useCustomerSearch } from '@/api/pos'
import type { Customer } from '@/api/types'
import { FieldError } from '@/components/FieldError'
import { IconPlus, IconSearch, IconUser } from '@/components/icons'
import { PhoneField } from '@/components/PhoneField'
import { Alert, Button, Card, FIELD, LABEL, TextField } from '@/components/ui'
import { formatPhone, phoneError, typePhone } from '@/lib/phone'
import { useDebounce } from '@/lib/useDebounce'
import { ScrollArea } from '@/components/ScrollArea'

/** Who is examined: an existing customer (name or phone) or a new one typed in on the spot. */
export function CustomerChoice({
  value,
  onChange,
  error,
}: {
  value: Customer | null
  onChange: (c: Customer | null) => void
  error?: string
}) {
  const id = useId()
  const [text, setText] = useState('')
  const [adding, setAdding] = useState(false)
  const q = useDebounce(text.trim(), 300)
  const search = useCustomerSearch(q)
  const results = q.length >= 2 ? (search.data ?? []) : []

  if (value) {
    return (
      <Card as="div" className="flex items-center gap-3 p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-coat-soft text-coat">
          <IconUser size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-xs text-muted">Mijoz</div>
          <div className="truncate font-medium text-ink">{value.full_name}</div>
          {value.phone && <div className="text-sm text-muted">{formatPhone(value.phone)}</div>}
        </div>
        <Button variant="secondary" size="sm" onClick={() => onChange(null)}>
          O'zgartirish
        </Button>
      </Card>
    )
  }
  if (adding) return <NewCustomer initialName={text.trim()} onDone={onChange} onCancel={() => setAdding(false)} />

  return (
    <Card as="div" className="flex flex-col gap-3 p-4">
      <label htmlFor={id} className={LABEL}>
        Mijoz: ism yoki telefon
      </label>
      <div className="relative">
        <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input
          id={id}
          name="customer-q"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          className={`${FIELD} pl-9`}
        />
        {error && <FieldError id={`${id}-err`}>{error}</FieldError>}
      </div>
      {search.isError && <Alert>{errorMessage(search.error)}</Alert>}
      {results.length > 0 && (
        <ScrollArea className="max-h-56 overflow-y-auto rounded-md border border-line"><ul
          className="divide-y divide-line-soft"
          aria-label="Topilgan mijozlar"
        >
          {results.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onChange(c)}
                className="w-full px-3 py-2.5 text-left text-sm hover:bg-coat-soft focus-visible:bg-coat-soft"
              >
                <span className="font-medium">{c.full_name}</span>
                {c.phone && <span className="text-muted"> · {formatPhone(c.phone)}</span>}
              </button>
            </li>
          ))}
        </ul></ScrollArea>
      )}
      {q.length >= 2 && search.isSuccess && results.length === 0 && (
        <p className="text-sm text-muted">Mijoz topilmadi</p>
      )}
      <Button variant="secondary" icon={<IconPlus size={16} />} className="self-start" onClick={() => setAdding(true)}>
        Yangi mijoz
      </Button>
    </Card>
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
  const [phone, setPhone] = useState(digits ? typePhone(initialName) : '')
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || phoneError(phone)) return
    create.mutate(
      { full_name: name.trim(), phone: phone || null, lang: 'uz', credit_limit: '0' },
      { onSuccess: onDone },
    )
  }
  return (
    <form
      onSubmit={submit}
      aria-label="Yangi mijoz"
      className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4"
    >
      <TextField
        label="F.I.Sh."
        name="full_name"
        autoComplete="off"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
      />
      <PhoneField label="Telefon" name="phone" value={phone} onChange={setPhone} />
      <div className="flex gap-2">
        <Button type="submit" loading={create.isPending} disabled={!name.trim() || Boolean(phoneError(phone))}>
          Mijozni qo'shish
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={create.isPending}>
          Bekor
        </Button>
      </div>
    </form>
  )
}
