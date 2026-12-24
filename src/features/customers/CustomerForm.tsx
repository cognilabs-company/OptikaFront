import { useEffect, useMemo, useState } from 'react'

import { type CustomerFull, type CustomerPatch, useDistricts, useRegions } from '@/api/customers'
import { AmountField } from '@/components/AmountInput'
import { DateField } from '@/components/DateField'
import { PhoneField } from '@/components/PhoneField'
import { Select } from '@/components/Select'
import { Button, TextAreaField, TextField } from '@/components/ui'
import { todayIso } from '@/lib/dates'
import { type FieldErrors, showInvalid, without } from '@/lib/formFeedback'
import { normalizeAmount, isDecimal } from '@/lib/money'
import { phoneError } from '@/lib/phone'

import { type FormFail, orNull } from './formErrors'
import { GENDER_LABEL, LANG_LABEL } from './labels'

type Lang = CustomerFull['lang']
type Gender = 'm' | 'f' | ''

export interface CustomerFormValues {
  full_name: string
  phone: string | null
  phone2: string | null
  birth_date: string | null
  gender: 'm' | 'f' | null
  district_id: string | null
  city: string | null
  address: string | null
  inn: string | null
  lang: Lang
  note: string | null
  credit_limit?: string
}

/**
 * One form for a new customer (Modal) and for the "Ma'lumot" tab. The credit limit is part of it only when
 * `withCredit` (new customer with customer.credit); on the card the limit has its own tab.
 */
