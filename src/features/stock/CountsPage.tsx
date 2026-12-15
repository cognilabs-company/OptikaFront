import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { errorMessage } from '@/api/errors'
import { useCategories, useCounts, useStartCount, useStockLocations } from '@/api/stock'
import type { Branch } from '@/api/types'
import { Pager } from '@/components/Pager'
import { Alert, Button, PageSpinner } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'
import { usePaging } from '@/lib/urlParams'

import { COUNT_STATUS_LABEL } from './labels'
import { LocationSelect } from './LocationSelect'
import { defaultLocationId } from './locations'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { formatDateTime } from '@/lib/format'

export function CountsPage() {
  const { branch } = useCurrentBranch()
  const [offset, setOffset] = usePaging()
  const counts = useCounts(branch?.id, offset)
  if (!branch) return null
  const page = counts.data

  return (
    <div className="flex flex-col gap-6">
      <StartCount key={branch.id} branch={branch} />
      <section aria-labelledby="counts-title" className="flex flex-col gap-3">
        <h2 id="counts-title" className="font-semibold text-ink">
          Inventarizatsiyalar
        </h2>
        {counts.isError && <Alert>{errorMessage(counts.error)}</Alert>}
        {counts.isPending && <PageSpinner />}
        {page && page.items.length === 0 && <p className="text-sm text-muted">Hali inventarizatsiya yo'q</p>}
        {page && page.items.length > 0 && (
          <div
            className={`${WRAP} ${counts.isPlaceholderData ? 'opacity-60' : ''}`}
            aria-busy={counts.isPlaceholderData || undefined}
          >
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Raqam</th>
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
                      <Link className="text-coat underline" to={`/stock/counts/${c.id}`}>
                        {c.number}
                      </Link>
                    </td>
                    <td className={TD}>{c.location}</td>
                    <td className={TD}>{COUNT_STATUS_LABEL[c.status]}</td>
                    <td className={TD}>{formatDateTime(c.created_at)}</td>
                    <td className={`${TD} ${NUM}`}>
                      {c.lines.filter((l) => l.counted_qty != null).length} / {c.lines.length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
  if (locations.isError) return <Alert>{errorMessage(locations.error)}</Alert>

  return (
    <section aria-labelledby="start-count-title" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
      <h2 id="start-count-title" className="font-semibold text-ink">
        Yangi inventarizatsiya
      </h2>
      <p className="text-sm text-muted">
        Hozirgi qoldiqlar "kutilgan" bo'lib yoziladi. Sanab bo'lgach qo'llasangiz, farqlar qoldiqqa tuzatish sifatida
        o'tadi.
      </p>
      <div className="flex flex-wrap items-end gap-4">
        <LocationSelect id="count-location" locations={locs} value={locationId} onChange={setLocChoice} />
        <div className="flex flex-col gap-1">
          <label htmlFor="count-category" className="text-sm font-medium text-ink">
            Kategoriya (ixtiyoriy)
          </label>
          <select
            id="count-category"
            className="rounded-md border border-field px-3 py-2 text-sm bg-surface text-ink"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            <option value="">Hammasi</option>
            {(categories.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name}
              </option>
            ))}
          </select>
        </div>
        <Button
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
      {start.error && <Alert>{errorMessage(start.error)}</Alert>}
    </section>
  )
}
