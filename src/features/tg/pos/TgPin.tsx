import { useState } from 'react'

import { errorMessage } from '@/api/errors'
import { type TgCard, useTgUnlock } from '@/api/tg'
import { IconChevronLeft } from '@/components/icons'
import { Segmented } from '@/components/Segmented'
import { Alert, Button } from '@/components/ui'

import { haptic } from '../telegram'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const
const MIN = 4
const MAX = 8
const KEY =
  'flex h-16 touch-manipulation items-center justify-center rounded-lg text-2xl font-semibold text-ink transition-[transform,background-color] select-none active:scale-95 active:bg-line-soft disabled:opacity-40'

/** The employee's till PIN on a phone keypad. The server counts wrong tries. */
export function TgPin({
  cards,
  expired = false,
  onUnlocked,
}: {
  cards: TgCard[]
  expired?: boolean
  onUnlocked: (card: TgCard) => void
}) {
  const [cardId, setCardId] = useState(cards[0]?.employee_id ?? '')
  const [pin, setPin] = useState('')
  const card = cards.find((c) => c.employee_id === cardId)
  const unlock = useTgUnlock(expired, (c) => {
    haptic('success')
    onUnlocked(c)
  })

  const press = (digit: string) => {
    haptic('press')
    unlock.reset()
    setPin((p) => (p.length < MAX ? p + digit : p))
  }
  const submit = () => {
    if (!card || pin.length < MIN || unlock.isPending) return
    unlock.mutate(
      { card, pin },
      {
        onError: () => {
          haptic('error')
          setPin('')
        },
      },
    )
  }

  return (
    <section aria-labelledby="pin-title" className="mx-auto flex w-full max-w-xs flex-col gap-4">
      <div className="text-center">
        <h1 id="pin-title" className="text-xl font-bold text-ink">
          Kassa PIN kodi
        </h1>
        <p className="mt-1 text-sm text-muted">
          {expired ? 'Kirish vaqti tugadi, PIN kodni qayta kiriting' : (card?.branch_name ?? '')}
        </p>
      </div>
      {cards.length > 1 && (
        <Segmented
          legend="Filial"
          name="tg-card"
          fullWidth
          value={cardId}
          onChange={setCardId}
          options={cards.map((c) => ({ id: c.employee_id, label: c.branch_name }))}
        />
      )}
      <div role="status" aria-label={`${pin.length} ta raqam kiritildi`} className="flex h-6 items-center justify-center gap-3">
        {Array.from({ length: Math.max(MIN, pin.length) }, (_, i) => (
          <span key={i} className={`size-3.5 rounded-full border-2 ${i < pin.length ? 'border-coat bg-coat' : 'border-field'}`} />
        ))}
      </div>
      {unlock.error && <Alert>{errorMessage(unlock.error)}</Alert>}
      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Raqamlar">
        {KEYS.map((k) => (
          <button key={k} type="button" onClick={() => press(k)} disabled={unlock.isPending} className={KEY}>
            {k}
          </button>
        ))}
        <span />
        <button type="button" onClick={() => press('0')} disabled={unlock.isPending} className={KEY}>
          0
        </button>
        <button
          type="button"
          aria-label="Oxirgi raqamni o'chirish"
          onClick={() => setPin((p) => p.slice(0, -1))}
          disabled={pin === '' || unlock.isPending}
          className={KEY}
        >
          <IconChevronLeft size={26} />
        </button>
      </div>
      <Button size="lg" className="h-14 text-lg font-semibold" disabled={pin.length < MIN} loading={unlock.isPending} onClick={submit}>
        Kirish
      </Button>
    </section>
  )
}
