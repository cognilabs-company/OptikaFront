/**
 * Small pieces shared by the finance screens (purchase, accounting, treasury, commission): the section layout,
 * form helpers, "open in a new tab" links and the API error alert.
 */
import { Suspense, type ReactNode } from 'react'
import { Outlet } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { LinkTabs } from '@/components/Tabs'
import { Alert, Button, PageHeader, PageSpinner } from '@/components/ui'
import { IconPrinter } from '@/components/icons'
import { hasAnyPerm } from '@/lib/permissions'
import type { ComponentType } from 'react'

export interface SectionTab {
  to: string
  end?: boolean
  label: string
  /** sidebar text when the tab's label would be ambiguous there */
  navLabel?: string
  icon?: ComponentType<{ size?: number; className?: string }>
  perms: readonly string[]
}

/** PageHeader + tabs filtered by permission + the active tab. */
export function SectionLayout({ title, subtitle, label, tabs }: { title: string; subtitle?: string; label: string; tabs: readonly SectionTab[] }) {
  const me = useMe().data
  const visible = tabs.filter((t) => hasAnyPerm(me, t.perms))
  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader title={title} subtitle={subtitle} />
      <LinkTabs label={label} tabs={visible} />
      <Suspense fallback={<PageSpinner />}>
        <Outlet />
      </Suspense>
    </div>
  )
}

/** Mutation / query error as an Alert (nothing when there is no error). */
export function ErrorAlert({ error }: { error: unknown }) {
  if (!error) return null
  return <Alert>{errorMessage(error)}</Alert>
}

/** Modal footer: cancel + the one submit button. `formId` ties the button to the <form> in the modal body. */
export function FormFooter({ onCancel, loading, formId, label = 'Saqlash', disabled }: { onCancel: () => void; loading: boolean; formId: string; label?: string; disabled?: boolean }) {
  return (
    <>
      <Button variant="secondary" onClick={onCancel} disabled={loading}>
        Bekor qilish
      </Button>
      <Button type="submit" form={formId} loading={loading} disabled={disabled}>
        {label}
      </Button>
    </>
  )
}

/** A plain link to an HTML print page of the API (GET, the session cookie goes along). */
export function PrintLink({ href, children = 'Chop etish' }: { href: string; children?: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex h-10 items-center gap-2 rounded-md border border-line bg-surface px-4 text-sm font-medium text-ink hover:border-field hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat"
    >
      <IconPrinter size={16} />
      {children}
    </a>
  )
}
