import { useEffect, useState } from 'react'

import { Modal } from '@/components/Modal'
import { Checkbox } from '@/components/ui'
import { isPosSoundEnabled, playScanOk, setPosSoundEnabled } from '@/features/pos/posSound'

const SHORTCUTS: readonly { keys: string; desc: string }[] = [
  { keys: 'F1 – F4', desc: "To'lov usulini tanlash (Naqd, Karta, Click/Payme, Nasiya)" },
  { keys: 'F9', desc: "To'lovga o'tish" },
  { keys: 'F10', desc: "To'lash (tasdiqlash)" },
  { keys: 'P', desc: "To'langach: chekni chop etish" },
  { keys: 'Enter', desc: "Skanerni qabul qilish / Yangi sotuvni boshlash" },
  { keys: '↑ / ↓', desc: 'Qidiruv natijalarida harakatlanish' },
  { keys: 'Esc', desc: 'Qidiruv yoki oynani yopish' },
  { keys: '?', desc: 'Shu yordam oynasini ochish' },
]

/** Compact "?" help button showing POS keyboard shortcuts and scan-sound toggle. */
export function PosShortcutsButton() {
  const [open, setOpen] = useState(false)
  const [soundOn, setSoundOn] = useState(() => isPosSoundEnabled())

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?') return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if ((e.target as HTMLElement | null)?.isContentEditable) return
      if (document.querySelector('dialog[open]')) return
      e.preventDefault()
      setOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const toggleSound = (on: boolean) => {
    setSoundOn(on)
    setPosSoundEnabled(on)
    if (on) playScanOk()
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Kassa tugmalari va ovoz sozlamalari"
        title="Tezkor tugmalar (?) va skaner ovozi"
        className="inline-flex size-9 shrink-0 touch-manipulation items-center justify-center rounded-md border border-line bg-surface text-sm font-bold text-muted transition-colors hover:border-field hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-coat"
      >
        ?
      </button>
      {open && (
        <Modal open onClose={() => setOpen(false)} size="sm" title="Tezkor tugmalar va sozlamalar">
          <div className="flex flex-col gap-4">
            <ul className="flex flex-col divide-y divide-line-soft rounded-lg border border-line bg-paper/50">
              {SHORTCUTS.map((s) => (
                <li key={s.keys} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                  <span className="text-ink">{s.desc}</span>
                  <kbd className="shrink-0 rounded-sm border border-line bg-surface px-2 py-0.5 font-mono text-xs font-semibold whitespace-nowrap text-ink">
                    {s.keys}
                  </kbd>
                </li>
              ))}
            </ul>
            <div className="border-t border-line-soft pt-3">
              <Checkbox
                label="Skaner ovozli signali (bip)"
                hint="Tovar qo'shilganda yumshoq signal, topilmaganda past ohang"
                checked={soundOn}
                onChange={(e) => toggleSound(e.target.checked)}
              />
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
