import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { useCustomerLenses } from '@/api/crm'
import {
  CUSTOMER_SUB_PAGE,
  type CustomerFull,
  customerKeys,
  useCustomerCalls,
  useCustomerExamHistory,
  useCustomerOne,
  useCustomerOrders,
  useUpdateCustomer,
} from '@/api/customers'
import { errorMessage } from '@/api/errors'
import { useCustomerDebt, useOpenSession, useRegisters } from '@/api/pos'
import { AmountField } from '@/components/AmountInput'
import { Pager } from '@/components/Pager'
import { TabButton, TAB_BAR } from '@/components/Tabs'
import { IconCart, IconEye, IconLens, IconUser, IconWallet } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  DefinitionList,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSpinner,
  SkeletonRows,
  StatCard,
} from '@/components/ui'
import { useQueryClient } from '@tanstack/react-query'
import { ExamPrintButton } from '@/features/exams/ExamPrintButton'
import { EXAM_STATUS, EXAM_STATUS_TONE } from '@/features/exams/labels'
import { DebtPayModal } from '@/features/pos/DebtPanel'
import { debtLeft, orderStateLabel, orderStateTone } from '@/features/pos/orderLabels'
import { CUSTOMER_BOT } from '@/lib/features'
import { formatDate, formatMoney, formatDateTimeShort } from '@/lib/format'
import { useCurrentBranch } from '@/lib/currentBranch'
import { toast } from '@/lib/toast'
import { isDecimal, normalizeAmount, toTiyin } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'
import { useUnsavedGuard } from '@/lib/unsaved'
import { useChoiceParam } from '@/lib/urlParams'

import { CustomerForm } from './CustomerForm'
import { formFail } from './formErrors'
import { CALL_STATUS_LABEL, CALL_STATUS_TONE } from './labels'
import { ScrollArea } from '@/components/ScrollArea'
import { formatPhone } from '@/lib/phone'

type TabId = 'info' | 'credit' | 'orders' | 'exams' | 'lenses'

export function CustomerPage() {
  const { id } = useParams<{ id: string }>()
  const me = useMe().data
  const customer = useCustomerOne(id)
  const tabs = [
    { id: 'info' as const, label: "Ma'lumot", icon: IconUser, show: true },
    { id: 'credit' as const, label: 'Qarz', icon: IconWallet, show: true },
    { id: 'orders' as const, label: 'Xaridlar', icon: IconCart, show: hasPerm(me, 'pos.sell') },
    { id: 'exams' as const, label: "Ko'riklar", icon: IconEye, show: hasPerm(me, 'exam.read') },
    { id: 'lenses' as const, label: "Linzalar va qo'ng'iroqlar", icon: IconLens, show: hasPerm(me, 'crm.reminder.read') },
  ].filter((t) => t.show)
  const ids = tabs.map((t) => t.id)
  const [tab, setTab] = useChoiceParam<TabId>('tab', ids, 'info')

  const crumbs = [{ label: 'Mijozlar', to: '/customers' }, { label: customer.data?.full_name ?? '…' }]

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader
        crumbs={crumbs}
        title={customer.data?.full_name ?? 'Mijoz'}
        subtitle={
          customer.data && (
            <span className="inline-flex flex-wrap items-center gap-2">
              {customer.data.phone && <a href={`tel:${customer.data.phone}`}>{formatPhone(customer.data.phone)}</a>}
              {CUSTOMER_BOT && customer.data.telegram_chat_id != null && <Badge tone="ok">Telegram ulangan</Badge>}
              {!customer.data.is_active && <Badge tone="muted">nofaol</Badge>}
            </span>
          )
        }
      />
      {customer.isPending && <PageSpinner />}
      {customer.isError && <ErrorState message={errorMessage(customer.error)} onRetry={() => void customer.refetch()} />}
      {customer.data && (
        <>
          <div role="tablist" aria-label="Mijoz bo'limlari" className={TAB_BAR}>
            {tabs.map((t) => (
              <TabButton key={t.id} selected={tab === t.id} icon={t.icon} onClick={() => setTab(t.id)}>
                {t.label}
              </TabButton>
            ))}
          </div>
          {tab === 'info' && <InfoTab customer={customer.data} canEdit={hasPerm(me, 'customer.manage')} />}
          {tab === 'credit' && <CreditTab customer={customer.data} />}
          {tab === 'orders' && <OrdersTab customerId={customer.data.id} />}
          {tab === 'exams' && <ExamsTab customerId={customer.data.id} />}
          {tab === 'lenses' && <LensesTab customer={customer.data} canManage={hasPerm(me, 'crm.reminder.manage')} />}
        </>
      )}
    </div>
  )
}

