import { useIsMutating } from '@tanstack/react-query'
import { type ReactNode, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { errorMessage } from '@/api/errors'
import { useLabServiceIds } from '@/api/lab'
import { checkoutKey, useAvailability } from '@/api/pos'
import type { Register, Variant } from '@/api/types'
import { AmountInput } from '@/components/AmountInput'
import {
  IconChevronRight,
  IconClock,
  IconClose,
  IconEdit,
  IconGlasses,
  IconMinus,
  IconPercent,
  IconPlus,
  IconScan,
  IconSearch,
  IconTrash,
  IconUser,
} from '@/components/icons'
import { LoadMore } from '@/components/LoadMore'
import { Modal } from '@/components/Modal'
import { ScrollArea } from '@/components/ScrollArea'
import { Alert, Button, FIELD, Spinner, TextAreaField } from '@/components/ui'
import { ProductThumb } from '@/features/catalog/ProductThumb'
import { lineIsValid, useCanDiscount } from '@/features/pos/cartRules'
import { type CartLine, useCart } from '@/features/pos/cartStore'
import { ReceiptDiscount } from '@/features/pos/Checkout'
import { CustomerPicker } from '@/features/pos/CustomerPicker'
import { lineDiscount, lineGross } from '@/features/pos/discount'
import { HoldLabelModal } from '@/features/pos/HeldCarts'
import { PrescriptionPanel } from '@/features/pos/PrescriptionPanel'
import { useCheckout } from '@/features/pos/useCheckout'
import { rxText, usePrescriptions } from '@/features/pos/usePrescriptions'
import { useProductSearch } from '@/features/pos/useProductSearch'
import { formatMoney, formatQty } from '@/lib/format'
import { addQty, QTY } from '@/lib/money'
import { useDebounce } from '@/lib/useDebounce'

import { askConfirm, haptic } from '../telegram'
import { useAddByCode } from './useAddByCode'
import { useBack, useTgPos } from './useTgPos'

type Sheet = 'customer' | 'discount' | 'rx' | 'note' | 'hold'

/** The sale: find or scan at the top, the cart in the middle, the total and "To'lash" always under the thumb. */
export function TgSale() {
  const { register, session } = useTgPos()
  const navigate = useNavigate()
  const sale = useCheckout(session)
  const { lines, customer, note } = sale
  const [text, setText] = useState('')
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const setNote = useCart((s) => s.setNote)
  const canDiscount = useCanDiscount(register)
  const prescriptions = usePrescriptions()
  const labIds = useLabServiceIds(register.branch_id)
  const busy = useIsMutating({ mutationKey: checkoutKey }) > 0
  const searching = text.trim() !== ''
  const close = () => setSheet(null)
  useBack(sheet !== null || searching, () => (sheet ? close() : setText('')))

  const toPay = () => void navigate('/tg-staff/pos/pay')
  const pay = () => {
    haptic('press')
    if (sale.fresh) toPay()
    else sale.toPayment(toPay)
  }
  const abandon = async () => {
    if (await askConfirm('Sotuv bekor qilinsinmi?', 'Savat tozalanadi.', 'Ha, bekor qilish')) sale.abandon(() => undefined)
  }
  const needsMaster = sale.masterId === null && lines.some((l) => labIds.has(l.key))
  const rx = [sale.masterId, sale.doctorId, ...sale.examIds].filter(Boolean).length

  return (
    <main className="mx-auto flex h-dvh max-w-xl flex-col pb-[calc(3.5rem+var(--tg-safe-area-inset-bottom,0px))]">
      <Finder register={register} text={text} onText={setText} onScan={() => void navigate('/tg-staff/pos/scan')} />
      {searching ? (
        <Results register={register} text={text} onPicked={() => setText('')} />
      ) : (
        <>
          <fieldset disabled={busy} className="flex min-h-0 min-w-0 flex-1 flex-col">
            <legend className="sr-only">Savat</legend>
            {lines.length === 0 ? (
              <EmptyCart name={register.name} onScan={() => void navigate('/tg-staff/pos/scan')} />
            ) : (
              <ScrollArea className="min-h-0 flex-1 overflow-y-auto">
                <CartRows register={register} />
                <div className="flex justify-center px-4 py-3">
                  <Button
                    variant="ghost"
                    className="h-11 text-danger!"
                    icon={<IconTrash size={16} />}
                    loading={sale.cancel.isPending}
                    onClick={() => void abandon()}
                  >
                    Sotuvni bekor qilish
                  </Button>
                </div>
              </ScrollArea>
            )}
          </fieldset>
          {lines.length > 0 && (
            <footer className="flex flex-col gap-2.5 border-t border-line bg-surface px-4 pt-2.5 pb-3">
              <RxStrip {...prescriptions} disabled={busy} onClick={() => setSheet('rx')} />
              <div className="flex gap-1.5" role="group" aria-label="Sotuv ma'lumotlari">
                <Tool icon={<IconUser size={19} />} label={customer ? firstWord(customer.full_name) : 'Mijoz'} on={customer !== null} disabled={busy} onClick={() => setSheet('customer')} />
                {canDiscount && (
                  <Tool icon={<IconPercent size={19} />} label="Chegirma" on={sale.discount > 0n} disabled={busy} onClick={() => setSheet('discount')} />
                )}
                <Tool icon={<IconGlasses size={19} />} label={needsMaster ? 'Usta?' : 'Usta'} on={rx > 0} warn={needsMaster} disabled={busy} onClick={() => setSheet('rx')} />
                <Tool icon={<IconEdit size={19} />} label="Izoh" on={note.trim() !== ''} warn={sale.needNote} disabled={busy} onClick={() => setSheet('note')} />
                <Tool icon={<IconClock size={19} />} label="Kutish" on={false} disabled={busy || sale.reason !== null} onClick={() => setSheet('hold')} />
              </div>
              {sale.reason && <p className="text-center text-xs text-danger">{sale.reason}</p>}
              <div className="flex items-center gap-3">
                <div className="shrink-0">
                  <p className="text-xs text-muted tabular-nums">
                    Jami · {sale.units} ta
                    {sale.discount > 0n && <span className="text-ok"> · -{formatMoney(sale.discount)}</span>}
                  </p>
                  <output className="block text-xl font-bold whitespace-nowrap tracking-tight text-ink tabular-nums" aria-live="polite">
                    {formatMoney(sale.total)}
                  </output>
                </div>
                <Button
                  size="lg"
                  className="h-14 min-w-0 flex-1 touch-manipulation text-lg font-semibold active:scale-[0.98]"
                  disabled={sale.reason !== null || (busy && !sale.save.isPending)}
                  loading={sale.save.isPending}
                  onClick={pay}
                >
                  To'lash
                </Button>
              </div>
            </footer>
          )}
        </>
      )}

      <Modal open={sheet === 'customer'} onClose={close} title="Mijoz" footer={<Done onClick={close} />}>
        <CustomerPicker register={register} session={session} />
      </Modal>
      <Modal
        open={sheet === 'discount'}
        onClose={close}
        title="Chegirma"
        description={`Chegirmasiz: ${formatMoney(sale.gross)} · to'lanadi: ${formatMoney(sale.total)}`}
        footer={<Done onClick={close} />}
      >
        <ReceiptDiscount touch gross={sale.gross} discount={sale.discount} validCart={sale.allValid} />
      </Modal>
      <Modal open={sheet === 'rx'} onClose={close} title={prescriptions.free.length > 0 ? 'Retsept, usta va shifokor' : 'Usta, laboratoriya va shifokor'} footer={<Done onClick={close} />}>
        <PrescriptionPanel register={register} phone onPickCustomer={() => setSheet('customer')} />
      </Modal>
      <Modal open={sheet === 'note'} onClose={close} title="Sotuvga izoh" footer={<Done onClick={close} />}>
        <TextAreaField
          label="Izoh"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Masalan: tekinga berildi, chegirma sababi..."
          rows={3}
        />
      </Modal>
      {sheet === 'hold' && (
        <HoldLabelModal
          open
          loading={sale.save.isPending || sale.hold.isPending}
          onClose={() => {
            if (!busy) close()
          }}
          onConfirm={(label) => void sale.holdCart(label).then((ok) => ok && close())}
        />
      )}
    </main>
  )
}

const firstWord = (name: string) => name.split(' ')[0] ?? name

const Done = ({ onClick }: { onClick: () => void }) => (
  <Button size="lg" className="h-12 w-full" onClick={onClick}>
    Tayyor
  </Button>
)

/** Only when the customer has a prescription: "there is one" until it is linked, then its numbers. */
function RxStrip({
  chosen,
  offer,
  disabled,
  onClick,
}: Pick<ReturnType<typeof usePrescriptions>, 'chosen' | 'offer'> & { disabled: boolean; onClick: () => void }) {
  const exam = chosen[0] ?? offer
  if (!exam) return null
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex min-h-11 w-full touch-manipulation items-center gap-2 rounded-md border px-3 text-left text-sm active:bg-coat-tint disabled:opacity-50 ${
        offer ? 'border-coat-tint text-coat-strong' : 'border-coat bg-coat-soft text-ink'
      }`}
    >
      <IconGlasses size={17} className="shrink-0 text-coat" />
      <span className="min-w-0 flex-1 truncate font-medium tabular-nums">
        {offer ? 'Retsept bor' : 'Retsept'}: {rxText(exam) || exam.number}
        {chosen.length > 1 && ` +${chosen.length - 1}`}
      </span>
      <IconChevronRight size={16} className="shrink-0 text-coat" />
    </button>
  )
}

function Tool({
  icon,
  label,
  on,
  warn = false,
  disabled,
  onClick,
}: {
  icon: ReactNode
  label: string
  on: boolean
  warn?: boolean
  disabled: boolean
  onClick: () => void
}) {
  const tone = warn ? 'border-warn-line bg-warn-soft text-warn' : on ? 'border-coat bg-coat-soft text-coat-strong' : 'border-line text-muted'
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex h-13 min-w-0 flex-1 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-md border text-[11px] font-medium transition-[transform,background-color] select-none active:scale-95 active:bg-line-soft disabled:opacity-50 ${tone}`}
    >
      {icon}
      <span className="max-w-full truncate">{label}</span>
    </button>
  )
}

