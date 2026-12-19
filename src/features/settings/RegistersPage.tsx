import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { errorMessage } from '@/api/errors'
import { type RegisterRow, useAllBranches, useMethodRows, usePriceLists, useRegisterRows, useSaveRegister } from '@/api/settings'
import { AmountField } from '@/components/AmountInput'
import { IconEdit, IconPlus, IconRegister } from '@/components/icons'
import { Select } from '@/components/Select'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Badge, Button, Checkbox, TextAreaField, TextField } from '@/components/ui'
import { formatMoney, formatPercent } from '@/lib/format'
import { useSetParams } from '@/lib/urlParams'

import { CheckList, FormModal, SectionBar } from './form'
import { decimalOrNull, fieldErrors, orNull } from './formUtils'
import { ListShell } from './ListShell'
import { ScrollArea } from '@/components/ScrollArea'
import { toInputDecimal } from '@/lib/money'

export function RegistersPage() {
  const branches = useAllBranches()
  const [params] = useSearchParams()
  const setParams = useSetParams()
  const branchId = params.get('branch') ?? ''
  const list = useRegisterRows(branchId)
  const [target, setTarget] = useState<RegisterRow | 'new' | null>(null)
  const rows = list.data ?? []
  const branchName = (id: string) => branches.data?.find((b) => b.id === id)?.name ?? '—'

  return (
    <div className="flex flex-col gap-4">
      <SectionBar
        title="Kassalar"
        actions={
          <>
            <Select
              label="Filial"
              className="w-full sm:w-56"
              value={branchId}
              onChange={(v) => setParams({ branch: v })}
              options={[{ value: '', label: 'Hamma filial' }, ...(branches.data ?? []).map((b) => ({ value: b.id, label: b.name }))]}
            />
            <Button icon={<IconPlus size={16} />} onClick={() => setTarget('new')}>
              Yangi kassa
            </Button>
          </>
        }
      />
      <ListShell
        query={list}
        isEmpty={rows.length === 0}
        empty={{ icon: <IconRegister size={22} />, title: "Kassa yo'q", hint: "Filial uchun birinchi kassani qo'shing." }}
      >
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Nomi</th>
                <th className={TH}>Filial</th>
                <th className={`${TH} ${NUM}`}>Chegirma limiti</th>
                <th className={TH}>To'lov usullari</th>
                <th className={TH}>Sozlamalar</th>
                <th className={TH}>
                  <span className="sr-only">Amallar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={r.is_active ? '' : 'text-muted'}>
                  <td className={`${TD} font-medium`}>{r.name}</td>
                  <td className={TD}>{branchName(r.branch_id)}</td>
                  <td className={`${TD} ${NUM}`}>{r.allow_manual_discount ? formatPercent(r.max_discount_pct) : 'Yo‘q'}</td>
                  <td className={TD}>{(r.methods ?? []).map((m) => m.name).join(', ') || '—'}</td>
                  <td className={TD}>
                    <span className="flex flex-wrap gap-1">
                      <Badge tone={r.is_active ? 'ok' : 'muted'}>{r.is_active ? 'Faol' : 'Nofaol'}</Badge>
                      {r.ship_later && <Badge>Keyin topshirish</Badge>}
                      {r.allow_negative_stock && <Badge tone="warn">Manfiy qoldiq</Badge>}
                      {r.preorder_enabled && <Badge tone="coat">Oldindan buyurtma</Badge>}
                    </span>
                  </td>
                  <td className={`${TD} text-right`}>
                    <Button variant="ghost" size="sm" icon={<IconEdit size={14} />} onClick={() => setTarget(r)} aria-label={`${r.name} kassasini tahrirlash`}>
                      Tahrirlash
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      </ListShell>
      {target && <RegisterForm key={target === 'new' ? 'new' : target.id} reg={target === 'new' ? null : target} defaultBranch={branchId} onClose={() => setTarget(null)} />}
    </div>
  )
}

