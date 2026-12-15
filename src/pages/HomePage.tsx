import { Link } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { CountUp } from '@/components/CountUp'
import {
  JOB_STAGES,
  LENS_BUCKETS,
  useBranchSales,
  useJobCounts,
  useLensCounts,
  useOpenSessions,
  usePreorders,
} from '@/api/dashboard'
import { errorMessage } from '@/api/errors'
import { useRegisters } from '@/api/pos'
import {
  IconChevronRight,
  IconClipboard,
  IconClock,
  IconCoins,
  IconGlasses,
  IconInbox,
  IconLens,
  IconReceipt,
  IconRegister,
  IconWallet,
} from '@/components/icons'
import { Badge, Card, CardHeader, EmptyState, ErrorState, PageHeader, StatCard } from '@/components/ui'
import { sumMoney } from '@/features/reports/totals'
import { NAV } from '@/layout/nav'
import { useCurrentBranch } from '@/lib/currentBranch'
import { monthStart, todayIso } from '@/lib/dates'
import { formatDate, formatDateTime, formatMoney, formatPercent } from '@/lib/format'
import { hasAnyPerm, hasPerm } from '@/lib/permissions'

/**
 * Bosh sahifa: what needs attention today in the chosen branch, by role. Every figure is a live API value;
 * a widget appears only for users whose role may read its data.
 */
