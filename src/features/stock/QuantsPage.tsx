import { useState } from 'react'
import { Link } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useQuants } from '@/api/stock'
import { IconBox, IconSearch } from '@/components/icons'
import { Modal } from '@/components/Modal'
import { Pager } from '@/components/Pager'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Card, EmptyState, ErrorState, FIELD, LABEL, SkeletonRows } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'
import { formatDate, formatMoney, formatQty } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { useFlagParam, usePaging, useSearchParam } from '@/lib/urlParams'
import { useViewMode } from '@/lib/viewMode'

import { BranchStock } from './BranchStock'
import { CHECK, CHECK_LABEL, ProductCell } from './styles'
import { ScrollArea } from '@/components/ScrollArea'

export function QuantsPage() {
  const me = useMe().data
  const showValue = hasPerm(me, 'cost.view')
  const { branches, shownIds } = useCurrentBranch()
  const [text, q, setText] = useSearchParam('q')
  const [includeZero, setIncludeZero] = useFlagParam('zero')
  const [transit, setTransit] = useFlagParam('transit')
  const [offset, setOffset] = usePaging()
  const quants = useQuants({ branchIds: shownIds, q, includeZero, transit, offset })
  const page = quants.data
  const [mode] = useViewMode()
  // To'liq: the shop does not track lots, so the column shows only when a row really has one
  const showLot = mode === 'demo' || Boolean(page?.items.some((r) => r.lot_id))
  const showBranch = shownIds.length > 1 && !transit // goods on the way are in no branch
  const [shown, setShown] = useState<{ id: string; name: string } | null>(null)

  return (
    <section aria-label="Qoldiqlar" className="flex flex-col gap-4">
      <Card as="div" className="flex flex-wrap items-end gap-x-6 gap-y-3 p-4">
        <div className="flex w-full flex-col gap-1.5 sm:max-w-sm sm:flex-1">
          <label htmlFor="quants-search" className={LABEL}>
            Qidirish: nom yoki shtrix-kod
          </label>
          <div className="relative">
            <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input
              id="quants-search"
              type="search"
              className={`${FIELD} pl-9`}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
        </div>
        <label className={CHECK_LABEL}>
          <input
            type="checkbox"
            className={CHECK}
            checked={includeZero}
            onChange={(e) => setIncludeZero(e.target.checked)}
          />
          Nol qoldiqlarni ham ko'rsatish
        </label>
        <label className={CHECK_LABEL}>
          <input type="checkbox" className={CHECK} checked={transit} onChange={(e) => setTransit(e.target.checked)} />
          Yo'ldagi (tranzit) tovarlar
        </label>
      </Card>

      {quants.isError && <ErrorState message={errorMessage(quants.error)} onRetry={() => void quants.refetch()} />}
      {quants.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && (
        <EmptyState
          icon={<IconBox size={22} />}
          title="Qoldiq topilmadi"
          hint="Qidiruvni o'zgartiring yoki nol qoldiqlarni ko'rsatishni yoqing."
        />
      )}
      {page && page.items.length > 0 && (
        <ScrollArea
          className={`${WRAP} ${quants.isPlaceholderData ? 'opacity-60' : ''}`}
          aria-busy={quants.isPlaceholderData || undefined}
        >
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Mahsulot</th>
                {showBranch && <th className={TH}>Filial</th>}
                <th className={TH}>Lokatsiya</th>
                {showLot && <th className={TH}>Partiya</th>}
                <th className={`${TH} ${NUM}`}>Soni</th>
                {showValue && <th className={`${TH} ${NUM}`}>Qiymati (tannarx)</th>}
                <th className={TH}>
                  <span className="sr-only">Amallar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((r) => (
                <tr key={`${r.location_id}|${r.variant_id}|${r.lot_id ?? ''}`}>
                  <td className={TD}>
                    <button
                      type="button"
                      onClick={() => setShown({ id: r.variant_id, name: r.name })}
                      aria-label={`${r.name}: filiallar bo'yicha qoldiq`}
                      className="rounded-sm text-left hover:text-coat focus-visible:outline-2 focus-visible:outline-coat"
                    >
                      <ProductCell name={r.name} sub={r.barcode} />
                    </button>
                  </td>
                  {showBranch && <td className={TD}>{branches.find((b) => b.id === r.branch_id)?.name ?? '—'}</td>}
                  <td className={TD}>{r.location}</td>
                  {showLot && (
                    <td className={TD}>
                      {r.lot ?? '—'}
                      {r.expiry_date && (
                        <span className="block text-xs text-muted">muddati {formatDate(r.expiry_date)}</span>
                      )}
                    </td>
                  )}
                  <td className={`${TD} ${NUM} font-medium ${r.quantity.startsWith('-') ? 'text-danger' : ''}`}>
                    {formatQty(r.quantity)}
                  </td>
                  {showValue && <td className={`${TD} ${NUM}`}>{r.value != null ? formatMoney(r.value) : '—'}</td>}
                  <td className={`${TD} text-right`}>
                    <Link
                      className="inline-flex min-h-10 items-center text-coat hover:underline"
                      to={`/stock/moves?variant=${r.variant_id}&name=${encodeURIComponent(r.name)}`}
                      aria-label={`${r.name}: harakatlar`}
                    >
                      Harakatlar
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
      <Modal
        open={shown !== null}
        onClose={() => setShown(null)}
        title={shown?.name ?? ''}
        description="Filiallar bo'yicha qoldiq va yo'ldagi tovar"
      >
        {shown && <BranchStock variantId={shown.id} />}
      </Modal>
    </section>
  )
}
