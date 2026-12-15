import type { Location } from '@/api/types'
import { Select } from '@/components/Select'

export function LocationSelect({
  id,
  locations,
  value,
  onChange,
}: {
  id: string
  locations: Location[]
  value: string
  onChange: (id: string) => void
}) {
  return (
    <Select
      id={id}
      label="Ombor lokatsiyasi"
      className="w-full sm:w-64"
      value={value}
      onChange={onChange}
      options={locations.map((l) => ({ value: l.id, label: l.full_name }))}
    />
  )
}
