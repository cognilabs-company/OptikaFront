import { useEffect, useRef, useState } from 'react'

import { IconCheck, IconLens, IconMaximize, IconMinimize } from '@/components/icons'
import { ThemeToggle } from '@/components/ThemeToggle'
import { ProductThumb } from '@/features/catalog/ProductThumb'
import {
  type DisplaySnapshot,
  IDLE_SNAPSHOT,
  isSnapshotExpired,
  openDisplayBridge,
  PAID_DISPLAY_TTL_MS,
  readStoredDisplayState,
  STALE_SNAPSHOT_TTL_MS,
} from '@/features/pos/customerDisplayChannel'
import { formatDate, formatMoney, formatQty } from '@/lib/format'
import { todayIso } from '@/lib/dates'
import { toTiyin } from '@/lib/money'

const CASHIER_TTL_MS = 12_000

/** Live Tashkent clock (`HH:MM` + formatted Uzbek date). */
function useTashkentClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 10_000)
    return () => window.clearInterval(id)
  }, [])
  const shifted = new Date(now.getTime() + 5 * 60 * 60 * 1000)
  const hh = String(shifted.getUTCHours()).padStart(2, '0')
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0')
  return { time: `${hh}:${mm}`, date: formatDate(todayIso()) }
}

function useFullscreen() {
  const [active, setActive] = useState(() => Boolean(document.fullscreenElement))
  useEffect(() => {
    const onChange = () => setActive(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])
  const toggle = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => undefined)
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => undefined)
    }
  }
  return { active, toggle }
}

/** Keeps the monitor awake where the browser supports Screen Wake Lock (silent no-op otherwise). */
function useWakeLock() {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return
    let sentinel: WakeLockSentinel | null = null
    let disposed = false
    const acquire = async () => {
      if (disposed || document.visibilityState !== 'visible') return
      try {
        sentinel = await navigator.wakeLock.request('screen')
      } catch {
        // battery saver / unsupported policy: silently ignore
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void acquire()
    }
    void acquire()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', onVisibility)
      void sentinel?.release().catch(() => undefined)
    }
  }, [])
}

/**
 * Full-screen customer-facing display (`/pos/display`).
 * Placed on the second monitor of a dual-screen POS monoblock; mirrors `/pos` live via BroadcastChannel.
 * Zero auth required (never shows a login form to customers), zero ERP navigation, zero sensitive fields.
 */
