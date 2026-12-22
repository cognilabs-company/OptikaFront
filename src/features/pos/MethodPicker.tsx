import type { PayMethod } from '@/api/types'
import { IconCheck } from '@/components/icons'

/** One payment method out of the till's, as large touch buttons (F1–F4 with `useMoneyHotkeys`). */
export function MethodPicker({
  label,
  methods,
  value,
  onChange,
}: {
  label: string
  methods: PayMethod[]
  value: string
  onChange: (id: string) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-2" role="group" aria-label={label}>
      {methods.map((m, idx) => {
        const selected = value === m.id
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={selected}
            title={m.name}
            onClick={() => onChange(m.id)}
            className={`flex min-h-11 touch-manipulation items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-left text-sm font-medium transition-[transform,background-color,border-color,color] select-none active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat ${
              selected
                ? 'border-coat bg-coat-soft text-coat-strong'
                : 'border-line bg-surface text-ink hover:border-field hover:bg-paper'
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate">{m.name}</span>
              {idx < 4 && (
                <kbd
                  className={`hidden rounded-sm border px-1.5 py-0.5 text-xs leading-none font-medium sm:inline ${
                    selected ? 'border-coat/35 bg-surface text-coat-strong' : 'border-line bg-paper text-muted'
                  }`}
                >
                  F{idx + 1}
                </kbd>
              )}
            </span>
            {selected && <IconCheck size={15} className="shrink-0 text-coat" />}
          </button>
        )
      })}
    </div>
  )
}
