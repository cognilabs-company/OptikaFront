import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate, useParams } from 'react-router-dom'

import { useMe } from '@/api/auth'
import {
  type AttributeFull,
  type LensDesign,
  type ProductBody,
  type ProductFull,
  type ProductType,
  useAttributes,
  useBrands,
  useCategoryList,
  useDeleteProductImage,
  useProduct,
  useSaveProduct,
  useUoms,
  useUploadProductImage,
} from '@/api/catalog'
import { errorMessage } from '@/api/errors'
import { AmountField } from '@/components/AmountInput'
import { Select } from '@/components/Select'
import { IconPlus, IconTrash } from '@/components/icons'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Checkbox,
  DeleteButton,
  ErrorState,
  LABEL,
  PageHeader,
  PageSpinner,
  TextAreaField,
  TextField,
} from '@/components/ui'
import { formFail, orNull } from '@/features/customers/formErrors'
import { confirmAction } from '@/lib/confirm'
import { type FieldErrors, showInvalid, without } from '@/lib/formFeedback'
import { formatMoney } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { isDecimal, normalizeAmount, toInputDecimal } from '@/lib/money'
import { toast } from '@/lib/toast'
import { useUnsavedGuard } from '@/lib/unsaved'

import { DESIGN_LABEL, TYPE_LABEL } from './labels'
import { ProductThumb } from './ProductThumb'
import { VariantsTable } from './VariantsTable'
import { BranchStock } from '@/features/stock/BranchStock'

interface Draft {
  name: string
  category_id: string
  brand_id: string
  uom_id: string
  type: ProductType
  sale_price: string
  label_discount_price: string
  mxik_code: string
  package_code: string
  marking: string
  track_lot: boolean
  is_exam_service: boolean
  expiry_days: string
  description: string
  barcode: string
  sku: string
  is_active: boolean
  lines: { attribute_id: string; value_ids: string[] }[]
  spec: {
    refractive_index: string
    design: LensDesign
    coating: string
    sph_min: string
    sph_max: string
    cyl_max: string
  }
}

function toDraft(p: ProductFull | undefined): Draft {
  return {
    name: p?.name ?? '',
    category_id: p?.category_id ?? '',
    brand_id: p?.brand_id ?? '',
    uom_id: p?.uom_id ?? '',
    type: p?.type ?? 'stock',
    sale_price: toInputDecimal(p?.sale_price, '0'),
    label_discount_price: toInputDecimal(p?.label_discount_price),
    mxik_code: p?.mxik_code ?? '',
    package_code: p?.package_code ?? '',
    marking: p?.marking ?? '',
    track_lot: p?.track_lot ?? false,
    is_exam_service: p?.is_exam_service ?? false,
    expiry_days: p?.expiry_days != null ? String(p.expiry_days) : '',
    description: p?.description ?? '',
    barcode: '',
    sku: '',
    is_active: p?.is_active ?? true,
    lines: (p?.attribute_lines ?? []).map((l) => ({
      attribute_id: l.attribute_id,
      value_ids: l.values.map((v) => v.id),
    })),
    spec: {
      refractive_index: p?.lens_spec?.refractive_index ?? '',
      design: p?.lens_spec?.design ?? 'single',
      coating: p?.lens_spec?.coating ?? '',
      sph_min: p?.lens_spec?.sph_min ?? '',
      sph_max: p?.lens_spec?.sph_max ?? '',
      cyl_max: p?.lens_spec?.cyl_max ?? '',
    },
  }
}

