import { useState } from 'react'

import { type LabelFormat, type VariantRow, useRenderLabels } from '@/api/catalog'
import { errorMessage } from '@/api/errors'
import { Select } from '@/components/Select'
import { IconPrinter, IconTag, IconTrash } from '@/components/icons'
import { Alert, Button, Card, CardHeader, EmptyState } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'

import { VariantFinder } from './VariantFinder'

interface Pick {
  variant: VariantRow
  copies: string
}

/**
 * Price labels: pick variants and how many labels of each, choose the size, print. The server renders an HTML
 * page; it opens in a new window (a blob URL), where the browser's print dialog takes over.
 */
export function LabelsPage() {
  const { branch, branches } = useCurrentBranch()
  const [picks, setPicks] = useState<Pick[]>([])
  const [format, setFormat] = useState<LabelFormat>('40x30')
  const [branchChoice, setBranchChoice] = useState('')
  const render = useRenderLabels()
  const [popupBlocked, setPopupBlocked] = useState(false)
  const branchId = branchChoice || branch?.id || ''

  const valid = picks.every((p) => /^\d+$/.test(p.copies) && Number(p.copies) >= 1 && Number(p.copies) <= 500)
  const add = (v: VariantRow) =>
    setPicks((cur) => (cur.some((p) => p.variant.id === v.id) ? cur : [...cur, { variant: v, copies: '1' }]))

  const print = () => {
    // open the window now (inside the click) so the popup blocker allows it, fill it when the page is ready
    const win = window.open('', '_blank')
    setPopupBlocked(win === null)
    render.mutate(
      {
        format,
        branch_id: branchId || null,
        items: picks.map((p) => ({ variant_id: p.variant.id, copies: Number(p.copies) })),
      },
      {
        onSuccess: (html) => {
          const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
          if (win) win.location.href = url
          else window.open(url, '_blank')
          setTimeout(() => URL.revokeObjectURL(url), 60_000)
        },
        onError: () => win?.close(),
      },
    )
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <Card>
        <CardHeader title="Variant qo'shish" icon={<IconTag size={16} />} />
        <div className="flex flex-col gap-4 p-4">
          <VariantFinder onPick={add} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Yorliq o'lchami"
              value={format}
              onChange={(v) => setFormat(v as LabelFormat)}
              options={[
                { value: '40x30', label: '40 × 30 mm' },
                { value: '55x20', label: '55 × 20 mm' },
              ]}
            />
            <Select
              label="Narx filiali"
              value={branchId}
              onChange={setBranchChoice}
              options={branches.map((b) => ({ value: b.id, label: b.name }))}
              hint="Narx shu filialning narxlar ro'yxatidan olinadi"
            />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title={`Chop etiladigan yorliqlar (${picks.length})`} />
        <div className="flex flex-col gap-3 p-4">
          {picks.length === 0 ? (
            <EmptyState compact icon={<IconTag size={20} />} title="Variant tanlanmagan" hint="Chap tomonda variantni qidirib tanlang." />
          ) : (
            <ul className="flex flex-col divide-y divide-line-soft">
              {picks.map((p) => (
                <li key={p.variant.id} className="flex flex-wrap items-center gap-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{p.variant.name}</span>
                  <label className="flex items-center gap-2 text-xs text-muted">
                    Soni
                    <input
                      inputMode="numeric"
                      aria-label={`${p.variant.name}: yorliq soni`}
                      value={p.copies}
                      onChange={(e) =>
                        setPicks(picks.map((x) => (x.variant.id === p.variant.id ? { ...x, copies: e.target.value } : x)))
                      }
                      aria-invalid={/^\d+$/.test(p.copies) && Number(p.copies) >= 1 && Number(p.copies) <= 500 ? undefined : true}
                      className="h-9 w-20 rounded-md border border-field bg-surface px-2 text-right text-sm text-ink focus:border-coat aria-invalid:border-danger"
                    />
                  </label>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`${p.variant.name}ni olib tashlash`}
                    icon={<IconTrash size={14} />}
                    onClick={() => setPicks(picks.filter((x) => x.variant.id !== p.variant.id))}
                  />
                </li>
              ))}
            </ul>
          )}
          {!valid && <p className="text-xs text-danger">Yorliq soni 1 dan 500 gacha bo'lishi kerak.</p>}
          {popupBlocked && <Alert tone="warn">Brauzer yangi oynani to'sdi. Shu sayt uchun oynalarga ruxsat bering.</Alert>}
          {render.error && <Alert>{errorMessage(render.error)}</Alert>}
          <div className="flex justify-end">
            <Button icon={<IconPrinter size={16} />} loading={render.isPending} disabled={picks.length === 0 || !valid} onClick={print}>
              Chop etish
            </Button>
          </div>
        </div>
      </Card>
    </div>
  )
}
