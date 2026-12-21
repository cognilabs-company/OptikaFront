import { useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { useBranches, useCompany } from '@/api/branches'
import type { Register } from '@/api/types'
import { cartSignature, useCart } from '@/features/pos/cartStore'
import {
  type DisplayLine,
  type DisplaySnapshot,
  openDisplayBridge,
  postDisplayMessage,
} from '@/features/pos/customerDisplayChannel'
import { lineDiscount, lineGross } from '@/features/pos/discount'
import { fromTiyin, sumQtys, toTiyin } from '@/lib/money'

const CONNECTED_TTL_MS = 12_000
const PING_INTERVAL_MS = 5_000

/**
 * Publishes the sanitized live cart state from `/pos` to any open `/pos/display` window via BroadcastChannel.
 * Returns whether a customer display window has recently answered a heartbeat.
 */
export function useCustomerDisplaySync(register: Register): boolean {
  const companyName = useCompany(true).data?.name ?? 'Optika'
  const branches = useBranches().data ?? []
  const branchName = branches.find((b) => b.id === register.branch_id)?.name ?? ''

  const cart = useCart(
    useShallow((s) => ({
      lines: s.lines,
      customer: s.customer,
      sellerId: s.sellerId,
      doctorId: s.doctorId,
      masterId: s.masterId,
      diagnosis: s.diagnosis,
      examIds: s.examIds,
      note: s.note,
      expectedDate: s.expectedDate,
      draft: s.draft,
      draftOf: s.draftOf,
      done: s.done,
    })),
  )

  const [connected, setConnected] = useState(false)
  const channelRef = useRef<BroadcastChannel | null>(null)
  const lastPongRef = useRef<number>(0)
  const prevLineQtyRef = useRef<Map<string, string>>(new Map())
  const latestSnapshotRef = useRef<DisplaySnapshot | null>(null)

  const signature = cartSignature({
    lines: cart.lines,
    customer: cart.customer,
    sellerId: cart.sellerId,
    doctorId: cart.doctorId,
    masterId: cart.masterId,
    diagnosis: cart.diagnosis,
    examIds: cart.examIds,
    note: cart.note,
    expectedDate: cart.expectedDate,
  })

  // Compute sanitized display snapshot (no phone number, cost, margin, credit limit or internal notes).
  const buildSnapshot = (lastUpdatedKey: string | null): DisplaySnapshot => {
    const base = {
      companyName,
      branchName,
      registerName: register.name,
      sentAt: Date.now(),
    }

    if (cart.done) {
      const due = toTiyin(cart.done.due_amount)
      const deposit = toTiyin(cart.done.deposit_total)
      const isPreorder =
        cart.done.status === 'preorder_open' ||
        cart.done.status === 'preorder_ready' ||
        (deposit > 0n && due > 0n)
      return {
        ...base,
        mode: 'paid',
        customerName: cart.done.customer_name ?? null,
        lines: [],
        units: '0',
        grossTotal: cart.done.amount_total,
        discountTotal: '0.00',
        total: cart.done.amount_total,
        lastUpdatedKey: null,
        isPreorder,
        paid: {
          number: cart.done.number,
          total: cart.done.amount_total,
          due: cart.done.due_amount,
          deposit: cart.done.deposit_total,
          isPreorder,
          completedAt: Date.now(),
        },
      }
    }

    if (cart.lines.length === 0) {
      return {
        ...base,
        mode: 'idle',
        customerName: cart.customer?.full_name ?? null,
        lines: [],
        units: '0',
        grossTotal: '0.00',
        discountTotal: '0.00',
        total: '0.00',
        lastUpdatedKey: null,
        isPreorder: false,
        paid: null,
      }
    }

    const displayLines: DisplayLine[] = []
    let grossSum = 0n
    let netSum = 0n

    for (const l of cart.lines) {
      const d = lineDiscount(l)
      const g = (() => {
        try {
          return lineGross(l)
        } catch {
          return 0n
        }
      })()
      const net = d ? d.net : g
      const disc = g > net ? g - net : 0n
      grossSum += g
      netSum += net
      displayLines.push({
        key: l.key,
        name: l.variant.name,
        combination: l.variant.combination,
        qty: l.qty,
        unitPrice: l.variant.price,
        gross: fromTiyin(g),
        net: fromTiyin(net),
        discount: fromTiyin(disc),
        thumbUrl: l.variant.thumb_url ?? null,
      })
    }

    const freshDraft = cart.draft !== null && cart.draftOf === signature
    const totalTiyin = freshDraft && cart.draft ? toTiyin(cart.draft.amount_total) : netSum
    const discountTiyin = grossSum > totalTiyin ? grossSum - totalTiyin : 0n
    const units = sumQtys(cart.lines.map((l) => l.qty))

    return {
      ...base,
      mode: freshDraft ? 'payment' : 'shopping',
      customerName: cart.customer?.full_name ?? null,
      lines: displayLines,
      units,
      grossTotal: fromTiyin(grossSum),
      discountTotal: fromTiyin(discountTiyin),
      total: fromTiyin(totalTiyin),
      lastUpdatedKey,
      isPreorder:
        freshDraft &&
        (cart.draft?.status === 'preorder_open' || cart.draft?.status === 'preorder_ready'),
      paid: null,
    }
  }

  // Open channel once per mounted workspace and reply to REQUEST_STATE / PING.
  useEffect(() => {
    const bridge = openDisplayBridge((msg) => {
      if (msg.type === 'REQUEST_STATE') {
        lastPongRef.current = Date.now()
        setConnected(true)
        if (latestSnapshotRef.current) {
          postDisplayMessage(bridge.channel, { type: 'STATE', payload: latestSnapshotRef.current })
        }
      } else if (msg.type === 'PONG') {
        lastPongRef.current = Date.now()
        setConnected(true)
      }
    })
    channelRef.current = bridge.channel
    postDisplayMessage(bridge.channel, { type: 'PING' })

    const timer = window.setInterval(() => {
      postDisplayMessage(bridge.channel, { type: 'PING' })
      if (Date.now() - lastPongRef.current > CONNECTED_TTL_MS) {
        setConnected(false)
      }
    }, PING_INTERVAL_MS)

    return () => {
      window.clearInterval(timer)
      channelRef.current = null
      bridge.close()
    }
  }, [])

  // Push snapshot whenever cart or branch info changes.
  useEffect(() => {
    const prev = prevLineQtyRef.current
    let changedKey: string | null = null
    for (const l of cart.lines) {
      if (prev.get(l.key) !== l.qty) {
        changedKey = l.key
      }
    }
    prevLineQtyRef.current = new Map(cart.lines.map((l) => [l.key, l.qty]))

    const snapshot = buildSnapshot(changedKey)
    const prevSnap = latestSnapshotRef.current
    const comparable = (s: DisplaySnapshot | null) =>
      s
        ? JSON.stringify({ ...s, sentAt: 0, paid: s.paid ? { ...s.paid, completedAt: 0 } : null })
        : ''
    if (comparable(snapshot) === comparable(prevSnap)) return
    latestSnapshotRef.current = snapshot
    postDisplayMessage(channelRef.current, { type: 'STATE', payload: snapshot })
  })

  return connected
}
