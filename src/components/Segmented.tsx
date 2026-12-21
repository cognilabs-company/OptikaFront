/**
 * A segmented control made of real radio inputs (keyboard: arrows, accessible names from the labels).
 * The input is transparent and covers its segment (clicks and tests hit the real radio); the label draws it.
 */
export function Segmented<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  disabled = false,
  size = 'sm',
  fullWidth = false,
}: {
  legend: string
  name: string
  options: readonly { id: T; label: string }[]
  value: T
  onChange: (id: T) => void
  disabled?: boolean
  size?: 'sm' | 'md'
  fullWidth?: boolean
}) {
  const itemCls =
    size === 'md'
      ? 'min-h-10 touch-manipulation px-3 py-1.5 text-sm font-semibold'
      : 'min-h-8 touch-manipulation px-2.5 py-1 text-xs font-semibold'
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div
        className={`max-w-full flex-wrap gap-1 rounded-full border border-field/50 bg-line-soft/75 ${
          size === 'sm' ? 'p-0.5' : 'p-1'
        } ${fullWidth ? 'flex w-full' : 'inline-flex'}`}
      >
        {options.map((o) => (
          <label
            key={o.id}
            className={`relative flex cursor-pointer items-center justify-center rounded-full text-center whitespace-nowrap text-ink/80 transition-colors hover:bg-surface/80 hover:text-ink has-checked:bg-coat has-checked:font-semibold has-checked:text-on-coat has-checked:shadow-card has-checked:hover:bg-coat-hover has-checked:hover:text-on-coat has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-coat has-disabled:cursor-not-allowed has-disabled:opacity-55 ${
              fullWidth ? 'flex-1' : ''
            } ${itemCls}`}
          >
            <input
              type="radio"
              name={name}
              checked={value === o.id}
              onChange={() => onChange(o.id)}
              className="absolute inset-0 cursor-pointer appearance-none rounded-full opacity-0 disabled:cursor-not-allowed"
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
