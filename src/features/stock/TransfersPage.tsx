import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useCreateTransfer, useTransferDestinations, useTransfers } from '@/api/stock'
import type { Branch, TransferStatus } from '@/api/types'
import { Pager } from '@/components/Pager'
import { Alert, Button, PageSpinner } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'

import { hasPerm } from '@/lib/permissions'
import { useChoiceParam, usePaging } from '@/lib/urlParams'

import { TRANSFER_STATUS_LABEL } from './labels'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { formatDateTime, formatMoney } from '@/lib/format'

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
    <div className="flex flex-col gap-6">
      {hasPerm(me, 'transfer.manage') && <NewTransfer key={branch.id} branch={branch} />}
      <section aria-labelledby="transfers-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="transfers-title" className="font-semibold text-ink">
            O'tkazmalar (shu filialdan va shu filialga)
          </h2>
          <div className="flex flex-col gap-1">
            <label htmlFor="transfer-status" className="text-sm font-medium text-ink">
              Holat
            </label>
            <select
              id="transfer-status"
              className="rounded-md border border-field px-3 py-2 text-sm bg-surface text-ink"
              value={status}
              onChange={(e) => setStatus(e.target.value as TransferStatus | '')}
            >
              <option value="">Hammasi</option>
              {Object.entries(TRANSFER_STATUS_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>
        {transfers.isError && <Alert>{errorMessage(transfers.error)}</Alert>}
        {transfers.isPending && <PageSpinner compact />}
        {page && page.items.length === 0 && <p className="text-sm text-muted">O'tkazma yo'q</p>}
        {page && page.items.length > 0 && (
          <div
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
                      <Link className="text-coat underline" to={`/stock/transfers/${t.id}`}>
                        {t.number}
                      </Link>
                    </td>
                    <td className={TD}>
                      {t.from_branch} → {t.to_branch}
                    </td>
                    <td className={TD}>
                      {TRANSFER_STATUS_LABEL[t.status]}
                      {t.status === 'sent' && t.to_branch_id === branch.id && (
                        <span className="ml-2 rounded bg-warn-soft px-1.5 text-xs text-warn">qabul kutilmoqda</span>
                      )}
                    </td>
                    <td className={TD}>{formatDateTime(t.created_at)}</td>
                    <td className={`${TD} ${NUM}`}>{t.lines.length}</td>
                    {showValue && (
                      <td className={`${TD} ${NUM}`}>{t.amount_at_cost != null ? formatMoney(t.amount_at_cost) : '—'}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
    <section aria-labelledby="new-transfer-title" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
      <h2 id="new-transfer-title" className="font-semibold text-ink">
        Yangi o'tkazma: {branch.name}dan
      </h2>
      {destinations.isPending ? (
        <PageSpinner compact />
      ) : destinations.isError ? (
        <Alert>{errorMessage(destinations.error)}</Alert>
      ) : targets.length === 0 ? (
        <p className="text-sm text-muted">Boshqa faol filial yo'q: o'tkazma yaratib bo'lmaydi.</p>
      ) : (
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="transfer-to" className="text-sm font-medium text-ink">
              Qaysi filialga
            </label>
            <select
              id="transfer-to"
              className="rounded-md border border-field px-3 py-2 text-sm bg-surface text-ink"
              value={toId}
              onChange={(e) => setToChoice(e.target.value)}
            >
              {targets.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <Button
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
    </section>
  )
}
