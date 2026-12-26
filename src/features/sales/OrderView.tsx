import { useBranches } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import { useOrder } from '@/api/pos'
import { useReturnsOf, useSaleMethods } from '@/api/sales'
import { Modal } from '@/components/Modal'
import { ScrollArea } from '@/components/ScrollArea'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, DefinitionList, ErrorState, PageSpinner } from '@/components/ui'
import { BlockedReceiptLink } from '@/features/pos/BlockedReceiptLink'
import { allPayments, debtLeft, hasReceipt, orderStateLabel, orderStateTone, paymentTitle } from '@/features/pos/orderLabels'
import { ReceiptButton } from '@/features/pos/ReceiptButton'
import { formatDateTime, formatMoney, formatPercent, formatQty } from '@/lib/format'
import { toMilli, toTiyin } from '@/lib/money'
import { formatPhone } from '@/lib/phone'
import { useReceiptPrinter } from '@/lib/receiptPrinter'

/**
 * One order, read-only: lines with discounts, payments, and its returns (or the sale it returns).
 * Selling, paying and refunding stay in Kassa; this is the back-office view.
 */
export function OrderView({
  orderId,
  onClose,
  onOpen,
}: {
  orderId: string
  onClose: () => void
  onOpen: (id: string) => void
}) {
  const q = useOrder(orderId)
  const o = q.data
  const printer = useReceiptPrinter()
  const methods = useSaleMethods().data ?? []
  const branches = useBranches().data ?? []
  const returns = useReturnsOf(orderId, o?.order_type === 'sale')
  const original = useOrder(o?.return_of_id ?? null)
  const method = (id: string) => methods.find((m) => m.id === id)

  return (
    <Modal open onClose={onClose} size="xl" title={o ? `Buyurtma ${o.number}` : 'Buyurtma'}>
      {q.isPending && <PageSpinner compact />}
      {q.isError && <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />}
      {o && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={orderStateTone(o)}>{orderStateLabel(o)}</Badge>
            {toTiyin(o.due_amount) > 0n && <Badge tone="warn">Qarzga yozilgan: {formatMoney(o.due_amount)}</Badge>}
            {hasReceipt(o) && <ReceiptButton order={o} printer={printer} size="sm" className="ml-auto" />}
          </div>
          {printer.blockedUrl && <BlockedReceiptLink url={printer.blockedUrl} />}
          <DefinitionList
            items={[
              { label: 'Sana', value: formatDateTime(o.completed_at ?? o.created_at) },
              { label: 'Filial', value: branches.find((b) => b.id === o.branch_id)?.name ?? '—' },
              { label: 'Sotuvchi', value: o.seller_name ?? '—' },
              {
                label: 'Mijoz',
                value: o.customer_name ? `${o.customer_name}${o.customer_phone ? ` · ${formatPhone(o.customer_phone)}` : ''}` : '—',
              },
              ...(o.doctor_name ? [{ label: 'Shifokor', value: o.doctor_name }] : []),
              ...(o.note ? [{ label: 'Izoh', value: o.note }] : []),
            ]}
          />

          <ScrollArea className={WRAP}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Mahsulot</th>
                  <th className={`${TH} ${NUM}`}>Soni</th>
                  <th className={`${TH} ${NUM}`}>Narx</th>
                  <th className={`${TH} ${NUM}`}>Chegirma</th>
                  <th className={`${TH} ${NUM}`}>Summa</th>
                </tr>
              </thead>
              <tbody>
                {o.lines.map((l) => (
                  <tr key={l.id}>
                    <td className={TD}>
                      {l.variant_name ?? '—'}
                      {l.eye && <span className="ml-1.5 text-xs text-muted">{l.eye}</span>}
                      {toMilli(l.qty_returned) > 0n && (
                        <span className="block text-xs text-warn">qaytarilgan: {formatQty(l.qty_returned)}</span>
                      )}
                    </td>
                    <td className={`${TD} ${NUM}`}>{formatQty(l.qty)}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(l.list_price)}</td>
                    <td className={`${TD} ${NUM}`}>
                      {Number(l.discount_pct) > 0 ? formatPercent(l.discount_pct) : <span className="text-muted">—</span>}
                    </td>
                    <td className={`${TD} ${NUM} font-medium`}>{formatMoney(l.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>

          <dl className="ml-auto grid w-full max-w-sm grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
            {toTiyin(o.discount_total) > 0n && (
              <>
                <dt className="text-muted">Chegirma</dt>
                <dd className="text-right tabular-nums">{formatMoney(o.discount_total)}</dd>
              </>
            )}
            <dt className="font-medium text-ink">Jami</dt>
            <dd className="text-right font-semibold tabular-nums">{formatMoney(o.amount_total)}</dd>
            {toTiyin(o.deposit_total) > 0n && (
              <>
                <dt className="text-muted">Depozit</dt>
                <dd className="text-right tabular-nums">{formatMoney(o.deposit_total)}</dd>
              </>
            )}
            <dt className="text-muted">To'langan</dt>
            <dd className="text-right tabular-nums">{formatMoney(o.paid_total)}</dd>
            {toTiyin(o.due_amount) > 0n && (
              <>
                <dt className="text-muted">Qarzga yozilgan</dt>
                <dd className="text-right tabular-nums">{formatMoney(o.due_amount)}</dd>
                <dt className="text-warn">Qarz qoldig'i</dt>
                <dd className="text-right font-medium text-warn tabular-nums">{formatMoney(debtLeft(o))}</dd>
              </>
            )}
          </dl>

          <section aria-label="To'lovlar" className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-ink">To'lovlar</h3>
            {allPayments(o).length === 0 ? (
              <p className="text-sm text-muted">To'lov yo'q.</p>
            ) : (
              <ul className="divide-y divide-line-soft rounded-lg border border-line">
                {allPayments(o).map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                    <span className="font-medium text-ink">{method(p.method_id)?.name ?? '—'}</span>
                    <span className="text-muted">{paymentTitle(p.kind, method(p.method_id)?.type)}</span>
                    <span className="text-muted">{formatDateTime(p.paid_at)}</span>
                    <span className={`ml-auto tabular-nums ${toTiyin(p.amount) < 0n ? 'text-danger' : 'text-ink'}`}>
                      {formatMoney(p.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {o.order_type === 'return' && o.return_of_id && (
            <p className="text-sm text-muted">
              Bu qaytarish hujjati. Asl sotuv:{' '}
              <button type="button" onClick={() => onOpen(o.return_of_id ?? '')} className="font-mono text-coat hover:underline">
                {original.data?.number ?? 'ochish'}
              </button>
            </p>
          )}
          {returns.data && returns.data.length > 0 && (
            <section aria-label="Qaytarishlar" className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-ink">Qaytarishlar</h3>
              <ul className="divide-y divide-line-soft rounded-lg border border-line">
                {returns.data.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                    <button type="button" onClick={() => onOpen(r.id)} className="font-mono font-medium text-coat hover:underline">
                      {r.number}
                    </button>
                    <span className="text-muted">{formatDateTime(r.completed_at ?? r.created_at)}</span>
                    {r.note && <span className="text-muted">{r.note}</span>}
                    <span className="ml-auto tabular-nums text-danger">{formatMoney(r.amount_total)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Modal>
  )
}
