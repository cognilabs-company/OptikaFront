import { useState } from 'react'

import { useMe } from '@/api/auth'
import { useBranches } from '@/api/branches'
import {
  type PriceItemBody,
  type PriceList,
  useCategoryList,
  usePriceLists,
  useProduct,
  useSavePriceList,
} from '@/api/catalog'
import { errorMessage } from '@/api/errors'
import { AmountField } from '@/components/AmountInput'
import { DateField } from '@/components/DateField'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { IconCoins, IconEdit, IconPlus, IconTrash } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, Checkbox, EmptyState, ErrorState, SkeletonRows, TextField } from '@/components/ui'
import { formFail } from '@/features/customers/formErrors'
import { type FieldErrors, showInvalid } from '@/lib/formFeedback'
import { formatDate, formatMoney, formatPercent, formatQty } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { isDecimal, normalizeAmount } from '@/lib/money'
import { confirmDiscard } from '@/lib/unsaved'

import { VariantFinder } from './VariantFinder'
import { ScrollArea } from '@/components/ScrollArea'
import { useVariantNames } from '@/api/purchase'

type Kind = 'variant' | 'product' | 'category'

interface ItemDraft {
  key: number
  kind: Kind
  target_id: string
  label: string
  fixed_price: string
  discount_pct: string
  min_qty: string
  date_from: string
  date_to: string
}

const KIND_LABEL: Record<Kind, string> = { variant: 'Variant', product: 'Mahsulot', category: 'Kategoriya' }

function kindOf(i: { variant_id?: string | null; product_id?: string | null }): Kind {
  return i.variant_id ? 'variant' : i.product_id ? 'product' : 'category'
}

