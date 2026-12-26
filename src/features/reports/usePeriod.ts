import { useSearchParams } from 'react-router-dom'

import { useBranches } from '@/api/branches'
import type { Period } from '@/api/reports'
import { usePageBranches } from '@/lib/currentBranch'
import { isIsoDate, monthStart, todayIso } from '@/lib/dates'
import { type Patch, useSetParams } from '@/lib/urlParams'


/**
 * Report filters live in the URL (?from=&to=&branch=): shareable, kept across report tabs, survive a reload.
 * Malformed values (impossible dates, a branch that isn't the user's) fall back to "this month, the branches ticked in the menu".
 * `valid` is false for a reversed range: reports then don't load (an empty table would look like "no sales").
 */
export function usePeriod(): [Period & { valid: boolean }, (patch: Patch) => void] {
  const [params] = useSearchParams()
  const set = useSetParams()
  const branches = useBranches().data ?? []
  const today = todayIso()
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const dateTo = isIsoDate(to) ? to : today
  const dateFrom = isIsoDate(from) ? from : monthStart(dateTo)
  const branch = params.get('branch') ?? ''
  const branchId = branches.some((b) => b.id === branch) ? branch : ''
  const branchIds = usePageBranches(branchId)
  return [{ dateFrom, dateTo, branchId, branchIds, valid: dateFrom <= dateTo }, set]
}

/** A choice kept in the URL, limited to the allowed values. */
