import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { errorMessage } from '@/api/errors'
import { useCategories, useCounts, useStartCount, useStockLocations } from '@/api/stock'
import type { Branch } from '@/api/types'
import { IconClipboard, IconPlus } from '@/components/icons'
import { Pager } from '@/components/Pager'
import { Select } from '@/components/Select'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, PageSpinner, SkeletonRows } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'
import { formatDateTimeShort } from '@/lib/format'
import { usePaging } from '@/lib/urlParams'

import { COUNT_STATUS_LABEL, COUNT_STATUS_TONE } from './labels'
import { LocationSelect } from './LocationSelect'
import { defaultLocationId } from './locations'
import { ScrollArea } from '@/components/ScrollArea'

export function CountsPage() {
  const { branch, branches, shownIds } = useCurrentBranch()
  const [offset, setOffset] = usePaging()
  const counts = useCounts(shownIds, offset)
  if (!branch) return null
  const page = counts.data
  const showBranch = shownIds.length > 1

  return (
    <div className="flex flex-col gap-5">
      <StartCount key={branch.id} branch={branch} />
      <section aria-labelledby="counts-title" className="flex flex-col gap-3">
        <h2 id="counts-title" className="text-base font-semibold text-ink">
          Inventarizatsiyalar
        </h2>
        {counts.isError && <ErrorState message={errorMessage(counts.error)} onRetry={() => void counts.refetch()} />}
        {counts.isPending && <SkeletonRows />}
        {page && page.items.length === 0 && (
          <EmptyState
            icon={<IconClipboard size={22} />}
            title="Hali inventarizatsiya yo'q"
            hint="Yuqoridagi shakldan yangisini boshlang."
          />
        )}
        {page && page.items.length > 0 && (
          <ScrollArea
            className={`${WRAP} ${counts.isPlaceholderData ? 'opacity-60' : ''}`}
            aria-busy={counts.isPlaceholderData || undefined}
          >
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Raqam</th>
                  {showBranch && <th className={TH}>Filial</th>}
                  <th className={TH}>Lokatsiya</th>
                  <th className={TH}>Holat</th>
                  <th className={TH}>Boshlangan</th>
                  <th className={`${TH} ${NUM}`}>Sanalgan / qator</th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((c) => (
                  <tr key={c.id}>
                    <td className={TD}>
                      <Link className="font-medium text-coat hover:underline" to={`/stock/counts/${c.id}`}>
                        {c.number}
                      </Link>
                    </td>
                    {showBranch && <td className={TD}>{branches.find((b) => b.id === c.branch_id)?.name ?? '—'}</td>}
                    <td className={TD}>{c.location}</td>
                    <td className={TD}>
                      <Badge tone={COUNT_STATUS_TONE[c.status]}>{COUNT_STATUS_LABEL[c.status]}</Badge>
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDateTimeShort(c.created_at)}</td>
                    <td className={`${TD} ${NUM}`}>
                      {c.lines.filter((l) => l.counted_qty != null).length} / {c.lines.length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        )}
        {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
      </section>
    </div>
  )
}

function StartCount({ branch }: { branch: Branch }) {
  const navigate = useNavigate()
  const locations = useStockLocations(branch.id)
  const categories = useCategories()
  const start = useStartCount()
  const [locChoice, setLocChoice] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const locs = locations.data ?? []
  const locationId = locs.some((l) => l.id === locChoice) ? locChoice : defaultLocationId(branch, locs)

  if (locations.isPending) return <PageSpinner />
  if (locations.isError) return <ErrorState message={errorMessage(locations.error)} onRetry={() => void locations.refetch()} />

  return (
    <Card aria-labelledby="start-count-title">
      <CardHeader id="start-count-title" title="Yangi inventarizatsiya" icon={<IconClipboard size={16} />} />
      <div className="flex flex-col gap-3 p-4">
        <p className="text-sm text-muted">
          Hozirgi qoldiqlar "kutilgan" bo'lib yoziladi. Sanab bo'lgach qo'llasangiz, farqlar qoldiqqa tuzatish sifatida
          o'tadi.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <LocationSelect id="count-location" locations={locs} value={locationId} onChange={setLocChoice} />
          <Select
            id="count-category"
            label="Kategoriya (ixtiyoriy)"
            className="w-full sm:w-64"
            value={categoryId}
            onChange={setCategoryId}
            options={[
              { value: '', label: 'Hammasi' },
              ...(categories.data ?? []).map((c) => ({ value: c.id, label: c.full_name })),
            ]}
          />
          <Button
            icon={<IconPlus size={16} />}
            loading={start.isPending}
            disabled={!locationId}
            onClick={() =>
              start.mutate(
                { location_id: locationId, category_id: categoryId || null },
                { onSuccess: (c) => void navigate(`/stock/counts/${c.id}`) },
              )
            }
          >
            Boshlash
          </Button>
        </div>
      </div>
    </Card>
  )
}
