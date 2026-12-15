import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useAvailability } from '@/api/pos'
import {
  useCancelTransfer,
  useFillTransfer,
  useReceiveTransfer,
  useSaveTransferLines,
  useSendTransfer,
  useTransfer,
} from '@/api/stock'
import type { Me, Transfer, Variant } from '@/api/types'
import { Alert, Button, PageSpinner } from '@/components/ui'
import { QTY, addQty, normalizeQty } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'

import { TRANSFER_STATUS_LABEL } from './labels'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { formatDateTime, formatMoney, formatQty } from '@/lib/format'
import { useUnsavedGuard } from '@/lib/unsaved'
import { VariantPicker } from './VariantPicker'

const canAccess = (me: Me | null | undefined, branchId: string) =>
  Boolean(me && (me.user.is_superuser || me.branch_ids === null || me.branch_ids.includes(branchId)))

export function TransferDetailPage() {
  const { id = '' } = useParams()
  const transfer = useTransfer(id)
  if (transfer.isPending) return <PageSpinner />
  if (transfer.isError) return <Alert>{errorMessage(transfer.error)}</Alert>
  const t = transfer.data
  return (
    <section aria-labelledby="transfer-title" className="flex flex-col gap-4">
      <div>
        <Link to="/stock/transfers" className="text-sm text-coat underline">
          ← O'tkazmalar
        </Link>
        <h2 id="transfer-title" className="mt-1 text-lg font-semibold text-ink">
          {t.number}: {t.from_branch} → {t.to_branch}
        </h2>
        <p className="text-sm text-muted">
          {TRANSFER_STATUS_LABEL[t.status]} · yaratilgan {formatDateTime(t.created_at)}
          {t.sent_at && ` · jo'natilgan ${formatDateTime(t.sent_at)}`}
          {t.received_at && ` · qabul qilingan ${formatDateTime(t.received_at)}`}
          {t.amount_at_cost != null && ` · tannarxda ${formatMoney(t.amount_at_cost)}`}
        </p>
      </div>
      {t.status === 'draft' ? (
        <DraftLines key={t.id} t={t} />
      ) : t.status === 'sent' ? (
        <SentTransfer key={t.id} t={t} />
      ) : (
        <ClosedLines t={t} />
      )}
    </section>
  )
}

interface Row {
  variantId: string
  name: string
  barcode: string | null
  qty: string
}