export function ProductPage() {
  const { id } = useParams<{ id: string }>()
  const me = useMe().data
  const canManage = hasPerm(me, 'catalog.manage')
  const isNew = !id
  const product = useProduct(id)
  const crumbs = [
    { label: 'Katalog', to: '/catalog' },
    { label: isNew ? 'Yangi mahsulot' : (product.data?.name ?? '…') },
  ]
  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader crumbs={crumbs} title={isNew ? 'Yangi mahsulot' : (product.data?.name ?? 'Mahsulot')} />
      {!isNew && product.isPending && <PageSpinner />}
      {!isNew && product.isError && (
        <ErrorState message={errorMessage(product.error)} onRetry={() => void product.refetch()} />
      )}
      {isNew && <ProductForm key="new" />}
      {product.data &&
        (canManage ? (
          <ProductForm key={product.data.id} product={product.data} />
        ) : (
          <ProductReadOnlyView key={product.data.id} product={product.data} />
        ))}
    </div>
  )
}

function ProductReadOnlyView({ product }: { product: ProductFull }) {
  const me = useMe().data
  const showCost = hasPerm(me, 'cost.view')
  const canSeeStock = hasPerm(me, 'stock.read') || hasPerm(me, 'pos.sell')
  const categories = useCategoryList().data ?? []
  const brands = useBrands().data ?? []
  const uoms = useUoms().data ?? []
  const categoryName = categories.find((c) => c.id === product.category_id)?.full_name
  const brandName = product.brand_id ? brands.find((b) => b.id === product.brand_id)?.name : null
  const uomName = product.uom_id ? uoms.find((u) => u.id === product.uom_id)?.name : null
  const single = product.variants.length === 1 ? product.variants[0] : undefined
  const imgSrc = product.image_url ?? product.thumb_url

  return (
    <div className="flex flex-col gap-5">
      <Card as="div" className="p-4 sm:p-5">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <ProductThumb src={imgSrc} alt={product.name} size="lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-ink">{product.name}</h2>
              {product.is_active ? <Badge tone="ok">Faol</Badge> : <Badge tone="muted">Nofaol</Badge>}
            </div>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-2xl font-semibold text-ink tabular-nums">{formatMoney(product.sale_price)}</span>
              {product.label_discount_price && (
                <span className="text-sm text-muted line-through tabular-nums">
                  {formatMoney(product.label_discount_price)}
                </span>
              )}
            </div>

            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              {categoryName && (
                <>
                  <dt className="text-muted">Kategoriya</dt>
                  <dd className="text-ink">{categoryName}</dd>
                </>
              )}
              {brandName && (
                <>
                  <dt className="text-muted">Brend</dt>
                  <dd className="text-ink">{brandName}</dd>
                </>
              )}
              <dt className="text-muted">Turi</dt>
              <dd className="text-ink">{TYPE_LABEL[product.type]}</dd>
              {uomName && (
                <>
                  <dt className="text-muted">O'lchov birligi</dt>
                  <dd className="text-ink">{uomName}</dd>
                </>
              )}
              {single && (
                <>
                  <dt className="text-muted">Shtrix-kod</dt>
                  <dd className="font-mono text-ink tabular-nums">{single.barcode ?? '—'}</dd>
                  {single.sku && (
                    <>
                      <dt className="text-muted">SKU</dt>
                      <dd className="font-mono text-ink tabular-nums">{single.sku}</dd>
                    </>
                  )}
                  {showCost && single.avg_cost != null && (
                    <>
                      <dt className="text-muted">O'rtacha tannarx</dt>
                      <dd className="text-ink tabular-nums">{formatMoney(single.avg_cost)}</dd>
                    </>
                  )}
                </>
              )}
              {product.mxik_code && (
                <>
                  <dt className="text-muted">MXIK kodi</dt>
                  <dd className="font-mono text-ink tabular-nums">{product.mxik_code}</dd>
                </>
              )}
            </dl>

            {product.description && (
              <p className="border-t border-line-soft pt-3 text-sm break-words whitespace-pre-line text-muted">
                {product.description}
              </p>
            )}
          </div>
        </div>
      </Card>

      {product.variants.length > 1 && (
        <Card>
          <CardHeader title="Variantlar" />
          <VariantsTable product={product} canManage={false} showCost={showCost} />
        </Card>
      )}

      {product.type === 'stock' && canSeeStock && (
        <Card>
          <CardHeader title="Filiallar bo'yicha qoldiq" />
          <BranchStock productId={product.id} />
        </Card>
      )}
    </div>
  )
}

