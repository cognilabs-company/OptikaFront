/** Sozlamalar tabs and the permissions that open them (mirror the backend `require` of each API). */
export const SETTINGS_TABS = [
  { to: '/settings/company', label: 'Kompaniya', perms: ['org.settings.manage'] },
  { to: '/settings/branches', label: 'Filiallar', perms: ['org.branch.manage'] },
  { to: '/settings/users', label: 'Foydalanuvchilar', perms: ['org.user.manage'] },
  { to: '/settings/roles', label: 'Rollar', perms: ['org.user.manage'] },
  { to: '/settings/employees', label: 'Xodimlar', perms: ['org.employee.manage'] },
  { to: '/settings/registers', label: 'Kassalar', perms: ['pos.config.manage'] },
  { to: '/settings/methods', label: "To'lov usullari", perms: ['pos.config.manage'] },
  { to: '/settings/locations', label: 'Lokatsiyalar', perms: ['org.branch.manage'] },
  { to: '/settings/regions', label: 'Viloyat va tumanlar', perms: ['org.settings.manage'] },
  { to: '/settings/general', label: 'Umumiy sozlamalar', perms: ['org.settings.manage'] },
  { to: '/settings/jobs', label: 'Avtomatik vazifalar', perms: ['org.settings.manage'] },
  { to: '/settings/audit', label: 'Audit jurnali', perms: ['audit.read'] },
] as const
