import { type RefObject, useEffect } from 'react'

/**
 * Is this element out of the cashier's reach right now? True on a hidden tab (the Sale tab stays mounted behind the
 * others) and behind a dialog that does not contain it. Its window-level shortcuts must then do nothing: F10 on the
 * Orders tab must never pay the cart that waits on the Sale tab.
 */
export function outOfReach(el: HTMLElement | null): boolean {
  if (!el?.checkVisibility()) return true
  return Array.from(document.querySelectorAll('dialog[open]')).some((d) => !d.contains(el))
}

/** The till's keys for a money form: F1–F4 pick the payment method, F10 submits (the form checks itself). */
export function useMoneyHotkeys(form: RefObject<HTMLFormElement | null>, onMethod: (index: number) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const index = ['F1', 'F2', 'F3', 'F4'].indexOf(e.key)
      if ((index < 0 && e.key !== 'F10') || outOfReach(form.current)) return
      e.preventDefault()
      if (index >= 0) onMethod(index)
      else if (!e.repeat) form.current?.requestSubmit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
}
