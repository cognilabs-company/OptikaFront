import { useId, useRef, useState } from 'react'

import { errorMessage } from '@/api/errors'
import { useMe } from '@/api/auth'
import { useCustomerOpenPreorders, useCustomerSearch } from '@/api/pos'
import { IconClose, IconPlus, IconSearch, IconUser } from '@/components/icons'
import { Alert, Button, Card, FIELD } from '@/components/ui'
import { formatPhone, typePhone } from '@/lib/phone'
import type { Register, Session } from '@/api/types'
import { useCart } from '@/features/pos/cartStore'
import { NewCustomerModal } from '@/features/customers/NewCustomerModal'
import { DebtPanel } from '@/features/pos/DebtPanel'
import { hasPerm } from '@/lib/permissions'
import { toast } from '@/lib/toast'
import { useDebounce } from '@/lib/useDebounce'
import { ScrollArea } from '@/components/ScrollArea'

export function CustomerPicker({
  register,
  session,
  onOpenOrders,
}: {
  register: Register
  session: Session
  onOpenOrders?: (customer: { id: string; name: string; view?: 'all' | 'preorders' }) => void
}) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const customer = useCart((s) => s.customer)
  const setCustomer = useCart((s) => s.setCustomer)
  const me = useMe().data
  const canCreate = hasPerm(me, 'customer.manage')
  const [creating, setCreating] = useState(false)
  const [text, setText] = useState('')
  const q = useDebounce(text.trim(), 300)
  const search = useCustomerSearch(q)
  const openPreorders = useCustomerOpenPreorders(register.branch_id, customer?.id ?? null)
  const preorderCount = openPreorders.data?.length ?? 0
  const results = q.length >= 2 ? (search.data ?? []) : []

  const returnToScanner = () => {
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('input[name="product-search"]')?.focus())
  }

  if (customer) {
    return (
      <Card className="flex flex-col gap-2 p-2.5">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-coat-soft text-coat">
            <IconUser size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-ink">{customer.full_name}</div>
            {customer.phone && <div className="text-xs text-muted tabular-nums">{formatPhone(customer.phone)}</div>}
          </div>
          <Button
            variant="ghost"
            className="min-h-10 shrink-0 touch-manipulation px-3 text-sm"
            onClick={() => {
              setCustomer(null)
              returnToScanner()
            }}
          >
            Olib tashlash
          </Button>
        </div>
        <DebtPanel key={customer.id} customerId={customer.id} name={customer.full_name} register={register} session={session} />
        {preorderCount > 0 && (
          <button
            type="button"
            onClick={() => onOpenOrders?.({ id: customer.id, name: customer.full_name, view: 'preorders' })}
            disabled={!onOpenOrders}
            className="flex w-full touch-manipulation items-center justify-between gap-2 rounded-md border border-coat-tint bg-coat-soft px-2.5 py-1.5 text-left text-xs font-medium text-coat-strong transition-colors hover:bg-coat-tint/70 disabled:cursor-default"
          >
            <span>Bu mijozda {preorderCount} ta kutilayotgan buyurtma bor</span>
            {onOpenOrders && <span className="shrink-0 underline">Ko'rish</span>}
          </button>
        )}
      </Card>
    )
  }

  return (
    <Card className="flex flex-col gap-1.5 p-2.5">
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="sr-only">
          Mijoz (ixtiyoriy): ism yoki telefon
        </label>
        <div className="relative min-w-0 flex-1">
          <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input
            id={id}
            ref={inputRef}
            name="customer-search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Mijoz: ism yoki telefon..."
            autoComplete="off"
            className={`${FIELD} pl-9 ${text ? 'pr-10' : ''}`}
          />
          {text && (
            <button
              type="button"
              aria-label="Mijoz qidiruvini tozalash"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setText('')
                inputRef.current?.focus()
              }}
              className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 touch-manipulation items-center justify-center rounded-md text-muted transition-colors hover:bg-line-soft hover:text-ink active:scale-95"
            >
              <IconClose size={15} />
            </button>
          )}
        </div>
        {canCreate && (
          <Button
            variant="secondary"
            size="md"
            icon={<IconPlus size={16} />}
            onClick={() => setCreating(true)}
            title="Yangi mijoz qo'shish"
            className="shrink-0 px-3"
          >
            Yangi
          </Button>
        )}
      </div>
      {search.isError && <Alert>{errorMessage(search.error)}</Alert>}
      {results.length > 0 && (
        <ScrollArea className="max-h-56 overflow-y-auto rounded-md border border-line-soft">
          <ul className="p-1" aria-label="Topilgan mijozlar">
            {results.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => {
                    setCustomer(c)
                    setText('')
                    returnToScanner()
                  }}
                  className="min-h-11 w-full touch-manipulation rounded-md px-2.5 py-2 text-left text-sm hover:bg-coat-soft active:bg-coat-tint focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-coat"
                >
                  <span className="font-medium">{c.full_name}</span>
                  {c.phone && <span className="text-muted tabular-nums"> · {formatPhone(c.phone)}</span>}
                </button>
              </li>
            ))}
          </ul>
        </ScrollArea>
      )}
      {q.length >= 2 && search.isSuccess && results.length === 0 && (
        <p className="text-xs text-muted">Mijoz topilmadi</p>
      )}
      {canCreate && (
        <NewCustomerModal
          key={creating ? text : 'closed'}
          open={creating}
          onClose={() => setCreating(false)}
          withCredit={hasPerm(me, 'customer.credit')}
          initial={prefill(text)}
          onCreated={(c) => {
            setCreating(false)
            setCustomer(c)
            setText('')
            toast.success(`Mijoz qo'shildi: ${c.full_name}`)
            returnToScanner()
          }}
        />
      )}
    </Card>
  )
}

/** What the cashier searched for becomes the new customer's phone (mostly digits) or name. */
function prefill(text: string): { full_name?: string; phone?: string } {
  const t = text.trim()
  if (!t) return {}
  return /^[+\d\s()-]+$/.test(t) && t.replace(/\D/g, '').length >= 5 ? { phone: typePhone(t) } : { full_name: t }
}