export function CustomerForm({
  customer,
  initial,
  withCredit = false,
  submitLabel,
  loading,
  fail,
  onSubmit,
  onCancel,
  onDirty,
  formId,
  hideActions = false,
  onCanSubmitChange,
}: {
  customer?: CustomerFull
  /** Prefill for a new customer (e.g. what the cashier typed into the search). */
  initial?: { full_name?: string; phone?: string }
  withCredit?: boolean
  submitLabel: string
  loading: boolean
  fail: FormFail | null
  onSubmit: (v: CustomerFormValues) => void
  onCancel?: () => void
  onDirty?: (dirty: boolean) => void
  /** External id so a parent Modal's sticky footer button can submit via `form={formId}`. */
  formId?: string
  hideActions?: boolean
  onCanSubmitChange?: (canSubmit: boolean) => void
}) {
  const regions = useRegions()
  const districts = useDistricts()
  const initialRegion = useMemo(
    () => districts.data?.find((d) => d.id === customer?.district_id)?.region_id ?? '',
    [districts.data, customer?.district_id],
  )
  const gender0: Gender = customer?.gender ?? ''
  const [draft, setDraft] = useState({
    full_name: customer?.full_name ?? initial?.full_name ?? '',
    phone: customer?.phone ?? initial?.phone ?? '',
    phone2: customer?.phone2 ?? '',
    birth_date: customer?.birth_date ?? '',
    gender: gender0,
    region: null as string | null, // null = follow the saved district's region
    district: customer?.district_id ?? '',
    city: customer?.city ?? '',
    address: customer?.address ?? '',
    inn: customer?.inn ?? '',
    lang: customer?.lang ?? 'uz',
    note: customer?.note ?? '',
    credit_limit: '',
  })
  const [local, setLocal] = useState<FieldErrors>({})
  const region = draft.region ?? initialRegion
  const set = <K extends keyof typeof draft>(k: K, v: (typeof draft)[K]) => {
    setDraft((d) => ({ ...d, [k]: v }))
    setLocal((x) => without(x, k))
    onDirty?.(true)
  }
  const districtOptions = (districts.data ?? []).filter((d) => d.is_active && (!region || d.region_id === region))
  const err = (k: string) => local[k] ?? fail?.fields[k]
  const creditText = draft.credit_limit.trim()
  const creditValid = !withCredit || creditText === '' || isDecimal(normalizeAmount(creditText))
  const canSubmit = draft.full_name.trim().length > 0 && creditValid

  useEffect(() => {
    onCanSubmitChange?.(canSubmit)
  }, [canSubmit, onCanSubmitChange])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const errs: FieldErrors = {}
    if (!draft.full_name.trim()) errs.full_name = 'F.I.Sh.ni kiriting'
    const badPhone = phoneError(draft.phone)
    if (badPhone) errs.phone = badPhone
    const badPhone2 = phoneError(draft.phone2)
    if (badPhone2) errs.phone2 = badPhone2
    if (!creditValid) errs.credit_limit = "Nasiya limiti noto'g'ri"
    setLocal(errs)
    if (showInvalid(errs)) return
    onSubmit({
      full_name: draft.full_name.trim(),
      phone: orNull(draft.phone),
      phone2: orNull(draft.phone2),
      birth_date: draft.birth_date || null,
      gender: draft.gender || null,
      district_id: draft.district || null,
      city: orNull(draft.city),
      address: orNull(draft.address),
      inn: orNull(draft.inn),
      lang: draft.lang,
      note: orNull(draft.note),
      // Omit credit_limit when left empty so backend applies customer.default_credit_limit
      ...(withCredit && creditText !== '' ? { credit_limit: normalizeAmount(creditText) } : {}),
    })
  }

  return (
    <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextField
            label="F.I.Sh."
            value={draft.full_name}
            onChange={(e) => set('full_name', e.target.value)}
            error={err('full_name')}
            autoComplete="off"
            required
          />
        </div>
        <PhoneField
          label="Telefon"
          value={draft.phone}
          onChange={(v) => set('phone', v)}
          error={err('phone')}
          hint="Har bir mijozning raqami yagona bo'lishi kerak"
        />
        <PhoneField
          label="Qo'shimcha telefon"
          value={draft.phone2}
          onChange={(v) => set('phone2', v)}
          error={err('phone2')}
        />
        <DateField
          label="Tug'ilgan kun"
          value={draft.birth_date}
          onChange={(v) => set('birth_date', v)}
          max={todayIso()}
          error={err('birth_date')}
        />
        <Select
          label="Jins"
          value={draft.gender}
          onChange={(v) => set('gender', v as Gender)}
          options={[
            { value: '', label: "Ko'rsatilmagan" },
            ...Object.entries(GENDER_LABEL).map(([value, label]) => ({ value, label })),
          ]}
        />
        <Select
          label="Viloyat"
          value={region}
          onChange={(v) => setDraft((d) => ({ ...d, region: v, district: '' }))}
          options={[
            { value: '', label: "Ko'rsatilmagan" },
            ...(regions.data ?? []).map((r) => ({ value: r.id, label: r.name })),
          ]}
        />
        <Select
          label="Tuman"
          value={draft.district}
          onChange={(v) => set('district', v)}
          options={[
            { value: '', label: "Ko'rsatilmagan" },
            ...districtOptions.map((d) => ({ value: d.id, label: d.name })),
          ]}
          error={err('district_id')}
        />
        <TextField label="Shahar" value={draft.city} onChange={(e) => set('city', e.target.value)} />
        <TextField
          label="STIR (INN)"
          value={draft.inn}
          onChange={(e) => set('inn', e.target.value)}
          error={err('inn')}
        />
        <div className="sm:col-span-2">
          <TextField label="Manzil" value={draft.address} onChange={(e) => set('address', e.target.value)} />
        </div>
        <Select
          label="Til"
          value={draft.lang}
          onChange={(v) => set('lang', v as Lang)}
          options={Object.entries(LANG_LABEL).map(([value, label]) => ({ value, label }))}
          hint="Telegram va SMS xabarlari shu tilda ketadi"
        />
        {withCredit && (
          <AmountField
            label="Nasiya limiti (so'm)"
            placeholder="Bo'sh = standart limit"
            value={draft.credit_limit}
            onChange={(e) => set('credit_limit', e.target.value)}
            error={err('credit_limit')}
          />
        )}
        <div className="sm:col-span-2">
          <TextAreaField label="Izoh" value={draft.note} onChange={(e) => set('note', e.target.value)} />
        </div>
      </div>
      {!hideActions && (
        <div className="flex flex-wrap justify-end gap-2">
          {onCancel && (
            <Button variant="secondary" onClick={onCancel}>
              Bekor qilish
            </Button>
          )}
          <Button type="submit" loading={loading} disabled={!canSubmit}>
            {submitLabel}
          </Button>
        </div>
      )}
    </form>
  )
}

export type { CustomerPatch }
