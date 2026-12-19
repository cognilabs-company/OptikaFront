import { useId, useState } from 'react'

import { useCreateCustomerFull } from '@/api/customers'
import type { CustomerFull } from '@/api/customers'
import { Modal } from '@/components/Modal'
import { Button } from '@/components/ui'
import { confirmDiscard } from '@/lib/unsaved'

import { CustomerForm } from './CustomerForm'
import { formFail } from './formErrors'

/** New customer. A phone that already exists comes back as 409 and is shown above the buttons. */
export function NewCustomerModal({
  open,
  onClose,
  withCredit,
  initial,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  withCredit: boolean
  initial?: { full_name?: string; phone?: string }
  onCreated: (c: CustomerFull) => void
}) {
  const formId = useId()
  const create = useCreateCustomerFull()
  const [dirty, setDirty] = useState(false)
  const [canSubmit, setCanSubmit] = useState(Boolean(initial?.full_name?.trim()))
  const close = async () => {
    if (dirty && !(await confirmDiscard())) return
    setDirty(false)
    create.reset()
    onClose()
  }
  return (
    <Modal
      open={open}
      onClose={() => void close()}
      title="Yangi mijoz"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={() => void close()} disabled={create.isPending}>
            Bekor qilish
          </Button>
          <Button type="submit" form={formId} loading={create.isPending} disabled={!canSubmit}>
            Saqlash
          </Button>
        </>
      }
    >
      <CustomerForm
        formId={formId}
        hideActions
        withCredit={withCredit}
        initial={initial}
        submitLabel="Saqlash"
        loading={create.isPending}
        fail={formFail(create.error)}
        onDirty={setDirty}
        onCanSubmitChange={setCanSubmit}
        onCancel={() => void close()}
        onSubmit={(v) =>
          create.mutate(v, {
            onSuccess: (c) => {
              setDirty(false)
              onCreated(c)
            },
          })
        }
      />
    </Modal>
  )
}
