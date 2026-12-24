import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { errorMessage } from '@/api/errors'
import { IconCheck, IconClose, IconScan } from '@/components/icons'
import { Alert, Button, Spinner } from '@/components/ui'
import { useCart } from '@/features/pos/cartStore'
import { formatMoney, formatQty } from '@/lib/format'
import { sumQtys } from '@/lib/money'

import { type ReadCode, barcodeReader } from './barcode'
import { useAddByCode } from './useAddByCode'
import { useBack, useTgPos } from './useTgPos'

const LOOK_EVERY_MS = 120
/** The same code counts again only after it was out of the picture this long: one look = one piece. */
const SAME_CODE_MS = 1_500

function cameraProblem(err: unknown): string {
  const name = err instanceof DOMException ? err.name : ''
  if (name === 'NotAllowedError') return "Kameraga ruxsat berilmagan. Telefon sozlamalarida Telegram'ga kamera ruxsatini bering."
  if (name === 'NotFoundError' || !('mediaDevices' in navigator)) return 'Bu qurilmada kamera topilmadi.'
  return "Kamerani ochib bo'lmadi. Qayta urinib ko'ring yoki mahsulotni nomi bilan qidiring."
}

/** The phone as a barcode scanner: stays open, every product goes to the cart at once. */
export function TgScan() {
  const { register } = useTgPos()
  const navigate = useNavigate()
  const leave = () => void navigate('/tg-staff/pos', { replace: true })
  useBack(true, leave)
  const video = useRef<HTMLVideoElement>(null)
  const seen = useRef<{ code: string; at: number } | null>(null)
  const [state, setState] = useState<'starting' | 'on' | { problem: string }>('starting')
  const [tries, setTries] = useState(0)
  const add = useAddByCode(register)
  const qtys = useCart((s) => s.lines.map((l) => l.qty).join(';'))
  const units = qtys === '' ? null : formatQty(sumQtys(qtys.split(';')))

  const onCode = useEffectEvent((code: string) => {
    const now = Date.now()
    const again = seen.current?.code === code && now - seen.current.at < SAME_CODE_MS
    seen.current = { code, at: now }
    if (!again && !add.isPending) add.mutate(code)
  })

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | null = null
    let timer = 0
    const look = async (read: ReadCode) => {
      if (stopped) return
      const v = video.current
      if (v && v.readyState >= v.HAVE_CURRENT_DATA) {
        const code = await read(v).catch(() => null) // a frame that could not be read: the next one will be
        if (code && !stopped) onCode(code)
      }
      if (!stopped) timer = window.setTimeout(() => void look(read), LOOK_EVERY_MS)
    }
    const start = async () => {
      try {
        const [media, read] = await Promise.all([
          navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          }),
          barcodeReader(),
        ])
        stream = media
        const v = video.current
        if (stopped || !v) {
          media.getTracks().forEach((t) => t.stop())
          return
        }
        v.srcObject = media
        await v.play()
        setState('on')
        void look(read)
      } catch (err) {
        if (!stopped) setState({ problem: cameraProblem(err) })
      }
    }
    void start()
    return () => {
      stopped = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [tries])

  const problem = typeof state === 'object' ? state.problem : null
  return (
    <main className="mx-auto flex h-dvh max-w-xl flex-col gap-3 px-4 pt-3 pb-[calc(0.75rem+var(--tg-safe-area-inset-bottom,0px))]">
      <header className="flex items-center gap-3">
        <h1 className="flex-1 text-lg font-bold text-ink">Shtrix-kodni ko'rsating</h1>
        <button
          type="button"
          aria-label="Skanerni yopish"
          onClick={leave}
          className="flex size-11 touch-manipulation items-center justify-center rounded-md border border-line bg-surface text-muted active:bg-line-soft"
        >
          <IconClose size={20} />
        </button>
      </header>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-lg border border-line bg-line-soft">
        <video ref={video} muted playsInline aria-label="Kamera" className="size-full object-cover" />
        {state === 'on' && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-8 top-1/2 h-32 -translate-y-1/2 rounded-lg border-4 transition-colors ${add.isSuccess ? 'border-ok' : add.isError ? 'border-danger' : 'border-on-coat'}`}
          />
        )}
        {state === 'starting' && (
          <span className="absolute inset-0 flex items-center justify-center text-muted">
            <Spinner />
          </span>
        )}
        {problem && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-surface p-5 text-center">
            <IconScan size={36} className="text-muted" />
            <p className="text-sm text-ink">{problem}</p>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => {
                setState('starting')
                setTries((n) => n + 1)
              }}
            >
              Qayta urinish
            </Button>
          </div>
        )}
      </div>
      <div className="min-h-14" aria-live="assertive">
        {add.isPending ? (
          <p className="flex h-14 items-center justify-center gap-2 text-sm text-muted">
            <Spinner className="size-4" /> Qidirilmoqda…
          </p>
        ) : add.isError ? (
          <Alert>{errorMessage(add.error)}</Alert>
        ) : add.data ? (
          <p className="flex min-h-14 items-center gap-2.5 rounded-md border border-ok/30 bg-ok-soft px-3 py-2 text-ok">
            <IconCheck size={20} />
            <span className="min-w-0 flex-1 truncate font-semibold">{add.data.name}</span>
            <span className="font-semibold whitespace-nowrap tabular-nums">{formatMoney(add.data.price)}</span>
          </p>
        ) : null}
      </div>
      <Button size="lg" className="h-14 text-lg font-semibold" onClick={leave}>
        {units ? `Tayyor · savatda ${units} ta` : 'Tayyor'}
      </Button>
    </main>
  )
}
