import { useState } from 'react'
import { Link } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { useBranches } from '@/api/branches'
import { LENS_BUCKETS, LENSES_PAGE, type LensBucket, type LensRow, type LensStatus, useLenses } from '@/api/crm'
import { errorMessage } from '@/api/errors'
import { Pager } from '@/components/Pager'
import { Select } from '@/components/Select'
import { TAB_BAR, TabButton } from '@/components/Tabs'
import { IconPhone, IconSearch } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, Card, EmptyState, ErrorState, FIELD, LABEL, SkeletonRows } from '@/components/ui'
import { CALL_STATUS_LABEL, CALL_STATUS_TONE } from '@/features/customers/labels'
import { CUSTOMER_BOT } from '@/lib/features'
import { formatDate, formatQty } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { useChoiceParam, usePaging, useSearchParam } from '@/lib/urlParams'

import { CallModal } from './CallModal'
import { BUCKET_LABEL, LENS_STATUS_LABEL, daysTone } from './labels'
import { ScrollArea } from '@/components/ScrollArea'
import { formatPhone } from '@/lib/phone'

const STATUSES = Object.keys(LENS_STATUS_LABEL) as LensStatus[]

export function LensesPage() {
  const me = useMe().data
  const branches = useBranches().data ?? []
  const [bucket, setBucket] = useChoiceParam<LensBucket>('bucket', LENS_BUCKETS, 'today')
  const [status, setStatus] = useChoiceParam<LensStatus>('status', STATUSES, 'active')
  const [branchParam, setBranch] = useChoiceParam<string>('branch', ['', ...branches.map((b) => b.id)], '')
  const [text, q, setQ] = useSearchParam('q')
  const [offset, setOffset] = usePaging()
  const list = useLenses({ bucket, q, branchId: branchParam, status, offset })
  const [calling, setCalling] = useState<LensRow | null>(null)
  const canCall = hasPerm(me, 'crm.reminder.manage')
  const page = list.data

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="Muddat bo'yicha" className={TAB_BAR}>
        {LENS_BUCKETS.map((b) => (
          <TabButton key={b} selected={bucket === b} onClick={() => setBucket(b)}>
            {BUCKET_LABEL[b]}
          </TabButton>
        ))}
      </div>
      <Card as="div" className="flex flex-wrap items-end gap-x-4 gap-y-3 p-4">
        <div className="flex w-full min-w-56 flex-col gap-1.5 sm:w-72">
          <label htmlFor="lens-q" className={LABEL}>
            Qidiruv
          </label>
          <div className="relative">
            <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input
              id="lens-q"
              type="search"
              value={text}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ism yoki telefon"
              className={`${FIELD} pl-9`}
              autoComplete="off"
            />
          </div>
        </div>
        {branches.length > 1 && (
          <Select
            label="Filial"
            className="w-full sm:w-52"
            value={branchParam}
            onChange={setBranch}
            options={[{ value: '', label: 'Barcha filiallar' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]}
          />
        )}
        <Select
          label="Holat"
          className="w-full sm:w-48"
          value={status}
          onChange={(v) => setStatus(v as LensStatus)}
          options={STATUSES.map((s) => ({ value: s, label: LENS_STATUS_LABEL[s] }))}
        />
      </Card>

      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && (
        <EmptyState
          icon={<IconPhone size={22} />}
          title="Linza eslatmasi yo'q"
          hint="Kontakt linza sotilganda u shu yerga tushadi. Boshqa muddat yoki holatni tanlab ko'ring."
        />
      )}
      {page && page.items.length > 0 && (
        <ScrollArea className={`${WRAP} ${list.isPlaceholderData ? 'opacity-60' : ''}`} aria-busy={list.isPlaceholderData || undefined}>
          <table className={`${TABLE} min-w-[64rem]`}>
            <thead>
              <tr>
                <th className={TH}>Mijoz</th>
                <th className={TH}>Telefon</th>
                <th className={TH}>Mahsulot</th>
                <th className={`${TH} ${NUM}`}>Qolgan kun</th>
                <th className={TH}>Tugaydi</th>
                {CUSTOMER_BOT && <th className={TH}>Telegram</th>}
                <th className={TH}>Omborda</th>
                <th className={TH}>Qo'ng'iroq</th>
                {canCall && (
                  <th className={TH}>
                    <span className="sr-only">Amal</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {page.items.map((l) => (
                <tr key={l.id}>
                  <td className={TD}>
                    <Link className="font-medium text-coat hover:underline" to={`/customers/${l.customer_id}`}>
                      {l.customer}
                    </Link>
                  </td>
                  <td className={`${TD} whitespace-nowrap`}>
                    {l.phone ? (
                      <a className="font-medium text-coat hover:underline" href={`tel:${l.phone}`}>
                        {formatPhone(l.phone)}
                      </a>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={TD}>
                    {l.product}
                    <span className="block text-xs text-muted">
                      {l.eye ? `${l.eye.toUpperCase()} · ` : ''}
                      {formatQty(l.qty)} dona
                    </span>
                  </td>
                  <td className={`${TD} ${NUM} ${daysTone(l.days_left)}`}>{l.days_left}</td>
                  <td className={`${TD} whitespace-nowrap`}>{formatDate(l.expiry_date)}</td>
                  {CUSTOMER_BOT && <td className={TD}>{l.telegram ? <Badge tone="ok">Ulangan</Badge> : <Badge tone="muted">Yo'q</Badge>}</td>}
                  <td className={TD}>
                    {Number(l.in_stock_qty) > 0 ? (
                      <Badge tone="ok">Bor: {formatQty(l.in_stock_qty)}</Badge>
                    ) : (
                      <Badge tone="muted">Yo'q</Badge>
                    )}
                  </td>
                  <td className={TD}>
                    <Badge tone={CALL_STATUS_TONE[l.call_status]}>{CALL_STATUS_LABEL[l.call_status]}</Badge>
                    {l.next_call_date && <span className="block text-xs text-muted">Keyingisi: {formatDate(l.next_call_date)}</span>}
                    {l.call_note && <span className="block max-w-56 truncate text-xs text-muted">{l.call_note}</span>}
                  </td>
                  {canCall && (
                    <td className={`${TD} text-right`}>
                      <Button variant="secondary" size="sm" icon={<IconPhone size={14} />} onClick={() => setCalling(l)}>
                        Natija
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={LENSES_PAGE} offset={offset} onChange={setOffset} />}
      {calling && <CallModal lens={calling} onClose={() => setCalling(null)} />}
    </div>
  )
}
