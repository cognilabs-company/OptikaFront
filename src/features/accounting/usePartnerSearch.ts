import { useState } from 'react'

import { useMe } from '@/api/auth'
import { LOOKUP_LIMIT, type PartnerOption, usePartnerOptions } from '@/api/accounting'
import { hasPerm } from '@/lib/permissions'
import { useDebounce } from '@/lib/useDebounce'

/**
 * A partner list with its search box. Customers always need a search; suppliers and doctors only once their short
 * list is full, because the backend leaves out whoever comes after it. The chosen one stays in the list when the
 * next search doesn't find them.
 */
export function usePartnerSearch(type: string, id: string, named?: PartnerOption) {
  const byPhone = hasPerm(useMe().data, 'customer.read')
  const [text, setText] = useState('')
  const [picked, setPicked] = useState(named)
  const isCustomer = type === 'customer'
  const q = useDebounce(text.trim(), 300)
  const list = usePartnerOptions(type, q)
  const whole = usePartnerOptions(isCustomer ? '' : type, '')
  const isFull = (type === 'supplier' || type === 'doctor') && (whole.data?.length ?? 0) >= LOOKUP_LIMIT
  const found = list.data ?? []
  return {
    options: picked && picked.value === id && !found.some((o) => o.value === id) ? [picked, ...found] : found,
    isLoading: list.isLoading,
    isError: list.isError,
    needsText: isCustomer && q.length < 2,
    /** call with every choice: keeps its name for later searches */
    remember: (v: string) => setPicked(found.find((o) => o.value === v) ?? (picked?.value === v ? picked : undefined)),
    /** null = the list is complete, no search box needed */
    search:
      isCustomer || isFull || text !== ''
        ? {
            text,
            setText,
            label: isCustomer ? 'Mijozni qidirish' : type === 'supplier' ? 'Yetkazib beruvchini qidirish' : 'Shifokorni qidirish',
            placeholder: isCustomer && byPhone ? 'Ism yoki telefon' : type === 'supplier' ? 'Nomi' : 'Ismi',
          }
        : null,
    reset: () => {
      setText('')
      setPicked(undefined)
    },
  }
}
