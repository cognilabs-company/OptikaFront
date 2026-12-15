import { type FormEvent, type ReactNode, useEffect, useId, useRef } from 'react'

import { errorMessage } from '@/api/errors'
import { Modal } from '@/components/Modal'
import { Alert, Button, Checkbox } from '@/components/ui'
import { confirmAction } from '@/lib/confirm'

import { fieldErrors } from './formUtils'

/**
 * A create/edit dialog around a <form>. Mount it only while a record is being edited (`{target && <XForm/>}`):
 * the form state then starts fresh each time. Closing a dirty form asks first.
 */
export function FormModal({
  title,
  description,
  size = 'md',
  dirty,
  pending,
  error,
  submitLabel = 'Saqlash',
  onSubmit,
  onClose,
  children,
}: {
  title: string
  description?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
  dirty: boolean
  pending: boolean
  error?: unknown
  submitLabel?: string
  onSubmit: () => void
  onClose: () => void
  children: ReactNode
}) {
  const formId = useId()
  const opener = useRef<HTMLElement | null>(null)
  useEffect(() => {
    opener.current = document.activeElement as HTMLElement | null
    const el = opener.current
    return () => el?.focus?.()
  }, [])

  const close = async () => {
    if (pending) return
    if (dirty && !(await confirmAction({ title: "Saqlanmagan o'zgarishlar bor", message: "Oynani yopsangiz, ular yo'qoladi.", confirmLabel: 'Yopish', cancelLabel: 'Qolish' }))) return
    onClose()
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSubmit()
  }
  const hasFieldErrors = Object.keys(fieldErrors(error)).length > 0

  return (
    <Modal
      open
      onClose={() => void close()}
      title={title}
      description={description}
      size={size}
      footer={
        <>
          <Button variant="secondary" onClick={() => void close()}>
            Bekor qilish
          </Button>
          <Button type="submit" form={formId} loading={pending}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-4">
        {children}
        {error != null && <Alert>{hasFieldErrors ? "Maydonlardagi xatolarni tuzating" : errorMessage(error)}</Alert>}
      </form>
    </Modal>
  )
}

/** Header row above a list: title on the left, action on the right. */
export function SectionBar({ title, hint, actions }: { title: string; hint?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-end gap-2">{actions}</div>}
    </div>
  )
}

/** A group of checkboxes for picking several ids (roles, branches). */
export function CheckList({
  legend,
  options,
  value,
  onChange,
  hint,
}: {
  legend: string
  options: readonly { id: string; label: string }[]
  value: readonly string[]
  onChange: (next: string[]) => void
  hint?: string
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium text-ink">{legend}</legend>
      {options.length === 0 ? (
        <p className="text-sm text-muted">Ro'yxat bo'sh</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((o) => (
            <Checkbox
              key={o.id}
              label={o.label}
              checked={value.includes(o.id)}
              onChange={(e) => onChange(e.target.checked ? [...value, o.id] : value.filter((x) => x !== o.id))}
            />
          ))}
        </div>
      )}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </fieldset>
  )
}
