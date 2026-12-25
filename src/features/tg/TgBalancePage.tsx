import { errorMessage } from '@/api/errors'
import { sellCards, useTgBalance } from '@/api/tg'
import { Card, CardHeader, ErrorState, SkeletonRows } from '@/components/ui'
import { formatMoney } from '@/lib/format'

import { TgScreen } from './TgScreen'
import { useTgPerson } from './useTgPerson'

/** What the employee has earned, on all their cards together. */
export function TgBalancePage() {
  const me = useTgPerson()
  const q = useTgBalance()
  const b = q.data
  return (
    <TgScreen title="Balans" subtitle={me.name} refreshing={q.isFetching} onRefresh={() => void q.refetch()}>
      {q.isPending ? (
        <SkeletonRows rows={4} />
      ) : !b ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : (
        <>
          <Card className="p-4">
            <p className="text-sm text-muted">Olishingiz mumkin</p>
            <p className="mt-1 text-3xl font-bold tracking-tight text-ink tabular-nums">{formatMoney(b.balance)}</p>
            {/* the server counts a seller's share at night, a master's at once */}
            {sellCards(me).length > 0 && (
              <p className="mt-2 text-sm text-muted">Sotuvdan ulushingiz har kecha hisoblanadi: bugungi sotuvlar ertaga qo'shiladi.</p>
            )}
          </Card>
          <Card>
            <dl className="divide-y divide-line-soft text-sm">
              <Sum label="Kutilmoqda" hint="ko'zoynak hali topshirilmagan" value={b.pending} />
              <Sum label="Jami hisoblangan" value={b.accrued} />
              <Sum label="Olgansiz" value={b.paid} />
            </dl>
          </Card>
          {b.by_branch.length > 1 && (
            <Card>
              <CardHeader title="Filiallar bo'yicha" />
              <dl className="divide-y divide-line-soft text-sm">
                {b.by_branch.map((r, i) => (
                  <Sum key={i} label={r.branch_name} value={r.balance} />
                ))}
              </dl>
            </Card>
          )}
        </>
      )}
    </TgScreen>
  )
}

function Sum({ label, hint, value }: { label: string; hint?: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <dt className="min-w-0 break-words text-muted">
        {label}
        {hint && <span className="block text-xs">{hint}</span>}
      </dt>
      <dd className="shrink-0 font-semibold text-ink tabular-nums">{formatMoney(value)}</dd>
    </div>
  )
}
