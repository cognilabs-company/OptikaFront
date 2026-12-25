/** The part of Telegram's WebApp object we use (core.telegram.org/bots/webapps). Loaded only for `/tg-staff`. */
import { confirmAction } from '@/lib/confirm'
import { savedTheme, watchTheme } from '@/lib/theme'

interface TelegramWebApp {
  initData: string
  colorScheme: 'light' | 'dark'
  isVersionAtLeast: (version: string) => boolean
  ready: () => void
  expand: () => void
  close: () => void
  enableClosingConfirmation: () => void
  disableClosingConfirmation: () => void
  disableVerticalSwipes: () => void
  enableVerticalSwipes: () => void
  onEvent: (event: 'themeChanged', handler: () => void) => void
  offEvent: (event: 'themeChanged', handler: () => void) => void
  setHeaderColor: (color: string) => void
  setBackgroundColor: (color: string) => void
  showConfirm: (message: string, callback: (ok: boolean) => void) => void
  BackButton: {
    show: () => void
    hide: () => void
    onClick: (handler: () => void) => void
    offClick: (handler: () => void) => void
  }
  HapticFeedback: {
    impactOccurred: (style: 'light') => void
    notificationOccurred: (type: 'error' | 'success') => void
  }
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp }
  }
}

const SCRIPT_URL = 'https://telegram.org/js/telegram-web-app.js'
const LOAD_TIMEOUT_MS = 15_000

const app = () => window.Telegram?.WebApp
const supports = (version: string) => app()?.isVersionAtLeast(version) ?? false

/** Telegram's signed sign-in string. Read from memory each time, never stored by us. */
export const getInitData = () => app()?.initData ?? ''

/** Adds Telegram's script to the page. Rejects when telegram.org cannot be reached, so the screen can offer a retry. */
export function loadTelegram(): Promise<void> {
  if (app()) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => {
      window.clearTimeout(timer)
      script.remove()
      reject(new Error('telegram-web-app.js did not load'))
    }
    const timer = window.setTimeout(fail, LOAD_TIMEOUT_MS)
    script.src = SCRIPT_URL
    script.onload = () => {
      window.clearTimeout(timer)
      resolve()
    }
    script.onerror = fail
    document.head.append(script)
  })
}

/** The theme picked with our own button; until one is picked, Telegram's (that one is not saved). */
function syncTheme() {
  document.documentElement.dataset.theme = savedTheme() ?? (app()?.colorScheme === 'dark' ? 'dark' : 'light')
}

/** Telegram's own bar above the app takes the page's colour. */
function paintHeader() {
  const tg = app()
  if (!tg || !supports('6.1')) return
  const paper = getComputedStyle(document.documentElement).getPropertyValue('--color-paper').trim()
  tg.setHeaderColor(paper)
  tg.setBackgroundColor(paper)
}

/** Tells Telegram the app is drawn, opens it to full height and follows the theme. Returns the clean-up. */
export function startTelegram(): () => void {
  const tg = app()
  if (!tg) return () => undefined
  syncTheme()
  paintHeader()
  tg.ready()
  tg.expand()
  tg.onEvent('themeChanged', syncTheme)
  const unwatch = watchTheme(paintHeader)
  return () => {
    unwatch()
    tg.offEvent('themeChanged', syncTheme)
  }
}

export const closeApp = () => app()?.close()

/** A swipe down while scrolling the cart must not close the app. Returns the clean-up. */
export function lockSwipes(): () => void {
  const tg = app()
  if (!tg || !supports('7.7')) return () => undefined
  tg.disableVerticalSwipes()
  return () => tg.enableVerticalSwipes()
}

/** Telegram asks before closing the app: the cart lives only on this screen. Returns the clean-up. */
export function guardClose(): () => void {
  const tg = app()
  if (!tg || !supports('6.2')) return () => undefined
  tg.enableClosingConfirmation()
  return () => tg.disableClosingConfirmation()
}

export const hasBackButton = () => supports('6.1')

/** Shows Telegram's own back button while the screen is open. Returns the clean-up. */
export function showBackButton(onBack: () => void): () => void {
  const tg = app()
  if (!tg || !hasBackButton()) return () => undefined
  tg.BackButton.onClick(onBack)
  tg.BackButton.show()
  return () => {
    tg.BackButton.offClick(onBack)
    tg.BackButton.hide()
  }
}

export function haptic(kind: 'press' | 'success' | 'error') {
  const tg = app()
  if (!tg || !supports('6.1')) return
  if (kind === 'press') tg.HapticFeedback.impactOccurred('light')
  else tg.HapticFeedback.notificationOccurred(kind)
}

/** Telegram's own question popup; our dialog in clients too old to have it. */
export function askConfirm(title: string, message: string, confirmLabel: string): Promise<boolean> {
  const tg = app()
  const ours = () => confirmAction({ title, message, confirmLabel, tone: 'primary' })
  if (!tg || !supports('6.2')) return ours()
  return new Promise((resolve) => {
    try {
      tg.showConfirm(`${title}\n${message}`, resolve)
    } catch {
      void ours().then(resolve) // another popup is still open
    }
  })
}
