import { IconSearch } from '@/components/icons'
import { FIELD, LABEL } from '@/components/ui'

/** A search box inside a filter card (the value is bound to the URL by the caller). */
export function SearchBox({
  id,
  label,
  value,
  onChange,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div className="flex w-full flex-col gap-1.5 sm:w-72">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="relative">
        <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input id={id} type="search" className={`${FIELD} pl-9`} value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
    </div>
  )
}
