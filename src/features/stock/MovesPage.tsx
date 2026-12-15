import { Link, useSearchParams } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useMoves } from '@/api/stock'
import type { MoveType } from '@/api/types'
import { Pager } from '@/components/Pager'
import { DateField } from '@/components/DateField'
import { IconMoves } from '@/components/icons'
import { Select } from '@/components/Select'
import { Badge, Button, Card, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'

import type { Me } from '@/api/types'
import { hasPerm } from '@/lib/permissions'
import { usePaging, useSetParams } from '@/lib/urlParams'

import { MOVE_TYPE_LABEL, MOVE_TYPE_TONE } from './labels'
import { ProductCell } from './styles'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { formatDateTimeShort, formatMoney, formatQty } from '@/lib/format'
import { ScrollArea } from '@/components/ScrollArea'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** The backend's date_to is exclusive; the user picks an inclusive day. */
function nextDay(d: string): string {
  const t = new Date(`${d}T00:00:00Z`)
  t.setUTCDate(t.getUTCDate() + 1)
  return t.toISOString().slice(0, 10)
}

/**
 * The document a move came from (MoveOut.source_type + source_id): a link where the app has a page for it and the
 * user may open it. Sales have no page of their own (an order opens inside the till), so they are plain text.
 */
function moveDocument(
  me: Me | null | undefined,
  type: string | null,
  id: string | null,
): { label: string; to?: string } | null {
  if (!type) return null
  const link = (label: string, path: string, perm: string) => ({ label, to: id && hasPerm(me, perm) ? `${path}/${id}` : undefined })
  switch (type) {
    case 'transfer':
      return link("O'tkazma", '/stock/transfers', 'stock.read')
    case 'inventory_count':
      return link('Inventarizatsiya', '/stock/counts', 'stock.count')
    case 'purchase':
      return link('Xarid buyurtmasi', '/purchase', 'purchase.read')
    case 'pos_order':
      return { label: 'Kassa buyurtmasi' }
    case 'stock_adjust':
      return { label: 'Qoldiq tuzatish' }
    case 'stock_scrap':
      return { label: 'Spisanie' }
    default:
      return { label: type }
  }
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
    <section aria-label="Harakatlar" className="flex flex-col gap-4">
      <Card as="div" className="flex flex-wrap items-end gap-3 p-4">
        <Select
          id="move-type"
          label="Turi"
          className="w-full sm:w-60"
          value={moveType}
          onChange={(v) => setParam('type', v)}
          options={[
            { value: '', label: 'Hammasi' },
            ...Object.entries(MOVE_TYPE_LABEL).map(([k, v]) => ({ value: k, label: v })),
          ]}
        />
        <DateField
          label="Sanadan"
          className="w-full sm:w-44"
          value={dateFrom}
          onChange={(v) => setParam('from', v)}
        />
        <DateField
          label="Sanagacha"
          className="w-full sm:w-44"
          value={dateTo}
          onChange={(v) => setParam('to', v)}
        />
        {variantId && (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            Mahsulot: <strong>{variantName || 'tanlangan'}</strong>
            <Button variant="secondary" onClick={() => setParams({ variant: '', name: '' })}>
              Filtrni olib tashlash
            </Button>
          </p>
        )}
      </Card>

      {moves.isError && <ErrorState message={errorMessage(moves.error)} onRetry={() => void moves.refetch()} />}
      {moves.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && (
        <EmptyState
          icon={<IconMoves size={22} />}
          title="Harakat topilmadi"
          hint="Filtrlarni o'zgartirib ko'ring."
        />
      )}
      {page && page.items.length > 0 && (
        <ScrollArea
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
                <th className={TH}>Hujjat</th>
                <th className={TH}>Izoh</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((m) => (
                <tr key={m.id}>
                  <td className={`${TD} whitespace-nowrap`}>{formatDateTimeShort(m.done_at)}</td>
                  <td className={TD}>
                    <Badge tone={MOVE_TYPE_TONE[m.move_type]}>{MOVE_TYPE_LABEL[m.move_type]}</Badge>
                  </td>
                  <td className={TD}>
                    <ProductCell name={m.variant_name} />
                  </td>
                  <td className={TD}>
                    {m.from_location} → {m.to_location}
                  </td>
                  <td className={`${TD} ${NUM} font-medium`}>{formatQty(m.qty)}</td>
                  {showValue && <td className={`${TD} ${NUM}`}>{m.value != null ? formatMoney(m.value) : '—'}</td>}
                  <td className={TD}>
                    <MoveDocLink doc={moveDocument(me, m.source_type, m.source_id)} />
                  </td>
                  <td className={`${TD} text-muted`}>{m.note ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
    </section>
  )
}

function MoveDocLink({ doc }: { doc: { label: string; to?: string } | null }) {
  if (!doc) return <span className="text-muted">—</span>
  if (!doc.to) return <span className="text-muted">{doc.label}</span>
  return (
    <Link to={doc.to} className="font-medium text-coat hover:underline">
      {doc.label}
    </Link>
  )
}
