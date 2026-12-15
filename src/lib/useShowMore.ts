import { useState } from 'react'

export const SHOW_STEP = 200

/**
 * Long tables render in steps (200 rows, then "Yana ko'rsatish"): a count sheet or a report with thousands of rows
 * stays fast to type and scroll in. The limit falls back to the first step when `key` (the filter) changes.
 */
export function useShowMore(key: string, step = SHOW_STEP): [number, () => void] {
  const [state, setState] = useState({ key, limit: step })
  const limit = state.key === key ? state.limit : step
  return [limit, () => setState({ key, limit: limit + step })]
}
