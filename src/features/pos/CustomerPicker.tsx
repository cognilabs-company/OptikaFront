import { useId, useState } from 'react'

import { errorMessage } from '@/api/errors'
import { useCustomerSearch } from '@/api/pos'
import { Alert, Button } from '@/components/ui'
import type { Register, Session } from '@/api/types'
import { useCart } from '@/features/pos/cartStore'
import { DebtPanel } from '@/features/pos/DebtPanel'
import { useDebounce } from '@/lib/useDebounce'

export function CustomerPicker({ register, session }: { register: Register; session: Session }) {
  const id = useId()
  const customer = useCart((s) => s.customer)
  const setCustomer = useCart((s) => s.setCustomer)
  const [text, setText] = useState('')
  const q = useDebounce(text.trim(), 300)
  const search = useCustomerSearch(q)
  const results = q.length >= 2 ? (search.data ?? []) : []

  if (customer) {
    return (
      <div className="flex flex-col gap-2 rounded-md border border-line bg-surface p-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs text-muted">Mijoz</div>
            <div className="font-medium text-ink">{customer.full_name}</div>
            {customer.phone && <div className="text-sm text-muted">{customer.phone}</div>}
          </div>
          <Button variant="ghost" className="px-2 py-1" onClick={() => setCustomer(null)}>
            Olib tashlash
          </Button>
        </div>
        <DebtPanel key={customer.id} customer={customer} register={register} session={session} />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-line bg-surface p-3">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        Mijoz (ixtiyoriy): ism yoki telefon
      </label>
      <input
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoComplete="off"
        className="rounded-md border border-field px-3 py-2 text-sm"
      />
      {search.isError && <Alert>{errorMessage(search.error)}</Alert>}
      {results.length > 0 && (
        <ul className="max-h-56 overflow-auto" aria-label="Topilgan mijozlar">
          {results.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  setCustomer(c)
                  setText('')
                }}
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
    </div>
  )
}
