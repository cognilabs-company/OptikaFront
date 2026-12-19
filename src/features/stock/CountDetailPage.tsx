import { memo, useCallback, useDeferredValue, useState } from 'react'
import { useParams } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useApplyCount, useCancelCount, useCount, useSaveCountLines } from '@/api/stock'
import type { Count, CountLineSet, Variant } from '@/api/types'
import { AmountInput } from '@/components/AmountInput'
import { ShowMore } from '@/components/ShowMore'
import { IconCheck, IconSearch } from '@/components/icons'
import { Alert, Badge, Button, Card, ErrorState, LABEL, PageSpinner, StatCard } from '@/components/ui'
import { confirmAction } from '@/lib/confirm'
import { QTY, addQty, normalizeQty } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'

import { COUNT_STATUS_LABEL, COUNT_STATUS_TONE } from './labels'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { formatDateTime, formatQty, formatTime } from '@/lib/format'
import { useUnsavedGuard } from '@/lib/unsaved'
import { useSearchParam } from '@/lib/urlParams'
import { useShowMore } from '@/lib/useShowMore'
import { CELL_INPUT, CHECK, CHECK_LABEL, DetailHeader, ProductCell } from './styles'
import { VariantPicker } from './VariantPicker'
import { ScrollArea } from '@/components/ScrollArea'

interface Row {
  key: string
  variantId: string
  lotId: string | null
  name: string
  barcode: string | null
  lot: string | null
  expected: string
  counted: string | null
}

const rowKey = (variantId: string, lotId: string | null) => `${variantId}|${lotId ?? ''}`

/** Display-only difference (3 decimals are exact enough in a double for this). */
function diff(counted: string, expected: string): string {
  const d = Number(counted) - Number(expected)
  return `${d > 0 ? '+' : ''}${formatQty(d.toFixed(3))}`
}

export function CountDetailPage() {
  const { id = '' } = useParams()
  const count = useCount(id)
  if (count.isPending) return <PageSpinner />
  if (count.isError) return <ErrorState message={errorMessage(count.error)} onRetry={() => void count.refetch()} />
  // a status change (applied / cancelled) starts a fresh sheet; saved lines merge in without losing typing
  return <CountSheet key={`${count.data.id}|${count.data.status}`} count={count.data} />
}

