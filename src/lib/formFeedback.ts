import { topDialog } from '@/lib/topLayer'

/** What a hand-made form keeps: field name → why it is refused, in the order of the fields. */
export type FieldErrors = Record<string, string>

/** The errors once these fields have been edited: a corrected field is not red until the next submit says so. */
export function without(errors: FieldErrors, ...edited: string[]): FieldErrors {
  if (!edited.some((k) => k in errors)) return errors
  return Object.fromEntries(Object.entries(errors).filter(([k]) => !edited.includes(k)))
}

/** The first red field of the form being sent: looked for around the pressed button first, then further out. */
function nearestInvalid(): HTMLElement | null {
  const el = document.activeElement
  let root: Element | null = !el || el === document.body ? (topDialog() ?? document.body) : el
  // the whole form, so its first field; a window's footer button stands outside the form it sends
  if ((el instanceof HTMLButtonElement || el instanceof HTMLInputElement) && el.form) root = el.form
  for (; root; root = root.parentElement) {
    const found = root.querySelector<HTMLElement>('[aria-invalid="true"]:not(:disabled)')
    if (found) return found
    if (root instanceof HTMLDialogElement) return null // never behind the open window
  }
  return null
}

/** Puts the cursor in the first red field; the marks may be drawn a few frames from now. */
export function focusInvalid() {
  let frames = 10
  const look = () => {
    const el = nearestInvalid()
    if (el) el.focus()
    else if (--frames > 0) requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
}

/**
 * A form that is not sent because of its fields: each reason stands under its field (a toast is for the server's
 * answer), and the cursor goes to the first one. Returns whether there was any: `if (showInvalid(errs)) return`.
 */
export function showInvalid(errors: FieldErrors): boolean {
  if (Object.keys(errors).length === 0) return false
  focusInvalid()
  return true
}