function Finder({
  register,
  text,
  onText,
  onScan,
}: {
  register: Register
  text: string
  onText: (t: string) => void
  onScan: () => void
}) {
  const byCode = useAddByCode(register)
  return (
    <header className="flex flex-col gap-2 px-4 pt-3 pb-2.5">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const code = text.trim()
          // digits are a barcode typed by hand; words are already being searched for
          if (/^\d{6,}$/.test(code)) byCode.mutate(code, { onSuccess: () => onText('') })
        }}
      >
        <div className="relative min-w-0 flex-1">
          <IconSearch size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input
            type="text"
            enterKeyHint="search"
            aria-label="Mahsulot nomi yoki shtrix-kodi"
            placeholder="Mahsulot nomi yoki kodi"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={text}
            onChange={(e) => onText(e.target.value)}
            className={`${FIELD} h-12 w-full pl-10 text-base ${text ? 'pr-12' : ''}`}
          />
          {text && (
            <button
              type="button"
              aria-label="Qidiruvni tozalash"
              onClick={() => onText('')}
              className="absolute top-1/2 right-0.5 flex size-11 -translate-y-1/2 touch-manipulation items-center justify-center text-muted"
            >
              <IconClose size={18} />
            </button>
          )}
        </div>
        <Button size="lg" type="button" onClick={onScan} aria-label="Skanerlash" className="size-12 shrink-0 touch-manipulation px-0 active:scale-95">
          <IconScan size={24} />
        </Button>
      </form>
    </header>
  )
}