function CountSheet({ count }: { count: Count }) {
  const me = useMe().data
  const canApply = hasPerm(me, 'stock.adjust')
  const open = count.status === 'in_progress'
  const save = useSaveCountLines(count.id)
  const apply = useApplyCount(count.id)
  const cancel = useCancelCount(count.id)
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [extra, setExtra] = useState<Row[]>([]) // found items that were not expected
  const [filter, , setFilter] = useSearchParam('q') // in the URL: a reload keeps the row filter
  const [notice, setNotice] = useState('')
  const [uncountedAsZero, setUncountedAsZero] = useState(false)
  const busy = save.isPending || apply.isPending || cancel.isPending
  const error = save.error ?? apply.error ?? cancel.error

  // unexpected finds first: a scanned extra item is visible at once, even on a long sheet
  const rows: Row[] = [
    ...extra,
    ...count.lines.map((l) => ({
      key: rowKey(l.variant_id, l.lot_id),
      variantId: l.variant_id,
      lotId: l.lot_id,
      name: l.variant_name,
      barcode: l.barcode ?? null,
      lot: l.lot ?? null,
      expected: l.expected_qty,
      counted: l.counted_qty,
    })),
  ]
  const value = (r: Row) => edits[r.key] ?? r.counted ?? ''
  const dirty = Object.keys(edits).length > 0
  useUnsavedGuard(dirty && open)
  const badRows = rows.filter((r) => r.key in edits && !QTY.test(normalizeQty(edits[r.key] ?? '')))
  const invalid = badRows.length > 0
  const uncounted = rows.filter((r) => value(r).trim() === '').length
  // typing in the filter stays instant; the (possibly long) table follows a moment later
  const f = useDeferredValue(filter.trim().toLowerCase())
  const matching = f ? rows.filter((r) => r.name.toLowerCase().includes(f) || r.barcode?.toLowerCase() === f) : rows
  const [limit, showMore] = useShowMore(f)
  const shown = matching.slice(0, limit)
  // stable, so typing in one row re-renders only that row
  const onEdit = useCallback((key: string, v: string) => setEdits((x) => ({ ...x, [key]: v })), [])

  /** A scan adds 1 to the product's counted qty. */
  const onPick = (v: Variant) => {
    const lotted = rows.filter((r) => r.variantId === v.id && r.lotId)
    if (lotted.length > 0) {
      setNotice(`${v.name}: partiyali mahsulot, sonini partiya qatoriga qo'lda kiriting`)
      setFilter(v.name)
      return
    }
    const key = rowKey(v.id, null)
    const saved = count.lines.find((l) => rowKey(l.variant_id, l.lot_id) === key)
    if (!saved) {
      setExtra((xs) =>
        xs.some((x) => x.key === key)
          ? xs
          : [
              ...xs,
              {
                key,
                variantId: v.id,
                lotId: null,
                name: v.name,
                barcode: v.barcode,
                lot: null,
                expected: '0',
                counted: null,
              },
            ],
      )
    }
    // from the latest state, not this render's: quick scans and typing in between are never lost
    setEdits((e) => {
      const current = normalizeQty(e[key] ?? saved?.counted_qty ?? '') || '0'
      return { ...e, [key]: addQty(current, 1) ?? current }
    })
    setNotice(`${v.name}: +1 (${formatTime(new Date())})`)
  }

  const lines = (): CountLineSet[] =>
    Object.entries(edits).map(([key, v]) => {
      const r = rows.find((x) => x.key === key)
      return { variant_id: r?.variantId ?? '', lot_id: r?.lotId ?? null, counted_qty: normalizeQty(v) }
    })

  const onApply = async () => {
    const msg = uncounted
      ? `${uncounted} ta qator sanalmagan va ular 0 deb hisoblanadi. Qoldiqlar tuzatilsinmi?`
      : 'Farqlar qoldiqqa tuzatish sifatida yoziladi. Davom etilsinmi?'
    if (uncounted && !uncountedAsZero) return
    const ok = await confirmAction({
      title: uncounted ? 'Sanalmaganlar 0 deb hisoblansinmi?' : 'Qoldiqlar tuzatilsinmi?',
      message: msg,
      confirmLabel: "Qo'llash",
      tone: uncounted ? 'danger' : 'primary',
    })
    if (!ok) return
    apply.mutate({ lines: lines(), uncountedAsZero })
  }

  return (
    <section aria-labelledby="count-title" className="flex flex-col gap-4">
      <DetailHeader
        crumbs={[{ label: 'Ombor', to: '/stock' }, { label: 'Inventarizatsiya', to: '/stock/counts' }, { label: count.number }]}
        title={`${count.number} · ${count.location}`}
        titleId="count-title"
        badge={<Badge tone={COUNT_STATUS_TONE[count.status]}>{COUNT_STATUS_LABEL[count.status]}</Badge>}
        meta={
          <>
            boshlangan {formatDateTime(count.created_at)}
            {count.done_at && ` · yakunlangan ${formatDateTime(count.done_at)}`}
          </>
        }
      />

      {open && (
        <Card as="div" className="grid gap-4 p-4 sm:grid-cols-2">
          <VariantPicker
            branchId={count.branch_id ?? ''}
            onPick={onPick}
            label="Skanerlash: shtrix-kod (Enter) yoki nom (+1)"
            disabled={busy}
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="count-filter" className={LABEL}>
              Qatorlarni qidirish
            </label>
            <div className="relative">
              <IconSearch size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
              <input
                id="count-filter"
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="h-12 w-full rounded-md border border-field bg-surface pr-3 pl-10 text-base text-ink focus:border-coat focus-visible:outline-offset-0"
              />
            </div>
          </div>
          {/* always mounted, so the first scan is announced too */}
          <p role="status" className="min-h-5 text-sm text-muted sm:col-span-2">
            {notice}
          </p>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <dl className="grid flex-1 grid-cols-2 gap-3 sm:max-w-md">
          <StatCard label="Qatorlar" value={rows.length} />
          <StatCard label="Sanalmagan" value={uncounted} tone={uncounted > 0 ? 'warn' : 'ok'} />
        </dl>
        <span aria-live="polite">
          {dirty && <Badge tone="warn">Saqlanmagan o'zgarishlar bor</Badge>}
        </span>
      </div>

      <ScrollArea className={WRAP}>
        <table className={TABLE}>
          <thead>
            <tr>
              <th className={TH}>Mahsulot</th>
              <th className={TH}>Partiya</th>
              <th className={`${TH} ${NUM}`}>Kutilgan</th>
              <th className={`${TH} ${NUM}`}>Sanaldi</th>
              <th className={`${TH} ${NUM}`}>Farq</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <CountRow
                key={r.key}
                rowKey={r.key}
                name={r.name}
                barcode={r.barcode}
                lot={r.lot}
                expected={r.expected}
                value={value(r)}
                open={open}
                busy={busy}
                onEdit={onEdit}
              />
            ))}
          </tbody>
        </table>
      </ScrollArea>
      <ShowMore shown={shown.length} total={matching.length} onMore={showMore} />

      {invalid && (
        // the bad rows may be filtered out or past the shown ones: say which, and offer to find them
        <p id="count-invalid" className="flex flex-wrap items-center gap-2 text-sm text-danger" aria-live="polite">
          Noto'g'ri son ({badRows.length} ta qator):{' '}
          {badRows
            .slice(0, 3)
            .map((r) => r.name)
            .join(', ')}
          {badRows.length > 3 && ' …'}
          {badRows[0] && (
            <Button variant="ghost" onClick={() => setFilter(badRows[0]?.name ?? '')}>
              Ko'rsatish
            </Button>
          )}
        </p>
      )}
      {error && <Alert>{errorMessage(error)}</Alert>}
      {open && (
        <Card as="div" className="flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              disabled={!dirty || invalid}
              aria-describedby={invalid ? 'count-invalid' : undefined}
              loading={save.isPending}
              onClick={() =>
                save.mutate(lines(), {
                  onSuccess: () => {
                    setEdits({})
                    setExtra([])
                  },
                })
              }
            >
              Saqlash
            </Button>
            {canApply && (
              <>
                <label className={CHECK_LABEL}>
                  <input
                    type="checkbox"
                    className={CHECK}
                    checked={uncountedAsZero}
                    onChange={(e) => setUncountedAsZero(e.target.checked)}
                  />
                  Sanalmaganlar = 0
                </label>
                <Button
                  icon={<IconCheck size={16} />}
                  disabled={invalid || busy || (uncounted > 0 && !uncountedAsZero)}
                  aria-describedby={invalid ? 'count-invalid' : undefined}
                  loading={apply.isPending}
                  onClick={() => void onApply()}
                >
                  Qo'llash (qoldiqni tuzatish)
                </Button>
              </>
            )}
            <Button
              variant="danger"
              className="sm:ml-auto"
              disabled={busy}
              loading={cancel.isPending}
              onClick={async () => {
                const ok = await confirmAction({
                  title: 'Inventarizatsiya bekor qilinsinmi?',
                  message: "Qoldiqlar o'zgarmaydi.",
                  confirmLabel: 'Ha, bekor qilish',
                  tone: 'danger',
                })
                if (ok) cancel.mutate()
              }}
            >
              Bekor qilish
            </Button>
          </div>
          {!canApply && (
            <p className="text-xs font-medium text-muted">
              Qo'llashni menejer tasdiqlaydi.
            </p>
          )}
          {uncounted > 0 && canApply && !uncountedAsZero && (
            <p className="text-xs text-muted">
              Qo'llash uchun hamma qatorni sanang yoki "Sanalmaganlar = 0" ni belgilang.
            </p>
          )}
        </Card>
      )}
    </section>
  )
}

