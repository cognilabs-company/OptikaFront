import { useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { errorMessage } from '@/api/errors'
import { useLabServices } from '@/api/lab'
import type { Register } from '@/api/types'
import { IconMinus, IconPlus, IconWrench } from '@/components/icons'
import { ScrollArea } from '@/components/ScrollArea'
import { Alert, Button, LABEL } from '@/components/ui'
import { useCart } from '@/features/pos/cartStore'
import { playScanOk } from '@/features/pos/posSound'
import { formatMoney, formatQty } from '@/lib/format'
import { addQty } from '@/lib/money'

const FIRST = 6 // the phone opens a longer list on request, so the fields under it stay in sight

/**
 * One-click optical lab services (lens fitting etc.) in the master modal: a tap adds the service line to the
 * cart (another tap adds one more), "−" takes one off. The master gets a share of these lines (a commission rule).
 */
export function LabServicesPanel({
  register,
  phone = false,
  onAdded,
}: {
  register: Register
  phone?: boolean
  onAdded?: () => void
}) {
  const services = useLabServices(register.branch_id)
  const inCart = useCart(useShallow((s) => Object.fromEntries(s.lines.map((l) => [l.key, l.qty]))))
  const add = useCart((s) => s.add)
  const setQty = useCart((s) => s.setQty)
  const remove = useCart((s) => s.remove)

  const [all, setAll] = useState(false)
  const list = services.data ?? []
  const shown = list.filter((v, i) => !phone || all || i < FIRST || inCart[v.id] !== undefined)

  const minus = (id: string, qty: string) => {
    const next = Number(qty) > 1 ? addQty(qty, -1) : null
    if (next === null) remove(id)
    else setQty(id, next)
  }

  return (
    <section aria-label="Optik laboratoriya xizmatlari" className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <IconWrench size={15} className="text-coat" />
        <span className={LABEL}>Laboratoriya xizmati</span>
        <span className="text-xs text-muted">bosing: chekka qo'shiladi</span>
      </div>
      {services.isError && <Alert>{errorMessage(services.error)}</Alert>}
      {services.isPending ? (
        <div className="grid grid-cols-2 gap-2" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-lg bg-line-soft" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <p className="text-xs text-muted">
          Laboratoriya xizmati topilmadi (Katalog → Laboratoriya bo'limida qo'shiladi).
        </p>
      ) : (
        <ScrollArea className={phone ? '' : 'max-h-[60dvh] overflow-y-auto'}>
        <ul className="grid grid-cols-2 gap-2">
          {shown.map((v) => {
            const qty = inCart[v.id]
            const on = qty !== undefined
            return (
              <li key={v.id} className="relative">
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    add(v)
                    playScanOk()
                    onAdded?.()
                  }}
                  className={`flex min-h-14 w-full touch-manipulation flex-col items-start justify-between gap-1 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat active:scale-[0.98] ${
                    on
                      ? 'border-coat bg-coat-soft text-ink'
                      : 'border-line bg-surface text-ink hover:border-coat hover:bg-coat-soft/50'
                  }`}
                >
                  <span className={`line-clamp-2 text-sm leading-tight font-medium ${on ? 'pr-8' : ''}`}>{v.name}</span>
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="text-sm font-semibold tabular-nums">{formatMoney(v.price)}</span>
                    {on ? (
                      <span className="rounded-sm bg-coat px-1.5 text-xs font-semibold text-on-coat tabular-nums">
                        × {formatQty(qty)}
                      </span>
                    ) : (
                      <IconPlus size={15} className="text-coat" />
                    )}
                  </span>
                </button>
                {on && (
                  <button
                    type="button"
                    aria-label={`${v.name}: bittaga kamaytirish`}
                    title="Bittaga kamaytirish"
                    onClick={() => minus(v.id, qty)}
                    className="absolute top-1.5 right-1.5 flex size-7 touch-manipulation items-center justify-center rounded-md border border-line bg-surface text-ink hover:border-danger-line hover:text-danger focus-visible:outline-2 focus-visible:outline-coat"
                  >
                    <IconMinus size={14} />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
        {shown.length < list.length && (
          <Button variant="ghost" onClick={() => setAll(true)}>
            Yana {list.length - shown.length} ta xizmat
          </Button>
        )}
        </ScrollArea>
      )}
    </section>
  )
}

