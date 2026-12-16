import { Suspense, useEffect, useRef } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'

import { useLogout, useMe } from '@/api/auth'
import { useCompany } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import { IconClose, IconLens, IconMenu, IconSidebar } from '@/components/icons'
import { DocumentScrollbar, ScrollArea } from '@/components/ScrollArea'
import { Alert, PageSpinner } from '@/components/ui'
import { BranchSelect } from '@/layout/BranchSelect'
import { NAV_FOOTER, NAV_GROUPS, navVisible } from '@/layout/nav'
import { SidebarNav } from '@/layout/SidebarNav'
import { UserMenu } from '@/layout/UserMenu'
import { HiddenPage, ViewModeToggle } from '@/layout/ViewModeToggle'
import { useCurrentPageHidden } from '@/lib/viewMode'
import { ThemeToggle } from '@/components/ThemeToggle'
import { confirmDiscard } from '@/lib/unsaved'
import { useUi } from '@/stores/ui'

/**
 * Shell: a compact grouped menu (icon rail on tablets or when collapsed, a drawer on phones),
 * a slim top bar with the branch and the user menu, and the page.
 */
export function AppLayout() {
  const me = useMe().data
  const company = useCompany(Boolean(me)).data
  const logout = useLogout()
  const navigate = useNavigate()
  const sidebarOpen = useUi((s) => s.sidebarOpen)
  const toggleSidebar = useUi((s) => s.toggleSidebar)
  const closeSidebar = useUi((s) => s.closeSidebar)
  const collapsed = useUi((s) => s.navCollapsed)
  const toggleNav = useUi((s) => s.toggleNav)
  const firstLink = useRef<HTMLAnchorElement>(null)
  const pageHidden = useCurrentPageHidden()
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => navVisible(me, n)) })).filter(
    (g) => g.items.length > 0,
  )
  const footer = NAV_FOOTER.filter((n) => navVisible(me, n))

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
    void confirmDiscard().then(
      (ok) => ok && logout.mutate(undefined, { onSuccess: () => void navigate('/login', { replace: true }) }),
    )

  // rail = icons only: on tablets (md..lg) always, on desktops when the user collapsed it; never in the phone drawer
  const rail = collapsed ? 'md:w-[4.5rem]' : 'md:w-[4.5rem] lg:w-60'
  const showText = collapsed ? 'md:hidden' : 'md:max-lg:hidden'

  return (
    <div className="flex min-h-dvh">
      <DocumentScrollbar />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:p-2 focus:shadow-pop"
      >
        Asosiy qismga o'tish
      </a>
      <aside
        id="sidebar"
        className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-line bg-surface/85 backdrop-blur-xl transition-[transform,width] md:visible md:sticky md:top-0 md:h-dvh md:translate-x-0 ${rail} ${sidebarOpen ? 'translate-x-0' : 'invisible -translate-x-full'}`}
      >
        <div className={`flex h-14 items-center gap-2.5 border-b border-line-soft px-4 ${collapsed ? 'md:justify-center md:px-0' : 'md:max-lg:justify-center md:max-lg:px-0'}`}>
          <span className="flex size-8 items-center justify-center rounded-md bg-coat text-on-coat">
            <IconLens size={18} />
          </span>
          <div className={`min-w-0 leading-tight ${showText}`}>
            <p className="truncate text-sm font-semibold text-ink">{company?.name ?? 'Optika ERP'}</p>
            <p className="text-xs text-muted">Optika ERP</p>
          </div>
          <button
            type="button"
            onClick={closeSidebar}
            aria-label="Menyuni yopish"
            className="ml-auto flex size-8 items-center justify-center rounded-md text-muted hover:bg-line-soft md:hidden"
          >
            <IconClose size={18} />
          </button>
        </div>
        {/* the working branch lives here, not in the top bar (the top bar stays minimal) */}
        <div className="border-b border-line-soft px-3 py-3">
          <div className={showText}>
            <BranchSelect />
          </div>
          <div className={`hidden ${collapsed ? 'md:block' : 'md:max-lg:block'}`}>
            <BranchSelect compact />
          </div>
        </div>
        <ScrollArea className="min-h-0 flex-1 overflow-y-auto" viewportClassName="flex flex-col">
        <SidebarNav groups={groups} footer={footer} onNavigate={closeSidebar} firstLinkRef={firstLink} />
        </ScrollArea>
        <button
          type="button"
          onClick={toggleNav}
          title={collapsed ? 'Menyuni yoyish' : undefined}
          className="mx-3 mb-2 hidden h-8 items-center gap-3 rounded-md px-3 text-xs text-muted hover:bg-line-soft hover:text-ink lg:flex"
        >
          <IconSidebar size={18} />
          <span className={collapsed ? 'sr-only' : ''}>{collapsed ? 'Menyuni yoyish' : "Menyuni yig'ish"}</span>
        </button>
      </aside>
      {sidebarOpen && (
        <div className="fixed inset-0 z-20 bg-scrim md:hidden" onClick={closeSidebar} aria-hidden="true" />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-line bg-surface/70 px-3 backdrop-blur-xl sm:px-5">
          <button
            type="button"
            className="flex size-9 items-center justify-center rounded-md text-ink hover:bg-line-soft md:hidden"
            onClick={toggleSidebar}
            aria-expanded={sidebarOpen}
            aria-controls="sidebar"
            aria-label="Menyu"
          >
            <IconMenu size={20} />
          </button>
          <div className="ml-auto flex items-center gap-2">
            <ViewModeToggle />
            <ThemeToggle />
            <UserMenu onLogout={onLogout} loggingOut={logout.isPending} />
          </div>
        </header>
        {logout.isError && (
          <div className="px-4 pt-4">
            <Alert>Chiqib bo'lmadi: {errorMessage(logout.error)}. Sessiya hali ochiq</Alert>
          </div>
        )}
        <main id="main" className="flex-1 focus:outline-none" tabIndex={-1}>
          <Suspense fallback={<PageSpinner />}>
            {pageHidden ? <HiddenPage /> : <Outlet />}
          </Suspense>
        </main>
      </div>
    </div>
  )
}
