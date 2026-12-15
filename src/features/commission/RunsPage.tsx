import { useState } from 'react'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { type RunResult, useRunCommission, useRuns } from '@/api/commission'
import { DateField } from '@/components/DateField'
import { Pager } from '@/components/Pager'
import { IconCheck, IconEye, IconPercent } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Button, Card, CardHeader, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { ErrorAlert } from '@/features/accounting/common'
import { confirmAction } from '@/lib/confirm'
import { todayIso } from '@/lib/dates'
import { formatDate, formatMoney, formatDateTimeShort } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { usePaging } from '@/lib/urlParams'

import { ROLE_LABEL } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

const TRIGGER_LABEL: Record<string, string> = { manual: "Qo'lda", cron: 'Avtomatik (tunda)', auto: 'Avtomatik (tunda)' }

export function RunsPage() {
  const me = useMe().data
  const canRun = hasPerm(me, 'commission.run')
  const [offset, setOffset] = usePaging()
  const runs = useRuns(offset)
  const run = useRunCommission()
  const [dateTo, setDateTo] = useState(todayIso())
  const [preview, setPreview] = useState<RunResult | null>(null)
  const page = runs.data

  const doPreview = () => run.mutate({ date_to: dateTo, dry_run: true }, { onSuccess: setPreview })
  const doRun = async () => {
    const ok = await confirmAction({
      title: 'Komissiyani hisoblash',
      message: `${formatDate(dateTo)} gacha bo'lgan sotuvlar uchun komissiya yoziladi. Qayta ishga tushirsangiz natija o'zgarmaydi, yopilgan oylar qayta hisoblanmaydi.`,
      confirmLabel: 'Hisoblash',
    })
    if (ok) run.mutate({ date_to: dateTo, dry_run: false }, { onSuccess: setPreview })
  }

  return (
    <div className="flex flex-col gap-4">
      {canRun && (
        <Card>
          <CardHeader title="Hisoblash" icon={<IconPercent size={16} />} />
          <div className="flex flex-col gap-4 p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-full sm:w-48">
                <DateField label="Shu sanagacha" value={dateTo} max={todayIso()} onChange={(v) => { setDateTo(v); setPreview(null) }} />
              </div>
              <Button variant="secondary" icon={<IconEye size={16} />} loading={run.isPending && run.variables?.dry_run} disabled={dateTo === '' || run.isPending} onClick={doPreview}>
                Ko'rib chiqish
              </Button>
              <Button icon={<IconCheck size={16} />} loading={run.isPending && run.variables?.dry_run === false} disabled={dateTo === '' || run.isPending || !preview?.dry_run} onClick={() => void doRun()}>
                Haqiqatda hisoblash
              </Button>
            </div>
            <p className="text-xs text-muted">Avval «Ko'rib chiqish»: u hech narsa yozmaydi. Natijani tekshirgach «Haqiqatda hisoblash» yoqiladi.</p>
            <ErrorAlert error={run.error} />
            {preview && (
              <div className="flex flex-col gap-3">
                <Alert tone={preview.dry_run ? 'info' : 'ok'}>
                  {preview.dry_run ? "Ko'rib chiqish (hech narsa yozilmadi)" : `Hisoblandi: ${preview.number ?? ''}`}: {preview.lines} qator, shifokor {formatMoney(preview.total_doctor)}, usta {formatMoney(preview.total_master)}, sotuvchi {formatMoney(preview.total_seller)}.
                </Alert>
                {preview.by_beneficiary.length === 0 ? (
                  <p className="text-sm text-muted">Hisoblanadigan yangi komissiya yo'q.</p>
                ) : (
                  <ScrollArea className={WRAP}>
                    <table className={TABLE}>
                      <thead>
                        <tr>
                          <th className={TH}>Kimga</th>
                          <th className={TH}>Rol</th>
                          <th className={`${TH} ${NUM}`}>Qatorlar</th>
                          <th className={`${TH} ${NUM}`}>Summa</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.by_beneficiary.map((b) => (
                          <tr key={`${b.beneficiary_id}-${b.role}`}>
                            <td className={`${TD} font-medium`}>{b.name}</td>
                            <td className={TD}>{ROLE_LABEL[b.role]}</td>
                            <td className={`${TD} ${NUM}`}>{b.lines}</td>
                            <td className={`${TD} ${NUM}`}>{formatMoney(b.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </ScrollArea>
                )}
              </div>
            )}
          </div>
        </Card>
      )}

      <section aria-labelledby="runs-title" className="flex flex-col gap-3">
        <h2 id="runs-title" className="text-base font-semibold text-ink">Hisoblashlar tarixi</h2>
        {runs.isError && <ErrorState message={errorMessage(runs.error)} onRetry={() => void runs.refetch()} />}
        {runs.isPending && <SkeletonRows rows={4} />}
        {page && page.items.length === 0 && <EmptyState icon={<IconPercent size={22} />} title="Hisoblash bo'lmagan" hint="Komissiya tunda avtomatik hisoblanadi." />}
        {page && page.items.length > 0 && (
          <ScrollArea className={`${WRAP} ${runs.isPlaceholderData ? 'opacity-60' : ''}`}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Raqam</th>
                  <th className={TH}>Sanagacha</th>
                  <th className={TH}>Qanday</th>
                  <th className={`${TH} ${NUM}`}>Qatorlar</th>
                  <th className={`${TH} ${NUM}`}>Shifokor</th>
                  <th className={`${TH} ${NUM}`}>Usta</th>
                  <th className={`${TH} ${NUM}`}>Sotuvchi</th>
                  <th className={TH}>Vaqti</th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((r) => (
                  <tr key={r.id}>
                    <td className={`${TD} font-medium`}>{r.number}</td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDate(r.date_to)}</td>
                    <td className={TD}>{TRIGGER_LABEL[r.trigger] ?? r.trigger}</td>
                    <td className={`${TD} ${NUM}`}>{r.lines}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(r.total_doctor)}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(r.total_master)}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(r.total_seller)}</td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDateTimeShort(r.created_at)}</td>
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
