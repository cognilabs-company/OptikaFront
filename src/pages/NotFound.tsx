import { Link } from 'react-router-dom'

import { IconSearch } from '@/components/icons'
import { EmptyState } from '@/components/ui'

export function NotFound() {
  return (
    <div className="p-4 sm:p-6">
      <EmptyState
        icon={<IconSearch size={22} />}
        title="Sahifa topilmadi"
        hint="Manzil noto'g'ri yoki sahifa ko'chirilgan bo'lishi mumkin."
        action={
          <Link to="/" className="text-sm font-medium text-coat hover:underline">
            Bosh sahifaga qaytish
          </Link>
        }
      />
    </div>
  )
}
