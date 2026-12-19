import { useIsMutating } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { errorMessage } from '@/api/errors'
import { ORDERS_PAGE, checkoutKey, useDoctors, useOrders } from '@/api/pos'
import type { OrderFilter } from '@/api/pos'
import type { Order, Register, Session } from '@/api/types'
import { useMasters } from '@/api/workshop'
import { DateField } from '@/components/DateField'
import { Modal } from '@/components/Modal'
import { Pager } from '@/components/Pager'
import { Popover } from '@/components/Popover'
import { Select } from '@/components/Select'
import { IconChevronDown, IconClock, IconClose, IconReceipt, IconSearch, IconUsers, IconWallet, IconWrench } from '@/components/icons'
import { Alert, Badge, Button, Checkbox, EmptyState, ErrorState, FIELD, LABEL, SkeletonRows } from '@/components/ui'
import { OrderDetail } from '@/features/pos/OrderDetail'
import { OrdersGroupedView } from '@/features/pos/OrdersGroupedView'
import { Segmented } from '@/components/Segmented'
import { orderStateLabel, orderStateTone } from '@/features/pos/orderLabels'
import { monthStart, todayIso, weekStart } from '@/lib/dates'
import { formatDateTimeShort, formatMoney } from '@/lib/format'
import { useDebounce } from '@/lib/useDebounce'
import { useUi } from '@/stores/ui'

const VIEWS: { id: OrderFilter['view']; label: string }[] = [
  { id: 'all', label: 'Hammasi' },
  { id: 'preorders', label: 'Oldindan buyurtmalar' },
]

type PeriodKey = 'all' | 'today' | 'week' | 'month' | 'custom'
const PERIODS: { id: PeriodKey; label: string }[] = [
  { id: 'all', label: 'Hammasi' },
  { id: 'today', label: 'Bugun' },
  { id: 'week', label: 'Shu hafta' },
  { id: 'month', label: 'Shu oy' },
  { id: 'custom', label: 'Maxsus' },
]

const QUICK_LINKS = [
  { to: '/sales/sessions', label: 'Sessiyalar', icon: IconClock },
  { to: '/sales/payments', label: "To'lovlar", icon: IconWallet },
  { to: '/workshop', label: 'Ustaxona', icon: IconWrench },
  { to: '/customers', label: 'Mijozlar', icon: IconUsers },
] as const

