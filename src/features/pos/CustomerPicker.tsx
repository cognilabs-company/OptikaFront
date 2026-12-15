import { useId, useState } from 'react'

import { errorMessage } from '@/api/errors'
import { useCustomerSearch } from '@/api/pos'
import { IconSearch, IconUser } from '@/components/icons'
import { Alert, Button, Card, FIELD } from '@/components/ui'
import type { Register, Session } from '@/api/types'
import { useCart } from '@/features/pos/cartStore'
import { DebtPanel } from '@/features/pos/DebtPanel'
import { useDebounce } from '@/lib/useDebounce'
import { ScrollArea } from '@/components/ScrollArea'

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
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-coat-soft text-coat">
            <IconUser size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs text-muted">Mijoz</div>
            <div className="truncate font-medium text-ink">{customer.full_name}</div>
            {customer.phone && <div className="text-sm text-muted tabular-nums">{customer.phone}</div>}
          </div>
          <Button variant="ghost" size="sm" onClick={() => setCustomer(null)}>
            Olib tashlash
          </Button>
        </div>
        <DebtPanel key={customer.id} customer={customer} register={register} session={session} />
      </Card>
    )
  }

  return (
    <Card className="flex flex-col gap-2 p-4">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        Mijoz (ixtiyoriy): ism yoki telefon
      </label>
      <div className="relative">
        <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input
          id={id}
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
          className={`${FIELD} pl-9`}
        />
      </div>
      {search.isError && <Alert>{errorMessage(search.error)}</Alert>}
      {results.length > 0 && (
        <ScrollArea className="max-h-56 overflow-y-auto rounded-md border border-line-soft"><ul className="p-1" aria-label="Topilgan mijozlar">
          {results.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  setCustomer(c)
                  setText('')
                }}
                className="w-full rounded-md px-2.5 py-2 text-left text-sm hover:bg-coat-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-coat"
              >
                <span className="font-medium">{c.full_name}</span>
                {c.phone && <span className="text-muted tabular-nums"> · {c.phone}</span>}
              </button>
            </li>
          ))}
        </ul></ScrollArea>
      )}
      {q.length >= 2 && search.isSuccess && results.length === 0 && (
        <p className="text-sm text-muted">Mijoz topilmadi</p>
      )}
    </Card>
  )
}