function Results({ register, text, onPicked }: { register: Register; text: string; onPicked: () => void }) {
  const add = useCart((s) => s.add)
  const q = useDebounce(text.trim(), 300)
  const search = useProductSearch(register, q)
  const list = useRef<HTMLDivElement>(null)
  const current = q.length >= 2 && q === text.trim() && search.ready
  const results = current ? search.items : []
  const more = current && search.hasMore
  const pick = (v: Variant) => {
    haptic('press')
    add(v)
    onPicked()
  }
  const waiting = search.loading || q !== text.trim()
  return (
    <ScrollArea viewportRef={list} className="min-h-0 flex-1 overflow-y-auto">
      {search.error && !waiting ? (
        <div className="px-4">
          <Alert>{errorMessage(search.error)}</Alert>
        </div>
      ) : results.length > 0 || more ? (
        <>
          <ul aria-label="Topilgan mahsulotlar" className="divide-y divide-line-soft">
            {results.map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  onClick={() => pick(v)}
                  className="flex min-h-16 w-full touch-manipulation items-center gap-3 px-4 py-2.5 text-left transition-colors active:bg-coat-soft"
                >
                  <ProductThumb src={v.thumb_url} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 font-medium text-ink">{v.name}</span>
                    <span className="block truncate text-xs text-muted tabular-nums">
                      {v.combination}
                      {register.show_stock_qty && v.type !== 'service' && search.onHand[v.id] !== undefined && (
                        <>
                          {v.combination && ' · '}omborda {formatQty(search.onHand[v.id] ?? '')} ta
                        </>
                      )}
                    </span>
                  </span>
                  <span className="font-semibold whitespace-nowrap text-ink tabular-nums">{formatMoney(v.price)}</span>
                </button>
              </li>
            ))}
          </ul>
          {more && <LoadMore viewport={list} loading={search.loading} failed={search.moreFailed} onMore={search.loadMore} />}
        </>
      ) : (
        <p className="flex items-center justify-center gap-2 px-4 py-10 text-center text-sm text-muted">
          {text.trim().length < 2 ? (
            'Kamida 2 ta belgi yozing'
          ) : waiting ? (
            <>
              <Spinner className="size-4" /> Qidirilmoqda…
            </>
          ) : (
            'Mahsulot topilmadi'
          )}
        </p>
      )}
    </ScrollArea>
  )
}