function RegisterForm({ reg, defaultBranch, onClose }: { reg: RegisterRow | null; defaultBranch: string; onClose: () => void }) {
  const save = useSaveRegister()
  const branches = useAllBranches()
  const methods = useMethodRows()
  const priceLists = usePriceLists()
  const init = {
    branch_id: reg?.branch_id ?? defaultBranch,
    name: reg?.name ?? '',
    price_list_id: reg?.price_list_id ?? '',
    cash_control: reg?.cash_control ?? false,
    allow_manual_discount: reg?.allow_manual_discount ?? true,
    max_discount_pct: toInputDecimal(reg?.max_discount_pct, '0'),
    ship_later: reg?.ship_later ?? false,
    show_stock_qty: reg?.show_stock_qty ?? true,
    hide_out_of_stock: reg?.hide_out_of_stock ?? false,
    allow_negative_stock: reg?.allow_negative_stock ?? false,
    preorder_enabled: reg?.preorder_enabled ?? false,
    preorder_min_pct: toInputDecimal(reg?.preorder_min_pct, '0'),
    preorder_min_amount: toInputDecimal(reg?.preorder_min_amount, '0'),
    receipt_header: reg?.receipt_header ?? '',
    receipt_footer: reg?.receipt_footer ?? '',
    method_ids: (reg?.methods ?? []).map((m) => m.id),
    is_active: reg?.is_active ?? true,
  }
  const [v, setV] = useState(init)
  const [local, setLocal] = useState<Record<string, string>>({})
  const set = <K extends keyof typeof init>(k: K, val: (typeof init)[K]) => setV((p) => ({ ...p, [k]: val }))
  const dirty = JSON.stringify(v) !== JSON.stringify(init)
  const fe = { ...fieldErrors(save.error), ...local }

  const submit = () => {
    const errs: Record<string, string> = {}
    if (!v.name.trim()) errs.name = 'Nomi kiritilishi shart'
    if (!v.branch_id) errs.branch_id = 'Filialni tanlang'
    const maxPct = decimalOrNull(v.max_discount_pct)
    const minPct = decimalOrNull(v.preorder_min_pct)
    const minAmt = decimalOrNull(v.preorder_min_amount)
    if (maxPct === null || Number(maxPct) < 0 || Number(maxPct) > 100) errs.max_discount_pct = '0 dan 100 gacha son kiriting'
    if (minPct === null || Number(minPct) < 0 || Number(minPct) > 100) errs.preorder_min_pct = '0 dan 100 gacha son kiriting'
    if (minAmt === null || Number(minAmt) < 0) errs.preorder_min_amount = "0 yoki undan katta son kiriting"
    setLocal(errs)
    if (Object.keys(errs).length || maxPct === null || minPct === null || minAmt === null) return
    save.mutate(
      {
        id: reg?.id,
        body: {
          branch_id: v.branch_id,
          name: v.name.trim(),
          price_list_id: v.price_list_id || null,
          cash_control: v.cash_control,
          allow_manual_discount: v.allow_manual_discount,
          max_discount_pct: maxPct,
          ship_later: v.ship_later,
          show_stock_qty: v.show_stock_qty,
          hide_out_of_stock: v.hide_out_of_stock,
          allow_negative_stock: v.allow_negative_stock,
          preorder_enabled: v.preorder_enabled,
          preorder_min_pct: minPct,
          preorder_min_amount: minAmt,
          receipt_header: orNull(v.receipt_header),
          receipt_footer: orNull(v.receipt_footer),
          method_ids: v.method_ids,
          is_active: v.is_active,
        },
      },
      { onSuccess: onClose },
    )
  }

  return (
    <FormModal
      title={reg ? `Kassa: ${reg.name}` : 'Yangi kassa'}
      size="lg"
      dirty={dirty}
      pending={save.isPending}
      error={save.error}
      onSubmit={submit}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Nomi" value={v.name} onChange={(e) => set('name', e.target.value)} error={fe.name} />
        <Select
          label="Filial"
          value={v.branch_id}
          onChange={(x) => set('branch_id', x)}
          error={fe.branch_id}
          // backend (pos/service): the register's warehouse is the branch's main stock location, set automatically
          // and moved along when the branch changes; the API has no separate warehouse field
          hint="Ombor: shu filialning asosiy ombori (avtomatik biriktiriladi)"
          options={(branches.data ?? []).filter((b) => b.is_active || b.id === v.branch_id).map((b) => ({ value: b.id, label: b.name }))}
        />
        <Select
          label="Narxlar ro'yxati"
          value={v.price_list_id}
          onChange={(x) => set('price_list_id', x)}
          hint={priceLists.isError ? errorMessage(priceLists.error) : undefined}
          options={[{ value: '', label: 'Standart narxlar' }, ...(priceLists.data ?? []).map((p) => ({ value: p.id, label: p.name }))]}
        />
        <TextField label="Chegirma limiti, %" value={v.max_discount_pct} onChange={(e) => set('max_discount_pct', e.target.value)} error={fe.max_discount_pct} inputMode="decimal" />
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-ink">Kassa qoidalari</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <Checkbox label="Qo'lda chegirma berish mumkin" checked={v.allow_manual_discount} onChange={(e) => set('allow_manual_discount', e.target.checked)} />
          <Checkbox label="Kassa nazorati (naqd pul hisobi)" checked={v.cash_control} onChange={(e) => set('cash_control', e.target.checked)} />
          <Checkbox label="Keyinroq topshirishga ruxsat" checked={v.ship_later} onChange={(e) => set('ship_later', e.target.checked)} />
          <Checkbox label="Manfiy qoldiqqa ruxsat" checked={v.allow_negative_stock} onChange={(e) => set('allow_negative_stock', e.target.checked)} />
          <Checkbox label="Qoldiq sonini ko'rsatish" checked={v.show_stock_qty} onChange={(e) => set('show_stock_qty', e.target.checked)} />
          <Checkbox label="Qoldig'i yo'q tovarni yashirish" checked={v.hide_out_of_stock} onChange={(e) => set('hide_out_of_stock', e.target.checked)} />
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-3 rounded-lg border border-line p-3">
        <legend className="px-1 text-sm font-medium text-ink">Oldindan buyurtma</legend>
        <Checkbox label="Oldindan buyurtma yoqilgan" checked={v.preorder_enabled} onChange={(e) => set('preorder_enabled', e.target.checked)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Minimal avans, %" value={v.preorder_min_pct} onChange={(e) => set('preorder_min_pct', e.target.value)} error={fe.preorder_min_pct} inputMode="decimal" disabled={!v.preorder_enabled} />
          <AmountField label="Minimal avans, so'm" value={v.preorder_min_amount} onChange={(e) => set('preorder_min_amount', e.target.value)} error={fe.preorder_min_amount} disabled={!v.preorder_enabled} hint={v.preorder_enabled && decimalOrNull(v.preorder_min_amount) ? formatMoney(decimalOrNull(v.preorder_min_amount) ?? '0') : undefined} />
        </div>
      </fieldset>
      {methods.isError ? (
        <Alert>{errorMessage(methods.error)}</Alert>
      ) : (
        <CheckList legend="To'lov usullari" options={(methods.data ?? []).map((m) => ({ id: m.id, label: m.name }))} value={v.method_ids} onChange={(x) => set('method_ids', x)} />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextAreaField label="Chek tepasidagi matn" value={v.receipt_header} onChange={(e) => set('receipt_header', e.target.value)} error={fe.receipt_header} />
        <TextAreaField label="Chek pastidagi matn" value={v.receipt_footer} onChange={(e) => set('receipt_footer', e.target.value)} error={fe.receipt_footer} />
      </div>
      {reg && <Checkbox label="Faol" checked={v.is_active} onChange={(e) => set('is_active', e.target.checked)} />}
    </FormModal>
  )
}
