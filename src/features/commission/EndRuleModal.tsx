import { type ReactNode, useState } from 'react'

import { useBranches } from '@/api/branches'
import { type Rule, useDeleteRule, useRules, useStopRule } from '@/api/commission'
import { useCategories } from '@/api/stock'
import { DateField } from '@/components/DateField'
import { Modal } from '@/components/Modal'
import { Alert, Button } from '@/components/ui'
import { ErrorAlert } from '@/features/accounting/common'
import { useBranchNames } from '@/features/accounting/helpers'
import { addDays, todayIso } from '@/lib/dates'
import { formatDate, formatPercent } from '@/lib/format'
import { toast } from '@/lib/toast'

import { ROLE_LABEL } from './labels'
import { type NextRate, ratesAfter, type RuleGroup, versionBefore } from './rules'

interface Props {
  group: RuleGroup
  rule: Rule
  onClose: () => void
  /** a planned version was deleted, or it has to be before the rule can be stopped */
  onDeleted: () => void
  onDeleteLater: (later: Rule) => void
  /** "no commission at all" is a 0% rate, not a stopped rule */
  onZero: (rule: Rule) => void
}

/**
 * Takes a rule out of use. The server says which way (`can_delete`): one that no sale has met is deleted, any other is
 * only stopped, or the night run would rewrite the open months. If a sale arrives while the window is open, the list
 * is read again and the window turns into "stop" by itself.
 */
export function EndRuleModal(props: Props) {
  const [startedAsDelete] = useState(props.rule.can_delete)
  return props.rule.can_delete ? <DeleteRule {...props} /> : <StopRule {...props} turned={startedAsDelete} />
}

function DeleteRule({ group, rule, onClose, onDeleted }: Props) {
  const remove = useDeleteRule()
  // a promise, not mutate's callback: the fresh list drops the rule and unmounts this window before it would run
  const submit = () =>
    remove.mutateAsync(rule.id).then(
      () => {
        toast.success("Qoida o'chirildi")
        onDeleted()
      },
      () => undefined, // shown below, or the window has turned into "stop"
    )
  const today = todayIso()
  const start = rule.valid_from ?? today
  const before = versionBefore(group, rule, addDays(start, -1))
  const next = useRatesAfter(rule, start > today ? start : today)
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Qoidani o'chirish"
      description="Bu qoida hali birorta savdoga ta'sir qilmagan, shuning uchun butunlay o'chadi."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={remove.isPending} data-autofocus>
            Bekor qilish
          </Button>
          <Button
            variant="destructive"
            loading={remove.isPending}
            onClick={() => void submit()}
          >
            O'chirish
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <RuleCard rule={rule} />
        <Timeline>
          <Step when="O'chirilgach">
            {before ? (
              <>
                Bundan oldingi foiz <b>{formatPercent(before.pct)}</b> edi. U "Foizni o'zgartirish" orqali almashtirilgan bo'lsa, yana o'zi ishlaydi.
              </>
            ) : (
              <NextRates rule={rule} next={next} />
            )}
          </Step>
        </Timeline>
        <p className="text-sm text-muted">O'chirilgan qoidani qaytarib bo'lmaydi. Kerak bo'lsa, yangisini ochasiz.</p>
        <ErrorAlert error={remove.error} />
      </div>
    </Modal>
  )
}

