import { useIsMutating } from '@tanstack/react-query'
import { useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { useMe } from '@/api/auth'
import { useBranchEmployees } from '@/api/branches'
import { checkoutKey, useDoctors } from '@/api/pos'
import type { Register, Session } from '@/api/types'
import { useLabServiceIds } from '@/api/lab'
import { useMasters } from '@/api/workshop'
import { IconChevronRight, IconGlasses } from '@/components/icons'
import { Modal } from '@/components/Modal'
import { Badge, Button } from '@/components/ui'
import { CartTable } from '@/features/pos/CartTable'
import { useCart } from '@/features/pos/cartStore'
import { Checkout } from '@/features/pos/Checkout'
import { CustomerPicker } from '@/features/pos/CustomerPicker'
import { PrescriptionPanel } from '@/features/pos/PrescriptionPanel'
import { examDay, rxText, usePrescriptions } from '@/features/pos/usePrescriptions'
import { ProductSearch } from '@/features/pos/ProductSearch'
import { useUi } from '@/stores/ui'

/**
 * Zero-scroll POS layout on desktop/monoblock (lg+):
 * Left: scan/search (fixed) + cart (scrolls only internally when many items).
 * Right: customer + optional prescription modal trigger + checkout summary (always visible, no page scroll).
 */
export function SaleView({
  register,
  session,
  active,
  onOpenOrders,
}: {
  register: Register
  session: Session
  active: boolean
  onOpenOrders?: (customer: { id: string; name: string; view?: 'all' | 'preorders' }) => void
}) {
  // while the draft is saved or paid, the cart can't change under it (no paying lines the cashier just edited)
  const busy = useIsMutating({ mutationKey: checkoutKey }) > 0
  const posMode = useUi((s) => s.posMode)
  const [rxOpen, setRxOpen] = useState(false)
  const rx = usePrescriptions()
  const { sellerId, doctorId, masterId, examCount, lineIds } = useCart(
    useShallow((s) => ({
      sellerId: s.sellerId,
      doctorId: s.doctorId,
      masterId: s.masterId,
      examCount: s.examIds.length,
      lineIds: s.lines.map((l) => l.key).join(','),
    })),
  )
  const me = useMe()
  const employees = useBranchEmployees(register.branch_id)
  const doctors = useDoctors(register.branch_id)
  const masters = useMasters([register.branch_id])
  const labIds = useLabServiceIds(register.branch_id)
  const labCount = lineIds ? lineIds.split(',').filter((k) => labIds.has(k)).length : 0
  const needsMaster = labCount > 0 && !masterId
  const setSeller = useCart((s) => s.setSeller)
  const setDoctor = useCart((s) => s.setDoctor)
  const setMaster = useCart((s) => s.setMaster)
  const setExpectedDate = useCart((s) => s.setExpectedDate)
  const toggleExam = useCart((s) => s.toggleExam)
  const clearRx = () => {
    setSeller(null)
    setDoctor(null, null)
    setMaster(null)
    setExpectedDate('')
    for (const examId of useCart.getState().examIds) toggleExam(examId, false)
  }
  const otherSellerId = sellerId && sellerId !== me.data?.employee_id ? sellerId : null
  const sellerName = otherSellerId ? employees.data?.items.find((e) => e.id === otherSellerId)?.full_name : undefined
  const doctorName = doctorId ? doctors.data?.find((d) => d.id === doctorId)?.full_name : undefined
  const masterName = masterId ? masters.data?.find((m) => m.id === masterId)?.full_name : undefined
  const badges = [
    otherSellerId ? `Sotuvchi: ${sellerName ?? 'tanlangan'}` : null,
    doctorId ? `Shifokor: ${doctorName ?? 'tanlangan'}` : null,
    masterId ? `Usta: ${masterName ?? 'tanlangan'}` : null,
    examCount > 0 ? `${examCount} ta retsept` : null,
    labCount > 0 ? `${labCount} ta lab. xizmat` : null,
  ].filter((x): x is string => x !== null)
  const hasRx = badges.length > 0

  return (
    <>
      <div
        className={
          posMode
            ? 'grid gap-3 md:h-full md:min-h-0 md:grid-cols-[minmax(0,1fr)_clamp(320px,31vw,440px)]'
            : 'grid gap-3 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_384px]'
        }
      >
        <fieldset
          disabled={busy}
          aria-busy={busy || undefined}
          className="flex min-h-0 min-w-0 flex-col gap-3"
        >
          <legend className="sr-only">Savat</legend>
          <div className="shrink-0">
            <ProductSearch register={register} active={active && !busy && !rxOpen} />
          </div>
          <CartTable register={register} />
        </fieldset>
        <aside
          className={
            posMode
              ? 'flex min-h-0 min-w-0 flex-col gap-2 md:overflow-y-auto'
              : 'flex min-h-0 min-w-0 flex-col gap-2 lg:overflow-y-auto'
          }
          aria-label="Mijoz va to'lov"
        >
          <fieldset disabled={busy} className="min-w-0 shrink-0">
            <legend className="sr-only">Mijoz</legend>
            <CustomerPicker register={register} session={session} onOpenOrders={onOpenOrders} />
          </fieldset>
          <button
            type="button"
            disabled={busy}
            onClick={() => setRxOpen(true)}
            className={`flex min-h-10 shrink-0 items-center justify-between gap-2.5 rounded-lg border px-2.5 py-1 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat disabled:cursor-not-allowed disabled:opacity-55 ${
              needsMaster
                ? 'border-warn bg-warn-soft text-ink hover:border-warn'
                : hasRx
                ? 'border-coat bg-coat-soft text-ink hover:bg-coat-tint/60'
                : 'border-coat-tint bg-coat-soft/45 text-ink hover:border-coat hover:bg-coat-soft'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-coat text-on-coat">
                <IconGlasses size={15} />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="font-semibold text-ink">Usta, laboratoriya, shifokor</span>
                <span className="truncate text-xs text-muted">
                  {needsMaster
                    ? 'Usta tanlanmagan: komissiya yozilmaydi'
                    : hasRx
                      ? badges.join(' · ')
                      : "Ramka o'rnatish xizmati, usta, retsept"}
                </span>
                {rx.chosen.map((e) => (
                  <span key={e.id} className="truncate text-sm font-medium text-ink tabular-nums">
                    {rxText(e) || e.number}
                  </span>
                ))}
                {rx.offer && (
                  <span className="truncate text-xs font-medium text-coat-strong">
                    Retsept bor: {examDay(rx.offer)}
                  </span>
                )}
              </span>
            </span>
            {needsMaster ? (
              <Badge tone="warn">Usta?</Badge>
            ) : hasRx ? (
              <Badge tone="coat">{badges.length} ta</Badge>
            ) : (
              <IconChevronRight size={18} className="shrink-0 text-coat" />
            )}
          </button>
          <div className="shrink-0">
            <Checkout register={register} session={session} />
          </div>
        </aside>
      </div>
      <Modal
        open={rxOpen}
        onClose={() => setRxOpen(false)}
        title="Laboratoriya, usta, shifokor va retsept"
        size="xl"
        footer={
          <>
            <Button
              variant="ghost"
              disabled={!hasRx}
              onClick={clearRx}
              className="mr-auto text-danger hover:bg-danger-soft disabled:text-muted"
            >
              Tozalash
            </Button>
            <Button size="lg" onClick={() => setRxOpen(false)}>
              Tayyor
            </Button>
          </>
        }
      >
        <PrescriptionPanel
          register={register}
          onPickCustomer={() => {
            setRxOpen(false)
            // after the window has given the focus back to the button that opened it
            requestAnimationFrame(() => document.querySelector<HTMLInputElement>('input[name="customer-search"]')?.focus())
          }}
        />
      </Modal>
    </>
  )
}
