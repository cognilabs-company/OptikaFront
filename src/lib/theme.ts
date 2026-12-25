/**
 * Light / dark theme: <html data-theme>. public/theme-init.js sets it before the first paint (saved choice, else
 * the system preference); toggling saves the choice and reveals the new theme as a circle growing from the toggle
 * (View Transitions API). Without that API, or with reduced motion, it simply switches.
 */
import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

export type Theme = 'light' | 'dark'
const KEY = 'optika-theme'

function current(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

function subscribe(onChange: () => void) {
  const mo = new MutationObserver(onChange)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => mo.disconnect()
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, current, () => 'light')
}

/** The theme the person picked here themselves; null = never picked. */
export function savedTheme(): Theme | null {
  try {
    const t = localStorage.getItem(KEY)
    return t === 'dark' || t === 'light' ? t : null
  } catch {
    return null
  }
}

/** Runs `onChange` at every switch of the theme, whoever made it. Returns the clean-up. */
export const watchTheme = subscribe

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // private mode: the switch still works for this visit
  }
}

/** Switch theme; `from` = the toggle button, the circle grows from its centre. */
export function toggleTheme(from?: HTMLElement | null) {
  const next: Theme = current() === 'dark' ? 'light' : 'dark'
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!document.startViewTransition || reduce || !from) {
    apply(next)
    return
  }
  const r = from.getBoundingClientRect()
  const x = r.left + r.width / 2
  const y = r.top + r.height / 2
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  const t = document.startViewTransition(() => flushSync(() => apply(next)))
  void t.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 600, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' },
    )
  })
}
