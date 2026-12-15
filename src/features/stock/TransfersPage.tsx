import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useCreateTransfer, useTransferDestinations, useTransfers } from '@/api/stock'
import type { Branch, TransferStatus } from '@/api/types'
import { Pager } from '@/components/Pager'
import { IconPlus, IconTruck } from '@/components/icons'
import { Select } from '@/components/Select'
import { Alert, Badge, Button, Card, CardHeader, EmptyState, ErrorState, PageSpinner, SkeletonRows } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'

import { hasPerm } from '@/lib/permissions'
import { useChoiceParam, usePaging } from '@/lib/urlParams'

import { TRANSFER_STATUS_LABEL, TRANSFER_STATUS_TONE } from './labels'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { formatDateTimeShort, formatMoney } from '@/lib/format'
import { ScrollArea } from '@/components/ScrollArea'

const TRANSFER_STATUSES = Object.keys(TRANSFER_STATUS_LABEL) as TransferStatus[]

export function TransfersPage() {
  const me = useMe().data
  const { branch } = useCurrentBranch()
  const [status, setStatus] = useChoiceParam<TransferStatus | ''>('status', TRANSFER_STATUSES, '')
  const [offset, setOffset] = usePaging()
  const transfers = useTransfers(branch?.id, status, offset)
  if (!branch) return null
  const page = transfers.data
  const showValue = hasPerm(me, 'cost.view')

  return (
    <div className="flex flex-col gap-5">
      {hasPerm(me, 'transfer.manage') && <NewTransfer key={branch.id} branch={branch} />}
      <section aria-labelledby="transfers-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="transfers-title" className="text-base font-semibold text-ink">
            O'tkazmalar (shu filialdan va shu filialga)
          </h2>
          <Select
            id="transfer-status"
            label="Holat"
            className="w-full sm:w-56"
            value={status}
            onChange={(v) => setStatus(v as TransferStatus | '')}
            options={[
              { value: '', label: 'Hammasi' },
              ...Object.entries(TRANSFER_STATUS_LABEL).map(([k, v]) => ({ value: k, label: v })),
            ]}
          />
        </div>
        {transfers.isError && (
          <ErrorState message={errorMessage(transfers.error)} onRetry={() => void transfers.refetch()} />
        )}
        {transfers.isPending && <SkeletonRows />}
        {page && page.items.length === 0 && (
          <EmptyState
            icon={<IconTruck size={22} />}
            title="O'tkazma yo'q"
            hint="Filiallar orasidagi o'tkazmalar shu yerda ko'rinadi."
          />
        )}
        {page && page.items.length > 0 && (
          <ScrollArea
            className={`${WRAP} ${transfers.isPlaceholderData ? 'opacity-60' : ''}`}
            aria-busy={transfers.isPlaceholderData || undefined}
          >
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Raqam</th>
                  <th className={TH}>Qayerdan → qayerga</th>
                  <th className={TH}>Holat</th>
                  <th className={TH}>Yaratilgan</th>
                  <th className={`${TH} ${NUM}`}>Qatorlar</th>
                  {showValue && <th className={`${TH} ${NUM}`}>Tannarxda</th>}
                </tr>
              </thead>
              <tbody>
                {page.items.map((t) => (
                  <tr key={t.id}>
                    <td className={TD}>
                      <Link className="font-medium text-coat hover:underline" to={`/stock/transfers/${t.id}`}>
                        {t.number}
                      </Link>
                    </td>
                    <td className={TD}>
                      {t.from_branch} → {t.to_branch}
                    </td>
                    <td className={TD}>
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <Badge tone={TRANSFER_STATUS_TONE[t.status]}>{TRANSFER_STATUS_LABEL[t.status]}</Badge>
                        {t.status === 'sent' && t.to_branch_id === branch.id && (
                          <Badge tone="warn">qabul kutilmoqda</Badge>
                        )}
                      </span>
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDateTimeShort(t.created_at)}</td>
                    <td className={`${TD} ${NUM}`}>{t.lines.length}</td>
                    {showValue && (
                      <td className={`${TD} ${NUM}`}>{t.amount_at_cost != null ? formatMoney(t.amount_at_cost) : '—'}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        )}
        {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
      </section>
    </div>
  )
}

function NewTransfer({ branch }: { branch: Branch }) {
  const navigate = useNavigate()
  const create = useCreateTransfer()
  // every active branch, not only the user's own: goods can be sent anywhere
  const destinations = useTransferDestinations(true)
  const targets = (destinations.data ?? []).filter((b) => b.id !== branch.id)
  const [toChoice, setToChoice] = useState('')
  const toId = targets.some((b) => b.id === toChoice) ? toChoice : (targets[0]?.id ?? '')

  return (
    <Card aria-labelledby="new-transfer-title">
      <CardHeader id="new-transfer-title" title={`Yangi o'tkazma: ${branch.name}dan`} icon={<IconTruck size={16} />} />
      <div className="flex flex-col gap-3 p-4">
        {destinations.isPending ? (
          <PageSpinner compact />
        ) : destinations.isError ? (
          <ErrorState message={errorMessage(destinations.error)} onRetry={() => void destinations.refetch()} />
        ) : targets.length === 0 ? (
          <p className="text-sm text-muted">Boshqa faol filial yo'q: o'tkazma yaratib bo'lmaydi.</p>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <Select
              id="transfer-to"
              label="Qaysi filialga"
              className="w-full sm:w-64"
              value={toId}
              onChange={setToChoice}
              options={targets.map((b) => ({ value: b.id, label: b.name }))}
            />
            <Button
              icon={<IconPlus size={16} />}
              loading={create.isPending}
              onClick={() =>
                create.mutate(
                  { from_branch_id: branch.id, to_branch_id: toId, lines: [] },
                  { onSuccess: (t) => void navigate(`/stock/transfers/${t.id}`) },
                )
              }
            >
              O'tkazma yaratish
            </Button>
          </div>
        )}
        {create.error && <Alert>{errorMessage(create.error)}</Alert>}
      </div>
    </Card>
  )
}
