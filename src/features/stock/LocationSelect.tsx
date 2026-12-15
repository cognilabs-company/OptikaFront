import type { Location } from '@/api/types'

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
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        Ombor lokatsiyasi
      </label>
      <select
        id={id}
        className="rounded-md border border-field px-3 py-2 text-sm bg-surface text-ink"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {locations.map((l) => (
          <option key={l.id} value={l.id}>
            {l.full_name}
          </option>
        ))}
      </select>
    </div>
  )
}
