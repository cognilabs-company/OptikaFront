import { useQuery } from '@tanstack/react-query'

import { api } from '@/api/client'
import { type CategoryRow, type ProductFull, useCategoryList } from '@/api/catalog'
import type { Page, Variant } from '@/api/types'

/**
 * Optical lab services (fitting a lens into a frame, etc.): products whose category kind is `lab`
 * (Odoo: "5- Optik Laboratoriya / 1- Ko'zoynak yasash"). The backend opens a workshop job for them and pays
 * the master a share of their sum (a commission rule); the POS offers them as one-click buttons, the ERP edits their names and prices.
 */

/** Lab categories that are not under another lab category (a variant/product query by id takes the subtree). */
function labRoots(rows: CategoryRow[]): CategoryRow[] {
  const lab = rows.filter((c) => c.kind === 'lab')
  const ids = new Set(lab.map((c) => c.id))
  return lab.filter((c) => !c.parent_id || !ids.has(c.parent_id))
}

export function useLabCategories(includeInactive = false) {
  const cats = useCategoryList(includeInactive)
  const all = (cats.data ?? []).filter((c) => c.kind === 'lab')
  return { ...cats, all, roots: labRoots(cats.data ?? []) }
}

/** POS: the active lab services of the branch, with the branch price. */
export function useLabServices(branchId: string | undefined) {
  const cats = useLabCategories()
  const rootIds = cats.roots.map((c) => c.id)
  const q = useQuery({
    queryKey: ['pos', 'lab-services', branchId ?? '', rootIds],
    enabled: Boolean(branchId) && cats.isSuccess,
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }) => {
      const pages = await Promise.all(
        rootIds.map(
          async (id) =>
            (
              await api.get<Page<Variant>>('/catalog/variants', {
                params: { category_id: id, branch_id: branchId, limit: 100 },
                signal,
              })
            ).data.items,
        ),
      )
      const seen = new Set<string>()
      return pages
        .flat()
        .filter((v) => !seen.has(v.id) && seen.add(v.id))
        .sort((a, b) => Number(a.price) - Number(b.price) || a.name.localeCompare(b.name))
    },
  })
  return {
    ...q,
    isPending: cats.isPending || (q.isPending && q.fetchStatus !== 'idle'),
    isError: cats.isError || q.isError,
    error: cats.error ?? q.error,
  }
}

/** Variant ids of the branch lab services (does the cart hold one? then a master should be chosen). */
export function useLabServiceIds(branchId: string | undefined): Set<string> {
  const services = useLabServices(branchId)
  return new Set((services.data ?? []).map((v) => v.id))
}

/** ERP: every lab service product (active and archived), for editing names, prices and archiving. */
export function useLabProducts() {
  const cats = useLabCategories(true)
  const rootIds = cats.roots.map((c) => c.id)
  const q = useQuery({
    queryKey: ['catalog', 'products', 'lab', rootIds],
    enabled: cats.isSuccess,
    queryFn: async ({ signal }) => {
      const pages = await Promise.all(
        rootIds.map(
          async (id) =>
            (
              await api.get<Page<ProductFull>>('/catalog/products', {
                params: { category_id: id, include_inactive: true, limit: 100 },
                signal,
              })
            ).data.items,
        ),
      )
      const seen = new Set<string>()
      return pages
        .flat()
        .filter((p) => !seen.has(p.id) && seen.add(p.id))
        .sort(
          (a, b) =>
            Number(b.is_active) - Number(a.is_active) ||
            Number(a.sale_price) - Number(b.sale_price) ||
            a.name.localeCompare(b.name),
        )
    },
  })
  return { products: q, categories: cats }
}
