/**
 * Small pieces shared by the finance screens (purchase, accounting, treasury, commission): the section layout,
 * form helpers and the print button.
 */
import { useMutation } from '@tanstack/react-query'
import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { fetchPrintable } from '@/api/printable'
import { LinkTabs } from '@/components/Tabs'
import { Button, PageHeader, PageSpinner } from '@/components/ui'
import { IconPrinter } from '@/components/icons'
import { hasAnyPerm } from '@/lib/permissions'
import { printHtml } from '@/lib/printHtml'
import { toast } from '@/lib/toast'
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

/** Prints a document the server renders (`href`: its address): the print dialog opens here, no other window. */
export function PrintButton({ href }: { href: string }) {
  const print = useMutation({
    mutationFn: async () => printHtml(await fetchPrintable({ url: href, baseURL: '' })),
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <Button variant="secondary" icon={<IconPrinter size={16} />} loading={print.isPending} onClick={() => print.mutate()}>
      Chop etish
    </Button>
  )
}