function DraftLines({ t }: { t: Transfer }) {
  const me = useMe().data
  const canManage = hasPerm(me, 'transfer.manage') && canAccess(me, t.from_branch_id)
  const initial: Row[] = t.lines.map((l) => ({
    variantId: l.variant_id,
    name: l.variant_name,
    barcode: l.barcode ?? null,
    qty: formatQty(l.qty),
  }))
  // local edits remember which server version they started from: a change by someone else never silently
  // replaces them (nor gets silently overwritten): the user is told and chooses
  const serverSig = JSON.stringify(t.lines.map((l) => [l.variant_id, l.qty]))
  const [local, setLocal] = useState<{ base: string; rows: Row[] } | null>(null)
  // compared normalised: "2.50" after saving "2.5" is not an unsaved change
  const norm = (rs: Row[]) => JSON.stringify(rs.map((r) => [r.variantId, addQty(normalizeQty(r.qty), 0) ?? r.qty]))
  const differs = (l: { rows: Row[] } | null): l is { base: string; rows: Row[] } =>
    l !== null && norm(l.rows) !== norm(initial)
  const dirty = differs(local)
  const rows = dirty ? local.rows : initial
  // edits that equal the server again count as none: the next edit starts from the current server lines
  const setRows = (fn: (rs: Row[]) => Row[]) =>
    setLocal((l) => (differs(l) ? { base: l.base, rows: fn(l.rows) } : { base: serverSig, rows: fn(initial) }))
  const save = useSaveTransferLines(t.id)
  const fill = useFillTransfer(t.id)
  const send = useSendTransfer(t.id)
  const cancel = useCancelTransfer(t.id)
  const avail = useAvailability(
    t.from_branch_id,
    rows.map((r) => r.variantId),
  )
  const busy = save.isPending || fill.isPending || send.isPending || cancel.isPending
  const error = save.error ?? fill.error ?? send.error ?? cancel.error
  // not while our own save is landing: the server's answer then differs from `base` for a moment
  const conflict = dirty && local.base !== serverSig && !save.isPending
  useUnsavedGuard(dirty)
  const qtyOk = (q: string) => QTY.test(normalizeQty(q)) && Number(normalizeQty(q)) > 0
  const valid = rows.every((r) => qtyOk(r.qty))

  const add = (v: Variant) =>
    setRows((rs) =>
      rs.some((r) => r.variantId === v.id)
        ? rs.map((r) => (r.variantId === v.id ? { ...r, qty: addQty(r.qty, 1) ?? r.qty } : r))
        : [...rs, { variantId: v.id, name: v.name, barcode: v.barcode, qty: '1' }],
    )

  return (
    <div className="flex flex-col gap-4">
      {conflict && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-lg border border-warn-line bg-warn-soft p-3 text-sm text-warn"
        >
          <span>
            Bu o'tkazmani boshqa foydalanuvchi o'zgartirdi. Saqlasangiz, uning o'zgarishlari sizniki bilan almashadi.
          </span>
          <Button variant="secondary" onClick={() => setLocal(null)}>
            Uning variantini yuklash
          </Button>
        </div>
      )}
      {canManage && <VariantPicker branchId={t.from_branch_id} onPick={add} disabled={busy} />}
      {rows.length === 0 ? (
        <p className="text-sm text-muted">Hali mahsulot qo'shilmagan</p>
      ) : (
        <div className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Mahsulot</th>
                <th className={`${TH} ${NUM}`}>{t.from_branch}da bor</th>
                <th className={TH}>Jo'natiladi</th>
                <th className={TH}>
                  <span className="sr-only">Amallar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const have = avail.data?.[r.variantId]
                const bad = !qtyOk(r.qty)
                const short = have != null && !bad && Number(normalizeQty(r.qty)) > Number(have)
                return (
                  <tr key={r.variantId}>
                    <td className={TD}>
                      {r.name}
                      <span className="block text-xs text-muted">{r.barcode ?? ''}</span>
                    </td>
                    <td className={`${TD} ${NUM}`}>{have != null ? formatQty(have) : '—'}</td>
                    <td className={TD}>
                      {canManage ? (
                        <input
                          aria-label={`${r.name}: soni`}
                          aria-invalid={bad || undefined}
                          aria-describedby={bad ? `err-${r.variantId}` : undefined}
                          inputMode="decimal"
                          disabled={busy}
                          className="w-24 rounded-md border border-field px-2 py-1 aria-invalid:border-danger"
                          value={r.qty}
                          onChange={(e) =>
                            setRows((rs) =>
                              rs.map((x) => (x.variantId === r.variantId ? { ...x, qty: e.target.value } : x)),
                            )
                          }
                        />
                      ) : (
                        formatQty(r.qty)
                      )}
                      {bad && (
                        <span id={`err-${r.variantId}`} className="block text-xs text-danger">
                          Musbat son
                        </span>
                      )}
                      {short && <span className="block text-xs text-warn">Qoldiqdan ko'p</span>}
                    </td>
                    <td className={TD}>
                      {canManage && (
                        <Button
                          variant="ghost"
                          aria-label={`${r.name}: o'chirish`}
                          disabled={busy}
                          onClick={() => setRows((rs) => rs.filter((x) => x.variantId !== r.variantId))}
                        >
                          ✕
                        </Button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {error && <Alert>{errorMessage(error)}</Alert>}
      {canManage && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            disabled={!dirty || !valid || busy}
            loading={save.isPending}
            onClick={() =>
              save.mutate(
                rows.map((r) => ({ variant_id: r.variantId, qty: normalizeQty(r.qty) })),
                { onSuccess: () => setLocal(null) },
              )
            }
          >
            Saqlash
          </Button>
          <Button
            variant="secondary"
            disabled={dirty || busy}
            loading={fill.isPending}
            onClick={() =>
              window.confirm(`${t.from_branch}dagi barcha qoldiq o'tkazmaga qo'shilsinmi?`) && fill.mutate(undefined)
            }
          >
            Ombordagi hammasini qo'shish
          </Button>
          <Button
            disabled={dirty || busy || rows.length === 0}
            loading={send.isPending}
            onClick={() =>
              window.confirm(`Tovarlar ${t.from_branch}dan chiqib, yo'lga (tranzit) o'tadi. Jo'natilsinmi?`) &&
              send.mutate(undefined)
            }
          >
            Jo'natish
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            loading={cancel.isPending}
            onClick={() => window.confirm("O'tkazma bekor qilinsinmi?") && cancel.mutate(undefined)}
          >
            Bekor qilish
          </Button>
          {dirty && <span className="text-sm text-warn">Jo'natishdan oldin saqlang</span>}
        </div>
      )}
    </div>
  )
}

function SentTransfer({ t }: { t: Transfer }) {
  const me = useMe().data
  const canReceive = hasPerm(me, 'transfer.receive') && canAccess(me, t.to_branch_id)
  const canCancel = hasPerm(me, 'transfer.manage') && canAccess(me, t.from_branch_id)
  const [got, setGot] = useState<Record<string, string>>(() =>
    Object.fromEntries(t.lines.map((l) => [l.id, formatQty(l.qty)])),
  )
  const receive = useReceiveTransfer(t.id)
  const cancel = useCancelTransfer(t.id)
  const busy = receive.isPending || cancel.isPending
  const error = receive.error ?? cancel.error
  const val = (lineId: string) => normalizeQty(got[lineId] ?? '')
  const valid = t.lines.every((l) => QTY.test(val(l.id)) && Number(val(l.id)) <= Number(l.qty))
  const short = t.lines.filter((l) => Number(val(l.id)) < Number(l.qty))

  const onReceive = () => {
    const msg = short.length
      ? `${short.length} ta qatorda kam keldi: kamomad yo'qotish sifatida yoziladi. Qabul qilinsinmi?`
      : "Hamma tovar to'liq qabul qilinsinmi?"
    if (!window.confirm(msg)) return
    receive.mutate({ lines: t.lines.map((l) => ({ line_id: l.id, qty_received: val(l.id) || '0' })) })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className={WRAP}>
        <table className={TABLE}>
          <thead>
            <tr>
              <th className={TH}>Mahsulot</th>
              <th className={`${TH} ${NUM}`}>Jo'natilgan</th>
              {canReceive && <th className={TH}>Keldi</th>}
            </tr>
          </thead>
          <tbody>
            {t.lines.map((l) => {
              const v = got[l.id] ?? ''
              const bad = !QTY.test(val(l.id)) || Number(val(l.id)) > Number(l.qty)
              return (
                <tr key={l.id}>
                  <td className={TD}>
                    {l.variant_name}
                    <span className="block text-xs text-muted">{l.barcode ?? ''}</span>
                  </td>
                  <td className={`${TD} ${NUM}`}>{formatQty(l.qty)}</td>
                  {canReceive && (
                    <td className={TD}>
                      <input
                        aria-label={`${l.variant_name}: keldi`}
                        aria-invalid={bad || undefined}
                        aria-describedby={bad ? `err-${l.id}` : undefined}
                        inputMode="decimal"
                        disabled={busy}
                        className="w-24 rounded-md border border-field px-2 py-1 aria-invalid:border-danger"
                        value={v}
                        onChange={(e) => setGot((g) => ({ ...g, [l.id]: e.target.value }))}
                      />
                      {bad && (
                        <span id={`err-${l.id}`} className="block text-xs text-danger">
                          0 dan {formatQty(l.qty)} gacha
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {!canReceive && <p className="text-sm text-muted">Tovar yo'lda: {t.to_branch} qabul qilishi kutilmoqda.</p>}
      {error && <Alert>{errorMessage(error)}</Alert>}
      <div className="flex flex-wrap gap-3">
        {canReceive && (
          <Button disabled={!valid || busy} loading={receive.isPending} onClick={onReceive}>
            Qabul qilish
          </Button>
        )}
        {canCancel && (
          <Button
            variant="ghost"
            disabled={busy}
            loading={cancel.isPending}
            onClick={() =>
              window.confirm(`O'tkazma bekor qilinsinmi? Tovar ${t.from_branch}ga qaytadi.`) && cancel.mutate(undefined)
            }
          >
            Bekor qilish
          </Button>
        )}
      </div>
    </div>
  )
}

function ClosedLines({ t }: { t: Transfer }) {
  return (
    <div className={WRAP}>
      <table className={TABLE}>
        <thead>
          <tr>
            <th className={TH}>Mahsulot</th>
            <th className={`${TH} ${NUM}`}>Jo'natilgan</th>
            <th className={`${TH} ${NUM}`}>Qabul qilingan</th>
          </tr>
        </thead>
        <tbody>
          {t.lines.map((l) => {
            const lost = l.qty_received != null && Number(l.qty_received) < Number(l.qty)
            return (
              <tr key={l.id}>
                <td className={TD}>{l.variant_name}</td>
                <td className={`${TD} ${NUM}`}>{formatQty(l.qty)}</td>
                <td className={`${TD} ${NUM} ${lost ? 'text-danger' : ''}`}>
                  {l.qty_received != null ? formatQty(l.qty_received) : '—'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