function QuickSectionsMenu() {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!triggerRef.current?.contains(t) && !panelRef.current?.contains(t)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="ml-auto shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-10 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors hover:border-field hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat"
      >
        <span>Bo'limlar</span>
        <IconChevronDown size={16} className={`text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <Popover anchor={triggerRef} panelRef={panelRef} open={open} align="end" minWidth={200}>
        <nav aria-label="Buyurtmalar bo'limlari" className="flex flex-col p-1">
          {QUICK_LINKS.map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className="flex min-h-10 items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-coat-soft hover:text-coat-strong focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-coat"
              >
                <Icon size={16} className="text-coat" />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>
      </Popover>
    </div>
  )
}

const FAV_KEY = 'optika:pos-order-favorites'

interface SavedOrderFilter {
  id: string
  name: string
  view: OrderFilter['view']
  period: PeriodKey
  customFrom: string
  customTo: string
  methodId: string
  doctorId: string
  masterId: string
  hasDebt: boolean
  hasNote: boolean
  groupBy: string
}

function loadFavorites(): SavedOrderFilter[] {
  try {
    const raw = window.localStorage.getItem(FAV_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as SavedOrderFilter[]) : []
  } catch {
    return []
  }
}

function saveFavorites(list: SavedOrderFilter[]) {
  try {
    window.localStorage.setItem(FAV_KEY, JSON.stringify(list))
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

function periodRange(p: PeriodKey, customFrom: string, customTo: string): { dateFrom?: string; dateTo?: string } {
  if (p === 'all') return {}
  if (p === 'custom') return { dateFrom: customFrom || undefined, dateTo: customTo || undefined }
  const today = todayIso()
  if (p === 'today') return { dateFrom: today, dateTo: today }
  if (p === 'week') return { dateFrom: weekStart(today), dateTo: today }
  return { dateFrom: monthStart(today), dateTo: today }
}

/** Orders after the sale: find one (number, customer, phone), then pay the rest, hand over, refund or cancel. */
export function OrdersView({
  register,
  session,
  initialQuery = '',
  onResell,
  onGoToSale,
}: {
  register: Register
  session: Session
  initialQuery?: string
  onResell?: (order: Order, lines: { line_id: string; qty: string }[]) => void
  onGoToSale?: () => void
}) {
  const id = useId()
  const posMode = useUi((s) => s.posMode)
  const [text, setText] = useState(initialQuery)
  const q = useDebounce(text.trim(), 300)
  // while money moves for the open order, it stays open (its result and receipt link must not be lost)
  const busy = useIsMutating({ mutationKey: checkoutKey }) > 0
  const [view, setView] = useState<OrderFilter['view']>('all')
  const [period, setPeriod] = useState<PeriodKey>('all')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [methodId, setMethodId] = useState('')
  const [doctorId, setDoctorId] = useState('')
  const [masterId, setMasterId] = useState('')
  const [hasDebt, setHasDebt] = useState(false)
  const [hasNote, setHasNote] = useState(false)
  const [groupBy, setGroupBy] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [favorites, setFavorites] = useState<SavedOrderFilter[]>(() => loadFavorites())
  const [favName, setFavName] = useState('')
  const [offset, setOffset] = useState(0)

  const addFavorite = () => {
    const name = favName.trim()
    if (!name) return
    const next: SavedOrderFilter[] = [
      ...favorites,
      {
        id: `${Date.now()}`,
        name,
        view,
        period,
        customFrom,
        customTo,
        methodId,
        doctorId,
        masterId,
        hasDebt,
        hasNote,
        groupBy,
      },
    ]
    setFavorites(next)
    saveFavorites(next)
    setFavName('')
  }

  const applyFavorite = (f: SavedOrderFilter) => {
    setView(f.view)
    setPeriod(f.period)
    setCustomFrom(f.customFrom)
    setCustomTo(f.customTo)
    setMethodId(f.methodId)
    setDoctorId(f.doctorId)
    setMasterId(f.masterId)
    setHasDebt(f.hasDebt)
    setHasNote(f.hasNote)
    setGroupBy(f.groupBy)
    setOffset(0)
  }

  const removeFavorite = (fid: string) => {
    const next = favorites.filter((x) => x.id !== fid)
    setFavorites(next)
    saveFavorites(next)
  }
  const [selected, setSelected] = useState<string | null>(null)
  const detailRef = useRef<HTMLElement>(null)
  const selectOrder = (id: string) => {
    setSelected(id)
    requestAnimationFrame(() => {
      detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }
  const doctors = useDoctors(register.branch_id)
  const masters = useMasters(register.branch_id)
  const extraCount = [methodId, doctorId, masterId, groupBy, hasDebt ? '1' : '', hasNote ? '1' : ''].filter(Boolean).length
  const range = periodRange(period, customFrom, customTo)
  const baseFilter = {
    branchId: register.branch_id,
    q,
    view,
    ...range,
    methodId: methodId || undefined,
    doctorId: doctorId || undefined,
    masterId: masterId || undefined,
    hasDebt: hasDebt ? true : undefined,
    hasNote: hasNote ? true : undefined,
  }
  const list = useOrders({ ...baseFilter, offset })

  const handlePickGroup = (node: { type: string; id: string | null; label: string }) => {
    if (node.type === 'day' && node.id) {
      setPeriod('custom')
      setCustomFrom(node.id)
      setCustomTo(node.id)
    } else if (node.type === 'doctor' && node.id) {
      setDoctorId(node.id)
    } else if (node.type === 'master' && node.id) {
      setMasterId(node.id)
    } else if (node.type === 'method' && node.id) {
      setMethodId(node.id)
    }
    setGroupBy('')
    setOffset(0)
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <section aria-labelledby={`${id}-h`} className="flex min-w-0 flex-col gap-3">
        <h2 id={`${id}-h`} className="sr-only">
          Buyurtmalar ro'yxati
        </h2>
        <div className="flex flex-col gap-2.5">
          <div className="flex items-end gap-2">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <label htmlFor={`${id}-q`} className={LABEL}>
                Qidirish: raqam, mijoz yoki telefon
              </label>
              <div className="relative">
                <IconSearch
                  size={16}
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
                />
                <input
                  id={`${id}-q`}
                  type="search"
                  name="order-q"
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value)
                    setOffset(0)
                  }}
                  autoComplete="off"
                  spellCheck={false}
                  className={`${FIELD} pl-9`}
                />
              </div>
            </div>
            <QuickSectionsMenu />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="max-w-full overflow-x-auto">
              <Segmented
                legend="Davr"
                name={`${id}-period`}
                options={PERIODS}
                value={period}
                size={posMode ? 'md' : 'sm'}
                onChange={(p) => {
                  setPeriod(p)
                  setOffset(0)
                }}
              />
            </div>
            <Segmented
              legend="Turi"
              name={`${id}-view`}
              options={VIEWS}
              value={view}
              size={posMode ? 'md' : 'sm'}
              onChange={(v) => {
                setView(v)
                setOffset(0)
              }}
            />
            <Button
              variant={extraCount > 0 ? 'primary' : 'secondary'}
              onClick={() => setFiltersOpen(true)}
              className={`ml-auto shrink-0 touch-manipulation ${posMode ? 'h-11 px-4 text-sm font-semibold' : 'h-10'}`}
            >
              Filtrlar{extraCount > 0 ? ` (${extraCount})` : ''}
            </Button>
          </div>
          {extraCount > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {groupBy && (
                <Badge tone="coat">
                  Guruh: {groupBy === 'month,day' ? 'Oy → Kun' : groupBy === 'doctor' ? 'Shifokor' : groupBy === 'master' ? 'Usta' : "To'lov usuli"}
                </Badge>
              )}
              {methodId && (
                <Badge tone="neutral">
                  {register.methods.find((m) => m.id === methodId)?.name ?? "To'lov turi"}
                </Badge>
              )}
              {doctorId && (
                <Badge tone="neutral">
                  {doctors.data?.find((d) => d.id === doctorId)?.full_name ?? 'Shifokor'}
                </Badge>
              )}
              {masterId && (
                <Badge tone="neutral">
                  {masters.data?.find((m) => m.id === masterId)?.full_name ?? 'Usta'}
                </Badge>
              )}
              {hasDebt && <Badge tone="warn">Qarzi bor</Badge>}
              {hasNote && <Badge tone="neutral">Izohi bor</Badge>}
              <button
                type="button"
                onClick={() => {
                  setMethodId('')
                  setDoctorId('')
                  setMasterId('')
                  setHasDebt(false)
                  setHasNote(false)
                  setGroupBy('')
                  setOffset(0)
                }}
                className="px-2 py-0.5 text-xs font-medium text-danger hover:underline"
              >
                Tozalash
              </button>
            </div>
          )}
          {period === 'custom' && (
            <div className="grid grid-cols-2 gap-2">
              <DateField
                label="Dan"
                value={customFrom}
                onChange={(v) => {
                  setCustomFrom(v)
                  setOffset(0)
                }}
              />
              <DateField
                label="Gacha"
                value={customTo}
                onChange={(v) => {
                  setCustomTo(v)
                  setOffset(0)
                }}
              />
            </div>
          )}
          <Modal
            open={filtersOpen}
            onClose={() => setFiltersOpen(false)}
            title="Buyurtma filtrlari"
            size="md"
            footer={
              <>
                <Button
                  variant="ghost"
                  disabled={extraCount === 0}
                  onClick={() => {
                    setMethodId('')
                    setDoctorId('')
                    setMasterId('')
                    setHasDebt(false)
                    setHasNote(false)
                    setGroupBy('')
                    setOffset(0)
                  }}
                  className="mr-auto text-danger hover:bg-danger-soft disabled:text-muted"
                >
                  Hammasini tozalash
                </Button>
                <Button size="lg" onClick={() => setFiltersOpen(false)}>
                  Tayyor
                </Button>
              </>
            }
          >
            <div className="flex flex-col gap-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  label="To'lov turi"
                  value={methodId}
                  onChange={(v) => {
                    setMethodId(v)
                    setOffset(0)
                  }}
                  options={[
                    { value: '', label: 'Hammasi' },
                    ...register.methods.map((m) => ({ value: m.id, label: m.name })),
                  ]}
                />
                <Select
                  label="Guruhlash"
                  value={groupBy}
                  onChange={setGroupBy}
                  options={[
                    { value: '', label: "Yo'q (oddiy ro'yxat)" },
                    { value: 'month,day', label: 'Oy → Kun' },
                    { value: 'doctor', label: 'Shifokor' },
                    { value: 'master', label: 'Usta' },
                    { value: 'method', label: "To'lov usuli" },
                  ]}
                />
                <Select
                  label="Shifokor"
                  value={doctorId}
                  onChange={(v) => {
                    setDoctorId(v)
                    setOffset(0)
                  }}
                  options={[
                    { value: '', label: 'Hammasi' },
                    ...(doctors.data ?? []).map((d) => ({ value: d.id, label: d.full_name })),
                  ]}
                />
                <Select
                  label="Usta"
                  value={masterId}
                  onChange={(v) => {
                    setMasterId(v)
                    setOffset(0)
                  }}
                  options={[
                    { value: '', label: 'Hammasi' },
                    ...(masters.data ?? []).map((m) => ({ value: m.id, label: m.full_name })),
                  ]}
                />
              </div>

              <div className="flex flex-wrap gap-6 rounded-md border border-line-soft bg-paper/50 p-3.5">
                <Checkbox
                  label="Faqat qarzi borlar"
                  checked={hasDebt}
                  onChange={(e) => {
                    setHasDebt(e.target.checked)
                    setOffset(0)
                  }}
                />
                <Checkbox
                  label="Faqat izohi borlar"
                  checked={hasNote}
                  onChange={(e) => {
                    setHasNote(e.target.checked)
                    setOffset(0)
                  }}
                />
              </div>

              <div className="flex flex-col gap-3 border-t border-line-soft pt-4">
                <span className={LABEL}>Sevimlilar (saqlangan filtrlar)</span>
                {favorites.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {favorites.map((f) => (
                      <span
                        key={f.id}
                        className="inline-flex items-center gap-1.5 rounded-md border border-line bg-paper pl-3 pr-1.5 py-1.5 text-sm"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            applyFavorite(f)
                            setFiltersOpen(false)
                          }}
                          className="font-medium text-ink hover:text-coat"
                        >
                          {f.name}
                        </button>
                        <button
                          type="button"
                          aria-label={`${f.name}: o'chirish`}
                          onClick={() => removeFavorite(f.id)}
                          className="rounded-sm p-1 text-muted hover:bg-line-soft hover:text-danger"
                        >
                          <IconClose size={14} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    value={favName}
                    onChange={(e) => setFavName(e.target.value)}
                    placeholder="Masalan: Qarzi bor cheklar…"
                    className={`${FIELD} min-w-0 flex-1`}
                  />
                  <Button variant="secondary" disabled={!favName.trim()} onClick={addFavorite}>
                    Saqlash
                  </Button>
                </div>
              </div>
            </div>
          </Modal>
        </div>
        {groupBy ? (
          <OrdersGroupedView groupBy={groupBy} filter={baseFilter} onPickGroup={handlePickGroup} />
        ) : (
          <>
        {list.isError && list.data && <Alert>{errorMessage(list.error)}</Alert>}
        {list.isPending ? (
          <SkeletonRows rows={6} />
        ) : list.data === undefined ? (
          <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
        ) : list.data.items.length === 0 ? (
          <EmptyState
            icon={<IconReceipt size={22} />}
            title={q ? `"${q}" bo'yicha buyurtma topilmadi` : "Hali buyurtma yo'q"}
            hint={
              q
                ? "Raqam, mijoz ismi yoki telefonni tekshirib ko'ring"
                : "Birinchi sotuvdan keyin buyurtmalar shu yerda ko'rinadi"
            }
          />
        ) : (
          <ul
            aria-label="Buyurtmalar"
            aria-busy={list.isFetching || undefined}
            className="divide-y divide-line-soft overflow-hidden rounded-lg border border-line bg-surface"
          >
            {list.data.items.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  aria-current={selected === o.id || undefined}
                  onClick={() => selectOrder(o.id)}
                  disabled={busy}
                  className="flex w-full flex-col gap-1.5 border-l-2 border-transparent px-3 py-3 text-left text-sm hover:bg-paper focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-coat disabled:opacity-60 aria-[current]:border-coat aria-[current]:bg-coat-soft"
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold text-ink">{o.number}</span>
                    <span className="font-semibold text-ink tabular-nums">{formatMoney(o.amount_total)}</span>
                  </span>
                  <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="min-w-0 truncate text-muted">
                      {o.customer_name ?? 'Mijozsiz'} · {formatDateTimeShort(o.created_at)}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {o.note && (
                        <Badge tone="neutral" >
                          Izoh
                        </Badge>
                      )}
                      <Badge tone={orderStateTone(o)}>{orderStateLabel(o)}</Badge>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {list.data && <Pager total={list.data.total} limit={ORDERS_PAGE} offset={offset} onChange={setOffset} />}
          </>
        )}
      </section>
      <section ref={detailRef} aria-label="Buyurtma" className="min-w-0 scroll-mt-3">
        {selected ? (
          <OrderDetail
            key={selected}
            orderId={selected}
            register={register}
            session={session}
            onOpen={selectOrder}
            onResell={onResell}
            onGoToSale={onGoToSale}
          />
        ) : (
          <EmptyState
            icon={<IconReceipt size={22} />}
            title="Buyurtma tanlanmagan"
            hint="Ro'yxatdan buyurtmani tanlang: qolgan summani to'lash, topshirish, qaytarish yoki bekor qilish shu yerda."
          />
        )}
      </section>
    </div>
  )
}
