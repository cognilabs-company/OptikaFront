/**
 * List state in the URL: filters and the page survive a reload, a shared link and Back from a detail page.
 * URL params are user input, so every reader validates and falls back instead of trusting them.
 */
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

export type Patch = Partial<Record<string, string>>

const OFFSET = 'offset'

/**
 * Writes search params in place (replace: filter changes don't pile up in history). A filter change resets the page.
 * Starts from the live URL, not this render's params: a delayed write (the search box) must not undo a change made
 * in between (React Router's `prev` is the params of the render that created the setter).
 */
export function useSetParams() {
  const [, setParams] = useSearchParams()
  return (patch: Patch) =>
    setParams(
      () => {
        const p = new URLSearchParams(window.location.search)
        if (!(OFFSET in patch)) p.delete(OFFSET)
        for (const [k, v] of Object.entries(patch)) {
          if (v) p.set(k, v)
          else p.delete(k)
        }
        return p
      },
      // sync, not a transition: inputs bound to the URL (search box, checkboxes) must never show the old value
      { replace: true, flushSync: true },
    )
}

/** One of a fixed set of values; anything else in the URL means the fallback. */
export function useChoiceParam<T extends string>(
  name: string,
  allowed: readonly T[],
  fallback: T,
): [T, (v: T) => void] {
  const [params] = useSearchParams()
  const set = useSetParams()
  const raw = params.get(name) ?? ''
  const value = (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback
  return [value, (v: T) => set({ [name]: v === fallback ? '' : v })]
}

/** An on/off switch: present as "1", absent when off. */
export function useFlagParam(name: string): [boolean, (v: boolean) => void] {
  const [params] = useSearchParams()
  const set = useSetParams()
  return [params.get(name) === '1', (v: boolean) => set({ [name]: v ? '1' : '' })]
}

/**
 * Page offset kept in the URL. Every filter change through useSetParams drops it; the one filter outside the URL,
 * the branch, drops it in BranchSelect. A reload or a shared link opens the same page.
 */
export function usePaging(): [number, (offset: number) => void] {
  const [params] = useSearchParams()
  const set = useSetParams()
  const raw = params.get(OFFSET) ?? ''
  const offset = /^\d{1,7}$/.test(raw) ? Number(raw) : 0
  return [offset, (o: number) => set({ [OFFSET]: o > 0 ? String(o) : '' })]
}

/**
 * A search box bound to the URL: typing stays local (no navigation per keystroke) and reaches the URL after a pause.
 * A change of the URL value from outside (Back, a link) replaces the local text.
 * Returns [what the box shows, the applied (URL) value, onChange].
 */
export function useSearchParam(name: string, delay = 300, maxLength = 100): [string, string, (v: string) => void] {
  const [params] = useSearchParams()
  const set = useSetParams()
  const url = (params.get(name) ?? '').slice(0, maxLength)
  const [local, setLocal] = useState({ url, text: url })
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  // our own write coming back trimmed ("red " -> "red") keeps what is typed; anything else in the URL wins
  const text = local.url === url || local.text.trim() === url ? local.text : url
  const onChange = (v: string) => {
    const t = v.slice(0, maxLength)
    setLocal({ url, text: t })
    clearTimeout(timer.current)
    const from = url
    timer.current = setTimeout(() => {
      // the URL changed meanwhile (Back, a link): that navigation wins over this stale text
      const now = new URLSearchParams(window.location.search).get(name) ?? ''
      if (now.slice(0, maxLength) === from) set({ [name]: t.trim() })
    }, delay)
  }
  return [text, url.trim(), onChange]
}
