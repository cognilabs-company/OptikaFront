import { Link, useNavigate } from 'react-router-dom'

import { useMe } from '@/api/auth'
import {
  PRODUCTS_PAGE,
  type ProductFull,
  type ProductType,
  useBrands,
  useCategoryList,
  useGenerateBarcodes,
  useProducts,
} from '@/api/catalog'
import { errorMessage } from '@/api/errors'
import { Pager } from '@/components/Pager'
import { Select } from '@/components/Select'
import { IconBox, IconPlus, IconSearch } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Badge, Button, Card, EmptyState, ErrorState, FIELD, LABEL, SkeletonRows } from '@/components/ui'
import { confirmAction } from '@/lib/confirm'
import { formatMoney } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { useChoiceParam, usePaging, useSearchParam } from '@/lib/urlParams'

import { TYPE_LABEL } from './labels'
import { ProductThumb } from './ProductThumb'
import { ScrollArea } from '@/components/ScrollArea'

const TYPES = Object.keys(TYPE_LABEL) as ProductType[]

/** Average cost of a product's variants: one figure, or "from – to" when they differ. */
function costRange(p: ProductFull): string {
  const costs = p.variants.map((v) => v.avg_cost).filter((c): c is string => c !== null && c !== undefined)
  if (costs.length === 0) return '—'
  const sorted = [...costs].sort((a, b) => Number(a) - Number(b))
  const lo = sorted[0] ?? '0'
  const hi = sorted[sorted.length - 1] ?? lo
  return Number(lo) === Number(hi) ? formatMoney(lo) : `${formatMoney(lo)} – ${formatMoney(hi)}`
}

export function ProductsPage() {
  const me = useMe().data
  const navigate = useNavigate()
  const categories = useCategoryList()
  const brands = useBrands()
  const [text, q, setQ] = useSearchParam('q')
  const [type, setType] = useChoiceParam<ProductType | ''>('type', TYPES, '')
  const [active, setActive] = useChoiceParam<'yes' | 'no' | 'all'>('active', ['yes', 'no', 'all'], 'yes')
  const catIds = (categories.data ?? []).map((c) => c.id)
  const [categoryId, setCategoryId] = useChoiceParam<string>('category', ['', ...catIds], '')
  const [offset, setOffset] = usePaging()
  const list = useProducts({ q, categoryId, type, active, offset })
  const generate = useGenerateBarcodes()
  const page = list.data
  const canManage = hasPerm(me, 'catalog.manage')
  const showCost = hasPerm(me, 'cost.view')
  const categoryName = (id: string) => categories.data?.find((c) => c.id === id)?.full_name ?? '—'
  const brandName = (id: string | null) => (id ? (brands.data?.find((b) => b.id === id)?.name ?? '—') : '—')
  const filtered = Boolean(q || categoryId || type || active !== 'yes')

  const makeBarcodes = async () => {
    const ok = await confirmAction({
      title: 'Shtrix-kod yaratasizmi?',
      message: "Shtrix-kodi yo'q barcha variantlarga EAN-13 kod beriladi. Bu amalni qaytarib bo'lmaydi.",
      confirmLabel: 'Yaratish',
    })
    if (ok) generate.mutate()
  }

  return (
    <div className="flex flex-col gap-4">
      <Card as="div" className="flex flex-wrap items-end gap-x-4 gap-y-3 p-4">
        <div className="flex w-full min-w-56 flex-col gap-1.5 sm:w-64">
          <label htmlFor="product-q" className={LABEL}>
            Qidiruv
          </label>
          <div className="relative">
            <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input
              id="product-q"
              type="search"
              value={text}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Nom, SKU yoki shtrix-kod"
              className={`${FIELD} pl-9`}
              autoComplete="off"
            />
          </div>
        </div>
        <Select
          label="Kategoriya"
          className="w-full sm:w-56"
          value={categoryId}
          onChange={setCategoryId}
          options={[{ value: '', label: 'Hammasi' }, ...(categories.data ?? []).map((c) => ({ value: c.id, label: c.full_name }))]}
        />
        <Select
          label="Turi"
          className="w-full sm:w-40"
          value={type}
          onChange={(v) => setType(v as ProductType | '')}
          options={[{ value: '', label: 'Hammasi' }, ...TYPES.map((t) => ({ value: t, label: TYPE_LABEL[t] }))]}
        />
        <Select
          label="Holat"
          className="w-full sm:w-40"
          value={active}
          onChange={(v) => setActive(v as 'yes' | 'no' | 'all')}
          options={[
            { value: 'yes', label: 'Faol' },
            { value: 'no', label: 'Nofaol' },
            { value: 'all', label: 'Hammasi' },
          ]}
        />
        {canManage && (
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            <Button variant="secondary" loading={generate.isPending} onClick={() => void makeBarcodes()}>
              Shtrix-kod yaratish
            </Button>
            <Button icon={<IconPlus size={16} />} onClick={() => void navigate('/catalog/products/new')}>
              Yangi mahsulot
            </Button>
          </div>
        )}
      </Card>
      {generate.isSuccess && (
        <Alert tone="ok">
          {generate.data > 0 ? `${generate.data} ta variantga shtrix-kod yaratildi` : "Shtrix-kodsiz variant yo'q"}
        </Alert>
      )}
      {generate.error && <Alert>{errorMessage(generate.error)}</Alert>}

      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && (
        <EmptyState
          icon={<IconBox size={22} />}
          title={filtered ? 'Mahsulot topilmadi' : "Mahsulot yo'q"}
          hint={filtered ? "Qidiruv yoki filtrni o'zgartirib ko'ring." : "Mahsulotlar shu yerda ko'rinadi."}
        />
      )}
      {page && page.items.length > 0 && (
        <ScrollArea className={`${WRAP} ${list.isPlaceholderData ? 'opacity-60' : ''}`} aria-busy={list.isPlaceholderData || undefined}>
          <table className={`${TABLE} min-w-[52rem]`}>
            <thead>
              <tr>
                <th className={TH}>Nom</th>
                <th className={TH}>Kategoriya</th>
                <th className={TH}>Brend</th>
                <th className={TH}>Turi</th>
                <th className={`${TH} ${NUM}`}>Sotuv narxi</th>
                {showCost && <th className={`${TH} ${NUM}`}>O'rtacha tannarx</th>}
                <th className={`${TH} ${NUM}`}>Variantlar</th>
                <th className={TH}>Holat</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((p) => (
                <tr key={p.id}>
                  <td className={TD}>
                    <div className="flex items-center gap-3">
                      <ProductThumb src={p.thumb_url} size="sm" />
                      <Link className="font-medium text-coat hover:underline" to={`/catalog/products/${p.id}`}>
                        {p.name}
                      </Link>
                    </div>
                  </td>
                  <td className={TD}>{categoryName(p.category_id)}</td>
                  <td className={TD}>{brandName(p.brand_id ?? null)}</td>
                  <td className={TD}>{TYPE_LABEL[p.type]}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(p.sale_price)}</td>
                  {showCost && <td className={`${TD} ${NUM}`}>{costRange(p)}</td>}
                  <td className={`${TD} ${NUM}`}>{p.variants.length}</td>
                  <td className={TD}>{p.is_active ? <Badge tone="ok">Faol</Badge> : <Badge tone="muted">Nofaol</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={PRODUCTS_PAGE} offset={offset} onChange={setOffset} />}
    </div>
  )
}
