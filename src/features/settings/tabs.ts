/**
 * Sozlamalar tabs. `perms`: the manage permission of the tab (any one). `list`: what the backend's GET of that
 * list requires (any one), when it is a different permission; both must hold or the tab would show a 403.
 */
export const SETTINGS_TABS = [
  { to: '/settings/company', label: 'Kompaniya', perms: ['org.settings.manage'] },
  { to: '/settings/branches', label: 'Filiallar', perms: ['org.branch.manage'], list: ['org.branch.read'] },
  { to: '/settings/users', label: 'Foydalanuvchilar', perms: ['org.user.manage'] },
  { to: '/settings/roles', label: 'Rollar', perms: ['org.user.manage'] },
  { to: '/settings/employees', label: 'Xodimlar', perms: ['org.employee.manage'], list: ['org.branch.read'] },
  { to: '/settings/registers', label: 'Kassalar', perms: ['pos.config.manage'], list: ['pos.sell'] },
  { to: '/settings/methods', label: "To'lov usullari", perms: ['pos.config.manage'], list: ['pos.sell'] },
  { to: '/settings/locations', label: 'Lokatsiyalar', perms: ['org.branch.manage'], list: ['stock.read', 'org.branch.read'] },
  { to: '/settings/regions', label: 'Viloyat va tumanlar', perms: ['org.settings.manage'], list: ['customer.read'] },
  { to: '/settings/general', label: 'Umumiy sozlamalar', perms: ['org.settings.manage'] },
  { to: '/settings/jobs', label: 'Avtomatik vazifalar', perms: ['org.settings.manage'] },
  { to: '/settings/audit', label: 'Audit jurnali', perms: ['audit.read'] },
] as const satisfies readonly { to: string; label: string; perms: readonly string[]; list?: readonly string[] }[]

/** Tab permission check: the manage permission and (when it differs) the backend's list permission. */
export function settingsTabAllowed(
  has: (perms: readonly string[]) => boolean,
  t: { perms: readonly string[]; list?: readonly string[] },
): boolean {
  return has(t.perms) && (!t.list || has(t.list))
}
