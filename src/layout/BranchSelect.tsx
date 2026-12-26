import { useEffect, useId, useRef, useState } from 'react'

import { IconBuilding, IconChevronDown } from '@/components/icons'
import { Popover } from '@/components/Popover'
import { FIELD } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'
import { confirmDiscard } from '@/lib/unsaved'
import { useSetParams } from '@/lib/urlParams'
import { useUi } from '@/stores/ui'

/**
 * The branches the user works in, like Odoo's company picker: the name makes a branch the main one (the till and new
 * documents write to it), the box adds it to what lists and reports show. With only one ticked, a name simply
 * switches to that branch. `compact`: the narrow menu rail shows only the branch code.
 */
export function BranchSelect({ compact = false }: { compact?: boolean }) {
  const { branch, branches, shownIds, isLoading } = useCurrentBranch()
  const setBranches = useUi((s) => s.setBranches)
  const setParams = useSetParams()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const panelId = useId()

  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) trigger.current?.focus()
  }

  // focus goes to the main branch's name; a click anywhere else closes the list
  useEffect(() => {
    if (!open) return
    const raf = requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('[aria-current]')?.focus())
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!trigger.current?.contains(t) && !panel.current?.contains(t)) close(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  if (isLoading) return <span className="text-sm text-muted">Filiallar…</span>
  if (!branch) return <span className="text-sm text-danger">Filial biriktirilmagan</span>

  const apply = (main: string, shown: string[]) => {
    setBranches(main, shown)
    setParams({}) // other branches' list starts on its first page
  }
  const makeMain = (id: string) => {
    close()
    if (id === branch.id) return
    void confirmDiscard().then((ok) => {
      if (ok) apply(id, shownIds.length > 1 ? [...new Set([...shownIds, id])] : [id])
    })
  }
  const show = (id: string, on: boolean) => apply(branch.id, on ? [...shownIds, id] : shownIds.filter((x) => x !== id))
  const allShown = shownIds.length === branches.length

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const names = Array.from(panel.current?.querySelectorAll<HTMLElement>('[data-branch]') ?? [])
      const row = (e.target as HTMLElement).closest('li')
      const at = names.findIndex((n) => row?.contains(n))
      names[Math.min(names.length - 1, Math.max(0, at + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus()
    }
  }

  const more = shownIds.length - 1
  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={`Filial: ${branch.code} · ${branch.name}${more > 0 ? `, yana ${more} ta belgilangan` : ''}`}
        disabled={branches.length === 1}
        onClick={() => (open ? close() : setOpen(true))}
        className={`${compact ? FIELD.replace('px-3', 'px-1') : FIELD} flex w-full items-center disabled:cursor-not-allowed ${
          compact ? 'relative justify-center text-xs font-semibold' : 'gap-2 text-left'
        } ${open ? 'border-coat' : ''}`}
      >
        {!compact && <IconBuilding size={16} className="shrink-0 text-muted" />}
        <span className={`min-w-0 truncate ${compact ? '' : 'flex-1'}`}>
          {compact ? branch.code : `${branch.code} · ${branch.name}`}
        </span>
        {more > 0 && (
          <span className={`shrink-0 rounded-full bg-coat-soft px-1.5 text-xs font-semibold text-coat-strong ${compact ? 'absolute -top-2 -right-1.5' : ''}`}>+{more}</span>
        )}
        {!compact && (
          <IconChevronDown size={16} className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
        )}
      </button>
      <Popover
        anchor={trigger}
        open={open}
        panelRef={panel}
        minWidth={compact ? 280 : 'anchor'}
        id={panelId}
        role="dialog"
        aria-label="Filiallar"
        onKeyDown={onKey}
        onBlur={(e) => {
          // Tab out of the list closes it (a click on plain text inside has no relatedTarget)
          if (e.relatedTarget && !panel.current?.contains(e.relatedTarget) && e.relatedTarget !== trigger.current) close(false)
        }}
      >
        <ul className="py-1">
          {branches.map((b) => {
            const main = b.id === branch.id
            return (
              <li key={b.id} className="mx-1.5 flex items-center rounded-sm hover:bg-coat-soft">
                <label className={`flex size-10 shrink-0 items-center justify-center ${main ? '' : 'cursor-pointer'}`}>
                  <input
                    type="checkbox"
                    className="size-4 accent-coat"
                    aria-label={`${b.name}: ro'yxatlarda ko'rsatish`}
                    checked={shownIds.includes(b.id)}
                    disabled={main} // the main one is always shown
                    onChange={(e) => show(b.id, e.target.checked)}
                  />
                </label>
                <button
                  type="button"
                  data-branch
                  aria-current={main || undefined}
                  title={main ? undefined : 'Asosiy filial qilish'}
                  onClick={() => makeMain(b.id)}
                  className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-sm pr-2.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-coat"
                >
                  <span className={`min-w-0 flex-1 truncate ${main ? 'font-medium text-coat-strong' : 'text-ink'}`}>
                    {b.code} · {b.name}
                  </span>
                  {main && <span className="shrink-0 text-xs font-medium text-coat">Asosiy</span>}
                </button>
              </li>
            )
          })}
        </ul>
        <div className="flex max-w-72 flex-col gap-1.5 border-t border-line-soft px-3 py-2.5">
          <button
            type="button"
            onClick={() => apply(branch.id, allShown ? [branch.id] : branches.map((b) => b.id))}
            className="min-h-8 self-start rounded-sm text-sm font-medium text-coat hover:underline focus-visible:outline-2 focus-visible:outline-coat"
          >
            {allShown ? 'Faqat asosiysini qoldirish' : 'Hammasini belgilash'}
          </button>
          <p className="text-xs text-muted">
            Belgilanganlari ro'yxat va hisobotlarda ko'rinadi. Kassa va yangi hujjatlar asosiy filialga yoziladi: uni
            almashtirish uchun nomini bosing.
          </p>
        </div>
      </Popover>
    </>
  )
}