export function CustomerDisplayPage() {
  const [snapshot, setSnapshot] = useState<DisplaySnapshot>(() => readStoredDisplayState() ?? IDLE_SNAPSHOT)
  const [cashierLive, setCashierLive] = useState(false)
  const [paidExpiredFor, setPaidExpiredFor] = useState<number | null>(null)
  const lastCashierSeenRef = useRef<number>(0)
  const clock = useTashkentClock()
  const fs = useFullscreen()
  useWakeLock()

  // Set clear browser tab title for the second monitor.
  useEffect(() => {
    const prev = document.title
    document.title = 'Mijoz ekrani — Optika'
    return () => {
      document.title = prev
    }
  }, [])

  // Subscribe to BroadcastChannel + storage fallback and reply to cashier heartbeats.
  // If the cashier tab goes silent for > STALE_SNAPSHOT_TTL_MS, gracefully revert to the welcome screen
  // (keeping company/branch branding so the monitor still looks intentional).
  useEffect(() => {
    const bridge = openDisplayBridge((msg) => {
      if (msg.type === 'STATE') {
        lastCashierSeenRef.current = Date.now()
        setCashierLive(true)
        setSnapshot(isSnapshotExpired(msg.payload) ? { ...IDLE_SNAPSHOT, companyName: msg.payload.companyName, branchName: msg.payload.branchName } : msg.payload)
      } else if (msg.type === 'PING') {
        lastCashierSeenRef.current = Date.now()
        setCashierLive(true)
        bridge.channel?.postMessage({ type: 'PONG' })
      } else if (msg.type === 'CLEAR') {
        setSnapshot((prev) => ({ ...IDLE_SNAPSHOT, companyName: prev.companyName, branchName: prev.branchName }))
      }
    })

    bridge.channel?.postMessage({ type: 'REQUEST_STATE' })
    const watchdog = window.setInterval(() => {
      const elapsed = Date.now() - lastCashierSeenRef.current
      if (elapsed > CASHIER_TTL_MS) {
        setCashierLive(false)
      }
      if (elapsed > STALE_SNAPSHOT_TTL_MS) {
        setSnapshot((prev) =>
          prev.mode === 'idle' || Date.now() - Math.max(lastCashierSeenRef.current, prev.sentAt) <= STALE_SNAPSHOT_TTL_MS
            ? prev
            : { ...IDLE_SNAPSHOT, companyName: prev.companyName, branchName: prev.branchName },
        )
      }
    }, 4_000)

    return () => {
      window.clearInterval(watchdog)
      bridge.close()
    }
  }, [])

  // After payment confirmation, automatically return to the calm welcome screen after PAID_DISPLAY_TTL_MS
  // so the next customer doesn't stare at the previous buyer's receipt total.
  const paidStamp = snapshot.mode === 'paid' && snapshot.paid ? snapshot.paid.completedAt : null
  useEffect(() => {
    if (paidStamp === null) return
    const remaining = Math.max(0, PAID_DISPLAY_TTL_MS - (Date.now() - paidStamp))
    const timer = window.setTimeout(() => setPaidExpiredFor(paidStamp), remaining)
    return () => window.clearTimeout(timer)
  }, [paidStamp])

  const effectiveMode =
    paidStamp !== null && paidExpiredFor === paidStamp ? 'idle' : snapshot.mode

  const companyName = snapshot.companyName || 'Optika'
  const branchName = snapshot.branchName

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-paper text-ink select-none">
      {/* Subtle ambient optical-coating glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-32 -right-32 size-[32rem] rounded-full bg-coat/10 blur-3xl" />
        <div className="absolute -bottom-32 -left-32 size-[28rem] rounded-full bg-coat/8 blur-3xl" />
      </div>

      {/* Main screen content */}
      <main className="relative z-10 flex min-h-0 flex-1 flex-col">
        {effectiveMode === 'idle' && (
          <WelcomeScreen
            companyName={companyName}
            branchName={branchName}
            time={clock.time}
            date={clock.date}
          />
        )}
        {effectiveMode === 'paid' && snapshot.paid && (
          <PaidScreen
            companyName={companyName}
            branchName={branchName}
            paid={snapshot.paid}
            customerName={snapshot.customerName}
          />
        )}
        {(effectiveMode === 'shopping' || effectiveMode === 'payment') && (
          <CartScreen
            snapshot={snapshot}
            companyName={companyName}
            branchName={branchName}
            time={clock.time}
            date={clock.date}
          />
        )}
      </main>

      {/* Discreet floating corner controls (status dot, theme toggle, fullscreen) */}
      <div className="fixed right-4 bottom-3 z-20 flex items-center gap-1.5 rounded-full border border-line/80 bg-surface/90 px-2.5 py-1 opacity-75 shadow-card backdrop-blur-md transition-opacity hover:opacity-100 focus-within:opacity-100">
        <span
          className="inline-flex items-center gap-1.5 px-1.5 text-xs font-medium text-muted"
          title={cashierLive ? 'Kassa bilan jonli ulangan' : 'Kassa oynasi kutilmoqda'}
        >
          <span
            className={`size-2 rounded-full ${cashierLive ? 'bg-ok' : 'bg-warn'}`}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">{cashierLive ? 'Jonli' : 'Kutilmoqda'}</span>
        </span>
        <span className="h-4 w-px bg-line" aria-hidden="true" />
        <ThemeToggle />
        <button
          type="button"
          onClick={fs.toggle}
          aria-label={fs.active ? "To'liq ekrandan chiqish" : "To'liq ekran"}
          title={fs.active ? "To'liq ekrandan chiqish (Esc)" : "To'liq ekran (F11)"}
          className="flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-line-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-coat"
        >
          {fs.active ? <IconMinimize size={16} /> : <IconMaximize size={16} />}
        </button>
      </div>
    </div>
  )
}

function WelcomeScreen({
  companyName,
  branchName,
  time,
  date,
}: {
  companyName: string
  branchName: string
  time: string
  date: string
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 px-6 py-12 text-center animate-rise">
      <div className="flex flex-col items-center gap-4">
        <span className="flex size-24 items-center justify-center rounded-[2rem] bg-coat text-on-coat shadow-hover">
          <IconLens size={48} />
        </span>
        <div className="flex flex-col gap-1">
          <p className="text-xl font-bold tracking-tight text-ink sm:text-2xl">{companyName}</p>
          {branchName && (
            <p className="text-sm font-medium tracking-wider text-muted uppercase">{branchName}</p>
          )}
        </div>
      </div>

      <div className="flex max-w-2xl flex-col gap-3">
        <h1 className="text-4xl font-bold tracking-tight text-ink sm:text-6xl">
          Xush kelibsiz!
        </h1>
        <p className="text-lg text-muted sm:text-2xl">
          Sizga xizmat ko'rsatishdan mamnunmiz
        </p>
      </div>

      <div className="mt-2 flex items-center gap-4 rounded-2xl border border-line bg-surface/85 px-6 py-3 shadow-card backdrop-blur-md">
        <span className="text-3xl font-bold tracking-tight text-ink tabular-nums sm:text-4xl">{time}</span>
        <span className="h-8 w-px bg-line" aria-hidden="true" />
        <span className="text-sm font-medium text-muted sm:text-base">{date}</span>
      </div>
    </div>
  )
}

