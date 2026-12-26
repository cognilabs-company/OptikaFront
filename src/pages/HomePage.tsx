import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { CountUp } from '@/components/CountUp'
import {
  JOB_STAGES,
  LENS_BUCKETS,
  useActiveJobs,
  useBranchAccounts,
  useBranchPayments,
  useBranchRevenueToday,
  useBranchSales,
  useFailedNotifications,
  useJobCounts,
  useLensCounts,
  useOpenSessions,
  usePreorders,
  usePurchaseOrderCount,
  useSellerRanking,
  useTransferCount,
} from '@/api/dashboard'
import { errorMessage } from '@/api/errors'
import { useRegisterRows } from '@/api/settings'
import {
  IconBank,
  IconCart,
  IconChevronRight,
  IconClipboard,
  IconClock,
  IconCoins,
  IconGlasses,
  IconInbox,
  IconLens,
  IconPercent,
  IconReceipt,
  IconRegister,
  IconTruck,
  IconWallet,
} from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Badge, Card, CardHeader, EmptyState, ErrorState, PageHeader, StatCard } from '@/components/ui'
import { useBranchNames } from '@/features/accounting/helpers'
import { sumMoney } from '@/features/reports/totals'
import { NAV, navVisible } from '@/layout/nav'
import { useCurrentBranch } from '@/lib/currentBranch'
import { monthStart, todayIso } from '@/lib/dates'
import { formatDate, formatDateTime, formatMoney, formatPercent, formatQty } from '@/lib/format'
import { fromTiyin, toTiyin } from '@/lib/money'
import { canReadKpi, hasAnyPerm, hasPerm } from '@/lib/permissions'
import { ScrollArea } from '@/components/ScrollArea'
import { formatPhone } from '@/lib/phone'

/**
 * Bosh sahifa: what needs attention today in the branches ticked in the menu, by role. Every figure is a live API value;
 * a widget appears only for users whose role may read its data.
 */
