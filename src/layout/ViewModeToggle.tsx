import { Link } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { IconEye } from '@/components/icons'
import { Segmented } from '@/components/Segmented'
import { EmptyState } from '@/components/ui'
import { HIDDEN_IN_FULL, useViewMode } from '@/lib/viewMode'
import { NAV_FOOTER, NAV_GROUPS, type NavChild, navChildVisible, type NavItem, navVisible } from '@/layout/nav'

const MODES = [
  { id: 'full', label: "To'liq" },
  { id: 'demo', label: 'Demo' },
] as const

/** Sub-pages by path with their section, to know whether this user could see any hidden page at all. */
const CHILDREN: ReadonlyMap<string, { section: NavItem; page: NavChild }> = new Map(
  [...NAV_GROUPS.flatMap((g) => g.items), ...NAV_FOOTER].flatMap((n) =>
    (n.children ?? []).map((c) => [c.to, { section: n, page: c }] as const),
  ),
)

/** "To'liq | Demo" in the top bar: shown only to users the switch changes something for. */
export function ViewModeToggle() {
  const me = useMe().data
  const [mode, setMode] = useViewMode()
  const affects = HIDDEN_IN_FULL.some((h) => {
    const c = CHILDREN.get(h.path)
    return c ? navVisible(me, c.section) && navChildVisible(me, c.page) : false
  })
  if (!me?.user.is_superuser || !affects) return null
  return (
    <div
      title={mode === 'full' ? "Faqat ishlatiladigan bo'limlar" : "Barcha bo'limlar ko'rinadi"}
      className="shrink-0"
    >
      <Segmented legend="Ko'rinish rejimi" name="view-mode" options={MODES} value={mode} onChange={setMode} />
    </div>
  )
}

/** Shown instead of a page that full mode hides (a bookmarked link, a typed address). */
export function HiddenPage() {
  const me = useMe().data
  const isSuperuser = Boolean(me?.user.is_superuser)
  const [, setMode] = useViewMode()
  return (
    <div className="p-4 sm:p-6">
      <EmptyState
        icon={<IconEye size={22} />}
        title="Bu bo'lim To'liq rejimda yashirilgan"
        hint={
          isSuperuser
            ? "Do'kon bu bo'limni ishlatmaydi. Hamma bo'limlarni ko'rish uchun Demo rejimga o'ting."
            : "Do'kon bu bo'limni ishlatmaydi."
        }
        action={
          <div className="flex items-center gap-4">
            {isSuperuser && (
              <button
                type="button"
                onClick={() => setMode('demo')}
                className="text-sm font-medium text-coat hover:underline"
              >
                Demo rejimga o'tish
              </button>
            )}
            <Link to="/" className="text-sm font-medium text-muted hover:text-ink hover:underline">
              Bosh sahifa
            </Link>
          </div>
        }
      />
    </div>
  )
}
