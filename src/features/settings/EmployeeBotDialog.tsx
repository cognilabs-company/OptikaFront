import { useState } from 'react'

import { type TelegramCode, useTelegramCode, useTelegramUnlink } from '@/api/employeeBot'
import type { Employee } from '@/api/settings'
import { IconCopy, IconSend } from '@/components/icons'
import { Modal } from '@/components/Modal'
import { QrCode } from '@/components/QrCode'
import { Alert, Badge, Button } from '@/components/ui'
import { copyText } from '@/lib/clipboard'
import { confirmAction } from '@/lib/confirm'
import { formatDateTime } from '@/lib/format'
import { formatPhone } from '@/lib/phone'
import { toast } from '@/lib/toast'

export function BotBadge({ linked }: { linked: boolean }) {
  return <Badge tone={linked ? 'ok' : 'muted'}>{linked ? 'Botga ulangan' : 'Ulanmagan'}</Badge>
}

/**
 * Links an employee to the Telegram bot. Mostly they do it themselves, by sharing the phone number on their card; the
 * code is for the rest (no number, another Telegram, unlinked by a manager): a one-time code (and a link / QR when the server knows the bot's name).
 * The code lives only in this dialog. The page refetches the employee while it is open, so the dialog itself says
 * when the employee has used the code.
 */
export function EmployeeBotDialog({ employee, onClose }: { employee: Employee; onClose: () => void }) {
  const linked = employee.telegram_linked
  const getCode = useTelegramCode()
  const unlink = useTelegramUnlink()
  const [given, setGiven] = useState<{ code: TelegramCode; linkedBefore: boolean } | null>(null)
  const used = given !== null && linked && !given.linkedBefore
  const code = given && !used ? given.code : null
  const busy = getCode.isPending || unlink.isPending

  const newCode = () => {
    setGiven(null) // the shown code dies with the request, whatever the answer
    getCode.mutate(employee.id, { onSuccess: (c) => setGiven({ code: c, linkedBefore: linked }) })
  }
  const disconnect = async () => {
    const ok = await confirmAction({
      title: 'Botdan uzilsinmi?',
      message: `${employee.full_name} botdan foydalana olmaydi va xabar olmaydi. Telefon raqami bilan o'zi qayta ulana olmaydi: buning uchun yangi kod kerak bo'ladi.`,
      confirmLabel: 'Botdan uzish',
      tone: 'danger',
    })
    if (!ok) return
    unlink.mutate(employee.id, {
      onSuccess: () => {
        setGiven(null)
        toast.success('Xodim botdan uzildi')
      },
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Telegram bot: ${employee.full_name}`}
      footer={
        <>
          {linked && (
            <Button variant="danger" className="mr-auto" loading={unlink.isPending} disabled={busy} onClick={() => void disconnect()}>
              Botdan uzish
            </Button>
          )}
          <Button
            data-autofocus
            variant={code ? 'secondary' : 'primary'}
            icon={<IconSend size={16} />}
            loading={getCode.isPending}
            disabled={busy || !employee.is_active}
            onClick={newCode}
          >
            {linked || given ? 'Yangi kod' : 'Botga ulash'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <BotBadge linked={linked} />
          {!code && !used && employee.is_active && (
            <p className="text-sm text-muted">
              {linked
                ? "Xodim Telegram akkauntini almashtirgan bo'lsa, yangi kod bering."
                : employee.phone
                  ? `Xodim botda Start bosib, ${formatPhone(employee.phone)} raqamini ulashsa, o'zi ulanadi. Bo'lmasa, kod bering.`
                  : "Kartada telefon raqami yo'q: raqamni yozib qo'ying yoki kod bering."}
            </p>
          )}
        </div>
        {!employee.is_active && <Alert tone="warn">Xodim faol emas: kod berish uchun avval uni faollashtiring.</Alert>}
        {used && <Alert tone="ok">Xodim botga ulandi.</Alert>}
        {code && <CodePanel code={code} />}
      </div>
    </Modal>
  )
}

function CodePanel({ code }: { code: TelegramCode }) {
  const link = code.link?.startsWith('https://') ? code.link : null
  return (
    <>
      <div className="flex flex-col items-center gap-4 rounded-md border border-line bg-paper p-4 sm:flex-row sm:items-start">
        <div className="flex w-full min-w-0 flex-1 flex-col items-center gap-3 sm:items-start">
          <div className="text-center sm:text-left">
            <p className="text-xs text-muted">Ulash kodi</p>
            <p className="text-2xl font-bold tracking-wider whitespace-nowrap text-ink select-all" data-testid="bot-code">
              {code.code}
            </p>
            <p className="mt-1 text-xs text-muted">24 soat amal qiladi: {formatDateTime(code.expires_at)} gacha</p>
          </div>
          <Button variant="primary" size="sm" icon={<IconCopy size={14} />} onClick={() => void copyText(code.code)}>
            Kodni nusxalash
          </Button>
          {link && (
            <div className="flex w-full min-w-0 flex-col items-center gap-2 border-t border-line pt-3 sm:items-start">
              <a href={link} target="_blank" rel="noreferrer" className="max-w-full text-center text-sm font-medium break-all text-coat hover:underline sm:text-left">
                {link}
              </a>
              <Button variant="secondary" size="sm" icon={<IconCopy size={14} />} onClick={() => void copyText(link)}>
                Havolani nusxalash
              </Button>
            </div>
          )}
        </div>
        {link && (
          <figure className="flex shrink-0 flex-col items-center gap-1.5">
            <QrCode text={link} label="Botga ulash QR kodi" />
            <figcaption className="max-w-40 text-center text-xs text-muted">Xodim telefon kamerasi bilan skanerlaydi</figcaption>
          </figure>
        )}
      </div>
      <p className="text-sm text-muted">
        {link ? "Havolani xodimning o'zi ochsin: kim ochsa, bot o'sha odamning Telegramiga ulanadi." : "Botga kodni yuboring: xodim uni o'z Telegramidan yozadi."}{' '}
        Kod faqat hozir ko'rinadi, oynani yopsangiz yangisini olish kerak bo'ladi.
      </p>
    </>
  )
}
