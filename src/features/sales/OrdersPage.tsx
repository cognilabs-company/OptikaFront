import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { useBranches } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import { type OrderKind, SALES_PAGE, useSaleMethods, useSalesOrders, useSalesStaff } from '@/api/sales'
import { IconReceipt } from '@/components/icons'
import { Pager } from '@/components/Pager'
import { ScrollArea } from '@/components/ScrollArea'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { orderStateLabel, orderStateTone } from '@/features/pos/orderLabels'
import { BranchFilter, FilterCard, FilterSelect, PeriodFields } from '@/features/reports/Filters'
import { usePeriod } from '@/features/reports/usePeriod'
import { formatDateTime, formatMoney } from '@/lib/format'
import { toTiyin } from '@/lib/money'
import { useChoiceParam, usePaging, useSearchParam, useSetParams } from '@/lib/urlParams'

import { SearchBox } from './common'
import { OrderView } from './OrderView'
import { formatPhone } from '@/lib/phone'

const KINDS: readonly { value: OrderKind; label: string }[] = [
  { value: '', label: 'Hammasi' },
  { value: 'paid', label: "To'langan" },
  { value: 'debt', label: 'Nasiyaga yozilgan' },
  { value: 'return', label: 'Qaytarish' },
  { value: 'preorder', label: 'Oldindan buyurtma' },
  { value: 'cancelled', label: 'Bekor qilingan' },
]

/** Every POS order of the branches the user may see, newest first (like Odoo: Savdo nuqtasi → Buyurtmalar). */
export function OrdersPage() {
  const [period, setPeriod] = usePeriod()
  const [params] = useSearchParams()
  const set = useSetParams()
  const [kind, setKind] = useChoiceParam<OrderKind>('kind', ['', 'paid', 'debt', 'return', 'preorder', 'cancelled'], '')
  const [text, q, setText] = useSearchParam('q')
  const [offset, setOffset] = usePaging()
  const staff = useSalesStaff().data ?? []
  const methods = useSaleMethods().data ?? []
  const branches = useBranches().data ?? []
  const showBranch = branches.length > 1
  const sellerId = staff.some((e) => e.id === params.get('seller')) ? (params.get('seller') ?? '') : ''
  const methodId = methods.some((m) => m.id === params.get('method')) ? (params.get('method') ?? '') : ''
  const [openId, setOpenId] = useState<string | null>(null)
  const orders = useSalesOrders({
    branchIds: period.branchIds,
    dateFrom: period.dateFrom,
    dateTo: period.dateTo,
    sellerId,
    methodId,
    kind,
    q,
    offset,
  })
  const page = orders.data
  const branchName = (id: string) => branches.find((b) => b.id === id)?.name ?? '—'

  return (
    <section aria-label="Buyurtmalar" className="flex flex-col gap-4">
      <FilterCard>
        <SearchBox id="sales-orders-search" label="Qidirish: raqam, mijoz yoki telefon" value={text} onChange={setText} />
        <PeriodFields period={period} onChange={setPeriod} />
        <BranchFilter value={period.branchId} onChange={(branch) => setPeriod({ branch })} />
        {staff.length > 0 && (
          <FilterSelect
            id="sales-orders-seller"
            label="Kassir (sotuvchi)"
            value={sellerId}
            onChange={(v) => set({ seller: v })}
            options={[{ value: '', label: 'Hammasi' }, ...staff.map((e) => ({ value: e.id, label: e.full_name }))]}
          />
        )}
        <FilterSelect id="sales-orders-kind" label="Holat" value={kind} onChange={(v) => setKind(v as OrderKind)} options={KINDS} />
        <FilterSelect
          id="sales-orders-method"
          label="To'lov usuli"
          value={methodId}
          onChange={(v) => set({ method: v })}
          options={[{ value: '', label: 'Hammasi' }, ...methods.map((m) => ({ value: m.id, label: m.name }))]}
        />
      </FilterCard>

      {!period.valid && <ErrorState message="Boshlanish sanasi oxiridan keyin" />}
      {orders.isError && <ErrorState message={errorMessage(orders.error)} onRetry={() => void orders.refetch()} />}
      {orders.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && (
        <EmptyState
          icon={<IconReceipt size={22} />}
          title="Buyurtma topilmadi"
          hint="Tanlangan davr va filtrlar bo'yicha buyurtma yo'q. Davrni kengaytirib ko'ring."
        />
      )}
      {page && page.items.length > 0 && (
        <>
          <ScrollArea className={WRAP} aria-busy={orders.isPlaceholderData || undefined}>
            <table className={`${TABLE} ${showBranch ? 'min-w-[64rem]' : 'min-w-[52rem]'}`}>
              <thead>
                <tr>
                  <th className={TH}>Raqam</th>
                  <th className={TH}>Sana</th>
                  {showBranch && <th className={TH}>Filial</th>}
                  <th className={TH}>Sotuvchi</th>
                  <th className={TH}>Mijoz</th>
                  <th className={TH}>Holat</th>
                  <th className={`${TH} ${NUM}`}>Jami</th>
                  <th className={`${TH} ${NUM}`} title="Sotuvda nasiyaga yozilgan qism (keyingi qarz to'lovlari Mijozlar bo'limida)">
                    Nasiyaga
                  </th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((o) => (
                  <tr key={o.id}>
                    <td className={TD}>
                      <button
                        type="button"
                        onClick={() => setOpenId(o.id)}
                        className="font-mono font-medium whitespace-nowrap text-coat hover:underline focus-visible:outline-2 focus-visible:outline-coat"
                      >
                        {o.number}
                      </button>
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDateTime(o.completed_at ?? o.created_at)}</td>
                    {showBranch && <td className={TD}>{branchName(o.branch_id)}</td>}
                    <td className={`${TD} whitespace-nowrap`}>{o.seller_name ?? '—'}</td>
                    <td className={`${TD} whitespace-nowrap`}>
                      {o.customer_name ?? <span className="text-muted">—</span>}
                      {o.customer_phone && <span className="block text-xs text-muted">{formatPhone(o.customer_phone)}</span>}
                    </td>
                    <td className={TD}>
                      <Badge tone={orderStateTone(o)}>{orderStateLabel(o)}</Badge>
                    </td>
                    <td className={`${TD} ${NUM} font-medium`}>{formatMoney(o.amount_total)}</td>
                    <td className={`${TD} ${NUM}`}>
                      {toTiyin(o.due_amount) > 0n ? (
                        <span className="font-medium text-warn">{formatMoney(o.due_amount)}</span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
          <Pager total={page.total} limit={SALES_PAGE} offset={offset} onChange={setOffset} />
        </>
      )}
      {openId && <OrderView orderId={openId} onClose={() => setOpenId(null)} onOpen={setOpenId} />}
    </section>
  )
}