const OPT_NONE = { value: '', label: "Ko'rsatilmagan" }

const MAX_IMAGE_BYTES = 8 * 1024 * 1024

function ProductImageEditor({ product, canManage }: { product: ProductFull; canManage: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const upload = useUploadProductImage(product.id)
  const remove = useDeleteProductImage(product.id)
  const busy = upload.isPending || remove.isPending

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // allow picking the same file again after an error or delete
    if (!file) return
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error("Rasm hajmi 8 MB dan katta bo'lmasligi kerak")
      return
    }
    upload.mutate(file, {
      onSuccess: () => toast.success('Rasm saqlandi'),
    })
  }

  const onDelete = async () => {
    const ok = await confirmAction({
      title: 'Mahsulot rasmi o‘chirilsinmi?',
      message: 'Rasm barcha variantlardan olib tashlanadi.',
      confirmLabel: 'Ha, o‘chirish',
      tone: 'danger',
    })
    if (!ok) return
    remove.mutate(undefined, {
      onSuccess: () => toast.success("Rasm o'chirildi"),
    })
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <ProductThumb src={product.image_url ?? product.thumb_url} alt={product.name} size="lg" />
      <div className="flex min-w-0 flex-col gap-2">
        <p className="text-sm font-medium text-ink">
          {product.image_url ? 'Mahsulot rasmi' : 'Rasm biriktirilmagan'}
        </p>
        <p className="text-xs text-muted">JPG, PNG yoki WEBP · 8 MB gacha. Barcha variantlarda bitta rasm.</p>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={onFile}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={upload.isPending}
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              {product.image_url ? 'Rasmni almashtirish' : 'Rasm yuklash'}
            </Button>
            {product.image_url && (
              <DeleteButton
                disabled={busy}
                aria-label="Rasmni o'chirish"
                onClick={() => void onDelete()}
              />
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function ProductForm({ product }: { product?: ProductFull }) {
  const me = useMe().data
  const navigate = useNavigate()
  const canManage = hasPerm(me, 'catalog.manage')
  const showCost = hasPerm(me, 'cost.view')
  const canSeeStock = hasPerm(me, 'stock.read') || hasPerm(me, 'pos.sell') // GET /stock/by-branch
  const categories = useCategoryList().data ?? []
  const brands = useBrands().data ?? []
  const uoms = useUoms().data ?? []
  const attributes = useAttributes().data ?? []
  const save = useSaveProduct()
  const initial = toDraft(product)
  const [d, setD] = useState<Draft>(initial)
  const [local, setLocal] = useState<FieldErrors>({})
  const [guardOff, setGuardOff] = useState(false)
  const dirty = JSON.stringify(d) !== JSON.stringify(initial)
  useUnsavedGuard(dirty && !guardOff)
  const fail = formFail(save.error)
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((x) => ({ ...x, [k]: v }))
    setLocal((x) => (k === 'spec' ? without(x, 'refractive_index', 'sph_min', 'sph_max', 'cyl_max') : without(x, k)))
  }
  const kind = categories.find((c) => c.id === d.category_id)?.kind
  const isLens = kind === 'spectacle_lens'
  const isContact = kind === 'contact_lens'
  const err = (k: string) => local[k] ?? fail?.fields[k]

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const errs: FieldErrors = {}
    if (!d.name.trim()) errs.name = 'Nomni kiriting'
    if (!d.category_id) errs.category_id = 'Kategoriyani tanlang'
    const price = normalizeAmount(d.sale_price)
    if (!isDecimal(price)) errs.sale_price = "Sotuv narxi noto'g'ri"
    const disc = normalizeAmount(d.label_discount_price)
    if (disc && !isDecimal(disc)) errs.label_discount_price = "Yorliqdagi chegirma narxi noto'g'ri"
    const days = d.expiry_days.trim()
    if (isContact && days && !(/^\d{1,4}$/.test(days) && Number(days) >= 1 && Number(days) <= 3650))
      errs.expiry_days = "Linza muddati 1 dan 3650 kungacha butun son bo'lishi kerak"
    const dec = (v: string) => (v.trim() ? normalizeAmount(v) : null)
    for (const k of ['refractive_index', 'sph_min', 'sph_max', 'cyl_max'] as const) {
      if (isLens && d.spec[k].trim() && !isDecimal(normalizeAmount(d.spec[k]))) errs[k] = 'Son kiriting'
    }
    setLocal(errs)
    if (showInvalid(errs)) return
    const lines = d.lines.filter((l) => l.value_ids.length > 0)
    const lensSpec = isLens
      ? {
          refractive_index: dec(d.spec.refractive_index),
          design: d.spec.design,
          coating: orNull(d.spec.coating),
          sph_min: dec(d.spec.sph_min),
          sph_max: dec(d.spec.sph_max),
          cyl_max: dec(d.spec.cyl_max),
        }
      : null
    const common = {
      name: d.name.trim(),
      category_id: d.category_id,
      brand_id: d.brand_id || null,
      uom_id: d.uom_id || null,
      track_lot: d.track_lot,
      mxik_code: orNull(d.mxik_code),
      package_code: orNull(d.package_code),
      marking: orNull(d.marking),
      is_exam_service: d.is_exam_service,
      expiry_days: isContact && d.expiry_days.trim() ? Number(d.expiry_days) : null,
      sale_price: price,
      label_discount_price: disc || null,
      description: orNull(d.description),
      attribute_lines: lines,
      lens_spec: lensSpec,
    }
    const onSuccess = (p: ProductFull) => {
      toast.success(product ? 'Mahsulot saqlandi' : 'Mahsulot yaratildi')
      if (product) setD(toDraft(p))
      else {
        flushSync(() => setGuardOff(true))
        void navigate(`/catalog/products/${p.id}`, { replace: true })
      }
    }
    if (product) save.mutate({ id: product.id, body: { ...common, is_active: d.is_active } }, { onSuccess })
    else {
      const body: ProductBody = {
        ...common,
        type: d.type,
        barcode: orNull(d.barcode),
        sku: orNull(d.sku),
      }
      save.mutate({ id: null, body }, { onSuccess })
    }
  }

  const usedAttrs = d.lines.map((l) => l.attribute_id)
  const freeAttrs = attributes.filter((a) => !usedAttrs.includes(a.id))
  const attr = (id: string): AttributeFull | undefined => attributes.find((a) => a.id === id)
  const fieldsetOff = !canManage

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <fieldset disabled={fieldsetOff} className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardHeader title="Asosiy ma'lumot" />
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              {product && (
                <div className="sm:col-span-2">
                  <ProductImageEditor product={product} canManage={canManage} />
                </div>
              )}
              <div className="sm:col-span-2">
                <TextField
                  label="Nom"
                  value={d.name}
                  onChange={(e) => set('name', e.target.value)}
                  error={err('name')}
                  required
                />
              </div>
              <Select
                label="Kategoriya"
                value={d.category_id}
                onChange={(v) => set('category_id', v)}
                options={categories
                  .filter((c) => c.is_active || c.id === d.category_id)
                  .map((c) => ({ value: c.id, label: c.full_name }))}
                error={err('category_id')}
              />
              <Select
                label="Brend"
                value={d.brand_id}
                onChange={(v) => set('brand_id', v)}
                options={[OPT_NONE, ...brands.map((b) => ({ value: b.id, label: b.name }))]}
              />
              <Select
                label="O'lchov birligi"
                value={d.uom_id}
                onChange={(v) => set('uom_id', v)}
                options={[OPT_NONE, ...uoms.map((u) => ({ value: u.id, label: u.name }))]}
              />
              {product ? (
                <div className="flex flex-col gap-1.5">
                  <span className={LABEL}>Turi</span>
                  <p className="flex h-10 items-center text-sm text-ink">{TYPE_LABEL[product.type]}</p>
                </div>
              ) : (
                <Select
                  label="Turi"
                  value={d.type}
                  onChange={(v) => set('type', v as ProductType)}
                  options={(Object.keys(TYPE_LABEL) as ProductType[]).map((t) => ({ value: t, label: TYPE_LABEL[t] }))}
                  hint="Saqlangandan keyin o'zgartirib bo'lmaydi"
                />
              )}
              <div className="sm:col-span-2">
                <TextAreaField
                  label="Tavsif"
                  value={d.description}
                  onChange={(e) => set('description', e.target.value)}
                />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Narx va kodlar" />
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              <AmountField
                label="Sotuv narxi (so'm)"
                value={d.sale_price}
                onChange={(e) => set('sale_price', e.target.value)}
                error={err('sale_price')}
              />
              <AmountField
                label="Yorliqdagi chegirma narxi (so'm)"
                value={d.label_discount_price}
                onChange={(e) => set('label_discount_price', e.target.value)}
                hint="Bo'lsa, yorliqda eski narx chizilib ko'rsatiladi"
                error={err('label_discount_price')}
              />
              <TextField
                label="MXIK kodi"
                value={d.mxik_code}
                onChange={(e) => set('mxik_code', e.target.value)}
                error={err('mxik_code')}
              />
              <TextField
                label="Qadoq kodi"
                value={d.package_code}
                onChange={(e) => set('package_code', e.target.value)}
              />
              <TextField label="Markirovka" value={d.marking} onChange={(e) => set('marking', e.target.value)} />
              {isContact && (
                <TextField
                  label="Linza muddati (kun)"
                  inputMode="numeric"
                  value={d.expiry_days}
                  onChange={(e) => set('expiry_days', e.target.value)}
                  hint="Eslatmalar shu muddatga qarab ketadi"
                  error={err('expiry_days')}
                />
              )}
              {!product && (
                <>
                  <TextField
                    label="Shtrix-kod"
                    value={d.barcode}
                    onChange={(e) => set('barcode', e.target.value)}
                    hint="Atributsiz mahsulotning bitta varianti uchun. Bo'sh qoldirsangiz, keyin yaratish mumkin"
                    error={err('barcode')}
                  />
                  <TextField
                    label="SKU"
                    value={d.sku}
                    onChange={(e) => set('sku', e.target.value)}
                    error={err('sku')}
                  />
                </>
              )}
              <div className="flex flex-col gap-3 sm:col-span-2">
                <Checkbox
                  label="Partiya (lot) bo'yicha kuzatish"
                  checked={d.track_lot}
                  onChange={(e) => set('track_lot', e.target.checked)}
                />
                <Checkbox
                  label="Ko'rik xizmati"
                  checked={d.is_exam_service}
                  onChange={(e) => set('is_exam_service', e.target.checked)}
                />
                {product && (
                  <Checkbox label="Faol" checked={d.is_active} onChange={(e) => set('is_active', e.target.checked)} />
                )}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Atributlar" />
            <div className="flex flex-col gap-4 p-4">
              <p className="text-xs text-muted">
                Masalan: rang × jins. Saqlanganda variantlar avtomatik yaratiladi. Qiymat olib tashlansa, variant
                o'chirilmaydi, nofaol bo'ladi.
              </p>
              {d.lines.map((l, i) => {
                const a = attr(l.attribute_id)
                return (
                  <fieldset key={l.attribute_id} className="flex flex-col gap-2 rounded-md border border-line-soft p-3">
                    <legend className="px-1 text-sm font-semibold text-ink">{a?.name ?? 'Atribut'}</legend>
                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                      {(a?.values ?? []).map((v) => (
                        <Checkbox
                          key={v.id}
                          label={v.name}
                          checked={l.value_ids.includes(v.id)}
                          onChange={(e) =>
                            set(
                              'lines',
                              d.lines.map((x, j) =>
                                j === i
                                  ? {
                                      ...x,
                                      value_ids: e.target.checked
                                        ? [...x.value_ids, v.id]
                                        : x.value_ids.filter((y) => y !== v.id),
                                    }
                                  : x,
                              ),
                            )
                          }
                        />
                      ))}
                      {a && a.values.length === 0 && (
                        <span className="text-xs text-muted">
                          Bu atributda qiymat yo'q (Ma'lumotnomalar bo'limida qo'shing).
                        </span>
                      )}
                    </div>
                    <div>
                      <Button
                        variant="destructive"
                        size="sm"
                        icon={<IconTrash size={14} />}
                        onClick={() =>
                          set(
                            'lines',
                            d.lines.filter((_, j) => j !== i),
                          )
                        }
                      >
                        Atributni olib tashlash
                      </Button>
                    </div>
                  </fieldset>
                )
              })}
              {freeAttrs.length > 0 && (
                <Select
                  label="Atribut qo'shish"
                  value=""
                  placeholder="Atribut tanlang"
                  onChange={(v) => set('lines', [...d.lines, { attribute_id: v, value_ids: [] }])}
                  options={freeAttrs.map((a) => ({
                    value: a.id,
                    label: a.name,
                  }))}
                  icon={<IconPlus size={14} />}
                  className="sm:w-72"
                />
              )}
              {attributes.length === 0 && (
                <p className="text-xs text-muted">Atribut yo'q: avval Ma'lumotnomalar bo'limida yarating.</p>
              )}
            </div>
          </Card>

          {isLens && (
            <Card>
              <CardHeader title="Oyna parametrlari" />
              <div className="grid gap-4 p-4 sm:grid-cols-2">
                <TextField
                  label="Sinish indeksi (1.49–1.74)"
                  inputMode="decimal"
                  value={d.spec.refractive_index}
                  onChange={(e) => set('spec', { ...d.spec, refractive_index: e.target.value })}
                  error={err('refractive_index')}
                />
                <Select
                  label="Dizayn"
                  value={d.spec.design}
                  onChange={(v) => set('spec', { ...d.spec, design: v as LensDesign })}
                  options={(Object.keys(DESIGN_LABEL) as LensDesign[]).map((k) => ({
                    value: k,
                    label: DESIGN_LABEL[k],
                  }))}
                />
                <TextField
                  label="Qoplama"
                  value={d.spec.coating}
                  onChange={(e) => set('spec', { ...d.spec, coating: e.target.value })}
                />
                <TextField
                  label="SPH: eng kichik"
                  inputMode="decimal"
                  value={d.spec.sph_min}
                  onChange={(e) => set('spec', { ...d.spec, sph_min: e.target.value })}
                  error={err('sph_min')}
                />
                <TextField
                  label="SPH: eng katta"
                  inputMode="decimal"
                  value={d.spec.sph_max}
                  onChange={(e) => set('spec', { ...d.spec, sph_max: e.target.value })}
                  error={err('sph_max')}
                />
                <TextField
                  label="CYL: eng katta"
                  inputMode="decimal"
                  value={d.spec.cyl_max}
                  onChange={(e) => set('spec', { ...d.spec, cyl_max: e.target.value })}
                  error={err('cyl_max')}
                />
              </div>
            </Card>
          )}
        </fieldset>

        {canManage && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => void navigate('/catalog')}>
              Orqaga
            </Button>
            <Button type="submit" loading={save.isPending}>
              Saqlash
            </Button>
          </div>
        )}
      </form>
      {/* outside the form: Enter in a variant cell must not submit the product */}
      {product && (
        <Card>
          <CardHeader title="Variantlar" />
          <VariantsTable product={product} canManage={canManage} showCost={showCost} />
        </Card>
      )}
      {product && product.type === 'stock' && canSeeStock && (
        <Card>
          <CardHeader title="Filiallar bo'yicha qoldiq" />
          <BranchStock productId={product.id} />
        </Card>
      )}
    </div>
  )
}
