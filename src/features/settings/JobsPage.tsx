import { useState } from 'react'

import { errorMessage } from '@/api/errors'
import { JOB_NAMES, type JobName, useRunJob } from '@/api/settings'
import { IconClock } from '@/components/icons'
import { Alert, Button, Card } from '@/components/ui'
import { confirmAction } from '@/lib/confirm'

import { SectionBar } from './form'
import { JOB_INFO } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

export function JobsPage() {
  const run = useRunJob()
  const [running, setRunning] = useState<JobName | null>(null)
  const [result, setResult] = useState<{ name: JobName; data: Record<string, unknown> } | null>(null)
  const [failed, setFailed] = useState<{ name: JobName; message: string } | null>(null)

  const start = async (name: JobName) => {
    const info = JOB_INFO[name]
    const ok = await confirmAction({
      title: `${info?.title ?? name}: hozir ishga tushirilsinmi?`,
      message: info?.hint,
      confirmLabel: 'Ishga tushirish',
    })
    if (!ok) return
    setRunning(name)
    setResult(null)
    setFailed(null)
    run.mutate(name, {
      onSuccess: (data) => setResult({ name, data }),
      onError: (e) => setFailed({ name, message: errorMessage(e) }),
      onSettled: () => setRunning(null),
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <SectionBar title="Avtomatik vazifalar" hint="Bu vazifalar jadval bo‘yicha o‘zi ishlaydi. Kerak bo‘lsa, shu yerdan qo‘lda ishga tushiring." />
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {JOB_NAMES.map((name) => (
          <li key={name}>
            <Card className="flex h-full flex-col gap-3 p-4">
              <div className="flex items-start gap-2">
                <IconClock size={18} className="mt-0.5 text-coat" />
                <div>
                  <h3 className="text-sm font-semibold text-ink">{JOB_INFO[name]?.title ?? name}</h3>
                  <p className="text-xs text-muted">{JOB_INFO[name]?.hint}</p>
                  <p className="mt-0.5 font-mono text-xs text-muted">{name}</p>
                </div>
              </div>
              <div className="mt-auto">
                <Button variant="secondary" loading={running === name} disabled={running !== null} onClick={() => void start(name)}>
                  Hozir ishga tushirish
                </Button>
              </div>
              {failed?.name === name && <Alert>{failed.message}</Alert>}
              {result?.name === name && (
                <Alert tone="ok">
                  Bajarildi
                  <ScrollArea className="mt-1 max-h-40 overflow-y-auto"><pre className="text-xs whitespace-pre-wrap">{JSON.stringify(result.data, null, 2)}</pre></ScrollArea>
                </Alert>
              )}
            </Card>
          </li>
        ))}
      </ul>
    </div>
  )
}
