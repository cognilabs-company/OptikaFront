import { Suspense, useEffect, useRef } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'

import { useLogout, useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { Alert, Button, PageSpinner } from '@/components/ui'
import { BranchSelect } from '@/layout/BranchSelect'
import { NAV } from '@/layout/nav'
import { hasAnyPerm } from '@/lib/permissions'
import { useUi } from '@/stores/ui'
import { confirmDiscard } from '@/lib/unsaved'

export function AppLayout() {
  const me = useMe().data
  const logout = useLogout()
  const navigate = useNavigate()
  const sidebarOpen = useUi((s) => s.sidebarOpen)
  const toggleSidebar = useUi((s) => s.toggleSidebar)
  const closeSidebar = useUi((s) => s.closeSidebar)
  const firstLink = useRef<HTMLAnchorElement>(null)
  const items = NAV.filter((n) => hasAnyPerm(me, n.perms))

  // mobile menu: focus moves into it on open, Escape closes it
  useEffect(() => {
    if (!sidebarOpen) return
    firstLink.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSidebar()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [sidebarOpen, closeSidebar])

  // only after the server cleared the cookie; on failure the session is still live, so say so
  const onLogout = () =>
    confirmDiscard() &&
    logout.mutate(undefined, { onSuccess: () => void navigate('/login', { replace: true }) })

  return (
    <div className="flex min-h-dvh bg-paper">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:p-2 focus:shadow"
      >
        Asosiy qismga o'tish
      </a>
      <aside
        id="sidebar"
        className={`fixed inset-y-0 left-0 z-30 w-60 border-r border-line bg-surface p-4 transition-transform md:visible md:static md:translate-x-0 ${sidebarOpen ? 'translate-x-0' : 'invisible -translate-x-full'}`}
      >
        <div className="mb-6 text-lg font-semibold text-coat-strong">Optika ERP</div>
        <nav aria-label="Asosiy menyu">
          <ul className="flex flex-col gap-1">
            {items.map((n, i) => (
              <li key={n.to}>
                <NavLink
                  ref={i === 0 ? firstLink : undefined}
                  to={n.to}
                  end={n.to === '/'}
                  onClick={closeSidebar}
                  className={({ isActive }) =>
                    `block rounded-md px-3 py-2 text-sm ${isActive ? 'bg-coat-soft font-medium text-coat-strong' : 'text-ink hover:bg-line-soft'}`
                  }
                >
                  {n.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      {sidebarOpen && (
        <div className="fixed inset-0 z-20 bg-ink/30 md:hidden" onClick={closeSidebar} aria-hidden="true" />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-line bg-surface px-4 py-2">
          <Button
            variant="ghost"
            className="md:hidden"
            onClick={toggleSidebar}
            aria-expanded={sidebarOpen}
            aria-controls="sidebar"
            aria-label="Menyu"
          >
            ☰
          </Button>
          <BranchSelect />
          <div className="ml-auto flex items-center gap-3">
            <span className="text-sm text-ink max-sm:hidden">{me?.user.full_name}</span>
            <Button variant="secondary" onClick={onLogout} loading={logout.isPending}>
              Chiqish
            </Button>
          </div>
        </header>
        {logout.isError && (
          <div className="p-4">
            <Alert>Chiqib bo'lmadi: {errorMessage(logout.error)}. Sessiya hali ochiq</Alert>
          </div>
        )}
        <main id="main" className="flex-1" tabIndex={-1}>
          <Suspense fallback={<PageSpinner />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