function CartScreen({
  snapshot,
  companyName,
  branchName,
  time,
  date,
}: {
  snapshot: DisplaySnapshot
  companyName: string
  branchName: string
  time: string
  date: string
}) {
  const listRef = useRef<HTMLUListElement>(null)
  const highlightedKey = snapshot.lastUpdatedKey
  const isPayment = snapshot.mode === 'payment'
  const hasDiscount = toTiyin(snapshot.discountTotal) > 0n
  const totalText = formatMoney(snapshot.total)

  // Auto-scroll newest/updated item into view smoothly so the customer always sees what was just scanned.
  useEffect(() => {
    if (!highlightedKey || !listRef.current) return
    const el = listRef.current.querySelector<HTMLElement>(`[data-key="${CSS.escape(highlightedKey)}"]`)
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [highlightedKey, snapshot.lines.length])

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-4 pb-16 sm:p-6 sm:pb-16 lg:grid-cols-[minmax(0,1.55fr)_minmax(21rem,1fr)] lg:gap-6">
      {/* Left: Item list */}
      <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-card">
        <header className="flex items-center justify-between gap-4 border-b border-line-soft px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-coat text-on-coat">
              <IconLens size={20} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-ink">{companyName}</p>
              <p className="truncate text-xs text-muted">
                {[branchName, 'Sizning xaridingiz'].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="rounded-full bg-coat-soft px-3.5 py-1 text-sm font-semibold text-coat-strong tabular-nums">
              {snapshot.lines.length} xil · {formatQty(snapshot.units)} dona
            </span>
            <span className="hidden text-sm font-medium text-muted tabular-nums sm:inline">{time}</span>
          </div>
        </header>

        <ul
          ref={listRef}
          aria-label="Xarid ro'yxati"
          className="min-h-0 flex-1 divide-y divide-line-soft overflow-y-auto px-4 py-2 sm:px-6"
        >
          {snapshot.lines.map((line) => {
            const isRecent = line.key === highlightedKey
            const hasLineDiscount = toTiyin(line.discount) > 0n
            const qtyNum = Number(line.qty.replace(',', '.'))
            return (
              <li
                key={line.key}
                data-key={line.key}
                className={`flex items-center gap-4 rounded-lg px-2 py-4 transition-colors duration-500 ${
                  isRecent ? 'bg-coat-soft/65' : ''
                }`}
              >
                <ProductThumb src={line.thumbUrl} size="sm" className="size-14! rounded-lg! sm:size-16!" />
                <div className="min-w-0 flex-1">
                  <p className="text-base leading-snug font-semibold text-ink sm:text-xl">{line.name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                    {line.combination && <span>{line.combination}</span>}
                    {qtyNum > 1 && (
                      <span className="tabular-nums">
                        {line.combination ? '· ' : ''}
                        {formatMoney(line.unitPrice)} × {formatQty(line.qty)}
                      </span>
                    )}
                    {hasLineDiscount && (
                      <span className="rounded-sm bg-ok-soft px-2 py-0.5 text-xs font-semibold text-ok tabular-nums">
                        −{formatMoney(line.discount)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-4">
                  <span className="inline-flex min-w-12 items-center justify-center rounded-md bg-paper px-3 py-1.5 text-base font-bold text-ink tabular-nums sm:text-lg">
                    ×{formatQty(line.qty)}
                  </span>
                  <div className="min-w-[8rem] text-right tabular-nums sm:min-w-[10rem]">
                    <p className="text-lg font-bold text-ink sm:text-2xl">{formatMoney(line.net)}</p>
                    {hasLineDiscount && (
                      <p className="text-xs text-muted line-through sm:text-sm">{formatMoney(line.gross)}</p>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      </section>

      {/* Right: Big total panel */}
      <aside
        className={`flex flex-col justify-between gap-6 rounded-xl border bg-surface p-6 shadow-card transition-all sm:p-8 ${
          isPayment ? 'border-coat ring-4 ring-coat-soft' : 'border-line'
        }`}
      >
        <div className="flex flex-col gap-3">
          {snapshot.isPreorder && (
            <span className="inline-flex self-start rounded-full bg-warn-soft px-3.5 py-1 text-sm font-semibold text-warn">
              Oldindan buyurtma
            </span>
          )}
          {snapshot.customerName ? (
            <div className="rounded-lg border border-line-soft bg-paper px-4 py-3">
              <p className="text-xs font-medium tracking-wider text-muted uppercase">Hurmatli mijoz</p>
              <p className="mt-0.5 truncate text-lg font-semibold text-ink sm:text-xl">
                {snapshot.customerName}
              </p>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-line-soft bg-paper px-4 py-3">
              <span className="truncate text-sm font-medium text-muted">{date}</span>
              <span className="text-sm font-semibold text-ink tabular-nums">{time}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2.5 border-b border-line-soft pb-5 text-base tabular-nums sm:text-lg">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted">Mahsulotlar</span>
              <span className="font-semibold text-ink">{formatQty(snapshot.units)} dona</span>
            </div>
            {hasDiscount && (
              <>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted">Oraliq summa</span>
                  <span className="font-medium text-muted line-through">
                    {formatMoney(snapshot.grossTotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-ok">Chegirma</span>
                  <span className="rounded-sm bg-ok-soft px-2.5 py-0.5 font-bold text-ok">
                    −{formatMoney(snapshot.discountTotal)}
                  </span>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-semibold tracking-wider text-muted uppercase">
              To'lanadigan summa
            </p>
            <p
              className="leading-none font-bold tracking-tight text-ink tabular-nums"
              style={{ fontSize: totalText.length >= 16 ? 'clamp(2.25rem, 4vw, 3.5rem)' : 'clamp(2.75rem, 4.8vw, 4.5rem)' }}
            >
              {totalText}
            </p>
          </div>
        </div>

        <div
          className={`flex items-center gap-3 rounded-lg px-4 py-3.5 text-sm font-semibold sm:text-base ${
            isPayment
              ? 'bg-coat text-on-coat'
              : 'bg-paper text-muted'
          }`}
        >
          <span
            className={`size-2.5 shrink-0 rounded-full ${
              isPayment ? 'animate-pulse bg-on-coat' : 'bg-coat'
            }`}
            aria-hidden="true"
          />
          <span>
            {isPayment ? "To'lov qabul qilinmoqda…" : "Kassir xaridingizni rasmiylashtirmoqda…"}
          </span>
        </div>
      </aside>
    </div>
  )
}

function PaidScreen({
  companyName,
  branchName,
  paid,
  customerName,
}: {
  companyName: string
  branchName: string
  paid: NonNullable<DisplaySnapshot['paid']>
  customerName: string | null
}) {
  const dueTiyin = toTiyin(paid.due)
  const depositTiyin = toTiyin(paid.deposit)
  const hasDue = dueTiyin > 0n
  const hasPartialDeposit = paid.isPreorder && depositTiyin > 0n && hasDue

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center animate-rise">
      <div className="flex w-full max-w-xl flex-col items-center gap-6 overflow-hidden rounded-xl border border-line bg-surface p-8 shadow-card sm:p-12">
        <span className="flex size-24 items-center justify-center rounded-full bg-ok-soft text-ok">
          <IconCheck size={52} />
        </span>

        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-5xl">
            Rahmat!
          </h1>
          <p className="text-lg text-muted sm:text-xl">
            {customerName
              ? `${customerName}, xaridingiz uchun tashakkur`
              : 'Xaridingiz muvaffaqiyatli yakunlandi'}
          </p>
        </div>

        <div className="flex w-full flex-col gap-3 rounded-lg border border-line-soft bg-paper p-5 tabular-nums">
          <div className="flex items-center justify-between text-sm text-muted">
            <span>Chek raqami</span>
            <span className="font-mono font-semibold text-ink">{paid.number}</span>
          </div>
          <div className="flex items-baseline justify-between gap-3 border-t border-line-soft pt-3">
            <span className="text-base font-medium text-muted">Jami summa</span>
            <span className="text-2xl font-bold text-ink sm:text-3xl">{formatMoney(paid.total)}</span>
          </div>
          {hasPartialDeposit && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted">Oldindan to'lov (depozit)</span>
              <span className="font-semibold text-ok">{formatMoney(paid.deposit)}</span>
            </div>
          )}
          {hasDue && (
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-warn">
                {paid.isPreorder ? 'Qolgan summa' : 'Nasiyaga yozilgan'}
              </span>
              <span className="font-bold text-warn">{formatMoney(paid.due)}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 text-sm text-muted">
          <IconLens size={16} className="text-coat" />
          <span>Chekingizni kassirdan oling · {[companyName, branchName].filter(Boolean).join(' · ')}</span>
        </div>

        {/* Visual countdown bar returning calmly to welcome screen */}
        <div className="-mx-8 -mb-8 h-1.5 w-[calc(100%+4rem)] overflow-hidden bg-line-soft sm:-mx-12 sm:-mb-12 sm:w-[calc(100%+6rem)]">
          <div
            className="h-full bg-ok"
            style={{
              width: '100%',
              transformOrigin: 'left center',
              animation: `toast-shrink ${PAID_DISPLAY_TTL_MS}ms linear forwards`,
            }}
          />
        </div>
      </div>
    </div>
  )
}