export function PricelistsPage() {
  const me = useMe().data
  const canManage = hasPerm(me, 'price.manage')
  const lists = usePriceLists()
  const branches = useBranches().data ?? []
  const [editing, setEditing] = useState<PriceList | 'new' | null>(null)

  return (
    <div className="flex flex-col gap-4">
      {canManage && (
        <div className="flex justify-end">
          <Button icon={<IconPlus size={16} />} onClick={() => setEditing('new')}>
            Yangi narxlar ro'yxati
          </Button>
        </div>
      )}
      {lists.isError && <ErrorState message={errorMessage(lists.error)} onRetry={() => void lists.refetch()} />}
      {lists.isPending && <SkeletonRows />}
      {lists.data && lists.data.length === 0 && (
        <EmptyState
          icon={<IconCoins size={22} />}
          title="Narxlar ro'yxati yo'q"
          hint="Ro'yxat bo'lmasa, mahsulotning bazaviy narxi ishlatiladi."
        />
      )}
      {lists.data && lists.data.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Nomi</th>
                <th className={TH}>Filial</th>
                <th className={`${TH} ${NUM}`}>Qoidalar</th>
                <th className={TH}>Holat</th>
                <th className={TH}>
                  <span className="sr-only">Amallar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {lists.data.map((l) => (
                <tr key={l.id}>
                  <td className={`${TD} font-medium`}>{l.name}</td>
                  <td className={TD}>{l.branch_id ? (branches.find((b) => b.id === l.branch_id)?.name ?? '—') : 'Hamma filial'}</td>
                  <td className={`${TD} ${NUM}`}>{l.items.length}</td>
                  <td className={TD}>
                    <span className="inline-flex flex-wrap gap-2">
                      {l.is_default && <Badge tone="coat">Asosiy</Badge>}
                      {l.is_active ? <Badge tone="ok">Faol</Badge> : <Badge tone="muted">Nofaol</Badge>}
                    </span>
                  </td>
                  <td className={`${TD} text-right`}>
                    <Button variant="secondary" size="sm" icon={<IconEdit size={14} />} onClick={() => setEditing(l)}>
                      {canManage ? 'Tahrirlash' : "Ko'rish"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {editing && (
        <PriceListModal
          key={editing === 'new' ? 'new' : editing.id}
          list={editing === 'new' ? null : editing}
          canManage={canManage}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

let keySeq = 0
const nextKey = () => ++keySeq

function PriceListModal({ list, canManage, onClose }: { list: PriceList | null; canManage: boolean; onClose: () => void }) {
  const branches = useBranches().data ?? []
  const save = useSavePriceList()
  const [name, setName] = useState(list?.name ?? '')
  const [branchId, setBranchId] = useState(list?.branch_id ?? '')
  const [isDefault, setIsDefault] = useState(list?.is_default ?? false)
  const [isActive, setIsActive] = useState(list?.is_active ?? true)
  const [items, setItems] = useState<ItemDraft[]>(() =>
    (list?.items ?? []).map((i) => {
      const kind = kindOf(i)
      return {
        key: nextKey(),
        kind,
        target_id: (kind === 'variant' ? i.variant_id : kind === 'product' ? i.product_id : i.category_id) ?? '',
        label: '',
        fixed_price: i.fixed_price ?? '',
        discount_pct: i.discount_pct ?? '',
        min_qty: i.min_qty,
        date_from: i.date_from ?? '',
        date_to: i.date_to ?? '',
      }
    }),
  )
  const [dirty, setDirty] = useState(false)
  const [local, setLocal] = useState<FieldErrors>({})
  const fail = formFail(save.error)
  const touch = () => {
    setDirty(true)
    setLocal({})
  }
  const patch = (key: number, p: Partial<ItemDraft>) => {
    setItems((cur) => cur.map((i) => (i.key === key ? { ...i, ...p } : i)))
    touch()
  }
  const leave = async () => {
    if (dirty && !(await confirmDiscard())) return
    onClose()
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    // a rule's fields are named "<key>.<field>"
    const errs: FieldErrors = {}
    if (!name.trim()) errs.name = 'Nomni kiriting'
    const body: PriceItemBody[] = []
    for (const i of items) {
      const bad = (field: string, why: string) => (errs[`${i.key}.${field}`] = why)
      if (!i.target_id) bad('target', `${KIND_LABEL[i.kind]}ni tanlang`)
      const fixed = normalizeAmount(i.fixed_price)
      const disc = normalizeAmount(i.discount_pct)
      if (!fixed && !disc) bad('fixed_price', "Qat'iy narx yoki chegirma foizini kiriting")
      if (fixed && !isDecimal(fixed)) bad('fixed_price', "Narx noto'g'ri")
      if (disc && !isDecimal(disc)) bad('discount_pct', "Foiz noto'g'ri")
      if (!isDecimal(normalizeAmount(i.min_qty))) bad('min_qty', "Minimal miqdor noto'g'ri")
      if (i.date_from && i.date_to && i.date_from > i.date_to) bad('date_to', "Sana oralig'i noto'g'ri")
      body.push({
        variant_id: i.kind === 'variant' ? i.target_id : null,
        product_id: i.kind === 'product' ? i.target_id : null,
        category_id: i.kind === 'category' ? i.target_id : null,
        fixed_price: fixed || null,
        discount_pct: disc || null,
        min_qty: normalizeAmount(i.min_qty),
        date_from: i.date_from || null,
        date_to: i.date_to || null,
      })
    }
    setLocal(errs)
    if (showInvalid(errs)) return
    save.mutate(
      { id: list?.id ?? null, body: { name: name.trim(), branch_id: branchId || null, is_default: isDefault, is_active: isActive, items: body } },
      { onSuccess: onClose },
    )
  }

  return (
    <Modal open onClose={() => void leave()} title={list ? list.name : "Yangi narxlar ro'yxati"} size="xl">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <fieldset disabled={!canManage} className="flex min-w-0 flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Nomi"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                touch()
              }}
              error={local.name ?? fail?.fields.name}
              required
            />
            <Select
              label="Filial"
              value={branchId}
              onChange={(v) => {
                setBranchId(v)
                touch()
              }}
              options={[{ value: '', label: 'Hamma filial (umumiy)' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]}
              hint="Tanlash tartibi: filial ro'yxati, keyin umumiy, keyin mahsulotning bazaviy narxi"
            />
            <Checkbox
              label="Asosiy ro'yxat"
              hint="Shu filial (yoki umumiy) uchun boshqa asosiy ro'yxat bo'lsa, u oddiy bo'ladi"
              checked={isDefault}
              onChange={(e) => {
                setIsDefault(e.target.checked)
                touch()
              }}
            />
            <Checkbox
              label="Faol"
              checked={isActive}
              onChange={(e) => {
                setIsActive(e.target.checked)
                touch()
              }}
            />
          </div>

          <section aria-labelledby="pl-items" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="pl-items" className="text-sm font-semibold text-ink">
                Qoidalar ({items.length})
              </h3>
              {canManage && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<IconPlus size={14} />}
                  onClick={() => {
                    setItems([
                      ...items,
                      { key: nextKey(), kind: 'variant', target_id: '', label: '', fixed_price: '', discount_pct: '', min_qty: '1', date_from: '', date_to: '' },
                    ])
                    touch()
                  }}
                >
                  Qoida qo'shish
                </Button>
              )}
            </div>
            <p className="text-xs text-muted">
              Ro'yxat ichida variant qoidasi mahsulot qoidasidan, mahsulot qoidasi esa kategoriya qoidasidan ustun.
            </p>
            {items.length === 0 && <p className="text-sm text-muted">Qoida yo'q.</p>}
            {canManage ? (
              items.map((i, n) => (
                <ItemEditor
                  key={i.key}
                  n={n + 1}
                  item={i}
                  error={(field) => local[`${i.key}.${field}`]}
                  onChange={(p) => patch(i.key, p)}
                  onRemove={() => {
                    setItems(items.filter((x) => x.key !== i.key))
                    touch()
                  }}
                />
              ))
            ) : (
              <ItemsReadOnly items={list?.items ?? []} />
            )}
          </section>
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => void leave()}>
            {canManage ? 'Bekor qilish' : 'Yopish'}
          </Button>
          {canManage && (
            <Button type="submit" loading={save.isPending}>
              Saqlash
            </Button>
          )}
        </div>
      </form>
    </Modal>
  )
}

function VariantName({ id }: { id: string }) {
  const names = useVariantNames([id])
  const v = names.data?.get(id)
  if (names.isPending) return <>…</>
  return <>{v ? (v.combination ? `${v.name} (${v.combination})` : v.name) : 'Nofaol variant'}</>
}

function TargetName({ kind, id, label }: { kind: Kind; id: string; label: string }) {
  const categories = useCategoryList().data
  const product = useProduct(kind === 'product' && !label ? id : undefined)
  if (label) return <>{label}</>
  if (kind === 'category') return <>{categories?.find((c) => c.id === id)?.full_name ?? '—'}</>
  if (kind === 'product') return <>{product.data?.name ?? '…'}</>
  // the API returns only the variant id here and has no lookup by id: the catalog list is searched for it
  return <VariantName id={id} />
}

function ItemEditor({
  n,
  item,
  error,
  onChange,
  onRemove,
}: {
  n: number
  item: ItemDraft
  error: (field: string) => string | undefined
  onChange: (p: Partial<ItemDraft>) => void
  onRemove: () => void
}) {
  const categories = useCategoryList().data ?? []
  return (
    <div className="flex flex-col gap-3 rounded-md border border-line-soft p-3">
      <div className="flex flex-wrap items-end gap-3">
        <span className="pb-2 text-sm font-semibold text-ink">{n}.</span>
        <Select
          label="Qoida turi"
          className="w-full sm:w-44"
          value={item.kind}
          onChange={(v) => onChange({ kind: v as Kind, target_id: '', label: '' })}
          options={(Object.keys(KIND_LABEL) as Kind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))}
        />
        <div className="ml-auto">
          <Button variant="destructive" size="sm" icon={<IconTrash size={14} />} onClick={onRemove}>
            Olib tashlash
          </Button>
        </div>
      </div>
      {item.kind === 'category' ? (
        <Select
          label="Kategoriya"
          value={item.target_id}
          onChange={(v) => onChange({ target_id: v })}
          error={error('target')}
          options={categories.map((c) => ({ value: c.id, label: c.full_name }))}
        />
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-ink">
            {item.kind === 'variant' ? 'Variant' : 'Mahsulot'}:{' '}
            {item.target_id ? (
              <strong>
                <TargetName kind={item.kind} id={item.target_id} label={item.label} />
              </strong>
            ) : (
              <span className="text-muted">tanlanmagan</span>
            )}
          </p>
          <VariantFinder
            label={item.kind === 'variant' ? 'Variantni almashtirish' : 'Mahsulotni variant orqali topish'}
            error={error('target')}
            onPick={(v) => onChange({ target_id: item.kind === 'variant' ? v.id : v.product_id, label: v.name })}
          />
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <AmountField
          label="Qat'iy narx (so'm)"
          value={item.fixed_price}
          onChange={(e) => onChange({ fixed_price: e.target.value })}
          error={error('fixed_price')}
        />
        <TextField
          label="Chegirma (%)"
          inputMode="decimal"
          value={item.discount_pct}
          onChange={(e) => onChange({ discount_pct: e.target.value })}
          error={error('discount_pct')}
        />
        <AmountField label="Minimal miqdor" value={item.min_qty} onChange={(e) => onChange({ min_qty: e.target.value })} error={error('min_qty')} />
        <DateField label="Boshlanish sanasi" value={item.date_from} onChange={(v) => onChange({ date_from: v })} max={item.date_to || undefined} />
        <DateField label="Tugash sanasi" value={item.date_to} onChange={(v) => onChange({ date_to: v })} min={item.date_from || undefined} error={error('date_to')} />
      </div>
    </div>
  )
}

function ItemsReadOnly({ items }: { items: PriceList['items'] }) {
  if (items.length === 0) return null
  return (
    <ScrollArea className={WRAP}>
      <table className={`${TABLE} min-w-[44rem]`}>
        <thead>
          <tr>
            <th className={TH}>Nimaga</th>
            <th className={`${TH} ${NUM}`}>Narx</th>
            <th className={`${TH} ${NUM}`}>Chegirma</th>
            <th className={`${TH} ${NUM}`}>Min. miqdor</th>
            <th className={TH}>Sana oralig'i</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => {
            const kind = kindOf(i)
            const id = (kind === 'variant' ? i.variant_id : kind === 'product' ? i.product_id : i.category_id) ?? ''
            return (
              <tr key={i.id}>
                <td className={TD}>
                  {KIND_LABEL[kind]}: <TargetName kind={kind} id={id} label="" />
                </td>
                <td className={`${TD} ${NUM}`}>{i.fixed_price ? formatMoney(i.fixed_price) : '—'}</td>
                <td className={`${TD} ${NUM}`}>{i.discount_pct ? formatPercent(i.discount_pct) : '—'}</td>
                <td className={`${TD} ${NUM}`}>{formatQty(i.min_qty)}</td>
                <td className={TD}>
                  {i.date_from || i.date_to ? `${i.date_from ? formatDate(i.date_from) : '…'} – ${i.date_to ? formatDate(i.date_to) : '…'}` : '—'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </ScrollArea>
  )
}
