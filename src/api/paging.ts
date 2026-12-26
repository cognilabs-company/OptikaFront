import type { Page } from '@/api/types'

/** Where the next page starts; undefined = that was the last one. */
export function nextOffset(last: Page<unknown>) {
  const next = last.offset + last.items.length
  return last.items.length > 0 && next < last.total ? next : undefined
}

/** The pages loaded so far as one list. A row added meanwhile shifts the pages: the first copy is kept. */
export function allItems<T extends { id: string }>(pages: readonly Page<T>[] | undefined): T[] {
  return [...new Map((pages ?? []).flatMap((p) => p.items).map((x) => [x.id, x])).values()]
}
