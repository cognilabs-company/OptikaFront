import { useNavigate } from 'react-router-dom'

import { errorMessage } from '@/api/errors'
import { useCancelDraft, useSessionDrafts } from '@/api/pos'
import type { Order } from '@/api/types'
import { IconClock, IconTrash } from '@/components/icons'
import { Alert, Badge, Button, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { useCart } from '@/features/pos/cartStore'
import { useResumeCart } from '@/features/pos/resumeCart'
import { formatDateTimeShort, formatMoney } from '@/lib/format'

import { askConfirm } from '../telegram'
import { TgScreen } from '../TgScreen'
import { useTgPos } from './useTgPos'

/** Sales begun and not paid, from every device on this shift: what was on the till when its internet went down. */
export function TgHeld() {
  const { register, session } = useTgPos()
  const navigate = useNavigate()
  const drafts = useSessionDrafts(session.id)
  const cancel = useCancelDraft(session.id)
  const toSale = () => void navigate('/tg-staff/pos')
  const { resumeCart, resumingId, error } = useResumeCart(register, session, toSale)
  const cartDraft = useCart((s) => s.draft?.id)
  const items = (drafts.data?.items ?? []).filter((o) => o.id !== cartDraft) // the cart's own is on the Sale screen
  const busy = cancel.isPending || resumingId !== null

  const onCancel = async (o: Order) => {
    if (await askConfirm('Sotuv bekor qilinsinmi?', `${o.number}: ${formatMoney(o.amount_total)}`, 'Ha, bekor qilish'))
      cancel.mutate(o.id)
  }

  return (
    <TgScreen
      title="Kutishda"
      subtitle="To'lanmagan sotuvlar"
      refreshing={drafts.isFetching}
      onRefresh={() => void drafts.refetch()}
    >
      {(error ?? cancel.error) && <Alert>{error ?? errorMessage(cancel.error)}</Alert>}
      {drafts.isPending ? (
        <SkeletonRows rows={4} />
      ) : !drafts.data ? (
        <ErrorState message={errorMessage(drafts.error)} onRetry={() => void drafts.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<IconClock size={22} />}
          title="Kutayotgan sotuv yo'q"
          hint="Kompyuterda kutishga qo'yilgan savat shu yerda chiqadi"
        />
      ) : (
        <ul className="flex flex-col gap-2.5" aria-label="To'lanmagan sotuvlar">
          {items.map((o) => (
            <li key={o.id} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-3.5 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold break-words text-ink">{o.hold_label || o.customer_name || o.lines[0]?.variant_name}</p>
                  <p className="text-xs text-muted tabular-nums">
                    {formatDateTimeShort(o.created_at)} · {o.lines.length} xil · {o.number}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <strong className="font-semibold whitespace-nowrap text-ink tabular-nums">{formatMoney(o.amount_total)}</strong>
                  {!o.held_at && <Badge tone="warn">Tugatilmagan</Badge>}
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  size="lg"
                  className="h-12 flex-1 touch-manipulation"
                  loading={resumingId === o.id}
                  disabled={busy && resumingId !== o.id}
                  onClick={() => (o.held_at ? void resumeCart(o) : void navigate(`/tg-staff/pos/pay/${o.id}`))}
                >
                  {o.held_at ? 'Davom ettirish' : "To'lash"}
                </Button>
                <Button
                  size="lg"
                  variant="secondary"
                  className="size-12 shrink-0 touch-manipulation px-0 text-danger!"
                  aria-label={`${o.number}: bekor qilish`}
                  disabled={busy}
                  onClick={() => void onCancel(o)}
                >
                  <IconTrash size={18} />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </TgScreen>
  )
}
