import { Link } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useQuants } from '@/api/stock'
import { Pager } from '@/components/Pager'
import { Alert, PageSpinner, TextField } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'

import { hasPerm } from '@/lib/permissions'
import { useFlagParam, usePaging, useSearchParam } from '@/lib/urlParams'

import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { formatDate, formatMoney, formatQty } from '@/lib/format'

export function QuantsPage() {
  const me = useMe().data
  const showValue = hasPerm(me, 'cost.view')
  const branchId = useCurrentBranch().branch?.id ?? ''
  const [text, q, setText] = useSearchParam('q')
  const [includeZero, setIncludeZero] = useFlagParam('zero')
  const [transit, setTransit] = useFlagParam('transit')
  const [offset, setOffset] = usePaging()
  const quants = useQuants({ branchId, q, includeZero, transit, offset })
  const page = quants.data

  return (
    <section aria-label="Qoldiqlar" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-full max-w-sm">
          <TextField
            label="Qidirish: nom yoki shtrix-kod"
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={includeZero} onChange={(e) => setIncludeZero(e.target.checked)} />
          Nol qoldiqlarni ham ko'rsatish
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={transit} onChange={(e) => setTransit(e.target.checked)} />
          Yo'ldagi (tranzit) tovarlar
        </label>
      </div>

      {quants.isError && <Alert>{errorMessage(quants.error)}</Alert>}
      {quants.isPending && <PageSpinner />}
      {page && page.items.length === 0 && <p className="text-sm text-muted">Hech narsa topilmadi</p>}
      {page && page.items.length > 0 && (
        <div
            className={`${WRAP} ${quants.isPlaceholderData ? 'opacity-60' : ''}`}
            aria-busy={quants.isPlaceholderData || undefined}
          >
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Mahsulot</th>
                <th className={TH}>Shtrix-kod</th>
                <th className={TH}>Lokatsiya</th>
                <th className={TH}>Partiya</th>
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
                  <td className={TD}>{r.name}</td>
                  <td className={TD}>{r.barcode ?? '—'}</td>
                  <td className={TD}>{r.location}</td>
                  <td className={TD}>
                    {r.lot ?? '—'}
                    {r.expiry_date && <span className="block text-xs text-muted">muddati {formatDate(r.expiry_date)}</span>}
                  </td>
                  <td className={`${TD} ${NUM} ${r.quantity.startsWith('-') ? 'text-danger' : ''}`}>
                    {formatQty(r.quantity)}
                  </td>
                  {showValue && <td className={`${TD} ${NUM}`}>{r.value != null ? formatMoney(r.value) : '—'}</td>}
                  <td className={TD}>
                    <Link
                      className="text-coat underline"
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
        </div>
      )}
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
    </section>
  )
}
