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
}: {
  legend: string
  name: string
  options: readonly { id: T; label: string }[]
  value: T
  onChange: (id: T) => void
  disabled?: boolean
  size?: 'sm' | 'md'
}) {
  const itemCls =
    size === 'md'
      ? 'h-10 touch-manipulation px-4 text-sm font-semibold'
      : 'h-8 px-3.5 text-sm font-medium'
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className="inline-flex max-w-full flex-wrap gap-1 rounded-full border border-line bg-paper p-1">
        {options.map((o) => (
          <label
            key={o.id}
            className={`relative flex cursor-pointer items-center rounded-full whitespace-nowrap text-muted transition-colors has-checked:bg-surface has-checked:text-coat-strong has-checked:shadow-[0_0_0_1px_var(--color-line)] has-focus-visible:outline-2 has-focus-visible:outline-coat has-disabled:cursor-not-allowed has-disabled:opacity-55 ${itemCls}`}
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
