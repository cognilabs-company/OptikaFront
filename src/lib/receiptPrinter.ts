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

/** Is a working agent (with a printer) on this PC? Never throws: no agent = false. */
async function agentReady(): Promise<boolean> {
  try {
    const r = await fetch(`${AGENT}/health`, { signal: AbortSignal.timeout(1000) })
    if (!r.ok) return false
    const body = (await r.json()) as { ok?: unknown }
    return body.ok === true
  } catch {
    return false
  }
}

/** The agent's presence, remembered for 60 s (no health check per click or per render). */
function agentPresent(): Promise<boolean> {
  return queryClient.fetchQuery({ queryKey: printAgentKey, queryFn: agentReady, staleTime: 60_000, retry: false })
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

export type PrintResult = 'printed' | 'tab' | 'blocked'

/** Prints through the agent when there is one; otherwise (or on failure) opens the receipt tab. */
export async function printReceipt(orderId: string): Promise<PrintResult> {
  if (await agentPresent()) {
    try {
      await printViaAgent(orderId)
      toast.success('Chek chop etildi')
      return 'printed'
    } catch (err) {
      // the agent may be gone or out of paper: check again next time instead of trusting the cached "present"
      void queryClient.invalidateQueries({ queryKey: printAgentKey })
      const opened = openReceiptTab(orderId)
      const why = err instanceof AgentError ? err.message : errorMessage(err)
      toast.error(`Printer: ${why}. ${opened ? 'Chek brauzerda ochildi' : 'Chek oynasi bloklandi'}`)
      return opened ? 'tab' : 'blocked'
    }
  }
  if (openReceiptTab(orderId)) return 'tab'
  toast.error('Chek oynasi bloklandi')
  return 'blocked'
}

/**
 * The print button's state: one print at a time (a double press or P+click prints once), and the receipt link
 * to show when the popup was blocked.
 */
export function useReceiptPrinter() {
  const running = useRef(false)
  const [pending, setPending] = useState(false)
  const [blockedUrl, setBlockedUrl] = useState<string | null>(null)
  const print = useCallback(async (orderId: string) => {
    if (running.current) return
    running.current = true
    setPending(true)
    setBlockedUrl(null)
    try {
      const res = await printReceipt(orderId)
      if (res === 'blocked') setBlockedUrl(receiptUrl(orderId))
    } finally {
      running.current = false
      setPending(false)
    }
  }, [])
  return { print, pending, blockedUrl }
}
