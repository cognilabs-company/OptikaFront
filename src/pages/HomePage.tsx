import { Link } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { NAV } from '@/layout/nav'
import { useCurrentBranch } from '@/lib/currentBranch'
import { hasAnyPerm } from '@/lib/permissions'

export function HomePage() {
  const me = useMe().data
  const { branch } = useCurrentBranch()
  const sections = NAV.filter((n) => n.to !== '/' && hasAnyPerm(me, n.perms))
  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Xush kelibsiz, {me?.user.full_name}</h1>
        <p className="text-sm text-muted">{branch ? `${branch.name} filiali` : 'Filial tanlanmagan'}</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {sections.map((s) => (
          <li key={s.to}>
            <Link
              to={s.to}
              className="block rounded-lg border border-line bg-surface p-4 font-medium text-ink hover:border-coat"
            >
              {s.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
