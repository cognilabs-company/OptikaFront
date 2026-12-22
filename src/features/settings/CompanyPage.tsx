import { useState } from 'react'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useCompanyCard, useSaveCompany } from '@/api/settings'
import type { Company } from '@/api/settings'
import { PhoneField } from '@/components/PhoneField'
import { Alert, Button, Card, CardHeader, ErrorState, SkeletonRows, TextField } from '@/components/ui'
import { phoneError } from '@/lib/phone'
import { toast } from '@/lib/toast'
import { useUnsavedGuard } from '@/lib/unsaved'
import { hasPerm } from '@/lib/permissions'

import { fieldErrors, orNull } from './formUtils'

export function CompanyPage() {
  const q = useCompanyCard()
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
  if (!q.data) return <SkeletonRows rows={4} />
  return <CompanyForm key={q.dataUpdatedAt} company={q.data} />
}

function CompanyForm({ company }: { company: Company }) {
  const me = useMe().data
  const canEdit = hasPerm(me, 'org.settings.manage')
  const save = useSaveCompany()
  const [name, setName] = useState(company.name)
  const [inn, setInn] = useState(company.inn ?? '')
  const [currency, setCurrency] = useState(company.currency)
  const [address, setAddress] = useState(company.address ?? '')
  const [phone, setPhone] = useState(company.phone ?? '')
  const dirty =
    name !== company.name ||
    inn !== (company.inn ?? '') ||
    currency !== company.currency ||
    address !== (company.address ?? '') ||
    phone !== (company.phone ?? '')
  useUnsavedGuard(dirty)
  const fe = fieldErrors(save.error)

  return (
    <Card aria-labelledby="company-title" className="max-w-2xl">
      <CardHeader id="company-title" title="Kompaniya ma'lumotlari" />
      <form
        className="flex flex-col gap-4 p-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (phoneError(phone)) return
          save.mutate(
            { name: name.trim(), inn: orNull(inn), currency: currency.trim(), address: orNull(address), phone: orNull(phone) },
            { onSuccess: () => toast.success("Kompaniya ma'lumotlari saqlandi") },
          )
        }}
      >
        <TextField label="Nomi" value={name} onChange={(e) => setName(e.target.value)} error={fe.name} required disabled={!canEdit} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="STIR (INN)" value={inn} onChange={(e) => setInn(e.target.value)} error={fe.inn} disabled={!canEdit} />
          <TextField label="Valyuta kodi" value={currency} onChange={(e) => setCurrency(e.target.value)} error={fe.currency} disabled={!canEdit} />
          <PhoneField label="Telefon" value={phone} onChange={setPhone} error={fe.phone} disabled={!canEdit} />
          <TextField label="Manzil" value={address} onChange={(e) => setAddress(e.target.value)} error={fe.address} disabled={!canEdit} />
        </div>
        {save.error && <Alert>{Object.keys(fe).length ? "Maydonlardagi xatolarni tuzating" : errorMessage(save.error)}</Alert>}
        {canEdit && (
          <div>
            <Button type="submit" loading={save.isPending} disabled={!dirty || !name.trim() || Boolean(phoneError(phone))}>
              Saqlash
            </Button>
          </div>
        )}
      </form>
    </Card>
  )
}
