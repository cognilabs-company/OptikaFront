/**
 * A segmented control made of real radio inputs (keyboard: arrows, accessible names from the labels).
 * The input is visually hidden; the label draws the segment.
 */
export function Segmented<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  disabled = false,
}: {
  legend: string
  name: string
  options: readonly { id: T; label: string }[]
  value: T
  onChange: (id: T) => void
  disabled?: boolean
}) {
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className="inline-flex max-w-full flex-wrap gap-1 rounded-md border border-line bg-paper p-1">
        {options.map((o) => (
          <label
            key={o.id}
            className="flex h-8 cursor-pointer items-center rounded px-3 text-sm font-medium whitespace-nowrap text-muted has-checked:bg-surface has-checked:text-coat-strong has-checked:shadow-[0_0_0_1px_var(--color-line)] has-focus-visible:outline-2 has-focus-visible:outline-coat has-disabled:cursor-not-allowed has-disabled:opacity-55"
          >
            <input
              type="radio"
              name={name}
              checked={value === o.id}
              onChange={() => onChange(o.id)}
              className="sr-only"
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