export function HomePage() {
  const me = useMe().data
  const { branch } = useCurrentBranch()
  const today = todayIso()
  const canReports = hasPerm(me, 'report.read')
  const canPos = hasPerm(me, 'pos.sell')
  const canWorkshop = hasPerm(me, 'workshop.read')
  const canLenses = hasPerm(me, 'crm.reminder.read')
  const shortcuts = NAV.filter((n) => n.to !== '/' && hasAnyPerm(me, n.perms))

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader
        title={`Xush kelibsiz, ${me?.user.full_name ?? ''}`}
        subtitle={branch ? `${branch.name} filiali · ${formatDate(today)}` : 'Filial tanlanmagan'}
      />

      {canReports && branch && <SalesStats branchId={branch.id} today={today} showMargin={hasPerm(me, 'cost.view')} />}

      {(canPos || canWorkshop || canLenses) && branch && (
        <div className="grid gap-4 lg:grid-cols-2">
          {canPos && <TillCard branchId={branch.id} />}
          {canPos && <ReadyOrdersCard branchId={branch.id} />}
          {canWorkshop && <WorkshopCard branchId={branch.id} />}
          {canLenses && <LensCard branchId={branch.id} />}
        </div>
      )}

      {shortcuts.length > 0 && (
        <section aria-labelledby="shortcuts-title" className="flex flex-col gap-2">
          <h2 id="shortcuts-title" className="text-sm font-semibold text-ink">
            Bo'limlar
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {shortcuts.map((s) => (
              <li key={s.to}>
                <Link
                  to={s.to}
                  className="group flex items-center gap-3 rounded-lg border border-line bg-surface p-4 text-ink transition-colors hover:border-coat"
                >
                  <span className="flex size-10 items-center justify-center rounded-md bg-coat-soft text-coat">
                    <s.icon size={20} />
                  </span>
                  <span className="font-medium">{s.label}</span>
                  <IconChevronRight size={18} className="ml-auto text-muted group-hover:text-coat" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function SalesStats({ branchId, today, showMargin }: { branchId: string; today: string; showMargin: boolean }) {
  const day = useBranchSales(branchId, today, today, true)
  const month = useBranchSales(branchId, monthStart(today), today, true)
  if (day.isError || month.isError)
    return (
      <ErrorState
        message={errorMessage(day.error ?? month.error)}
        onRetry={() => {
          void day.refetch()
          void month.refetch()
        }}
      />
    )
  const loading = day.isPending || month.isPending
  const d = day.data ?? []
  const m = month.data ?? []
  const orders = (rows: typeof d) => rows.reduce((s, r) => s + r.orders, 0)
  const dash = '…'
  const margin = d[0]?.margin_pct
  return (
    <section aria-label="Savdo ko'rsatkichlari" aria-busy={loading || undefined}>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={<IconWallet size={18} />}
          label="Bugungi savdo"
          to={`/reports?from=${today}&to=${today}`}
          value={loading ? dash : formatMoney(sumMoney(d, (r) => r.net_sales))}
          hint={loading ? undefined : `${orders(d)} ta chek`}
        />
        <StatCard
          icon={<IconReceipt size={18} />}
          tone="warn"
          label="Bugungi chegirmalar"
          to={`/reports?from=${today}&to=${today}`}
          value={loading ? dash : formatMoney(sumMoney(d, (r) => r.discount))}
        />
        <StatCard
          icon={<IconCoins size={18} />}
          tone="ok"
          label="Oy boshidan savdo"
          to={`/reports?from=${monthStart(today)}&to=${today}`}
          value={loading ? dash : formatMoney(sumMoney(m, (r) => r.net_sales))}
          hint={loading ? undefined : `${orders(m)} ta chek`}
        />
        {showMargin ? (
          <StatCard
            icon={<IconCoins size={18} />}
            tone="ok"
            label="Bugungi yalpi foyda"
            to={`/reports?from=${today}&to=${today}`}
            value={loading ? dash : formatMoney(sumMoney(d, (r) => r.margin))}
            hint={!loading && margin ? `marja ${formatPercent(margin)}` : undefined}
          />
        ) : (
          <StatCard
            icon={<IconReceipt size={18} />}
            label="Oy boshidan chegirmalar"
            to={`/reports?from=${monthStart(today)}&to=${today}`}
            tone="warn"
            value={loading ? dash : formatMoney(sumMoney(m, (r) => r.discount))}
          />
        )}
      </dl>
    </section>
  )
}

function TillCard({ branchId }: { branchId: string }) {
  const registers = useRegisters(branchId)
  const sessions = useOpenSessions(true)
  const open = (sessions.data?.items ?? []).filter((s) => s.branch_id === branchId)
  const name = (id: string) => registers.data?.find((r) => r.id === id)?.name ?? 'Kassa'
  return (
    <Card aria-labelledby="till-title">
      <CardHeader
        id="till-title"
        icon={<IconRegister size={18} />}
        title="Kassalar"
        actions={
          <Link to="/pos" className="text-xs font-medium text-coat hover:underline">
            Kassaga o'tish
          </Link>
        }
      />
      <div className="p-4">
        {sessions.isError ? (
          <ErrorState message={errorMessage(sessions.error)} onRetry={() => void sessions.refetch()} />
        ) : sessions.isPending ? (
          <Rows />
        ) : open.length === 0 ? (
          <EmptyState compact icon={<IconRegister size={20} />} title="Ochiq smena yo'q" hint="Sotuvni boshlash uchun kassada smena oching" />
        ) : (
          <ul className="flex flex-col divide-y divide-line-soft">
            {open.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <span className="size-2 rounded-full bg-ok" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{name(s.register_id)}</p>
                  <p className="text-xs text-muted tabular-nums">
                    {s.number} · ochilgan {formatDateTime(s.opened_at)}
                  </p>
                </div>
                <Badge tone="ok">Ochiq</Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  )
}

function ReadyOrdersCard({ branchId }: { branchId: string }) {
  const ready = usePreorders(branchId, 'preorder_ready', true)
  const waiting = usePreorders(branchId, 'preorder_open', true)
  return (
    <Card aria-labelledby="ready-title">
      <CardHeader
        id="ready-title"
        icon={<IconGlasses size={18} />}
        title="Olib ketishga tayyor"
        actions={ready.data && ready.data.total > 0 ? <Badge tone="ok">{ready.data.total}</Badge> : undefined}
      />
      <div className="flex flex-col gap-3 p-4">
        {ready.isError ? (
          <ErrorState message={errorMessage(ready.error)} onRetry={() => void ready.refetch()} />
        ) : ready.isPending ? (
          <Rows />
        ) : ready.data.items.length === 0 ? (
          <EmptyState compact icon={<IconInbox size={20} />} title="Tayyor buyurtma yo'q" hint="Ustaxona tayyorlagan oldindan buyurtmalar shu yerda chiqadi" />
        ) : (
          <ul className="flex flex-col divide-y divide-line-soft">
            {ready.data.items.map((o) => (
              <li key={o.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink tabular-nums">{o.number}</p>
                  <p className="truncate text-xs text-muted">
                    {o.customer_name ?? 'Mijozsiz'}
                    {o.customer_phone && ` · ${o.customer_phone}`}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-ink tabular-nums">{formatMoney(o.due_amount)}</p>
                  <p className="text-xs text-muted">qoldiq</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {waiting.data && (
          <p className="flex items-center gap-2 border-t border-line-soft pt-3 text-xs text-muted">
            <IconClock size={14} />
            Tayyorlanmoqda: <span className="font-medium text-ink tabular-nums">{waiting.data.total}</span> ta buyurtma
          </p>
        )}
      </div>
    </Card>
  )
}

function CountGrid({
  items,
  cols = 'grid-cols-3',
}: {
  cols?: string
  items: { label: string; q: { data?: number; isPending: boolean; isError: boolean }; tone?: 'danger' | 'ok' }[]
}) {
  return (
    <dl className={`grid gap-2 ${cols}`}>
      {items.map(({ label, q, tone }) => (
        <div key={label} className="min-w-0 rounded-md border border-line-soft bg-paper px-3 py-2.5">
          <dt className="truncate text-xs text-muted" title={label}>{label}</dt>
          <dd
            className={`mt-0.5 text-xl font-semibold tabular-nums ${tone === 'danger' && q.data ? 'text-danger' : tone === 'ok' && q.data ? 'text-ok' : 'text-ink'}`}
          >
            {q.isError ? '—' : q.isPending ? '…' : <CountUp value={q.data ?? 0} />}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function WorkshopCard({ branchId }: { branchId: string }) {
  const counts = useJobCounts(branchId, true)
  const failed = counts.find((c) => c.isError)
  return (
    <Card aria-labelledby="workshop-title">
      <CardHeader id="workshop-title" icon={<IconClipboard size={18} />} title="Ustaxona" />
      <div className="p-4">
        {failed ? (
          <ErrorState message={errorMessage(failed.error)} onRetry={() => counts.forEach((c) => void c.refetch())} />
        ) : (
          <CountGrid
            cols="grid-cols-2 sm:grid-cols-5 lg:grid-cols-3 xl:grid-cols-5"
            items={JOB_STAGES.map((s, i) => ({
              label: s.label,
              q: counts[i] ?? { isPending: true, isError: false },
              tone: s.status === 'ready' ? 'ok' : s.status === 'out_of_stock' ? 'danger' : undefined,
            }))}
          />
        )}
      </div>
    </Card>
  )
}

function LensCard({ branchId }: { branchId: string }) {
  const counts = useLensCounts(branchId, true)
  const failed = counts.find((c) => c.isError)
  return (
    <Card aria-labelledby="lens-title">
      <CardHeader id="lens-title" icon={<IconLens size={18} />} title="Kontakt linza eslatmalari" />
      <div className="p-4">
        {failed ? (
          <ErrorState message={errorMessage(failed.error)} onRetry={() => counts.forEach((c) => void c.refetch())} />
        ) : (
          <CountGrid
            items={LENS_BUCKETS.map((b, i) => ({
              label: b.label,
              q: counts[i] ?? { isPending: true, isError: false },
              tone: b.bucket === 'overdue' ? 'danger' : undefined,
            }))}
          />
        )}
      </div>
    </Card>
  )
}

function Rows() {
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">Yuklanmoqda…</span>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-9 animate-pulse rounded-md bg-line-soft" aria-hidden="true" />
      ))}
    </div>
  )
}
