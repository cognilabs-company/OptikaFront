import { useState } from 'react'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { type Supplier, type SupplierIn, useSaveSupplier, useSupplierBalances, useSuppliers } from '@/api/purchase'
import { Modal } from '@/components/Modal'
import { Pager } from '@/components/Pager'
import { Select } from '@/components/Select'
import { IconEdit, IconPlus, IconUsers } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { PhoneField } from '@/components/PhoneField'
import { Badge, Button, Checkbox, EmptyState, ErrorState, SkeletonRows, TextAreaField, TextField } from '@/components/ui'
import { FormFooter } from '@/features/accounting/common'
import { useUrlParam } from '@/features/accounting/helpers'
import { FilterCard } from '@/features/reports/Filters'
import { formatMoney } from '@/lib/format'
import { formatPhone, phoneError } from '@/lib/phone'
import { usePageBranches } from '@/lib/currentBranch'
import { hasPerm } from '@/lib/permissions'
import { usePaging, useSearchParam } from '@/lib/urlParams'
import { ScrollArea } from '@/components/ScrollArea'

const CURRENCIES = ['UZS', 'USD', 'EUR', 'CNY', 'RUB']

export function SuppliersPage() {
  const me = useMe().data
  const canManage = hasPerm(me, 'purchase.manage')
  const [text, q, setQ] = useSearchParam('q')
  const [active, setActive] = useUrlParam('active')
  const [offset, setOffset] = usePaging()
  const suppliers = useSuppliers({ q, active, offset })
  const branchIds = usePageBranches()
  const balances = useSupplierBalances(branchIds)
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null)
  const page = suppliers.data
  const debt = (id: string) => balances.data?.find((b) => b.supplier_id === id)?.balance

  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <div className="w-full sm:w-72">
          <TextField label="Qidirish" value={text} onChange={(e) => setQ(e.target.value)} placeholder="Nom, INN, telefon" />
        </div>
        <div className="w-full sm:w-44">
          <Select
            label="Holat"
            value={active}
            onChange={setActive}
            options={[
              { value: '', label: 'Hammasi' },
              { value: '1', label: 'Faol' },
              { value: '0', label: 'Nofaol' },
            ]}
          />
        </div>
        {canManage && (
          <Button className="sm:ml-auto" icon={<IconPlus size={16} />} onClick={() => setEditing('new')}>
            Yangi yetkazib beruvchi
          </Button>
        )}
      </FilterCard>
      {suppliers.isError && <ErrorState message={errorMessage(suppliers.error)} onRetry={() => void suppliers.refetch()} />}
      {suppliers.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && (
        <EmptyState icon={<IconUsers size={22} />} title="Yetkazib beruvchi topilmadi" hint="Yangi yetkazib beruvchini yuqoridagi tugma bilan qo'shing." />
      )}
      {page && page.items.length > 0 && (
        <ScrollArea className={`${WRAP} ${suppliers.isPlaceholderData ? 'opacity-60' : ''}`}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Nomi</th>
                <th className={TH}>INN</th>
                <th className={TH}>Telefon</th>
                <th className={TH}>Valyuta</th>
                <th className={`${TH} ${NUM}`}>To'lov muddati (kun)</th>
                <th className={`${TH} ${NUM}`}>{branchIds.length > 0 ? 'Qarzimiz (menyudagi filiallar)' : 'Qarzimiz'}</th>
                <th className={TH}>Holat</th>
                {canManage && <th className={TH}><span className="sr-only">Amallar</span></th>}
              </tr>
            </thead>
            <tbody>
              {page.items.map((s) => {
                const d = debt(s.id)
                return (
                  <tr key={s.id}>
                    <td className={`${TD} font-medium`}>{s.name}</td>
                    <td className={TD}>{s.inn ?? '—'}</td>
                    <td className={`${TD} whitespace-nowrap`}>{s.phone ? formatPhone(s.phone) : '—'}</td>
                    <td className={TD}>{s.currency}</td>
                    <td className={`${TD} ${NUM}`}>{s.payment_term_days}</td>
                    <td className={`${TD} ${NUM}`}>
                      {d !== undefined ? formatMoney(d) : balances.isError ? '—' : balances.isPending ? '…' : formatMoney('0')}
                    </td>
                    <td className={TD}>
                      <Badge tone={s.is_active ? 'ok' : 'muted'}>{s.is_active ? 'Faol' : 'Nofaol'}</Badge>
                    </td>
                    {canManage && (
                      <td className={`${TD} text-right`}>
                        <Button variant="ghost" size="sm" icon={<IconEdit size={14} />} onClick={() => setEditing(s)} aria-label={`${s.name}ni tahrirlash`}>
                          Tahrirlash
                        </Button>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
      <SupplierModal key={editing === 'new' ? 'new' : (editing?.id ?? 'none')} editing={editing} onClose={() => setEditing(null)} />
    </div>
  )
}

function SupplierModal({ editing, onClose }: { editing: Supplier | 'new' | null; onClose: () => void }) {
  const save = useSaveSupplier()
  const s = editing && editing !== 'new' ? editing : undefined
  const [f, setF] = useState({
    name: s?.name ?? '',
    inn: s?.inn ?? '',
    phone: s?.phone ?? '',
    address: s?.address ?? '',
    currency: s?.currency ?? 'UZS',
    days: String(s?.payment_term_days ?? 0),
    note: s?.note ?? '',
    active: s?.is_active ?? true,
  })
  const days = Number(f.days)
  const daysOk = Number.isInteger(days) && days >= 0
  const valid = f.name.trim().length > 0 && daysOk && !phoneError(f.phone)
  const submit = () => {
    const body: SupplierIn = {
      name: f.name.trim(),
      inn: f.inn.trim() || null,
      phone: f.phone.trim() || null,
      address: f.address.trim() || null,
      currency: f.currency,
      payment_term_days: days,
      note: f.note.trim() || null,
      is_active: f.active,
    }
    save.mutate({ id: s?.id, body }, { onSuccess: onClose })
  }
  return (
    <Modal open={editing !== null} onClose={onClose} title={s ? 'Yetkazib beruvchini tahrirlash' : 'Yangi yetkazib beruvchi'} footer={<FormFooter formId="supplier-form" onCancel={onClose} loading={save.isPending} disabled={!valid} />}>
      <form
        id="supplier-form"
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) submit()
        }}
      >
        <TextField label="Nomi" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="INN" value={f.inn} onChange={(e) => setF({ ...f, inn: e.target.value })} />
          <PhoneField label="Telefon" value={f.phone} onChange={(phone) => setF({ ...f, phone })} />
        </div>
        <TextField label="Manzil" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Asosiy valyuta" value={f.currency} onChange={(v) => setF({ ...f, currency: v })} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
          <TextField label="To'lov muddati (kun)" inputMode="numeric" value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} error={daysOk || f.days === '' ? undefined : "Butun son kiriting"} />
        </div>
        <TextAreaField label="Izoh" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        <Checkbox label="Faol" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
      </form>
    </Modal>
  )
}
