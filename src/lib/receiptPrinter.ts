import { useQuery } from '@tanstack/react-query'
import { useCallback, useRef, useState } from 'react'

import { api } from '@/api/client'
import { errorMessage } from '@/api/errors'
import { receiptUrl } from '@/api/pos'
import type { EscposOut } from '@/api/types'
import { queryClient } from '@/app/queryClient'
import { toast } from '@/lib/toast'

/**
 * Receipt printing at the till. A local print agent (http://127.0.0.1:9100) on the till PC sends ESC/POS
 * straight to the thermal printer: no tab, no print dialog. Without the agent (or when it fails) the HTML receipt
 * opens in a new tab as before. Plain fetch, not `api`: the agent is another origin and needs no cookie/CSRF header.
 */
const AGENT = 'http://127.0.0.1:9100'
export const printAgentKey = ['print-agent'] as const

interface AgentHealth {
  ok: boolean
  error: string | null
}

/** Is a working agent (with a printer) on this PC? Never throws; preserves the agent's error message if reachable. */
async function agentReady(): Promise<AgentHealth> {
  try {
    const r = await fetch(`${AGENT}/health`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(2000),
    })
    if (!r.ok) return { ok: false, error: null }
    const body = (await r.json()) as { ok?: unknown; error?: unknown }
    if (body.ok === true) return { ok: true, error: null }
    return { ok: false, error: typeof body.error === 'string' && body.error ? body.error : null }
  } catch {
    return { ok: false, error: null }
  }
}

/**
 * The agent's presence, remembered for 60 s ONLY when healthy.
 * Failures (timeout on cold spooler, Local Network Access prompt, unplugged printer) are never cached for 60 s,
 * so the next print checks the agent again instead of getting stuck opening browser tabs.
 */
async function agentPresent(): Promise<AgentHealth> {
  const health = await queryClient.fetchQuery({
    queryKey: printAgentKey,
    queryFn: agentReady,
    staleTime: (q) => (q.state.data?.ok ? 60_000 : 0),
    retry: false,
  })
  return health
}

/** The agent's own (Uzbek) error text. */
class AgentError extends Error {}

/** One POST /print. Never retried: the agent may have printed already, a retry would print a second receipt. */
async function printViaAgent(orderId: string): Promise<void> {
  const { data } = await api.get<EscposOut>(`/pos/orders/${orderId}/receipt/escpos`)
  let r: Response
  try {
    r = await fetch(`${AGENT}/print`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ escpos: data.escpos }),
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    throw new AgentError("agent javob bermadi")
  }
  if (r.ok) return
  const body = (await r.json().catch(() => null)) as { error?: unknown } | null
  throw new AgentError(typeof body?.error === 'string' && body.error ? body.error : `xato ${r.status}`)
}

/** Opens the HTML receipt; false when the browser blocked the popup. */
function openReceiptTab(orderId: string): boolean {
  // no 'noopener' feature: with it window.open always returns null and a blocked popup can't be told apart
  const w = window.open(receiptUrl(orderId), '_blank')
  if (!w) return false
  w.opener = null
  return true
}

/** Cached print-agent readiness for POS status UI (shares cache with `printReceipt`). */
export function usePrintAgentStatus() {
  return useQuery({
    queryKey: printAgentKey,
    queryFn: agentReady,
    staleTime: (q) => (q.state.data?.ok ? 60_000 : 0),
    retry: false,
  })
}

export type PrintResult = 'printed' | 'tab' | 'blocked' | 'error'

/** Prints through the agent when there is one; otherwise (or on agent failure) opens the receipt tab. */
export async function printReceipt(orderId: string): Promise<PrintResult> {
  const health = await agentPresent()
  if (health.ok) {
    try {
      await printViaAgent(orderId)
      toast.success('Chek chop etildi')
      return 'printed'
    } catch (err) {
      if (err instanceof AgentError) {
        // the agent may be gone or out of paper: check again next time instead of trusting the cached "present"
        void queryClient.invalidateQueries({ queryKey: printAgentKey })
        const opened = openReceiptTab(orderId)
        toast.error(`Printer: ${err.message}. ${opened ? 'Chek brauzerda ochildi' : 'Chek oynasi bloklandi'}`)
        return opened ? 'tab' : 'blocked'
      }
      // Backend / network failed while fetching ESC/POS: do not blame the printer or open a broken error tab.
      toast.error(`Chekni yuklab bo'lmadi: ${errorMessage(err)}`)
      return 'error'
    }
  }
  const opened = openReceiptTab(orderId)
  if (health.error) {
    toast.error(`Printer: ${health.error}. ${opened ? 'Chek brauzerda ochildi' : 'Chek oynasi bloklandi'}`)
  } else if (!opened) {
    toast.error('Chek oynasi bloklandi')
  }
  return opened ? 'tab' : 'blocked'
}

/**
 * The print button's state: one print at a time (a double press or P+click prints once), and the receipt link
 * to show when the popup was blocked.
 */
export function useReceiptPrinter() {
  const running = useRef(false)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [blockedUrl, setBlockedUrl] = useState<string | null>(null)
  const print = useCallback(async (orderId: string) => {
    if (running.current) return
    running.current = true
    setPendingId(orderId)
    setBlockedUrl(null)
    try {
      const res = await printReceipt(orderId)
      if (res === 'blocked') setBlockedUrl(receiptUrl(orderId))
    } finally {
      running.current = false
      setPendingId(null)
    }
  }, [])
  return { print, pendingId, blockedUrl }
}
