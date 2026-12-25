import { useNavigate } from 'react-router-dom'

import { SessionView } from '@/features/pos/SessionView'

import { TgScreen } from '../TgScreen'
import { usePosRefresh, useTgPos } from './useTgPos'

/** The open shift: the cash in the drawer, the X report and the closing. The same shift as on the shop's computer. */
export function TgShift() {
  const { register, session } = useTgPos()
  const navigate = useNavigate()
  return (
    <TgScreen title="Smena" subtitle={`${register.name} · ${session.number}`} {...usePosRefresh()}>
      <SessionView
        phone
        register={register}
        session={session}
        onPay={(id) => void navigate(`/tg-staff/pos/pay/${id}`, { state: { back: '/tg-staff/pos/shift' } })}
        onGoToSale={() => void navigate('/tg-staff/pos')}
      />
    </TgScreen>
  )
}
