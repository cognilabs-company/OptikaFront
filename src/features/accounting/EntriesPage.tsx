import { Fragment, useState } from 'react'

import { type Entry, useEntries, useEntryAction, useJournals } from '@/api/accounting'
import { useMe } from '@/api/auth'
import { useBranches } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import { DateField } from '@/components/DateField'
import { Pager } from '@/components/Pager'
import { Select } from '@/components/Select'
import { IconBook, IconCheck, IconChevronDown, IconChevronRight, IconRefresh } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Badge, Button, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { FilterCard } from '@/features/reports/Filters'
import { confirmAction } from '@/lib/confirm'
import { formatDate, formatMoney } from '@/lib/format'
import { fromTiyin, toTiyin } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'
import { usePaging } from '@/lib/urlParams'

import { useBranchNames, useUrlParam } from './helpers'
import { ENTRY_STATUS_LABEL, ENTRY_STATUS_TONE, PARTNER_TYPE_LABEL } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

const entryTotal = (e: Entry) => fromTiyin(e.lines.reduce((s, l) => s + toTiyin(l.debit), 0n))

export function EntriesPage() {
  const me = useMe().data
  const canManage = hasPerm(me, 'accounting.manage')
  const [journalId, setJournal] = useUrlParam('journal')
  const [status, setStatus] = useUrlParam('status')
  const [branchId, setBranch] = useUrlParam('branch')
  const [dateFrom, setFrom] = useUrlParam('from')
  const [dateTo, setTo] = useUrlParam('to')
  const [offset, setOffset] = usePaging()
  const journals = useJournals().data ?? []
  const branches = useBranches().data ?? []
  const branchName = useBranchNames()
  const entries = useEntries({ journalId, branchId, status, dateFrom, dateTo, offset })
  const post = useEntryAction('post')
  const reverse = useEntryAction('reverse')
  const [open, setOpen] = useState<string | null>(null)
  const page = entries.data
  const reversedIds = new Set((page?.items ?? []).flatMap((x) => (x.reversed_entry_id ? [x.reversed_entry_id] : [])))
  const journalName = (id: string) => journals.find((j) => j.id === id)?.name ?? '—'

  const onReverse = async (e: Entry) => {
    const ok = await confirmAction({
      title: `${e.number} provodkasini storno qilish`,
      message: "Teskari provodka yoziladi, asl provodka bekor qilinadi. Ikkinchi marta storno qilib bo'lmaydi.",
      confirmLabel: 'Storno qilish',
      tone: 'danger',
    })
    if (ok) reverse.mutate(e.id)
  }
  const onPost = async (e: Entry) => {
    const ok = await confirmAction({ title: `${e.number} provodkasini o'tkazish`, message: "O'tkazilgach tahrirlab bo'lmaydi.", confirmLabel: "O'tkazish" })
    if (ok) post.mutate(e.id)
  }

  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <div className="w-full sm:w-52">
          <Select label="Jurnal" value={journalId} onChange={setJournal} options={[{ value: '', label: 'Hammasi' }, ...journals.map((j) => ({ value: j.id, label: j.name, hint: j.code }))]} />
        </div>
        <div className="w-full sm:w-48">
          <Select label="Holat" value={status} onChange={setStatus} options={[{ value: '', label: 'Hammasi' }, ...Object.entries(ENTRY_STATUS_LABEL).map(([value, label]) => ({ value, label }))]} />
        </div>
        {branches.length > 1 && (
          <div className="w-full sm:w-52">
            <Select label="Filial" value={branchId} onChange={setBranch} options={[{ value: '', label: 'Barcha filiallar' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]} />
          </div>
        )}
        <div className="w-full sm:w-44">
          <DateField label="Sanadan" value={dateFrom} max={dateTo || undefined} onChange={setFrom} />
        </div>
        <div className="w-full sm:w-44">
          <DateField label="Sanagacha" value={dateTo} min={dateFrom || undefined} onChange={setTo} />
        </div>
      </FilterCard>
      {(post.error || reverse.error) && <Alert>{errorMessage(post.error ?? reverse.error)}</Alert>}
      {entries.isError && <ErrorState message={errorMessage(entries.error)} onRetry={() => void entries.refetch()} />}
      {entries.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && <EmptyState icon={<IconBook size={22} />} title="Provodka topilmadi" hint="Filtrlarni o'zgartirib ko'ring." />}
      {page && page.items.length > 0 && (
        <ScrollArea className={`${WRAP} ${entries.isPlaceholderData ? 'opacity-60' : ''}`}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}><span className="sr-only">Qatorlar</span></th>
                <th className={TH}>Raqam</th>
                <th className={TH}>Sana</th>
                <th className={TH}>Jurnal</th>
                <th className={TH}>Filial</th>
                <th className={TH}>Izoh</th>
                <th className={TH}>Holat</th>
                <th className={`${TH} ${NUM}`}>Summa</th>
                {canManage && <th className={TH}><span className="sr-only">Amallar</span></th>}
              </tr>
            </thead>
            <tbody>
              {page.items.map((e) => {
                const st = e.status
                // backend (accounting/service.reverse_entry): any posted entry not yet reversed by another one;
                // reversals on other pages are caught by the server's 409
                const canReverse = st === 'posted' && !reversedIds.has(e.id)
                return (
                  <Fragment key={e.id}>
                    <tr>
                      <td className={TD}>
                        <button type="button" aria-expanded={open === e.id} aria-label={`${e.number} qatorlari`} className="rounded-md p-1 text-muted hover:bg-line-soft hover:text-ink" onClick={() => setOpen(open === e.id ? null : e.id)}>
                          {open === e.id ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
                        </button>
                      </td>
                      <td className={`${TD} font-medium whitespace-nowrap`}>{e.number}</td>
                      <td className={`${TD} whitespace-nowrap`}>{formatDate(e.date)}</td>
                      <td className={TD}>{journalName(e.journal_id)}</td>
                      <td className={TD}>{branchName(e.branch_id)}</td>
                      <td className={TD}>{e.ref ?? '—'}</td>
                      <td className={TD}>
                        <Badge tone={ENTRY_STATUS_TONE[st]}>{ENTRY_STATUS_LABEL[st]}</Badge>
                        {e.reversed_entry_id && <span className="ml-2 text-xs text-muted">storno</span>}
                        {reversedIds.has(e.id) && <span className="ml-2 text-xs text-muted">storno qilingan</span>}
                      </td>
                      <td className={`${TD} ${NUM}`}>{formatMoney(entryTotal(e))}</td>
                      {canManage && (
                        <td className={`${TD} text-right whitespace-nowrap`}>
                          {st === 'draft' && (
                            <Button size="sm" icon={<IconCheck size={14} />} loading={post.isPending && post.variables === e.id} onClick={() => void onPost(e)}>
                              O'tkazish
                            </Button>
                          )}
                          {st !== 'draft' && (
                            <Button size="sm" variant="danger" icon={<IconRefresh size={14} />} disabled={!canReverse} loading={reverse.isPending && reverse.variables === e.id} title={canReverse ? undefined : "Storno qilib bo'lmaydi"} onClick={() => void onReverse(e)}>
                              Storno
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                    {open === e.id && (
                      <tr>
                        <td colSpan={canManage ? 9 : 8} className="border-b border-line-soft bg-paper px-3 py-3">
                          <div className={WRAP}>
                            <table className={TABLE}>
                              <thead>
                                <tr>
                                  <th className={TH}>Hisob</th>
                                  <th className={TH}>Filial</th>
                                  <th className={TH}>Hamkor</th>
                                  <th className={TH}>Izoh</th>
                                  <th className={`${TH} ${NUM}`}>Debet</th>
                                  <th className={`${TH} ${NUM}`}>Kredit</th>
                                </tr>
                              </thead>
                              <tbody>
                                {e.lines.map((l, i) => (
                                  <tr key={`${l.account_id}-${i}`}>
                                    <td className={TD}><span className="tabular-nums font-medium">{l.account_code}</span> {l.account_name}</td>
                                    <td className={TD}>{branchName(l.branch_id)}</td>
                                    <td className={TD}>{l.partner_type ? (PARTNER_TYPE_LABEL[l.partner_type] ?? l.partner_type) : '—'}</td>
                                    <td className={TD}>{l.label ?? '—'}</td>
                                    <td className={`${TD} ${NUM}`}>{toTiyin(l.debit) === 0n ? '' : formatMoney(l.debit)}</td>
                                    <td className={`${TD} ${NUM}`}>{toTiyin(l.credit) === 0n ? '' : formatMoney(l.credit)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
    </div>
  )
}
