import type { Me } from '@/api/types'

/** Mirrors backend Actor.has: "*" = everything, "pos.*" = the whole pos section. */
export function hasPerm(me: Me | null | undefined, perm: string): boolean {
  if (!me) return false
  if (me.user.is_superuser) return true
  const granted = new Set(me.permissions)
  if (granted.has('*') || granted.has(perm)) return true
  const parts = perm.split('.')
  for (let i = 1; i < parts.length; i++) {
    if (granted.has(`${parts.slice(0, i).join('.')}.*`)) return true
  }
  return false
}

export function hasAnyPerm(me: Me | null | undefined, perms: readonly string[]): boolean {
  return perms.length === 0 || perms.some((p) => hasPerm(me, p))
}

/**
 * KPI is readable with kpi.read_all, or with kpi.read_own when the login is linked to an employee card
 * (the backend answers 403 for kpi.read_own without an employee: there is no "own" row to show).
 */
export function canReadKpi(me: Me | null | undefined): boolean {
  return hasPerm(me, 'kpi.read_all') || (hasPerm(me, 'kpi.read_own') && Boolean(me?.employee_id))
}