function InfoTab({ customer, canEdit }: { customer: CustomerFull; canEdit: boolean }) {
  const update = useUpdateCustomer(customer.id)
  const [dirty, setDirty] = useState(false)
  useUnsavedGuard(dirty)

  if (!canEdit) {
    return (
      <Card>
        <CardHeader title="Ma'lumot" />
        <div className="p-4">
          <DefinitionList
            items={[
              { label: 'Telefon', value: customer.phone && formatPhone(customer.phone) },
              { label: "Qo'shimcha telefon", value: customer.phone2 && formatPhone(customer.phone2) },
              { label: "Tug'ilgan kun", value: customer.birth_date ? formatDate(customer.birth_date) : null },
              { label: 'Manzil', value: [customer.city, customer.address].filter(Boolean).join(', ') || null },
              { label: 'Izoh', value: customer.note },
            ]}
          />
        </div>
      </Card>
    )
  }
  return (
    <Card>
      <CardHeader title="Ma'lumotni tahrirlash" />
      <div className="flex flex-col gap-3 p-4">
        <CustomerForm
          key={`${customer.id}-${customer.created_at}`}
          customer={customer}
          submitLabel="Saqlash"
          loading={update.isPending}
          fail={formFail(update.error)}
          onDirty={setDirty}
          onSubmit={(v) =>
            // the limit has its own tab (customer.credit): never send it from here, it would reset it to 0
            update.mutate({ ...v, credit_limit: undefined }, {
              onSuccess: () => {
                setDirty(false)
                toast.success("Mijoz ma'lumotlari saqlandi")
              },
            })
          }
        />
      </div>
    </Card>
  )
}

