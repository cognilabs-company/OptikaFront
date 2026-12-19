import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { useBranches } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import { usePurchaseOrders, useSupplierOptions } from '@/api/purchase'
import { DateField } from '@/components/DateField'
import { Pager } from '@/components/Pager'
import { Select } from '@/components/Select'
import { IconPlus, IconReceipt, IconSearch } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, EmptyState, ErrorState, FIELD, LABEL, SkeletonRows } from '@/components/ui'
import { moneyIn, useBranchNames, useUrlParam } from '@/features/accounting/helpers'
import { FilterCard } from '@/features/reports/Filters'
import { formatDate } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { usePaging, useSearchParam, useSetParams } from '@/lib/urlParams'

import { PO_STATUS_LABEL, PO_STATUS_TONE } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const validDate = (v: string | null) => (v && ISO_DATE.test(v) && !Number.isNaN(Date.parse(v)) ? v : '')

export function OrdersPage() {
  const me = useMe().data
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const setParams = useSetParams()
  const [text, q, setQ] = useSearchParam('q')
  const [status, setStatus] = useUrlParam('status')
  const [supplierId, setSupplier] = useUrlParam('supplier')
  const [branchId, setBranch] = useUrlParam('branch')
  const dateFrom = validDate(params.get('from'))
  const dateTo = validDate(params.get('to'))
  const badRange = Boolean(dateFrom && dateTo && dateFrom > dateTo)
  const [offset, setOffset] = usePaging()
  const suppliers = useSupplierOptions()
  const branches = useBranches().data ?? []
  const branchName = useBranchNames()
  const orders = usePurchaseOrders({ status, supplierId, branchId, q, dateFrom, dateTo, offset }, !badRange)
  const supplierName = (id: string) => suppliers.data?.find((s) => s.id === id)?.name ?? '…'
  const page = orders.data
  const hasFilters = Boolean(text || q || dateFrom || dateTo || status || supplierId || branchId)

  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <div className="flex w-full min-w-56 flex-col gap-1.5 sm:w-64">
          <label htmlFor="po-q" className={LABEL}>
            Qidirish
          </label>
          <div className="relative">
            <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input
              id="po-q"
              type="search"
              value={text}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Raqam yoki yetkazib beruvchi"
              className={`${FIELD} pl-9`}
              autoComplete="off"
            />
          </div>
        </div>
        <div className="w-full sm:w-44">
          <DateField
            label="Sanadan"
            value={dateFrom}
            max={dateTo || undefined}
            onChange={(iso) => setParams({ from: iso })}
          />
        </div>
        <div className="w-full sm:w-44">
          <DateField
            label="Sanagacha"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(iso) => setParams({ to: iso })}
            error={badRange ? 'Boshlanish sanasi oxiridan keyin' : undefined}
          />
        </div>
        <div className="w-full sm:w-48">
          <Select
            label="Holat"
            value={status}
            onChange={setStatus}
            options={[{ value: '', label: 'Hammasi' }, ...Object.entries(PO_STATUS_LABEL).map(([value, label]) => ({ value, label }))]}
          />
        </div>
        <div className="w-full sm:w-56">
          <Select
            label="Yetkazib beruvchi"
            value={supplierId}
            onChange={setSupplier}
            options={[{ value: '', label: 'Hammasi' }, ...(suppliers.data ?? []).map((s) => ({ value: s.id, label: s.name }))]}
          />
        </div>
        {branches.length > 1 && (
          <div className="w-full sm:w-48">
            <Select
              label="Filial"
              value={branchId}
              onChange={setBranch}
              options={[{ value: '', label: 'Barcha filiallar' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]}
            />
          </div>
        )}
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setQ('')
              setParams({ q: '', status: '', supplier: '', branch: '', from: '', to: '' })
            }}
          >
            Tozalash
          </Button>
        )}
        {hasPerm(me, 'purchase.manage') && (
          <Button className="sm:ml-auto" icon={<IconPlus size={16} />} onClick={() => void navigate('/purchase/new')}>
            Yangi buyurtma
          </Button>
        )}
      </FilterCard>
      {badRange && <ErrorState message="Boshlanish sanasi oxiridan keyin" />}
      {!badRange && orders.isError && <ErrorState message={errorMessage(orders.error)} onRetry={() => void orders.refetch()} />}
      {!badRange && orders.isPending && <SkeletonRows />}
      {!badRange && page && page.items.length === 0 && (
        <EmptyState icon={<IconReceipt size={22} />} title="Xarid buyurtmasi yo'q" hint="Filtrlarni o'zgartiring yoki yangi buyurtma yarating." />
      )}
      {page && page.items.length > 0 && (
        <ScrollArea className={`${WRAP} ${orders.isPlaceholderData ? 'opacity-60' : ''}`}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Raqam</th>
                <th className={TH}>Yetkazib beruvchi</th>
                <th className={TH}>Filial</th>
                <th className={TH}>Sana</th>
                <th className={TH}>Kutilgan</th>
                <th className={TH}>Holat</th>
                <th className={`${TH} ${NUM}`}>Jami</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((o) => (
                <tr key={o.id}>
                  <td className={TD}>
                    <Link className="font-medium text-coat hover:underline" to={`/purchase/${o.id}`}>
                      {o.number}
                    </Link>
                  </td>
                  <td className={TD}>{supplierName(o.supplier_id)}</td>
                  <td className={TD}>{branchName(o.branch_id)}</td>
                  <td className={`${TD} whitespace-nowrap`}>{formatDate(o.order_date)}</td>
                  <td className={`${TD} whitespace-nowrap`}>{o.expected_date ? formatDate(o.expected_date) : '—'}</td>
                  <td className={TD}>
                    <Badge tone={PO_STATUS_TONE[o.status]}>{PO_STATUS_LABEL[o.status]}</Badge>
                  </td>
                  <td className={`${TD} ${NUM}`}>
                    {moneyIn(o.amount_total, o.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
    </div>
  )
}
