import { Link, useNavigate } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { useBranches } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import { usePurchaseOrders, useSupplierOptions } from '@/api/purchase'
import { Pager } from '@/components/Pager'
import { Select } from '@/components/Select'
import { IconPlus, IconReceipt } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { moneyIn, useBranchNames, useUrlParam } from '@/features/accounting/helpers'
import { FilterCard } from '@/features/reports/Filters'
import { formatDate } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { usePaging } from '@/lib/urlParams'

import { PO_STATUS_LABEL, PO_STATUS_TONE } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

export function OrdersPage() {
  const me = useMe().data
  const navigate = useNavigate()
  const [status, setStatus] = useUrlParam('status')
  const [supplierId, setSupplier] = useUrlParam('supplier')
  const [branchId, setBranch] = useUrlParam('branch')
  const [offset, setOffset] = usePaging()
  const suppliers = useSupplierOptions()
  const branches = useBranches().data ?? []
  const branchName = useBranchNames()
  const orders = usePurchaseOrders({ status, supplierId, branchId, offset })
  const supplierName = (id: string) => suppliers.data?.find((s) => s.id === id)?.name ?? '…'
  const page = orders.data

  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <div className="w-full sm:w-52">
          <Select
            label="Holat"
            value={status}
            onChange={setStatus}
            options={[{ value: '', label: 'Hammasi' }, ...Object.entries(PO_STATUS_LABEL).map(([value, label]) => ({ value, label }))]}
          />
        </div>
        <div className="w-full sm:w-64">
          <Select
            label="Yetkazib beruvchi"
            value={supplierId}
            onChange={setSupplier}
            options={[{ value: '', label: 'Hammasi' }, ...(suppliers.data ?? []).map((s) => ({ value: s.id, label: s.name }))]}
          />
        </div>
        {branches.length > 1 && (
          <div className="w-full sm:w-52">
            <Select
              label="Filial"
              value={branchId}
              onChange={setBranch}
              options={[{ value: '', label: 'Barcha filiallar' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]}
            />
          </div>
        )}
        {hasPerm(me, 'purchase.manage') && (
          <Button className="sm:ml-auto" icon={<IconPlus size={16} />} onClick={() => void navigate('/purchase/new')}>
            Yangi buyurtma
          </Button>
        )}
      </FilterCard>
      {orders.isError && <ErrorState message={errorMessage(orders.error)} onRetry={() => void orders.refetch()} />}
      {orders.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && (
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