const CountRow = memo(function CountRow({
  rowKey: key,
  name,
  barcode,
  lot,
  expected,
  value: v,
  open,
  busy,
  onEdit,
}: {
  rowKey: string
  name: string
  barcode: string | null
  lot: string | null
  expected: string
  value: string
  open: boolean
  busy: boolean
  onEdit: (key: string, v: string) => void
}) {
  const n = normalizeQty(v)
  const bad = n !== '' && !QTY.test(n)
  const d = n !== '' && !bad ? diff(n, expected) : ''
  const errId = `err-${key}`
  return (
    <tr>
      <td className={TD}>
        <ProductCell name={name} sub={barcode} />
      </td>
      <td className={TD}>{lot ?? '—'}</td>
      <td className={`${TD} ${NUM}`}>{formatQty(expected)}</td>
      <td className={`${TD} ${NUM}`}>
        {open ? (
          <>
            <AmountInput
              aria-label={`${name}${lot ? ` (${lot})` : ''}: sanaldi`}
              aria-invalid={bad || undefined}
              aria-describedby={bad ? errId : undefined}
              disabled={busy}
              className={`${CELL_INPUT} w-28`}
              value={v}
              onChange={(e) => onEdit(key, e.target.value)}
            />
            {bad && (
              <span id={errId} className="block text-xs text-danger">
                0 yoki musbat son
              </span>
            )}
          </>
        ) : v === '' ? (
          '—'
        ) : (
          formatQty(v)
        )}
      </td>
      <td className={`${TD} ${NUM} font-medium ${d.startsWith('-') ? 'text-danger' : d.startsWith('+') ? 'text-ok' : ''}`}>
        {d === '0' ? '' : d}
      </td>
    </tr>
  )
})
