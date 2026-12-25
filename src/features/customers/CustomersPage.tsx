import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { CUSTOMERS_PAGE, useCustomerList, useDistricts } from '@/api/customers'
import { errorMessage } from '@/api/errors'
import { DateField } from '@/components/DateField'
import { Pager } from '@/components/Pager'
import { Select } from '@/components/Select'
import { IconPlus, IconSearch, IconUsers } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, Card, EmptyState, ErrorState, FIELD, LABEL, SkeletonRows } from '@/components/ui'
import { isIsoDate } from '@/lib/dates'
import { CUSTOMER_BOT } from '@/lib/features'
import { formatMoney } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { toast } from '@/lib/toast'
import { usePaging, useSearchParam, useSetParams } from '@/lib/urlParams'

import { NewCustomerModal } from './NewCustomerModal'
import { ScrollArea } from '@/components/ScrollArea'
import { formatPhone } from '@/lib/phone'

export function CustomersPage() {
  const me = useMe().data
  const [params] = useSearchParams()
  const setParams = useSetParams()
  const [offset, setOffset] = usePaging()
  const [text, q, setQ] = useSearchParam('q')
  const districts = useDistricts()
  const [creating, setCreating] = useState(false)

  const rawDistrict = params.get('district') ?? ''
  const districtId = districts.data?.some((d) => d.id === rawDistrict) ? rawDistrict : ''
  const from = isIsoDate(params.get('from') ?? '') ? (params.get('from') ?? '') : ''
  const to = isIsoDate(params.get('to') ?? '') ? (params.get('to') ?? '') : ''

  const list = useCustomerList({ q, districtId, birthdayFrom: from, birthdayTo: to, offset })
  const page = list.data
  const filtered = Boolean(q || districtId || from || to)
  const canManage = hasPerm(me, 'customer.manage')

  return (
    <div className="flex flex-col gap-4">
      <Card as="div" className="flex flex-wrap items-end gap-x-4 gap-y-3 p-4">
        <div className="flex w-full min-w-56 flex-col gap-1.5 sm:w-72">
          <label htmlFor="customer-q" className={LABEL}>
            Qidiruv
          </label>
          <div className="relative">
            <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input
              id="customer-q"
              type="search"
              value={text}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ism yoki telefon"
              className={`${FIELD} pl-9`}
              autoComplete="off"
            />
          </div>
        </div>
        <Select
          label="Tuman"
          className="w-full sm:w-56"
          value={districtId}
          onChange={(v) => setParams({ district: v })}
          options={[{ value: '', label: 'Hammasi' }, ...(districts.data ?? []).map((d) => ({ value: d.id, label: d.name }))]}
        />
        <DateField
          label="Tug'ilgan kun: dan"
          className="w-full sm:w-44"
          value={from}
          max={to || undefined}
          onChange={(v) => setParams({ from: v })}
        />
        <DateField
          label="Tug'ilgan kun: gacha"
          className="w-full sm:w-44"
          value={to}
          min={from || undefined}
          onChange={(v) => setParams({ to: v })}
        />
        {canManage && (
          <Button className="sm:ml-auto" icon={<IconPlus size={16} />} onClick={() => setCreating(true)}>
            Yangi mijoz
          </Button>
        )}
      </Card>

      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && (
        <EmptyState
          icon={<IconUsers size={22} />}
          title={filtered ? 'Mijoz topilmadi' : "Mijoz yo'q"}
          hint={filtered ? "Qidiruv yoki filtrni o'zgartirib ko'ring." : "Kassada yoki shu yerda yaratilgan mijozlar ko'rinadi."}
        />
      )}
      {page && page.items.length > 0 && (
        <ScrollArea className={`${WRAP} ${list.isPlaceholderData ? 'opacity-60' : ''}`} aria-busy={list.isPlaceholderData || undefined}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>F.I.Sh.</th>
                <th className={TH}>Telefon</th>
                <th className={`${TH} ${NUM}`}>Yoshi</th>
                <th className={`${TH} ${NUM}`}>Nasiya limiti</th>
                {CUSTOMER_BOT && <th className={TH}>Telegram</th>}
              </tr>
            </thead>
            <tbody>
              {page.items.map((c) => (
                <tr key={c.id}>
                  <td className={TD}>
                    <Link className="font-medium text-coat hover:underline" to={`/customers/${c.id}`}>
                      {c.full_name}
                    </Link>
                    {!c.is_active && <span className="ml-2"><Badge tone="muted">nofaol</Badge></span>}
                  </td>
                  <td className={`${TD} whitespace-nowrap`}>
                    {c.phone ? (
                      <a className="hover:underline" href={`tel:${c.phone}`}>
                        {formatPhone(c.phone)}
                      </a>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={`${TD} ${NUM}`}>{c.age ?? '—'}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(c.credit_limit)}</td>
                  {CUSTOMER_BOT && (
                    <td className={TD}>
                      {c.telegram_chat_id != null ? <Badge tone="ok">Ulangan</Badge> : <Badge tone="muted">Ulanmagan</Badge>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={CUSTOMERS_PAGE} offset={offset} onChange={setOffset} />}

      {canManage && (
        <NewCustomerModal
          open={creating}
          onClose={() => setCreating(false)}
          withCredit={hasPerm(me, 'customer.credit')}
          onCreated={(c) => {
            setCreating(false)
            toast.success(`Mijoz qo'shildi: ${c.full_name}`)
          }}
        />
      )}
    </div>
  )
}