function CreditTab({ customer }: { customer: CustomerFull }) {
  const me = useMe().data
  const canDebt = hasPerm(me, 'pos.sell')
  const canEdit = hasPerm(me, 'customer.credit') && hasPerm(me, 'customer.manage')
  const debt = useCustomerDebt(canDebt ? customer.id : null)
  const owes = debt.data !== undefined && toTiyin(debt.data.debt) > 0n
  const unpaid = debt.data?.orders?.filter((o) => toTiyin(o.debt_left) > 0n)
  // money is taken into an open shift: with one till in the branch it is clear which, otherwise it is done at the till
  const { branch } = useCurrentBranch()
  const tills = useRegisters(owes ? branch?.id : undefined).data
  const register = tills?.length === 1 ? tills[0] : undefined
  const session = useOpenSession(register?.id).data
  const [paying, setPaying] = useState(false)
  const update = useUpdateCustomer(customer.id)
  const [limit, setLimit] = useState<string | null>(null)
  const value = limit ?? customer.credit_limit
  const invalid = !isDecimal(normalizeAmount(value))
  const qc = useQueryClient()

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard label="Qarz limiti" value={formatMoney(customer.credit_limit)} />
        {canDebt && (
          <StatCard
            label="Joriy qarz"
            value={debt.data ? formatMoney(debt.data.debt) : debt.isError ? '—' : '…'}
            hint={debt.isError ? errorMessage(debt.error) : owes && !session ? "Qarzni to'lash kassada bajariladi (ochiq smena kerak)" : undefined}
          />
        )}
      </div>
      {unpaid && (
        <section aria-label="Qarzga olingan buyurtmalar" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">Qarzga olingan buyurtmalar</h2>
            {owes && register && session && (
              <Button icon={<IconWallet size={16} />} onClick={() => setPaying(true)}>
                Qarz to'lovini qabul qilish
              </Button>
            )}
          </div>
          {unpaid.length === 0 ? (
            <EmptyState
              icon={<IconWallet size={22} />}
              title={owes ? "Buyurtmaga bog'langan qarz yo'q" : "Qarz yo'q"}
              hint={owes ? 'Bu qarz buyurtmasiz yozilgan.' : 'Qarzga olingan buyurtmalar shu yerda chiqadi.'}
            />
          ) : (
            <ScrollArea className={WRAP}>
              <table className={TABLE}>
                <thead>
                  <tr>
                    <th className={TH}>Buyurtma</th>
                    <th className={TH}>Sana</th>
                    <th className={TH}>Filial</th>
                    <th className={`${TH} ${NUM}`}>Qarzga</th>
                    <th className={`${TH} ${NUM}`}>Qarz qoldig'i</th>
                  </tr>
                </thead>
                <tbody>
                  {unpaid.map((o) => (
                    <tr key={o.order_id}>
                      <td className={`${TD} font-medium`}>{o.number}</td>
                      <td className={`${TD} whitespace-nowrap`}>{o.completed_at ? formatDateTimeShort(o.completed_at) : '—'}</td>
                      <td className={TD}>{o.branch_name ?? '—'}</td>
                      <td className={`${TD} ${NUM}`}>{formatMoney(o.due_amount)}</td>
                      <td className={`${TD} ${NUM} font-semibold text-warn`}>{formatMoney(o.debt_left)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollArea>
          )}
        </section>
      )}
      {register && session && (
        <DebtPayModal
          customer={paying ? { id: customer.id, name: customer.full_name } : null}
          register={register}
          session={session}
          onClose={() => setPaying(false)}
        />
      )}
      {canEdit && (
        <Card
          as="form"
          onSubmit={(e: React.FormEvent) => {
            e.preventDefault()
            if (invalid) return
            update.mutate(
              { credit_limit: normalizeAmount(value) },
              {
                onSuccess: () => {
                  setLimit(null)
                  toast.success('Qarz limiti yangilandi')
                  void qc.invalidateQueries({ queryKey: customerKeys.all })
                },
              },
            )
          }}
        >
          <CardHeader title="Limitni o'zgartirish" />
          <div className="flex flex-wrap items-end gap-3 p-4">
            <div className="w-full sm:w-64">
              <AmountField
                label="Qarz limiti (so'm)"
                value={value}
                onChange={(e) => setLimit(e.target.value)}
                error={invalid ? "Summa noto'g'ri" : undefined}
              />
            </div>
            <Button type="submit" loading={update.isPending} disabled={invalid || limit === null}>
              Saqlash
            </Button>
          </div>
        </Card>
      )}
    </div>
  )
}

function OrdersTab({ customerId }: { customerId: string }) {
  const [offset, setOffset] = useState(0)
  const orders = useCustomerOrders(customerId, offset, true)
  const page = orders.data
  return (
    <div className="flex flex-col gap-3">
      {orders.isError && <ErrorState message={errorMessage(orders.error)} onRetry={() => void orders.refetch()} />}
      {orders.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && (
        <EmptyState icon={<IconCart size={22} />} title="Xarid yo'q" hint="Bu mijozning xaridlari shu yerda ko'rinadi." />
      )}
      {page && page.items.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Raqam</th>
                <th className={TH}>Sana</th>
                <th className={TH}>Holat</th>
                <th className={`${TH} ${NUM}`}>Summa</th>
                <th className={`${TH} ${NUM}`}>Sotuvda to'langan</th>
                <th className={`${TH} ${NUM}`}>Qarzga</th>
                <th className={`${TH} ${NUM}`}>Qarz qoldig'i</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((o) => (
                <tr key={o.id}>
                  <td className={`${TD} font-medium`}>{o.number}</td>
                  <td className={`${TD} whitespace-nowrap`}>{formatDateTimeShort(o.created_at)}</td>
                  <td className={TD}>
                    <Badge tone={orderStateTone(o)}>{orderStateLabel(o)}</Badge>
                  </td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(o.amount_total)}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(o.paid_total)}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(o.due_amount)}</td>
                  <td className={`${TD} ${NUM} ${toTiyin(debtLeft(o)) > 0n ? 'font-semibold text-warn' : ''}`}>{formatMoney(debtLeft(o))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={CUSTOMER_SUB_PAGE} offset={offset} onChange={setOffset} />}
    </div>
  )
}

function ExamsTab({ customerId }: { customerId: string }) {
  const exams = useCustomerExamHistory(customerId)
  return (
    <div className="flex flex-col gap-3">
      {exams.isError && <ErrorState message={errorMessage(exams.error)} onRetry={() => void exams.refetch()} />}
      {exams.isPending && <SkeletonRows />}
      {exams.data && exams.data.length === 0 && (
        <EmptyState icon={<IconEye size={22} />} title="Ko'rik yo'q" hint="Mijozning ko'riklari shu yerda ko'rinadi." />
      )}
      {exams.data && exams.data.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Raqam</th>
                <th className={TH}>Sana</th>
                <th className={TH}>Optometrist</th>
                <th className={TH}>Shifokor</th>
                <th className={TH}>Holat</th>
                <th className={TH}>
                  <span className="sr-only">Amallar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {exams.data.map((e) => (
                <tr key={e.id}>
                  <td className={`${TD} font-medium`}>{e.number}</td>
                  <td className={`${TD} whitespace-nowrap`}>{formatDateTimeShort(e.exam_at)}</td>
                  <td className={TD}>{e.optometrist_name ?? '—'}</td>
                  <td className={TD}>{e.doctor_name ?? '—'}</td>
                  <td className={TD}>
                    <Badge tone={EXAM_STATUS_TONE[e.status]}>{EXAM_STATUS[e.status]}</Badge>
                  </td>
                  <td className={`${TD} whitespace-nowrap text-right`}>
                    <span className="inline-flex gap-2">
                      <Link to={`/exams/${e.id}`} className="inline-flex h-8 items-center rounded-md border border-line px-3 text-xs font-medium text-ink hover:bg-paper">
                        Ochish
                      </Link>
                      <ExamPrintButton exam={e} look="sm" />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
    </div>
  )
}

function LensesTab({ customer, canManage }: { customer: CustomerFull; canManage: boolean }) {
  const lenses = useCustomerLenses(customer.phone, true)
  const [offset, setOffset] = useState(0)
  const calls = useCustomerCalls(customer.id, offset, true)
  // /crm/lenses searches by name or phone: other people with the same text are filtered out by customer id
  const mine = lenses.data?.items.filter((l) => l.customer_id === customer.id) ?? []
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3" aria-labelledby="cust-lenses">
        <h2 id="cust-lenses" className="text-base font-semibold text-ink">
          Kontakt linzalar
        </h2>
        {!customer.phone && <Alert tone="info">Mijozda telefon yo'q: linzalar telefon bo'yicha qidiriladi.</Alert>}
        {lenses.isError && <ErrorState message={errorMessage(lenses.error)} onRetry={() => void lenses.refetch()} />}
        {lenses.isPending && customer.phone && <SkeletonRows rows={3} />}
        {lenses.data && mine.length === 0 && (
          <EmptyState compact icon={<IconLens size={20} />} title="Faol linza yo'q" hint="Sotilgan kontakt linzalar shu yerda ko'rinadi." />
        )}
        {mine.length > 0 && (
          <ScrollArea className={WRAP}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Mahsulot</th>
                  <th className={TH}>Ko'z</th>
                  <th className={TH}>Sotilgan</th>
                  <th className={TH}>Tugaydi</th>
                  <th className={`${TH} ${NUM}`}>Qolgan kun</th>
                  <th className={TH}>Qo'ng'iroq</th>
                </tr>
              </thead>
              <tbody>
                {mine.map((l) => (
                  <tr key={l.id}>
                    <td className={TD}>{l.product}</td>
                    <td className={TD}>{l.eye ? l.eye.toUpperCase() : '—'}</td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDate(l.purchased_on)}</td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDate(l.expiry_date)}</td>
                    <td className={`${TD} ${NUM} ${l.days_left < 0 ? 'text-danger' : ''}`}>{l.days_left}</td>
                    <td className={TD}>
                      <Badge tone={CALL_STATUS_TONE[l.call_status]}>{CALL_STATUS_LABEL[l.call_status]}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        )}
        {canManage && mine.length > 0 && (
          <p className="text-xs text-muted">Qo'ng'iroq natijasini Call-center bo'limida kiriting.</p>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="cust-calls">
        <h2 id="cust-calls" className="text-base font-semibold text-ink">
          Qo'ng'iroqlar tarixi
        </h2>
        {calls.isError && <ErrorState message={errorMessage(calls.error)} onRetry={() => void calls.refetch()} />}
        {calls.isPending && <SkeletonRows rows={3} />}
        {calls.data && calls.data.items.length === 0 && (
          <EmptyState compact icon={<IconLens size={20} />} title="Qo'ng'iroq yo'q" hint="Call-center qo'ng'iroqlari shu yerda ko'rinadi." />
        )}
        {calls.data && calls.data.items.length > 0 && (
          <ScrollArea className={WRAP}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Sana</th>
                  <th className={TH}>Natija</th>
                  <th className={TH}>Izoh</th>
                </tr>
              </thead>
              <tbody>
                {calls.data.items.map((c) => (
                  <tr key={c.id}>
                    <td className={`${TD} whitespace-nowrap`}>{formatDateTimeShort(c.created_at)}</td>
                    <td className={TD}>
                      <Badge tone={CALL_STATUS_TONE[c.status]}>{CALL_STATUS_LABEL[c.status]}</Badge>
                    </td>
                    <td className={TD}>{c.note ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        )}
        {calls.data && <Pager total={calls.data.total} limit={CUSTOMER_SUB_PAGE} offset={offset} onChange={setOffset} />}
      </section>
    </div>
  )
}
