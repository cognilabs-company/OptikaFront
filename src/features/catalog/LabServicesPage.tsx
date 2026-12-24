import { useState } from 'react'
import { Link } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { type ProductFull, useSaveProduct } from '@/api/catalog'
import { type Rule, useActiveMasterRules } from '@/api/commission'
import { errorMessage } from '@/api/errors'
import { useLabProducts } from '@/api/lab'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { IconEdit, IconPlus, IconRefresh, IconWrench } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Badge, Button, Checkbox, EmptyState, ErrorState, SkeletonRows, TextField } from '@/components/ui'
import { ScrollArea } from '@/components/ScrollArea'
import { findMasterRule } from '@/features/catalog/masterShare'
import { formFail } from '@/features/customers/formErrors'
import { MoneyField } from '@/features/pos/MoneyField'
import { confirmAction } from '@/lib/confirm'
import { type FieldErrors, showInvalid, without } from '@/lib/formFeedback'
import { formatMoney, formatQty } from '@/lib/format'
import { normalizeAmount, percentOf } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'
import { toast } from '@/lib/toast'
import { confirmDiscard } from '@/lib/unsaved'

const PRICE = /^\d{1,12}(\.\d{1,2})?$/

/**
 * Optical lab services (category kind "lab"): the buttons the POS master modal shows. Here they are added,
 * renamed, repriced and archived (archived = gone from the POS; old receipts keep them). The master's
 * share is a commission rule on the category, not on the product; it is shown only to those who may read the rules.
 */
