import { z } from 'zod'

import { onIdentityChange } from '@/lib/identity'

const CHANNEL_NAME = 'optika-customer-display'
const STORAGE_KEY = 'optika-customer-display-state'
const DISPLAY_WINDOW_NAME = 'optika-customer-display'

export const displayLineSchema = z.object({
  key: z.string(),
  name: z.string(),
  combination: z.string(),
  qty: z.string(),
  unitPrice: z.string(),
  gross: z.string(),
  net: z.string(),
  discount: z.string(),
  thumbUrl: z.string().nullable(),
})

export const displayPaidSchema = z.object({
  number: z.string(),
  total: z.string(),
  due: z.string(),
  deposit: z.string(),
  isPreorder: z.boolean(),
  completedAt: z.number(),
})

export const displaySnapshotSchema = z.object({
  mode: z.enum(['idle', 'shopping', 'payment', 'paid']),
  companyName: z.string(),
  branchName: z.string(),
  registerName: z.string(),
  customerName: z.string().nullable(), // name only — never phone, credit limit or internal notes
  lines: z.array(displayLineSchema),
  units: z.string(),
  grossTotal: z.string(),
  discountTotal: z.string(),
  total: z.string(),
  lastUpdatedKey: z.string().nullable(),
  isPreorder: z.boolean(),
  paid: displayPaidSchema.nullable(),
  sentAt: z.number(),
})

export const displayMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('STATE'), payload: displaySnapshotSchema }),
  z.object({ type: z.literal('REQUEST_STATE') }),
  z.object({ type: z.literal('PING') }),
  z.object({ type: z.literal('PONG') }),
  z.object({ type: z.literal('CLEAR') }),
])

export type DisplayLine = z.infer<typeof displayLineSchema>
export type DisplayPaid = z.infer<typeof displayPaidSchema>
export type DisplaySnapshot = z.infer<typeof displaySnapshotSchema>
export type DisplayMessage = z.infer<typeof displayMessageSchema>

export const IDLE_SNAPSHOT: DisplaySnapshot = {
  mode: 'idle',
  companyName: '',
  branchName: '',
  registerName: '',
  customerName: null,
  lines: [],
  units: '0',
  grossTotal: '0.00',
  discountTotal: '0.00',
  total: '0.00',
  lastUpdatedKey: null,
  isPreorder: false,
  paid: null,
  sentAt: 0,
}

function createChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null
  try {
    return new BroadcastChannel(CHANNEL_NAME)
  } catch {
    return null
  }
}

export const PAID_DISPLAY_TTL_MS = 12_000
export const STALE_SNAPSHOT_TTL_MS = 30_000

export function isSnapshotExpired(snapshot: DisplaySnapshot, now = Date.now()): boolean {
  if (snapshot.mode === 'paid' && snapshot.paid) {
    return now - snapshot.paid.completedAt > PAID_DISPLAY_TTL_MS
  }
  if (snapshot.mode !== 'idle' && snapshot.sentAt > 0) {
    return now - snapshot.sentAt > STALE_SNAPSHOT_TTL_MS
  }
  return false
}

export function readStoredDisplayState(): DisplaySnapshot | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = displaySnapshotSchema.safeParse(JSON.parse(raw) as unknown)
    if (!parsed.success) return null
    return isSnapshotExpired(parsed.data) ? null : parsed.data
  } catch {
    return null
  }
}

function writeStoredDisplayState(snapshot: DisplaySnapshot): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
  } catch {
    // storage quota / private mode: BroadcastChannel still delivers live updates
  }
}

export function clearStoredDisplayState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
}

/** Sends a validated message across same-origin browser tabs/windows. */
export function postDisplayMessage(channel: BroadcastChannel | null, message: DisplayMessage): void {
  if (message.type === 'STATE') writeStoredDisplayState(message.payload)
  if (message.type === 'CLEAR') clearStoredDisplayState()
  channel?.postMessage(message)
}

/** Opens a BroadcastChannel + `storage` fallback listener; returns cleanup callback. */
export function openDisplayBridge(onMessage: (msg: DisplayMessage) => void): {
  channel: BroadcastChannel | null
  close: () => void
} {
  const channel = createChannel()
  const onChannelMessage = (event: MessageEvent<unknown>) => {
    const parsed = displayMessageSchema.safeParse(event.data)
    if (parsed.success) onMessage(parsed.data)
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return
    if (!event.newValue) {
      onMessage({ type: 'CLEAR' })
      return
    }
    try {
      const parsed = displaySnapshotSchema.safeParse(JSON.parse(event.newValue) as unknown)
      if (parsed.success) onMessage({ type: 'STATE', payload: parsed.data })
    } catch {
      // ignore malformed payloads
    }
  }
  channel?.addEventListener('message', onChannelMessage)
  window.addEventListener('storage', onStorage)
  return {
    channel,
    close: () => {
      channel?.removeEventListener('message', onChannelMessage)
      channel?.close()
      window.removeEventListener('storage', onStorage)
    },
  }
}

/** Opens (or focuses) the customer-facing display popup on the second monitor. */
export function openCustomerDisplayWindow(): Window | null {
  const win = window.open(
    '/pos/display',
    DISPLAY_WINDOW_NAME,
    'popup,width=1280,height=720,menubar=no,toolbar=no,location=no,status=no',
  )
  win?.focus()
  return win
}

// Clear any customer data from localStorage on login/PIN switch/logout.
onIdentityChange(() => {
  clearStoredDisplayState()
  const ch = createChannel()
  ch?.postMessage({ type: 'CLEAR' } satisfies DisplayMessage)
  ch?.close()
})