export function HomePage() {
  const me = useMe().data
  const { branch, shown, shownIds } = useCurrentBranch()
  const today = todayIso()
  const canReports = hasPerm(me, 'report.read')
  const canPos = hasPerm(me, 'pos.sell')
  const canWorkshop = hasPerm(me, 'workshop.read')
  const canLenses = hasPerm(me, 'crm.reminder.read')
  const canTreasury = hasPerm(me, 'treasury.read')
  const canTransfers = hasAnyPerm(me, ['stock.read', 'transfer.manage', 'transfer.receive'])
  const canPurchase = hasPerm(me, 'purchase.read')
  const kpiAll = hasPerm(me, 'kpi.read_all')
  const canKpi = canReadKpi(me)
  const shortcuts = NAV.filter((n) => n.to !== '/' && navVisible(me, n))

  // Calm by design: at most six blocks, ordered by what the role cares about first (a manager: money and people;
  // a cashier or master: the till, ready orders, the workshop)
  const blocks: { key: string; node: ReactNode; wide?: boolean }[] = []
  if (branch) {
    const add = (ok: boolean, key: string, node: ReactNode, wide = false) => ok && blocks.push({ key, node, wide })
    if (kpiAll) {
      add(true, 'revenue', <BranchRevenueCard today={today} />, true)
      add(true, 'sellers', <SellersCard branchIds={shownIds} today={today} all />, true)
    }
    add(canPos && !kpiAll, 'till', <TillCard branchIds={shownIds} />)
    add(canPos, 'ready', <ReadyOrdersCard branchIds={shownIds} />)
    add(canWorkshop, 'workshop', <WorkshopCard branchIds={shownIds} today={today} />)
    add(canTreasury, 'treasury', <TreasuryCard branchIds={shownIds} />)
    add(canLenses, 'crm', <CallCenterCard branchIds={shownIds} />)
    add(canKpi && !kpiAll, 'sellers', <SellersCard branchIds={shownIds} today={today} all={false} />, true)
    add(canPos && kpiAll, 'till', <TillCard branchIds={shownIds} />)
  }

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader
        title={`Xush kelibsiz, ${me?.user.full_name ?? ''}`}
        subtitle={branch ? `${shown.length > 3 ? `${shown.length} ta` : shown.map((b) => b.name).join(', ')} ${shown.length > 1 ? 'filiallari' : 'filiali'} · ${formatDate(today)}` : 'Filial tanlanmagan'}
      />

      {canReports && branch && <SalesStats branchIds={shownIds} today={today} showMargin={hasPerm(me, 'cost.view')} />}

      {!canReports && branch && (canTransfers || canPurchase) && (
        <WarehouseStats branchIds={shownIds} canTransfers={canTransfers} canPurchase={canPurchase} />
      )}

      {blocks.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {blocks.slice(0, 6).map((b) => (
            <div key={b.key} className={`min-w-0 ${b.wide ? 'lg:col-span-2' : ''} [&>*]:h-full`}>
              {b.node}
            </div>
          ))}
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

function SalesStats({ branchIds, today, showMargin }: { branchIds: string[]; today: string; showMargin: boolean }) {
  const day = useBranchSales(branchIds, today, today, true)
  const month = useBranchSales(branchIds, monthStart(today), today, true)
  const money = useBranchPayments(branchIds, today, today, true)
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
  // the money cards have their own state: a failed /reports/payments must not hide the sales cards
  const paid = money.data
  const moneyDash = money.isError ? '—' : '…'
  const byMethod = paid?.by_method
    .filter((m) => m.amount !== '0.00')
    .map((m) => `${m.name} ${formatMoney(m.amount)}`)
    .join(' · ')
  const d = day.data ?? []
  const m = month.data ?? []
  const orders = (rows: typeof d) => rows.reduce((s, r) => s + r.orders, 0)
  const dash = '…'
  const net = sumMoney(d, (r) => r.net_sales)
  // several branches: their own percents can't be added up
  const margin =
    d.length <= 1
      ? d[0]?.margin_pct
      : toTiyin(net) > 0n
        ? String(Number((toTiyin(sumMoney(d, (r) => r.margin)) * 1000n) / toTiyin(net)) / 10)
        : undefined
  return (
    <section aria-label="Savdo ko'rsatkichlari" aria-busy={loading || undefined}>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          icon={<IconWallet size={18} />}
          label="Bugungi savdo"
          to={`/reports?from=${today}&to=${today}`}
          value={loading ? dash : formatMoney(net)}
          hint={loading ? undefined : `${orders(d)} ta chek (qarzga sotuv bilan)`}
        />
        <StatCard
          icon={<IconCoins size={18} />}
          tone="ok"
          label="Bugun tushgan pul"
          value={paid ? formatMoney(paid.received) : moneyDash}
          hint={
            !paid
              ? money.isError
                ? "Ma'lumot olinmadi"
                : undefined
              : [
                  byMethod || "To'lov yo'q",
                  paid.debt_payments !== '0.00' && `shundan qarz to'lovi ${formatMoney(paid.debt_payments)}`,
                  paid.refunds !== '0.00' && `qaytarilgan ${formatMoney(paid.refunds)}`,
                ]
                  .filter(Boolean)
                  .join(' · ')
          }
        />
        <StatCard
          icon={<IconClock size={18} />}
          tone="warn"
          label="Bugun qarzga"
          to="/customers"
          value={paid ? formatMoney(paid.credit) : moneyDash}
          hint={paid ? 'Pul tushmagan, mijoz qarziga yozilgan' : money.isError ? "Ma'lumot olinmadi" : undefined}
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

function WarehouseStats({
  branchIds,
  canTransfers,
  canPurchase,
}: {
  branchIds: string[]
  canTransfers: boolean
  canPurchase: boolean
}) {
  const sent = useTransferCount(branchIds, 'sent', canTransfers)
  const draft = useTransferCount(branchIds, 'draft', canTransfers)
  const confirmed = usePurchaseOrderCount(branchIds, 'confirmed', canPurchase)
  const partial = usePurchaseOrderCount(branchIds, 'partial', canPurchase)
  const poLoading = confirmed.isPending || partial.isPending
  const poError = confirmed.isError || partial.isError
  const confirmedCount = confirmed.data ?? 0
  const partialCount = partial.data ?? 0
  const poTotal = confirmedCount + partialCount
  const poTargetStatus = confirmedCount > 0 || partialCount === 0 ? 'confirmed' : 'partial'
  const poHint = poError
    ? "Ma'lumot olinmadi"
    : poLoading
      ? undefined
      : confirmedCount > 0 && partialCount > 0
        ? `Tasdiqlangan: ${confirmedCount} · Qisman: ${partialCount}`
        : partialCount > 0
          ? 'Qisman qabul qilingan'
          : 'Tasdiqlangan buyurtmalar'

  return (
    <section aria-label="Ombor vazifalari">
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {canTransfers && (
          <>
            <StatCard
              icon={<IconTruck size={18} />}
              tone={sent.data ? 'warn' : undefined}
              label="Qabul qilinadigan o'tkazmalar"
              to="/stock/transfers?status=sent"
              value={sent.isError ? '—' : sent.isPending ? '…' : <CountUp value={sent.data ?? 0} />}
              hint={sent.isError ? "Ma'lumot olinmadi" : "Yo'lda / qabul kutilmoqda"}
            />
            <StatCard
              icon={<IconClipboard size={18} />}
              label="Qoralama o'tkazmalar"
              to="/stock/transfers?status=draft"
              value={draft.isError ? '—' : draft.isPending ? '…' : <CountUp value={draft.data ?? 0} />}
              hint={draft.isError ? "Ma'lumot olinmadi" : "Jo'natilmagan o'tkazmalar"}
            />
          </>
        )}
        {canPurchase && (
          <StatCard
            icon={<IconCart size={18} />}
            tone={poTotal > 0 ? 'ok' : undefined}
            label="Kelishi kutilayotgan xaridlar"
            to={`/purchase?status=${poTargetStatus}`}
            value={poError ? '—' : poLoading ? '…' : <CountUp value={poTotal} />}
            hint={poHint}
          />
        )}
      </dl>
    </section>
  )
}

function TillCard({ branchIds }: { branchIds: string[] }) {
  const registers = useRegisterRows(branchIds)
  const branchName = useBranchNames()
  const sessions = useOpenSessions(true)
  const open = (sessions.data?.items ?? []).filter((s) => branchIds.includes(s.branch_id))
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
          <EmptyState
            compact
            icon={<IconRegister size={20} />}
            title="Ochiq smena yo'q"
            hint="Sotuvni boshlash uchun kassada smena oching"
          />
        ) : (
          <ul className="flex flex-col divide-y divide-line-soft">
            {open.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <span className="size-2 rounded-full bg-ok" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{name(s.register_id)}</p>
                  <p className="text-xs text-muted tabular-nums">
                    {branchIds.length > 1 && `${branchName(s.branch_id)} · `}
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

function ReadyOrdersCard({ branchIds }: { branchIds: string[] }) {
  const branchName = useBranchNames()
  const ready = usePreorders(branchIds, 'preorder_ready', true)
  const waiting = usePreorders(branchIds, 'preorder_open', true)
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
          <EmptyState
            compact
            icon={<IconInbox size={20} />}
            title="Tayyor buyurtma yo'q"
            hint="Ustaxona tayyorlagan oldindan buyurtmalar shu yerda chiqadi"
          />
        ) : (
          <ul className="flex flex-col divide-y divide-line-soft">
            {ready.data.items.map((o) => (
              <li key={o.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink tabular-nums">{o.number}</p>
                  <p className="truncate text-xs text-muted">
                    {branchIds.length > 1 && `${branchName(o.branch_id)} · `}
                    {o.customer_name ?? 'Mijozsiz'}
                    {o.customer_phone && ` · ${formatPhone(o.customer_phone)}`}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-ink tabular-nums">{formatMoney(fromTiyin(toTiyin(o.amount_total) - toTiyin(o.deposit_total)))}</p>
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
          <dt className="truncate text-xs text-muted" title={label}>
            {label}
          </dt>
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

function SectionLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="text-xs font-medium text-coat hover:underline">
      {children}
    </Link>
  )
}

function WorkshopCard({ branchIds, today }: { branchIds: string[]; today: string }) {
  const counts = useJobCounts(branchIds, true)
  const active = useActiveJobs(branchIds, true)
  const failed = counts.find((c) => c.isError)
  // overdue: due before today and not yet ready (the list is already without delivered/cancelled, earliest due first)
  const overdue = (active.data?.items ?? []).filter(
    (j) => j.due_date != null && j.due_date < today && j.status !== 'ready',
  )
  const capped = active.data != null && active.data.total > active.data.items.length
  return (
    <Card aria-labelledby="workshop-title">
      <CardHeader
        id="workshop-title"
        icon={<IconClipboard size={18} />}
        title="Ustaxona"
        actions={<SectionLink to="/workshop">Ustaxonaga o'tish</SectionLink>}
      />
      <div className="flex flex-col gap-4 p-4">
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
        <div className="border-t border-line-soft pt-3">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
            Kechikmoqda
            {!active.isPending && !active.isError && overdue.length > 0 && (
              <Badge tone="danger">
                {overdue.length}
                {capped && '+'}
              </Badge>
            )}
          </h3>
          {active.isError ? (
            <ErrorState message={errorMessage(active.error)} onRetry={() => void active.refetch()} />
          ) : active.isPending ? (
            <Rows />
          ) : overdue.length === 0 ? (
            <p className="text-sm text-muted">Muddati o'tgan ish yo'q</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line-soft">
              {overdue.slice(0, 4).map((j) => (
                <li key={j.id} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                  <span className="text-sm font-medium text-ink tabular-nums">{j.number}</span>
                  <span className="ml-auto text-xs text-danger tabular-nums">
                    muddat {j.due_date ? formatDate(j.due_date) : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Card>
  )
}

function CallCenterCard({ branchIds }: { branchIds: string[] }) {
  const counts = useLensCounts(branchIds, true)
  const failedMessages = useFailedNotifications(true)
  const failed = counts.find((c) => c.isError)
  return (
    <Card aria-labelledby="lens-title">
      <CardHeader
        id="lens-title"
        icon={<IconLens size={18} />}
        title="Kontakt linza eslatmalari"
        actions={<SectionLink to="/crm">Call-centerga o'tish</SectionLink>}
      />
      <div className="flex flex-col gap-3 p-4">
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
        {failedMessages.isError ? (
          <Alert>{errorMessage(failedMessages.error)}</Alert>
        ) : (
          failedMessages.data != null && (
            <p className="flex items-center gap-2 border-t border-line-soft pt-3 text-sm">
              {failedMessages.data > 0 ? (
                <Badge tone="danger">{failedMessages.data}</Badge>
              ) : (
                <Badge tone="ok">0</Badge>
              )}
              <span className="text-muted">yuborilmagan xabar</span>
              {failedMessages.data > 0 && (
                <span className="ml-auto">
                  <SectionLink to="/crm">Ko'rish</SectionLink>
                </span>
              )}
            </p>
          )
        )}
      </div>
    </Card>
  )
}

const PAY_COLUMNS = [
  { key: 'cash', label: 'Naqd' },
  { key: 'card', label: 'Karta' },
  { key: 'credit', label: 'Qarzga' },
  { key: 'other', label: 'Boshqa' },
] as const

function BranchRevenueCard({ today }: { today: string }) {
  const q = useBranchRevenueToday(today, true)
  const rows = q.data ?? []
  return (
    <Card aria-labelledby="revenue-title">
      <CardHeader
        id="revenue-title"
        icon={<IconWallet size={18} />}
        title="Bugungi tushum (filiallar)"
        actions={<SectionLink to="/commission">KPI</SectionLink>}
      />
      <div className="p-4">
        {q.isError ? (
          <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        ) : q.isPending ? (
          <Rows />
        ) : rows.length === 0 ? (
          <EmptyState
            compact
            icon={<IconWallet size={20} />}
            title="Bugun savdo yo'q"
            hint="Birinchi sotuvdan keyin filiallar bo'yicha tushum shu yerda chiqadi"
          />
        ) : (
          <ScrollArea className={WRAP}>
            <table className={`${TABLE} min-w-[32rem]`}>
              <thead>
                <tr>
                  <th className={TH}>Filial</th>
                  <th className={`${TH} ${NUM}`}>Sof savdo</th>
                  {PAY_COLUMNS.map((c) => (
                    <th key={c.key} className={`${TH} ${NUM}`}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.branch_id}>
                    <td className={`${TD} font-medium`}>{r.branch}</td>
                    <td className={`${TD} ${NUM} font-medium`}>{formatMoney(r.net_sales)}</td>
                    {PAY_COLUMNS.map((c) => (
                      <td key={c.key} className={`${TD} ${NUM}`}>
                        {formatMoney(r.payments[c.key] ?? '0')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {rows.length > 1 && (
                <tfoot>
                  <tr>
                    <td className={`${TD} font-semibold`}>Jami</td>
                    <td className={`${TD} ${NUM} font-semibold`}>{formatMoney(sumMoney(rows, (r) => r.net_sales))}</td>
                    {PAY_COLUMNS.map((c) => (
                      <td key={c.key} className={`${TD} ${NUM} font-semibold`}>
                        {formatMoney(sumMoney(rows, (r) => r.payments[c.key]))}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </ScrollArea>
        )}
      </div>
    </Card>
  )
}

function SellersCard({ branchIds, today, all }: { branchIds: string[]; today: string; all: boolean }) {
  const day = useSellerRanking(today, today, true)
  const month = useSellerRanking(monthStart(today), today, true)
  const err = day.error ?? month.error
  // with kpi.read_all the board is the shown branches; kpi.read_own already returns only the user's own row
  const inBranch = (r: { branch_id: string | null }) => !all || (r.branch_id !== null && branchIds.includes(r.branch_id))
  const todayById = new Map((day.data ?? []).map((r) => [r.employee_id, r]))
  const rows = (month.data ?? [])
    .filter(inBranch)
    .sort((a, b) => Number(b.net_sales) - Number(a.net_sales))
    .slice(0, 5)
  return (
    <Card aria-labelledby="sellers-title">
      <CardHeader
        id="sellers-title"
        icon={<IconPercent size={18} />}
        title={all ? 'Sotuvchilar reytingi' : 'Mening natijam'}
        actions={<SectionLink to="/commission">KPI</SectionLink>}
      />
      <div className="p-4">
        {err ? (
          <ErrorState
            message={errorMessage(err)}
            onRetry={() => {
              void day.refetch()
              void month.refetch()
            }}
          />
        ) : month.isPending || day.isPending ? (
          <Rows />
        ) : rows.length === 0 ? (
          <EmptyState
            compact
            icon={<IconPercent size={20} />}
            title="Natija yo'q"
            hint="Shu oy sotuvchilar savdosi bo'yicha reyting shu yerda chiqadi"
          />
        ) : (
          <ScrollArea className={WRAP}>
            <table className={`${TABLE} min-w-[28rem]`}>
              <thead>
                <tr>
                  <th className={TH}>Sotuvchi</th>
                  <th className={`${TH} ${NUM}`}>Bugun</th>
                  <th className={`${TH} ${NUM}`}>Shu oy</th>
                  <th className={`${TH} ${NUM}`}>Reja</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const hasTarget = Number(r.target) > 0 && r.target_pct != null
                  const pct = hasTarget ? Math.min(100, Math.max(0, Number(r.target_pct))) : 0
                  return (
                    <tr key={r.employee_id}>
                      <td className={`${TD} font-medium`}>{r.name}</td>
                      <td className={`${TD} ${NUM}`}>{formatMoney(todayById.get(r.employee_id)?.net_sales ?? '0')}</td>
                      <td className={`${TD} ${NUM}`}>{formatMoney(r.net_sales)}</td>
                      <td className={`${TD} ${NUM}`}>
                        {hasTarget ? (
                          <span className="inline-flex items-center justify-end gap-2">
                            <span className="h-1.5 w-12 overflow-hidden rounded-full bg-line-soft" aria-hidden="true">
                              <span
                                className={`block h-full ${pct >= 100 ? 'bg-ok' : 'bg-coat'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </span>
                            {formatPercent(r.target_pct ?? '0')}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </ScrollArea>
        )}
      </div>
    </Card>
  )
}

function TreasuryCard({ branchIds }: { branchIds: string[] }) {
  const q = useBranchAccounts(branchIds, true)
  const rows = q.data ?? []
  // balance = in so'm; balance_currency = the amount in the account's own currency (not a currency code)
  const show = (a: { balance?: string | null; balance_currency?: string | null; currency: string }) =>
    a.currency === 'UZS'
      ? a.balance == null
        ? '—'
        : formatMoney(a.balance)
      : a.balance_currency == null
        ? '—'
        : `${formatQty(a.balance_currency)} ${a.currency}`
  return (
    <Card aria-labelledby="treasury-title">
      <CardHeader
        id="treasury-title"
        icon={<IconBank size={18} />}
        title="Kassa va bank qoldiqlari"
        actions={<SectionLink to="/treasury">G'aznachilik</SectionLink>}
      />
      <div className="p-4">
        {q.isError ? (
          <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        ) : q.isPending ? (
          <Rows />
        ) : rows.length === 0 ? (
          <EmptyState
            compact
            icon={<IconBank size={20} />}
            title="Hisob yo'q"
            hint="Filialning kassa va bank hisoblari shu yerda chiqadi"
          />
        ) : (
          <ul className="flex flex-col divide-y divide-line-soft">
            {rows.slice(0, 6 * branchIds.length).map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <span className="min-w-0 flex-1 truncate text-sm text-ink">{a.name}</span>
                <span className="text-sm font-medium text-ink tabular-nums">{show(a)}</span>
              </li>
            ))}
          </ul>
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
