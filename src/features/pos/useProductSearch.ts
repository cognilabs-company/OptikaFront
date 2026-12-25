import { useStockPages, useVariantPages } from '@/api/pos'
import type { Register } from '@/api/types'

/**
 * The till's product search, the same on the computer and on the phone: 20 at a time, the next ones as the list is
 * scrolled (`LoadMore`). Goods without stock are left out only when the register hides them and may not sell below
 * zero: what may be sold must be found.
 */
export function useProductSearch(register: Register, q: string) {
  const search = useVariantPages(register.branch_id, q)
  const pages = search.data?.pages ?? []
  const hide = register.hide_out_of_stock && !register.allow_negative_stock
  const stock = useStockPages(
    register.branch_id,
    pages.map((p) => p.items.map((v) => v.id)),
    register.show_stock_qty || hide,
  )
  // the server leaves out what was never in stock: once a page's answer is here, that means 0
  const onHand: Record<string, string | undefined> = {}
  pages.forEach((p, i) => {
    const known = stock[i]?.data
    if (known) for (const v of p.items) onHand[v.id] = known[v.id] ?? '0'
  })
  const shown = pages.flatMap((p, i) => {
    if (!hide || stock[i]?.isError) return p.items
    return p.items.filter((v) => v.type === 'service' || Number(onHand[v.id] ?? 0) > 0)
  })
  const checking = hide && stock.some((s) => s.isLoading) // which of the new ones are in stock is not known yet
  const loading = search.isFetching || checking
  return {
    /** a product added meanwhile shifts the pages: keep the first copy */
    items: [...new Map(shown.map((v) => [v.id, v])).values()],
    /** by variant id; absent = not known yet */
    onHand,
    /** how many the server found (more than are shown when the empty ones are hidden) */
    total: pages[0]?.total ?? 0,
    ready: search.data !== undefined,
    loading,
    error: search.data ? null : search.error,
    hasMore: search.hasNextPage || checking,
    moreFailed: search.isFetchNextPageError,
    loadMore: () => void search.fetchNextPage({ cancelRefetch: false }),
  }
}