function EmptyCart({ name, onScan }: { name: string; onScan: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
      <button
        type="button"
        onClick={onScan}
        className="flex size-36 touch-manipulation flex-col items-center justify-center gap-2 rounded-full bg-coat text-on-coat shadow-pop transition-transform select-none active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-coat"
      >
        <IconScan size={48} />
        <span className="font-semibold">Skanerlash</span>
      </button>
      <p className="text-sm text-muted">yoki yuqorida mahsulot nomini yozing</p>
      <p className="text-xs text-muted">{name}</p>
    </div>
  )
}

function CartRows({ register }: { register: Register }) {
  const lines = useCart((s) => s.lines)
  const stock = useAvailability(
    register.branch_id,
    lines.map((l) => l.key),
  )
  return (
    <ul aria-label="Savatdagi mahsulotlar" className="divide-y divide-line-soft border-y border-line-soft bg-surface">
      {lines.map((l) => (
        <CartRow key={l.key} line={l} onHand={register.allow_negative_stock ? undefined : stock.data?.[l.key]} />
      ))}
    </ul>
  )
}

const STEP =
  'flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-md border border-line transition-transform select-none active:scale-90 active:bg-line-soft disabled:opacity-45'

function CartRow({ line: l, onHand }: { line: CartLine; onHand: string | undefined }) {
  const setQty = useCart((s) => s.setQty)
  const remove = useCart((s) => s.remove)
  const valid = lineIsValid(l)
  const d = lineDiscount(l)
  const last = !valid || Number(l.qty) <= 1
  const step = (by: 1 | -1) => {
    haptic('press')
    const next = addQty(l.qty, by)
    if (next !== null) setQty(l.key, next)
  }
  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="flex items-start gap-3">
        <ProductThumb src={l.variant.thumb_url} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 font-medium text-ink">{l.variant.name}</p>
          <p className="text-xs text-muted tabular-nums">
            {formatMoney(l.variant.price)}
            {l.variant.combination && ` · ${l.variant.combination}`}
          </p>
          {valid && onHand !== undefined && Number(l.qty) > Number(onHand) && (
            <p className="text-xs text-warn">Omborda faqat {formatQty(onHand)} ta bor</p>
          )}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {last ? (
            <button
              type="button"
              aria-label={`${l.variant.name}: o'chirish`}
              onClick={() => {
                haptic('press')
                remove(l.key)
              }}
              className={`${STEP} text-danger`}
            >
              <IconTrash size={18} />
            </button>
          ) : (
            <button type="button" aria-label={`${l.variant.name}: kamaytirish`} onClick={() => step(-1)} className={STEP}>
              <IconMinus size={18} />
            </button>
          )}
          <AmountInput
            aria-label={`${l.variant.name}: soni`}
            value={l.qty}
            onChange={(e) => setQty(l.key, e.target.value.replace(',', '.'))}
            onFocus={(e) => e.target.select()}
            aria-invalid={!QTY.test(l.qty) || Number(l.qty) <= 0 || undefined}
            className="h-11 w-13 rounded-md border border-transparent bg-transparent text-center text-base font-semibold text-ink tabular-nums focus:border-coat aria-invalid:border-danger"
          />
          <button type="button" aria-label={`${l.variant.name}: oshirish`} onClick={() => step(1)} disabled={!valid} className={STEP}>
            <IconPlus size={18} />
          </button>
        </div>
        <p className="text-right font-semibold whitespace-nowrap text-ink tabular-nums">
          {d ? formatMoney(d.net) : '—'}
          {d && d.amount > 0n && <s className="block text-xs font-normal text-muted">{formatMoney(lineGross(l))}</s>}
        </p>
      </div>
    </li>
  )
}
