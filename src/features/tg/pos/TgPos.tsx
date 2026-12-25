import { QueryClientProvider } from '@tanstack/react-query'
import { type ReactNode, useEffect } from 'react'
import { Navigate, Outlet, useMatch, useNavigate } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useOpenSession, useRegisters, useSessionDrafts } from '@/api/pos'
import { sellCards, type TgCard } from '@/api/tg'
import type { Register, Session } from '@/api/types'
import { queryClient } from '@/app/queryClient'
import { IconRegister } from '@/components/icons'
import { Select } from '@/components/Select'
import { EmptyState, ErrorState, PageSpinner } from '@/components/ui'
import { useCart } from '@/features/pos/cartStore'
import { OpenSessionForm } from '@/features/pos/OpenSessionForm'
import { usePosUi } from '@/features/pos/posUi'
import { ClosedShift } from '@/features/pos/SessionView'
import { hasPerm } from '@/lib/permissions'

import { guardClose, lockSwipes } from '../telegram'
import { TgNav } from '../TgNav'
import { useTgPerson } from '../useTgPerson'
import { useOpenedTill } from './tillStore'
import { TgPin } from './TgPin'
import type { TgPosContext } from './useTgPos'

/**
 * The till on the cashier's own phone, for when the shop's internet is down. The money rules are the till's own code
 * (`features/pos`), on the ERP's query client; only the screens are made for a phone.
 */
export function TgPos() {
  return (
    <QueryClientProvider client={queryClient}>
      <Lock />
    </QueryClientProvider>
  )
}

/** The PIN is asked once each time the app is opened, see `useOpenedTill`. */
function Lock() {
  const person = useTgPerson()
  const cards = sellCards(person)
  const employeeId = useOpenedTill((s) => s.employeeId)
  const unlock = useOpenedTill((s) => s.unlock)
  const card = cards.find((c) => c.employee_id === employeeId)
  useEffect(lockSwipes, [])
  if (cards.length === 0) return <Navigate to="/tg-staff" replace />
  if (!card)
    return (
      <Framed>
        <TgPin cards={cards} onUnlocked={(c) => unlock(c.employee_id)} />
      </Framed>
    )
  return <Till card={card} />
}

function Till({ card }: { card: TgCard }) {
  const me = useMe()
  const registers = useRegisters(me.data ? card.branch_id : undefined)
  const chosenId = useOpenedTill((s) => s.registerId)
  const chooseRegister = useOpenedTill((s) => s.chooseRegister)
  const list = registers.data ?? []
  const register = list.find((r) => r.id === chosenId) ?? list[0]
  const session = useOpenSession(register?.id)
  const closed = usePosUi((s) => s.closed)
  const dismissClosed = usePosUi((s) => s.dismissClosed)
  const navigate = useNavigate()
  const failed = [me, registers, session].find((q) => q.isLoadingError)

  if (me.data === null)
    return (
      <Framed>
        <TgPin cards={[card]} expired onUnlocked={() => undefined} /> {/* the new session shows up in useMe */}
      </Framed>
    )
  if (failed)
    return (
      <Framed>
        <ErrorState message={errorMessage(failed.error)} onRetry={() => void failed.refetch()} />
      </Framed>
    )
  if (registers.data && !register)
    return (
      <Framed>
        <EmptyState
          icon={<IconRegister size={22} />}
          title="Bu filialda faol kassa yo'q"
          hint="Administrator kassa qo'shishi kerak"
        />
      </Framed>
    )
  if (!me.data || !register || session.data === undefined)
    return (
      <Framed>
        <PageSpinner />
      </Framed>
    )
  if (closed?.registerId === register.id)
    return (
      <Framed>
        <ClosedShift
          z={closed.z}
          onDone={() => {
            dismissClosed()
            void navigate('/tg-staff/pos', { replace: true }) // the next shift starts with a sale
          }}
        />
      </Framed>
    )
  if (session.data === null)
    return (
      <Framed>
        {list.length > 1 && (
          <Select
            label="Kassa"
            icon={<IconRegister size={16} />}
            value={register.id}
            onChange={chooseRegister}
            options={list.map((r) => ({ value: r.id, label: r.name }))}
          />
        )}
        {hasPerm(me.data, 'pos.session.manage') ? (
          <OpenSessionForm register={register} />
        ) : (
          <EmptyState
            icon={<IconRegister size={22} />}
            title={`${register.name}: smena ochilmagan`}
            hint="Smenani ochish huquqi bor xodim ochishi kerak"
          />
        )}
      </Framed>
    )
  return <OpenTill key={session.data.id} register={register} session={session.data} />
}

function OpenTill({ register, session }: { register: Register; session: Session }) {
  const person = useTgPerson()
  const drafts = useSessionDrafts(session.id)
  const bind = useCart((s) => s.bind)
  const bound = useCart((s) => s.sessionId === session.id)
  const cartDraft = useCart((s) => s.draft?.id)
  const full = useCart((s) => s.lines.length > 0)
  const scanning = useMatch('/tg-staff/pos/scan') !== null
  const paying = useMatch('/tg-staff/pos/pay/*') !== null
  useEffect(() => bind(session.id), [bind, session.id]) // a cart of another shift is never carried over
  useEffect(() => (full ? guardClose() : undefined), [full])
  if (!bound) return <PageSpinner />
  const waiting = (drafts.data?.items ?? []).filter((o) => o.id !== cartDraft).length
  return (
    <>
      <Outlet context={{ register, session } satisfies TgPosContext} />
      {!scanning && !paying && <TgNav me={person} waiting={waiting} />}
    </>
  )
}

/** Before the till is open: one thing in the middle of the screen, the bar still leads elsewhere. */
function Framed({ children }: { children: ReactNode }) {
  const person = useTgPerson()
  return (
    <>
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-4 pt-3 pb-20">{children}</main>
      <TgNav me={person} />
    </>
  )
}
