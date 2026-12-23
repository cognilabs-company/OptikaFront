import { type AuditRow, useAudit, useAuditUsers } from '@/api/settings'
import { IconClipboard } from '@/components/icons'
import { Pager } from '@/components/Pager'
import { Select } from '@/components/Select'
import { TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, TextField } from '@/components/ui'
import { formatDateTime, formatDateTimeShort } from '@/lib/format'
import { usePaging, useSearchParam, useSetParams } from '@/lib/urlParams'
import { useSearchParams } from 'react-router-dom'

import { SectionBar } from './form'
import { AUDIT_ACTION_LABEL } from './labels'
import { ListShell } from './ListShell'
import { ScrollArea } from '@/components/ScrollArea'

const show = (v: unknown): string => {
  if (v === null || v === undefined) return '—'
  if (typeof v === 'string') return /^\d{4}-\d{2}-\d{2}T/.test(v) ? formatDateTime(v) : v
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  return JSON.stringify(v)
}

/** update: {field: [old, new]}; create: {field: value}; delete: {} (backend core/audit.py). */
function Diff({ row }: { row: AuditRow }) {
  const entries = Object.entries(row.diff ?? {})
  if (entries.length === 0) return <span className="text-muted">—</span>
  return (
    <dl className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-3 gap-y-0.5 text-xs">
      {entries.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="min-w-0 break-words text-ink">
            {row.action === 'update' && Array.isArray(v) && v.length === 2 ? (
              <>
                <span className="text-muted line-through">{show(v[0])}</span> → <span className="font-medium">{show(v[1])}</span>
              </>
            ) : (
              show(v)
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** The login's name; the employee under it when a till PIN or the staff bot names somebody else. No one = the system. */
function Who({ row: r }: { row: AuditRow }) {
  const main = r.user_name ?? r.employee_name
  if (!main) return r.user_id || r.employee_id ? 'Noma’lum foydalanuvchi' : 'Tizim'
  return (
    <>
      {main}
      {r.employee_name && r.employee_name !== main && <span className="block text-xs text-muted">{r.employee_name}</span>}
    </>
  )
}

export function AuditPage() {
  const [params] = useSearchParams()
  const setParams = useSetParams()
  const userId = params.get('user') ?? ''
  const [entityText, entity, setEntity] = useSearchParam('entity')
  const [idText, entityId, setEntityId] = useSearchParam('entity_id')
  const [offset, setOffset] = usePaging()
  const list = useAudit({ entity, entityId, userId, offset })
  const users = useAuditUsers()
  const page = list.data

  return (
    <div className="flex flex-col gap-4">
      <SectionBar title="Audit jurnali" hint="Kim, qachon, nimani o‘zgartirgan. Sana bo‘yicha filtr yo‘q." />
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField label="Obyekt turi" placeholder="masalan: branch" value={entityText} onChange={(e) => setEntity(e.target.value)} />
        <TextField label="Obyekt ID" value={idText} onChange={(e) => setEntityId(e.target.value)} />
        <Select
          label="Foydalanuvchi"
          value={userId}
          onChange={(v) => setParams({ user: v })}
          options={[{ value: '', label: 'Hammasi' }, ...(users.data ?? []).map((u) => ({ value: u.id, label: u.name }))]}
          hint={users.isError ? "Ro'yxat yuklanmadi" : undefined}
        />
      </div>
      <ListShell
        query={list}
        isEmpty={page?.items.length === 0}
        empty={{ icon: <IconClipboard size={22} />, title: 'Yozuv topilmadi', hint: "Filtrlarni o'zgartirib ko'ring." }}
      >
        <ScrollArea className={`${WRAP} ${list.isPlaceholderData ? 'opacity-60' : ''}`}>
          <table className={`${TABLE} min-w-[48rem]`}>
            <thead>
              <tr>
                <th className={TH}>Vaqt</th>
                <th className={TH}>Kim</th>
                <th className={TH}>Obyekt</th>
                <th className={TH}>Amal</th>
                <th className={TH}>O‘zgarishlar</th>
              </tr>
            </thead>
            <tbody>
              {page?.items.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className={`${TD} whitespace-nowrap`}>{formatDateTimeShort(r.created_at)}</td>
                  <td className={TD}>
                    <Who row={r} />
                  </td>
                  <td className={TD}>
                    <span className="font-medium">{r.entity}</span>
                    {r.entity_id && <span className="block max-w-40 truncate font-mono text-xs text-muted" title={r.entity_id}>{r.entity_id}</span>}
                  </td>
                  <td className={TD}>
                    <Badge tone={r.action === 'delete' ? 'danger' : r.action === 'create' ? 'ok' : 'neutral'}>{AUDIT_ACTION_LABEL[r.action] ?? r.action}</Badge>
                  </td>
                  <td className={TD}>
                    <Diff row={r} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      </ListShell>
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
    </div>
  )
}
