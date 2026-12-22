import { IconAlert, IconRefresh } from '@/components/icons'
import { Button } from '@/components/ui'

import { TgMessage } from './TgMessage'

/** Telegram's script (or a part of the app) did not load: no internet, or telegram.org is blocked. */
export function TgLoadError() {
  return (
    <TgMessage
      icon={<IconAlert size={24} />}
      title="Ilova yuklanmadi"
      text="Internet aloqasini tekshirib, qayta urinib ko'ring."
      action={
        <Button size="lg" icon={<IconRefresh size={18} />} onClick={() => window.location.reload()}>
          Qayta urinish
        </Button>
      }
    />
  )
}
