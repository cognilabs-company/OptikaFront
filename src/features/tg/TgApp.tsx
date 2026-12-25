import { QueryClientProvider } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Outlet, ScrollRestoration, useMatch } from 'react-router-dom'

import { errorMessage, httpStatus } from '@/api/errors'
import { useTgMe } from '@/api/tg'
import { IconAlert, IconClose, IconPhone, IconUser } from '@/components/icons'
import { DocumentScrollbar } from '@/components/ScrollArea'
import { Button, ErrorState, FullPageSpinner } from '@/components/ui'

import { tgQueryClient } from './queryClient'
import { closeApp, getInitData, startTelegram } from './telegram'
import { TgMessage } from './TgMessage'
import { TgNav } from './TgNav'

/** Who is this? Everything else is drawn only for a linked employee. */
function Gate() {
  const inTelegram = getInitData() !== ''
  const me = useTgMe(inTelegram)
  const onJob = useMatch('/tg-staff/jobs/:id') !== null
  const inPos = useMatch('/tg-staff/pos/*') !== null
  const status = httpStatus(me.error)

  if (!inTelegram) {
    return (
      <TgMessage
        icon={<IconPhone size={24} />}
        title="Ilovani Telegram'dagi bot ichidan oching"
        text="Bu sahifa faqat xodimlar botidagi “Ilova” tugmasi orqali ishlaydi."
      />
    )
  }
  if (status === 401) {
    return (
      <TgMessage
        icon={<IconAlert size={24} />}
        title="Ilovani yopib, qayta oching"
        text={errorMessage(me.error)}
        action={
          <Button size="lg" icon={<IconClose size={18} />} onClick={closeApp}>
            Yopish
          </Button>
        }
      />
    )
  }
  if (status === 403) {
    return (
      <TgMessage
        icon={<IconUser size={24} />}
        title={errorMessage(me.error)}
        text="Botda Start bosib, telefon raqamingizni ulashing yoki menejer bergan kodni yuboring. Keyin shu yerda tekshiring."
        action={
          <Button size="lg" loading={me.isFetching} onClick={() => void me.refetch()}>
            Qayta tekshirish
          </Button>
        }
      />
    )
  }
  if (me.isPending) return <FullPageSpinner />
  if (!me.data) {
    return (
      <main className="flex min-h-dvh flex-col justify-center p-4">
        <ErrorState message={errorMessage(me.error)} onRetry={() => void me.refetch()} />
      </main>
    )
  }

  return (
    <>
      <Outlet context={me.data} />
      {/* the till draws its own: it knows how many carts wait, and hides the bar while money is taken */}
      {!onJob && !inPos && <TgNav me={me.data} />}
    </>
  )
}

export function TgApp() {
  useEffect(() => {
    const prev = document.title
    document.title = "Ko'z Nuri: xodimlar"
    const stop = startTelegram()
    return () => {
      document.title = prev
      stop()
    }
  }, [])

  return (
    <QueryClientProvider client={tgQueryClient}>
      <Gate />
      <DocumentScrollbar />
      <ScrollRestoration />
    </QueryClientProvider>
  )
}
