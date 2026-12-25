let last: HTMLIFrameElement | null = null

/**
 * Prints a whole HTML document from the page the user is on: no tab, only the browser's print dialog. The document
 * lives in an unseen frame until the dialog is closed (a browser that never says so keeps it until the next print).
 */
export function printHtml(html: string): Promise<void> {
  last?.remove()
  const frame = document.createElement('iframe')
  last = frame
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  frame.className = 'pointer-events-none fixed top-0 left-0 size-0 border-0'
  frame.srcdoc = html
  return new Promise((resolve) => {
    frame.onload = () => {
      const w = frame.contentWindow
      w?.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 0))
      w?.print()
      resolve()
    }
    document.body.append(frame)
  })
}

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** Text typed by people (names, advice) goes into a printed document only through this. */
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c)
