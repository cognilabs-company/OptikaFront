import { Suspense, useEffect, useRef, useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'

import { useLogout, useMe } from '@/api/auth'
import { useCompany } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import { IconClose, IconLens, IconMaximize, IconMenu, IconRegister, IconSidebar } from '@/components/icons'
import { DocumentScrollbar, ScrollArea } from '@/components/ScrollArea'
import { Alert, PageSpinner } from '@/components/ui'
import { BranchSelect } from '@/layout/BranchSelect'
import { NAV_FOOTER, NAV_GROUPS, navVisible } from '@/layout/nav'
import { PosRail } from '@/layout/PosRail'
import { SidebarNav } from '@/layout/SidebarNav'
import { UserMenu } from '@/layout/UserMenu'
import { HiddenPage, ViewModeToggle } from '@/layout/ViewModeToggle'
import { useCurrentBranch } from '@/lib/currentBranch'
import { canFullscreen, enterFullscreen, exitFullscreen, useIsFullscreen, useRestoreFullscreen } from '@/lib/fullscreen'
import { useCurrentPageHidden } from '@/lib/viewMode'
import { ThemeToggle } from '@/components/ThemeToggle'
import { hasPerm } from '@/lib/permissions'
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
  const posMode = useUi((s) => s.posMode)
  const setPosMode = useUi((s) => s.setPosMode)
  const canPos = hasPerm(me, 'pos.sell')
  const fullscreen = useIsFullscreen()
  const firstLink = useRef<HTMLAnchorElement>(null)
  const pageHidden = useCurrentPageHidden()
  // only the first load waits: a PIN switch drops the list too, and its page must stay to finish the switch
  const branchesLoading = useCurrentBranch().isLoading
  const [ready, setReady] = useState(!branchesLoading)
  if (!ready && !branchesLoading) setReady(true)
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => navVisible(me, n)) })).filter(
    (g) => g.items.length > 0,
  )
  const footer = NAV_FOOTER.filter((n) => navVisible(me, n))

  // sync <html data-pos-mode="true"> so POS-mode styling stays cleanly scoped
  useEffect(() => {
    if (posMode) document.documentElement.dataset.posMode = 'true'
    else delete document.documentElement.dataset.posMode
    return () => {
      delete document.documentElement.dataset.posMode
    }
  }, [posMode])

  // the mode is remembered across visits, fullscreen is not: bring it back
  useRestoreFullscreen(posMode && canPos)

  const enterPosMode = () => {
    setPosMode(true)
    closeSidebar()
    if (canPos) void navigate('/pos')
    void enterFullscreen()
  }

  const exitPosMode = () => {
    setPosMode(false)
    closeSidebar()
    exitFullscreen()
  }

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
  const rail = posMode
    ? 'md:w-[5.5rem] xl:w-[6rem]'
    : collapsed
      ? 'md:w-[4.5rem]'
      : 'md:w-[4.5rem] lg:w-60'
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
        className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-line bg-surface/85 backdrop-blur-xl transition-[transform,width] duration-200 md:visible md:sticky md:top-0 md:h-dvh md:translate-x-0 ${rail} ${sidebarOpen ? 'translate-x-0' : 'invisible -translate-x-full'}`}
      >
        {posMode ? (
          <PosRail onExit={exitPosMode} onNavigate={closeSidebar} />
        ) : (
          <>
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
            {/* Prominent one-tap switch into POS Touch / Monoblock / Tablet mode */}
            {canPos && (
              <div className="border-b border-line-soft px-3 pt-2.5 pb-1">
                <button
                  type="button"
                  onClick={enterPosMode}
                  title="POS rejimiga o'tish (planshet va monoblock uchun)"
                  className={`flex h-10 w-full touch-manipulation items-center gap-2.5 rounded-md border border-coat-tint bg-coat-soft px-3 text-sm font-semibold text-coat-strong transition-[transform,background-color,border-color,color] select-none hover:border-coat hover:bg-coat hover:text-on-coat active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat ${collapsed ? 'md:justify-center md:px-0' : 'md:max-lg:justify-center md:max-lg:px-0'}`}
                >
                  <IconRegister size={18} />
                  <span className={showText}>POS rejimiga o'tish</span>
                </button>
              </div>
            )}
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
          </>
        )}
      </aside>
      {sidebarOpen && (
        <div className="fixed inset-0 z-20 bg-scrim md:hidden" onClick={closeSidebar} aria-hidden="true" />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={`sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-surface/70 px-3 backdrop-blur-xl sm:px-5 ${
            posMode ? 'h-12' : 'h-14'
          }`}
        >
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
          {posMode && (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-sm bg-coat-soft px-2.5 py-1 text-xs font-semibold text-coat-strong">
                <span className="size-1.5 rounded-full bg-ok" aria-hidden="true" />
                POS rejim
              </span>
              <button
                type="button"
                onClick={exitPosMode}
                className="hidden h-8 items-center rounded-md border border-line bg-surface px-2.5 text-xs font-medium text-muted transition-colors hover:border-field hover:text-ink sm:inline-flex"
              >
                ERP ga qaytish
              </button>
            </div>
          )}
          <div className="ml-auto flex items-center gap-2">
            {!posMode && <ViewModeToggle />}
            {posMode && !fullscreen && canFullscreen() && (
              <button
                type="button"
                onClick={() => void enterFullscreen()}
                aria-label="To'liq ekran"
                title="To'liq ekran"
                className="flex size-9 items-center justify-center rounded-md text-muted transition-colors hover:bg-line-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-coat"
              >
                <IconMaximize size={18} />
              </button>
            )}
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
            {/* pages ask for the ticked branches: without the list they would first load every branch's data */}
            {!ready ? <PageSpinner /> : pageHidden ? <HiddenPage /> : <Outlet />}
          </Suspense>
        </main>
      </div>
    </div>
  )
}
