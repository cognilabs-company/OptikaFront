import { useMe } from '@/api/auth'
import { NOTIFICATIONS_PAGE, type OutboxStatus, useNotifications, useRetryNotification } from '@/api/crm'
import { errorMessage } from '@/api/errors'
import { Pager } from '@/components/Pager'
import { Select } from '@/components/Select'
import { IconInbox, IconRefresh } from '@/components/icons'
import { TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Badge, Button, Card, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { confirmAction } from '@/lib/confirm'
import { formatDateTime, formatDateTimeShort } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { useChoiceParam, usePaging } from '@/lib/urlParams'

import { CHANNEL_LABEL, KIND_LABEL, OUTBOX_LABEL, OUTBOX_TONE } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

const STATUSES = Object.keys(OUTBOX_LABEL) as OutboxStatus[]
const KINDS = Object.keys(KIND_LABEL)

export function NotificationsPage() {
  const me = useMe().data
  const [status, setStatus] = useChoiceParam<OutboxStatus | ''>('status', STATUSES, '')
  const [kind, setKind] = useChoiceParam<string>('kind', KINDS, '')
  const [offset, setOffset] = usePaging()
  const list = useNotifications({ status, kind, offset })
  const retry = useRetryNotification()
  const canRetry = hasPerm(me, 'crm.reminder.manage')
  const page = list.data

  const doRetry = async (id: string) => {
    const ok = await confirmAction({
      title: 'Xabarni qayta yuborasizmi?',
      message: "Xabar navbatga qaytariladi va tez orada yuboriladi.",
      confirmLabel: 'Qayta yuborish',
    })
    if (ok) retry.mutate(id)
  }

  return (
    <div className="flex flex-col gap-4">
      <Card as="div" className="flex flex-wrap items-end gap-x-4 gap-y-3 p-4">
        <Select
          label="Holat"
          className="w-full sm:w-48"
          value={status}
          onChange={(v) => setStatus(v as OutboxStatus | '')}
          options={[{ value: '', label: 'Hammasi' }, ...STATUSES.map((s) => ({ value: s, label: OUTBOX_LABEL[s] }))]}
        />
        <Select
          label="Turi"
          className="w-full sm:w-52"
          value={kind}
          onChange={setKind}
          options={[{ value: '', label: 'Hammasi' }, ...KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] ?? k }))]}
        />
      </Card>
      {retry.error && <Alert>{errorMessage(retry.error)}</Alert>}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && (
        <EmptyState
          icon={<IconInbox size={22} />}
          title="Xabar yo'q"
          hint="Mijozlarga yuborilgan Telegram va SMS xabarlar shu yerda ko'rinadi."
        />
      )}
      {page && page.items.length > 0 && (
        <ScrollArea className={`${WRAP} ${list.isPlaceholderData ? 'opacity-60' : ''}`}>
          <table className={`${TABLE} min-w-[56rem]`}>
            <thead>
              <tr>
                <th className={TH}>Vaqt</th>
                <th className={TH}>Turi</th>
                <th className={TH}>Kanal</th>
                <th className={TH}>Kimga</th>
                <th className={TH}>Matn</th>
                <th className={TH}>Holat</th>
                {canRetry && (
                  <th className={TH}>
                    <span className="sr-only">Amal</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {page.items.map((n) => (
                <tr key={n.id}>
                  <td className={`${TD} whitespace-nowrap`}>{formatDateTimeShort(n.created_at)}</td>
                  <td className={TD}>{KIND_LABEL[n.kind] ?? n.kind}</td>
                  <td className={TD}>{CHANNEL_LABEL[n.channel]}</td>
                  <td className={`${TD} whitespace-nowrap`}>{n.to}</td>
                  <td className={TD}>
                    <span className="line-clamp-2 max-w-md" title={n.text}>
                      {n.text}
                    </span>
                  </td>
                  <td className={TD}>
                    <Badge tone={OUTBOX_TONE[n.status]}>{OUTBOX_LABEL[n.status]}</Badge>
                    {n.status === 'failed' && (
                      <span className="mt-1 block max-w-56 text-xs text-danger">
                        {n.error ?? 'Xato'} ({n.attempts} urinish)
                      </span>
                    )}
                    {n.status === 'sent' && n.sent_at && (
                      <span className="mt-1 block text-xs text-muted">{formatDateTime(n.sent_at)}</span>
                    )}
                  </td>
                  {canRetry && (
                    <td className={`${TD} text-right`}>
                      {n.status === 'failed' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<IconRefresh size={14} />}
                          loading={retry.isPending && retry.variables === n.id}
                          onClick={() => void doRetry(n.id)}
                        >
                          Qayta yuborish
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={NOTIFICATIONS_PAGE} offset={offset} onChange={setOffset} />}
    </div>
  )
}
