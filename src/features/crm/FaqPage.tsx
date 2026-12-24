import { useState } from 'react'

import { type Faq, useDeleteFaq, useFaqList, useSaveFaq } from '@/api/crm'
import { errorMessage } from '@/api/errors'
import { Modal } from '@/components/Modal'
import { IconEdit, IconInfo, IconPlus, IconTrash } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, EmptyState, ErrorState, SkeletonRows, TextAreaField, TextField, Checkbox } from '@/components/ui'
import { formFail, orNull } from '@/features/customers/formErrors'
import { confirmAction } from '@/lib/confirm'
import { type FieldErrors, showInvalid, without } from '@/lib/formFeedback'
import { confirmDiscard } from '@/lib/unsaved'
import { ScrollArea } from '@/components/ScrollArea'

/** The bot's questions and answers in three languages (uz is required, the others fall back to it). */
export function FaqPage() {
  const list = useFaqList()
  const del = useDeleteFaq()
  const [editing, setEditing] = useState<Faq | 'new' | null>(null)

  const remove = async (f: Faq) => {
    const ok = await confirmAction({
      title: "Savol-javobni o'chirasizmi?",
      message: `"${f.title_uz}" Telegram botdan ham yo'qoladi. Bu amalni qaytarib bo'lmaydi.`,
      confirmLabel: "Ha, o'chirish",
      tone: 'danger',
    })
    if (ok) del.mutate(f.id)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Telegram botda ko'rinadigan savollar. Tartib raqami kichik bo'lsa, yuqorida turadi.</p>
        <Button icon={<IconPlus size={16} />} onClick={() => setEditing('new')}>
          Yangi savol
        </Button>
      </div>
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.isPending && <SkeletonRows />}
      {list.data && list.data.length === 0 && (
        <EmptyState icon={<IconInfo size={22} />} title="Savol-javob yo'q" hint="Bot uchun birinchi savolni qo'shing." />
      )}
      {list.data && list.data.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={`${TH} ${NUM}`}>Tartib</th>
                <th className={TH}>Savol (uz)</th>
                <th className={TH}>Tillar</th>
                <th className={TH}>Holat</th>
                <th className={TH}>
                  <span className="sr-only">Amallar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((f) => (
                <tr key={f.id}>
                  <td className={`${TD} ${NUM}`}>{f.sequence}</td>
                  <td className={`${TD} font-medium`}>{f.title_uz}</td>
                  <td className={TD}>
                    {['uz', f.title_ru && f.answer_ru ? 'ru' : null, f.title_tg && f.answer_tg ? 'tg' : null]
                      .filter(Boolean)
                      .join(', ')}
                  </td>
                  <td className={TD}>{f.is_active ? <Badge tone="ok">Faol</Badge> : <Badge tone="muted">Nofaol</Badge>}</td>
                  <td className={`${TD} whitespace-nowrap text-right`}>
                    <span className="inline-flex gap-2">
                      <Button variant="secondary" size="sm" icon={<IconEdit size={14} />} onClick={() => setEditing(f)}>
                        Tahrirlash
                      </Button>
                      <Button variant="destructive" size="sm" icon={<IconTrash size={14} />} onClick={() => void remove(f)}>
                        O'chirish
                      </Button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {editing && (
        <FaqModal key={editing === 'new' ? 'new' : editing.id} faq={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}

function FaqModal({ faq, onClose }: { faq: Faq | null; onClose: () => void }) {
  const save = useSaveFaq()
  const [d, setD] = useState({
    title_uz: faq?.title_uz ?? '',
    title_ru: faq?.title_ru ?? '',
    title_tg: faq?.title_tg ?? '',
    answer_uz: faq?.answer_uz ?? '',
    answer_ru: faq?.answer_ru ?? '',
    answer_tg: faq?.answer_tg ?? '',
    url: faq?.url ?? '',
    sequence: String(faq?.sequence ?? 0),
    is_active: faq?.is_active ?? true,
  })
  const [dirty, setDirty] = useState(false)
  const [local, setLocal] = useState<FieldErrors>({})
  const fail = formFail(save.error)
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => {
    setD((x) => ({ ...x, [k]: v }))
    setLocal((x) => without(x, k))
    setDirty(true)
  }
  const leave = async () => {
    if (dirty && !(await confirmDiscard())) return
    onClose()
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const errs: FieldErrors = {}
    if (!d.title_uz.trim()) errs.title_uz = "Savolni o'zbek tilida kiriting"
    if (!/^\d{1,6}$/.test(d.sequence.trim())) errs.sequence = "Tartib raqami butun son bo'lishi kerak"
    setLocal(errs)
    if (showInvalid(errs)) return
    save.mutate(
      {
        id: faq?.id ?? null,
        body: {
          title_uz: d.title_uz.trim(),
          title_ru: orNull(d.title_ru),
          title_tg: orNull(d.title_tg),
          answer_uz: orNull(d.answer_uz),
          answer_ru: orNull(d.answer_ru),
          answer_tg: orNull(d.answer_tg),
          url: orNull(d.url),
          sequence: Number(d.sequence),
          is_active: d.is_active,
        },
      },
      { onSuccess: onClose },
    )
  }
  const langs = [
    { code: 'uz', name: "O'zbekcha", t: 'title_uz', a: 'answer_uz' },
    { code: 'ru', name: 'Ruscha', t: 'title_ru', a: 'answer_ru' },
    { code: 'tg', name: 'Tojikcha', t: 'title_tg', a: 'answer_tg' },
  ] as const

  return (
    <Modal open onClose={() => void leave()} title={faq ? 'Savol-javobni tahrirlash' : 'Yangi savol-javob'} size="lg">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {langs.map((l) => (
          <fieldset key={l.code} className="flex flex-col gap-3 rounded-md border border-line-soft p-3">
            <legend className="px-1 text-sm font-semibold text-ink">{l.name}</legend>
            <TextField
              label={`Savol (${l.code})`}
              value={d[l.t]}
              onChange={(e) => set(l.t, e.target.value)}
              error={local[l.t] ?? fail?.fields[l.t]}
              required={l.code === 'uz'}
            />
            <TextAreaField label={`Javob (${l.code})`} value={d[l.a]} onChange={(e) => set(l.a, e.target.value)} />
          </fieldset>
        ))}
        <TextField label="Havola (URL)" type="url" value={d.url} onChange={(e) => set('url', e.target.value)} error={fail?.fields.url} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Tartib raqami"
            inputMode="numeric"
            value={d.sequence}
            onChange={(e) => set('sequence', e.target.value)}
            error={local.sequence ?? fail?.fields.sequence}
          />
          <div className="flex items-end pb-2">
            <Checkbox label="Faol" checked={d.is_active} onChange={(e) => set('is_active', e.target.checked)} />
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => void leave()}>
            Bekor qilish
          </Button>
          <Button type="submit" loading={save.isPending}>
            Saqlash
          </Button>
        </div>
      </form>
    </Modal>
  )
}