function StopRule({ group, rule, onClose, onDeleteLater, onZero, turned }: Props & { turned: boolean }) {
  const stop = useStopRule()
  const today = todayIso()
  const [day, setDay] = useState(today)
  const max = rule.valid_to ? addDays(rule.valid_to, -1) : undefined
  const valid = day >= today && (!max || day <= max)
  const { later } = group
  const next = useRatesAfter(rule, addDays(valid ? day : today, 1))
  // nothing takes over anyway: then stopping already means "no commission"
  const nothingNext = rule.role !== 'seller' && next?.every((n) => !n.rule || Number(n.rule.pct) === 0)

  if (later && later.id !== rule.id)
    return (
      <Modal
        open
        onClose={onClose}
        size="sm"
        title="Avval rejadagi foizni o'chiring"
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Bekor qilish
            </Button>
            {later.can_delete && <Button onClick={() => onDeleteLater(later)}>Rejadagi {formatPercent(later.pct)} ni ko'rish</Button>}
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <RuleCard rule={rule} />
          <Alert tone="warn">
            Bu qoidaga {later.valid_from && formatDate(later.valid_from)} dan <b>{formatPercent(later.pct)}</b> qo'yilgan. Hozir to'xtatilsa, qoida o'sha kuni yana ishlab ketadi. Avval rejadagi foizni o'chiring, keyin to'xtatasiz.
          </Alert>
        </div>
      </Modal>
    )

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Qoidani to'xtatish"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={stop.isPending}>
            Bekor qilish
          </Button>
          <Button
            variant="destructive"
            loading={stop.isPending}
            disabled={!valid}
            onClick={() =>
              stop.mutate(
                { id: rule.id, valid_to: day },
                {
                  onSuccess: () => {
                    toast.success(day === today ? "Qoida to'xtatildi, bugun oxirgi kun" : `Qoida ${formatDate(day)} dan keyin ishlamaydi`)
                    onClose()
                  },
                },
              )
            }
          >
            To'xtatish
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {turned && <Alert tone="warn">Shu orada bu qoida bo'yicha savdo bo'ldi. Endi uni o'chirib bo'lmaydi, faqat to'xtatish mumkin.</Alert>}
        <RuleCard rule={rule} />
        <p className="text-sm text-ink">
          <b className="font-semibold">Nega o'chirib bo'lmaydi?</b> Bu qoida o'tgan savdolar hisobiga kirgan. O'chirilsa, hisoblangan komissiyalar o'zgarib ketadi. To'xtatilsa, ular joyida qoladi.
        </p>
        <DateField label="Oxirgi ishlaydigan kun" value={day} min={today} max={max} onChange={setDay} error={valid ? undefined : max ? `${formatDate(today)} – ${formatDate(max)} oralig'ida bo'lsin` : "Bugundan oldingi kun bo'lmaydi"} />
        {valid && (
          <Timeline>
            <Step when={day === today ? 'Bugun ham' : `${formatDate(day)} gacha`}>
              <b>{formatPercent(rule.pct)}</b>, hozirgidek
            </Step>
            <Step when={day === today ? 'Ertadan' : `${formatDate(addDays(day, 1))} dan`}>
              <NextRates rule={rule} next={next} />
            </Step>
          </Timeline>
        )}
        {Number(rule.pct) > 0 && next !== undefined && !nothingNext && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-paper px-3 py-2.5 text-sm text-muted">
            <span className="min-w-0 flex-1 basis-48">Komissiya umuman yozilmasin desangiz, to'xtatish o'rniga 0% qo'ying.</span>
            <Button variant="secondary" size="sm" onClick={() => onZero(rule)}>
              0% qo'yish
            </Button>
          </div>
        )}
        <ErrorAlert error={stop.error} />
      </div>
    </Modal>
  )
}

/** Which rule this is about, in one glance. */
function RuleCard({ rule }: { rule: Rule }) {
  const branchName = useBranchNames()
  const who = rule.role === 'doctor' ? (rule.doctor_name ?? 'Hamma shifokor') : ROLE_LABEL[rule.role]
  return (
    <div className="flex items-center gap-4 rounded-md border border-line bg-paper px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold break-words text-ink">{rule.category_name ?? 'Hamma kategoriya'}</p>
        <p className="mt-0.5 text-xs text-muted">
          {who} · {rule.branch_id ? branchName(rule.branch_id) : 'Hamma filial'}
        </p>
      </div>
      <p className="shrink-0 text-xl font-semibold text-ink tabular-nums">{formatPercent(rule.pct)}</p>
    </div>
  )
}

const Timeline = ({ children }: { children: ReactNode }) => <dl className="flex flex-col gap-2 border-l-2 border-line pl-3 text-sm">{children}</dl>

const Step = ({ when, children }: { when: string; children: ReactNode }) => (
  <div>
    <dt className="text-xs text-muted">{when}</dt>
    <dd className="text-ink">{children}</dd>
  </div>
)

/** The rates that take over, worked out from the same rules the server uses; undefined = not known (yet). */
function useRatesAfter(rule: Rule, on: string): NextRate[] | null | undefined {
  const rules = useRules(rule.role).data // every rule of the role: the page's own list may be filtered
  const categories = useCategories().data
  const branches = useBranches().data
  if (!rules || !categories || !branches || rules.items.length < rules.total) return undefined
  return ratesAfter(rule, rules.items, categories, branches.map((b) => b.id), on)
}

function NextRates({ rule, next }: { rule: Rule; next: NextRate[] | null | undefined }) {
  const branchName = useBranchNames()
  if (next === undefined) return <>Keyingi mos qoida ishlaydi: ustki kategoriya yoki umumiy foiz</>
  if (!next) return <>Shifokorlarning umumiy foizlari ishlaydi, har kategoriyaga o'ziniki</>
  return next.map((n) => (
    <span key={n.rule?.id ?? 'none'} className="block">
      {n.branchIds.length > 0 && <span className="text-muted">{n.branchIds.map(branchName).join(', ')}: </span>}
      <Rate next={n} rule={rule} />
    </span>
  ))
}

function Rate({ next: { rule: r }, rule }: { next: NextRate; rule: Rule }) {
  if (r)
    return (
      <>
        <b>{formatPercent(r.pct)}</b> {r.category_id ? `("${r.category_name ?? ''}" qoidasi)` : '(hamma kategoriya uchun qoida)'}
      </>
    )
  return rule.role === 'seller' ? (
    <>Har sotuvchining o'z kartasidagi foizi ishlaydi. Kartada 0 bo'lsa, komissiya yozilmaydi.</>
  ) : (
    <>Komissiya yozilmaydi: boshqa mos qoida yo'q</>
  )
}