export function LabServicesPage() {
  const me = useMe().data
  const canManage = hasPerm(me, 'catalog.manage')
  const canSeeShare = hasPerm(me, 'commission.read')
  const { products, categories } = useLabProducts()
  const rules = useActiveMasterRules(canSeeShare)
  // undefined = not known (loading, failed or not allowed), null = no rule: the master gets nothing
  const ruleFor = (categoryId: string): Rule | null | undefined =>
    canSeeShare && rules.data && categories.data ? findMasterRule(rules.data, categories.data, categoryId) : undefined
  const [editing, setEditing] = useState<ProductFull | 'new' | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const save = useSaveProduct()

  const all = products.data ?? []
  const rows = showArchived ? all : all.filter((p) => p.is_active)
  const archivedCount = all.filter((p) => !p.is_active).length
  const catName = (id: string) => categories.all.find((c) => c.id === id)?.full_name ?? '—'
  // the same name twice among active services: the cashier would pick one at random
  const dupNames = new Set(
    all
      .filter((p) => p.is_active)
      .map((p) => p.name.trim().toLowerCase())
      .filter((n, i, arr) => arr.indexOf(n) !== i),
  )

  const toggleActive = async (p: ProductFull) => {
    if (p.is_active) {
      const ok = await confirmAction({
        title: 'Xizmatni arxivlash',
        message: `"${p.name}" kassada chiqmaydi. Eski cheklar va hisobotlarda qoladi, keyin qayta tiklash mumkin.`,
        confirmLabel: 'Arxivlash',
        tone: 'danger',
      })
      if (!ok) return
    }
    save.mutate(
      { id: p.id, body: { is_active: !p.is_active } },
      {
        onSuccess: () => toast.success(p.is_active ? 'Xizmat arxivlandi' : 'Xizmat qayta faollashtirildi'),
      },
    )
  }

  const error = categories.error ?? products.error
  const pending = categories.isPending || (products.isPending && products.fetchStatus !== 'idle')

  return (
    <div className="flex flex-col gap-4">
      <Alert tone="info">
        Bu xizmatlar kassada "Usta, laboratoriya" oynasida tugma bo'lib chiqadi. Usta ulushi
        kategoriyaning <Link to="/commission" className="font-medium underline">komissiya qoidasidan</Link> olinadi. Ramka va
        linzadan usta foiz olmaydi.
      </Alert>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Checkbox
          label={`Arxivdagilarni ham ko'rsatish${archivedCount ? ` (${archivedCount})` : ''}`}
          checked={showArchived}
          onChange={(e) => setShowArchived(e.target.checked)}
        />
        {canManage && (
          <Button
            icon={<IconPlus size={16} />}
            onClick={() => setEditing('new')}
            disabled={categories.all.filter((c) => c.is_active).length === 0}
          >
            Yangi xizmat
          </Button>
        )}
      </div>

      {error && <ErrorState message={errorMessage(error)} onRetry={() => void products.refetch()} />}
      {rules.isError && (
        <Alert tone="warn">
          Usta ulushi ko'rsatilmadi, komissiya qoidalari yuklanmadi: {errorMessage(rules.error)}
        </Alert>
      )}
      {pending && !error && <SkeletonRows />}
      {categories.isSuccess && categories.all.length === 0 && (
        <EmptyState
          icon={<IconWrench size={22} />}
          title="Laboratoriya kategoriyasi yo'q"
          hint={`Kategoriyalar bo'limida kategoriya turini "Laboratoriya" qilib belgilang.`}
        />
      )}
      {products.isSuccess && categories.all.length > 0 && rows.length === 0 && (
        <EmptyState icon={<IconWrench size={22} />} title="Xizmat yo'q" hint="Yangi xizmat qo'shing." />
      )}
      {dupNames.size > 0 && (
        <Alert tone="warn">
          Bir xil nomli faol xizmatlar bor (belgilangan). Kassir adashmasligi uchun bittasini qoldirib, qolganini
          arxivlang.
        </Alert>
      )}

      {rows.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Xizmat</th>
                <th className={TH}>Kategoriya</th>
                <th className={`${TH} ${NUM}`}>Narx</th>
                {canSeeShare && <th className={`${TH} ${NUM}`}>Usta ulushi</th>}
                <th className={TH}>Holat</th>
                {canManage && (
                  <th className={TH}>
                    <span className="sr-only">Amallar</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className={p.is_active ? '' : 'text-muted'}>
                  <td className={TD}>
                    <span className="inline-flex flex-wrap items-center gap-2">
                      <Link to={`/catalog/products/${p.id}`} className="font-medium hover:underline">
                        {p.name}
                      </Link>
                      {p.is_active && dupNames.has(p.name.trim().toLowerCase()) && <Badge tone="warn">Takror</Badge>}
                    </span>
                  </td>
                  <td className={TD}>{catName(p.category_id)}</td>
                  <td className={`${TD} ${NUM} font-semibold`}>{formatMoney(p.sale_price)}</td>
                  {canSeeShare && (
                    <td className={`${TD} ${NUM}`}>
                      <ShareCell rule={ruleFor(p.category_id)} price={p.sale_price} />
                    </td>
                  )}
                  <td className={TD}>
                    {p.is_active ? <Badge tone="ok">Kassada</Badge> : <Badge tone="muted">Arxivda</Badge>}
                  </td>
                  {canManage && (
                    <td className={`${TD} text-right`}>
                      <span className="inline-flex gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<IconEdit size={14} />}
                          onClick={() => setEditing(p)}
                        >
                          Tahrirlash
                        </Button>
                        {p.is_active ? (
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={save.isPending}
                            onClick={() => void toggleActive(p)}
                          >
                            Arxivlash
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<IconRefresh size={14} />}
                            disabled={save.isPending}
                            onClick={() => void toggleActive(p)}
                          >
                            Tiklash
                          </Button>
                        )}
                      </span>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      <p className="text-xs text-muted">
        Narx asosiy narx. Filialning narxlar ro'yxatida bu xizmatga alohida narx qo'yilgan bo'lsa, kassada o'sha
        chiqadi.
      </p>

      {editing && canManage && (
        <LabServiceModal
          key={editing === 'new' ? 'new' : editing.id}
          product={editing === 'new' ? null : editing}
          categories={categories.all.filter((c) => c.is_active || (editing !== 'new' && c.id === editing.category_id))}
          ruleFor={ruleFor}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

/** "80% · 24 000 so'm"; a rule on the margin has no sum here (the cost is not known). */
function shareText(rule: Rule, price: string | null): string {
  const pct = `${formatQty(rule.pct)}%`
  if (rule.base === 'margin') return `marjaning ${pct}`
  return price === null ? pct : `${pct} · ${formatMoney(percentOf(price, rule.pct))}`
}

function ShareCell({ rule, price }: { rule: Rule | null | undefined; price: string }) {
  if (rule === undefined) return '—'
  if (rule === null) return <Badge tone="warn">belgilanmagan (0)</Badge>
  return shareText(rule, price)
}

function LabServiceModal({
  product,
  categories,
  ruleFor,
  onClose,
}: {
  product: ProductFull | null
  categories: { id: string; full_name: string }[]
  ruleFor: (categoryId: string) => Rule | null | undefined
  onClose: () => void
}) {
  const save = useSaveProduct()
  const [d, setD] = useState({
    name: product?.name ?? '',
    category_id: product?.category_id ?? categories[categories.length - 1]?.id ?? '',
    price: product ? String(Number(product.sale_price)) : '',
    is_active: product?.is_active ?? true,
  })
  const [dirty, setDirty] = useState(false)
  const [local, setLocal] = useState<FieldErrors>({})
  const fail = formFail(save.error)
  const rule = d.category_id ? ruleFor(d.category_id) : undefined
  const typedPrice = normalizeAmount(d.price)
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => {
    setD((x) => ({ ...x, [k]: v }))
    setLocal((x) => without(x, k))
    setDirty(true)
  }
  const leave = async () => {
    if (dirty && !(await confirmDiscard())) return
    onClose()
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const price = normalizeAmount(d.price)
    const errs: FieldErrors = {}
    if (!d.name.trim()) errs.name = 'Nomni kiriting'
    if (!d.category_id) errs.category_id = 'Kategoriyani tanlang'
    if (!PRICE.test(price)) errs.sale_price = "Narxni to'g'ri kiriting"
    setLocal(errs)
    if (showInvalid(errs)) return
    const done = () => {
      toast.success(product ? 'Xizmat saqlandi' : "Xizmat qo'shildi")
      onClose()
    }
    if (product) {
      save.mutate(
        {
          id: product.id,
          body: { name: d.name.trim(), category_id: d.category_id, sale_price: price, is_active: d.is_active },
        },
        { onSuccess: done },
      )
    } else {
      save.mutate(
        {
          id: null,
          body: {
            name: d.name.trim(),
            category_id: d.category_id,
            type: 'service',
            track_lot: false,
            is_exam_service: false,
            sale_price: price,
            attribute_lines: [],
          },
        },
        { onSuccess: done },
      )
    }
  }
  return (
    <Modal
      open
      onClose={() => void leave()}
      title={product ? 'Xizmatni tahrirlash' : 'Yangi laboratoriya xizmati'}
      footer={
        <>
          <Button variant="secondary" onClick={() => void leave()}>
            Bekor qilish
          </Button>
          <Button type="submit" form="lab-service-form" loading={save.isPending}>
            Saqlash
          </Button>
        </>
      }
    >
      <form id="lab-service-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField
          label="Nom"
          value={d.name}
          onChange={(e) => set('name', e.target.value)}
          placeholder="Masalan: Yopiq ramkaga linza o'rnatish"
          error={local.name ?? fail?.fields.name}
          required
        />
        <Select
          label="Kategoriya"
          value={d.category_id}
          onChange={(v) => set('category_id', v)}
          options={categories.map((c) => ({ value: c.id, label: c.full_name }))}
          error={local.category_id ?? fail?.fields.category_id}
        />
        <MoneyField
          label="Narx (so'm)"
          value={d.price}
          onChange={(e) => set('price', e.target.value)}
          inputMode="decimal"
          error={local.sale_price ?? fail?.fields.sale_price}
          hint={rule ? `Usta ulushi: ${shareText(rule, PRICE.test(typedPrice) ? typedPrice : null)}` : undefined}
        />
        {rule === null && (
          <Alert tone="warn">
            Usta ulushi: belgilanmagan (0). Bu kategoriyada komissiya qoidasi yo'q, kassada usta ulush olmaydi.
          </Alert>
        )}
        {product && (
          <Checkbox label="Faol (kassada chiqadi)" checked={d.is_active} onChange={(e) => set('is_active', e.target.checked)} />
        )}
      </form>
    </Modal>
  )
}
