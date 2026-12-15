import { useSearchParams } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useMoves } from '@/api/stock'
import type { MoveType } from '@/api/types'
import { Pager } from '@/components/Pager'
import { Alert, Button, PageSpinner, TextField } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'

import { hasPerm } from '@/lib/permissions'
import { usePaging, useSetParams } from '@/lib/urlParams'

import { MOVE_TYPE_LABEL } from './labels'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { formatDateTime, formatMoney, formatQty } from '@/lib/format'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** The backend's date_to is exclusive; the user picks an inclusive day. */
function nextDay(d: string): string {
  const t = new Date(`${d}T00:00:00Z`)
  t.setUTCDate(t.getUTCDate() + 1)
  return t.toISOString().slice(0, 10)
}

export function MovesPage() {
  const me = useMe().data
  const showValue = hasPerm(me, 'cost.view')
  const branchId = useCurrentBranch().branch?.id ?? ''
  // filters live in the URL: links from the stock list open a product's history
  const [params] = useSearchParams()
  const variantId = params.get('variant') ?? undefined
  const variantName = params.get('name') ?? ''
  // URL params are user input: ignore anything malformed instead of crashing
  const rawType = params.get('type') ?? ''
  const moveType: MoveType | '' = rawType in MOVE_TYPE_LABEL ? (rawType as MoveType) : ''
  const dateParam = (k: string) => {
    const v = params.get(k) ?? ''
    return ISO_DATE.test(v) && !Number.isNaN(Date.parse(v)) ? v : ''
  }
  const dateFrom = dateParam('from')
  const dateTo = dateParam('to')
  const setParams = useSetParams()
  const setParam = (k: string, v: string) => setParams({ [k]: v })

  const [offset, setOffset] = usePaging()
  const moves = useMoves({
    branchId,
    variantId,
    moveType: moveType || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo ? nextDay(dateTo) : undefined,
    offset,
  })
  const page = moves.data

  return (
    <section aria-label="Harakatlar" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="move-type" className="text-sm font-medium text-ink">
            Turi
          </label>
          <select
            id="move-type"
            className="rounded-md border border-field px-3 py-2 text-sm bg-surface text-ink"
            value={moveType}
            onChange={(e) => setParam('type', e.target.value)}
          >
            <option value="">Hammasi</option>
            {Object.entries(MOVE_TYPE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <TextField label="Sanadan" type="date" value={dateFrom} onChange={(e) => setParam('from', e.target.value)} />
        <TextField label="Sanagacha" type="date" value={dateTo} onChange={(e) => setParam('to', e.target.value)} />
        {variantId && (
          <p className="flex items-center gap-2 text-sm">
            Mahsulot: <strong>{variantName || 'tanlangan'}</strong>
            <Button
              variant="ghost"
              onClick={() => setParams({ variant: '', name: '' })}
            >
              Filtrni olib tashlash
            </Button>
          </p>
        )}
      </div>

      {moves.isError && <Alert>{errorMessage(moves.error)}</Alert>}
      {moves.isPending && <PageSpinner />}
      {page && page.items.length === 0 && <p className="text-sm text-muted">Harakat topilmadi</p>}
      {page && page.items.length > 0 && (
        <div
            className={`${WRAP} ${moves.isPlaceholderData ? 'opacity-60' : ''}`}
            aria-busy={moves.isPlaceholderData || undefined}
          >
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Sana</th>
                <th className={TH}>Turi</th>
                <th className={TH}>Mahsulot</th>
                <th className={TH}>Qayerdan → qayerga</th>
                <th className={`${TH} ${NUM}`}>Soni</th>
                {showValue && <th className={`${TH} ${NUM}`}>Qiymati</th>}
                <th className={TH}>Izoh</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((m) => (
                <tr key={m.id}>
                  <td className={`${TD} whitespace-nowrap`}>{formatDateTime(m.done_at)}</td>
                  <td className={TD}>{MOVE_TYPE_LABEL[m.move_type]}</td>
                  <td className={TD}>{m.variant_name}</td>
                  <td className={TD}>
                    {m.from_location} → {m.to_location}
                  </td>
                  <td className={`${TD} ${NUM}`}>{formatQty(m.qty)}</td>
                  {showValue && <td className={`${TD} ${NUM}`}>{m.value != null ? formatMoney(m.value) : '—'}</td>}
                  <td className={TD}>{m.note ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
    </section>
  )
}
