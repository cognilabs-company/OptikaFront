import { useMemo, useState } from 'react'

import { useMe } from '@/api/auth'
import { type CategoryKind, type CategoryRow, useCategoryList, useSaveCategory } from '@/api/catalog'
import { errorMessage } from '@/api/errors'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { IconEdit, IconLayers, IconPlus } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, Checkbox, EmptyState, ErrorState, SkeletonRows, TextField } from '@/components/ui'
import { formFail } from '@/features/customers/formErrors'
import { type FieldErrors, showInvalid, without } from '@/lib/formFeedback'
import { hasPerm } from '@/lib/permissions'
import { confirmDiscard } from '@/lib/unsaved'

import { KIND_LABEL } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

interface Node {
  cat: CategoryRow
  depth: number
}

/** Flat list -> depth-first tree order (children under their parent, by sort then name). */
function flatten(rows: CategoryRow[]): Node[] {
  const byParent = new Map<string | null, CategoryRow[]>()
  const ids = new Set(rows.map((r) => r.id))
  for (const r of rows) {
    // a parent that is not in the list (inactive) must not hide its children: they go to the top
    const key = r.parent_id && ids.has(r.parent_id) ? r.parent_id : null
    byParent.set(key, [...(byParent.get(key) ?? []), r])
  }
  const out: Node[] = []
  const walk = (parent: string | null, depth: number) => {
    const kids = (byParent.get(parent) ?? []).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
    for (const c of kids) {
      out.push({ cat: c, depth })
      walk(c.id, depth + 1)
    }
  }
  walk(null, 0)
  return out
}

function descendants(rows: CategoryRow[], id: string): Set<string> {
  const out = new Set<string>([id])
  let grew = true
  while (grew) {
    grew = false
    for (const r of rows) {
      if (r.parent_id && out.has(r.parent_id) && !out.has(r.id)) {
        out.add(r.id)
        grew = true
      }
    }
  }
  return out
}

export function CategoriesPage() {
  const me = useMe().data
  const canManage = hasPerm(me, 'catalog.manage')
  const [showInactive, setShowInactive] = useState(false)
  const list = useCategoryList(canManage && showInactive)
  const [editing, setEditing] = useState<CategoryRow | 'new' | null>(null)
  const tree = useMemo(() => flatten(list.data ?? []), [list.data])

  return (
    <div className="flex flex-col gap-4">
      {canManage && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Checkbox
            label="Nofaol kategoriyalarni ham ko'rsatish"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
          />
          <Button icon={<IconPlus size={16} />} onClick={() => setEditing('new')}>
            Yangi kategoriya
          </Button>
        </div>
      )}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.isPending && <SkeletonRows />}
      {list.data && tree.length === 0 && (
        <EmptyState icon={<IconLayers size={22} />} title="Kategoriya yo'q" hint="Mahsulotlar kategoriyalar bo'yicha guruhlanadi." />
      )}
      {tree.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Nom</th>
                <th className={TH}>Turi</th>
                <th className={TH}>Kassada</th>
                <th className={`${TH} ${NUM}`}>Tartib</th>
                {canManage && (
                  <th className={TH}>
                    <span className="sr-only">Amallar</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {tree.map(({ cat, depth }) => (
                <tr key={cat.id}>
                  <td className={TD}>
                    <span style={{ paddingLeft: `${depth * 1.25}rem` }} className="inline-flex items-center gap-2">
                      {depth > 0 && <span aria-hidden="true" className="text-muted">└</span>}
                      <span className={depth === 0 ? 'font-semibold' : ''}>{cat.name}</span>
                      {!cat.is_active && <Badge tone="muted">Nofaol</Badge>}
                    </span>
                  </td>
                  <td className={TD}>{KIND_LABEL[cat.kind ?? 'other']}</td>
                  <td className={TD}>{cat.show_in_pos ? <Badge tone="ok">Ko'rinadi</Badge> : <Badge tone="muted">Yashirin</Badge>}</td>
                  <td className={`${TD} ${NUM}`}>{cat.sort}</td>
                  {canManage && (
                    <td className={`${TD} text-right`}>
                      <Button variant="secondary" size="sm" icon={<IconEdit size={14} />} onClick={() => setEditing(cat)}>
                        Tahrirlash
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {editing && canManage && (
        <CategoryModal
          key={editing === 'new' ? 'new' : editing.id}
          cat={editing === 'new' ? null : editing}
          all={list.data ?? []}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

function CategoryModal({ cat, all, onClose }: { cat: CategoryRow | null; all: CategoryRow[]; onClose: () => void }) {
  const save = useSaveCategory()
  const [d, setD] = useState({
    name: cat?.name ?? '',
    parent_id: cat?.parent_id ?? '',
    kind: cat?.kind ?? 'other',
    sort: String(cat?.sort ?? 0),
    show_in_pos: cat?.show_in_pos ?? true,
    is_active: cat?.is_active ?? true,
  })
  const [dirty, setDirty] = useState(false)
  const [local, setLocal] = useState<FieldErrors>({})
  const fail = formFail(save.error)
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => {
    setD((x) => ({ ...x, [k]: v }))
    setLocal((x) => without(x, k))
    setDirty(true)
  }
  const banned = cat ? descendants(all, cat.id) : new Set<string>()
  const parents = flatten(all).filter((n) => !banned.has(n.cat.id))
  const leave = async () => {
    if (dirty && !(await confirmDiscard())) return
    onClose()
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const errs: FieldErrors = {}
    if (!d.name.trim()) errs.name = 'Nomni kiriting'
    if (!/^-?\d{1,6}$/.test(d.sort.trim())) errs.sort = "Tartib raqami butun son bo'lishi kerak"
    setLocal(errs)
    if (showInvalid(errs)) return
    save.mutate(
      {
        id: cat?.id ?? null,
        body: {
          name: d.name.trim(),
          parent_id: d.parent_id || null,
          kind: d.kind,
          sort: Number(d.sort),
          show_in_pos: d.show_in_pos,
          is_active: d.is_active,
        },
      },
      { onSuccess: onClose },
    )
  }
  return (
    <Modal open onClose={() => void leave()} title={cat ? 'Kategoriyani tahrirlash' : 'Yangi kategoriya'}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField label="Nom" value={d.name} onChange={(e) => set('name', e.target.value)} error={local.name ?? fail?.fields.name} required />
        <Select
          label="Otasi"
          value={d.parent_id}
          onChange={(v) => set('parent_id', v)}
          options={[
            { value: '', label: "Yo'q (asosiy kategoriya)" },
            ...parents.map((n) => ({ value: n.cat.id, label: n.cat.full_name })),
          ]}
          error={fail?.fields.parent_id}
        />
        <Select
          label="Turi"
          value={d.kind}
          onChange={(v) => set('kind', v as CategoryKind)}
          options={(Object.keys(KIND_LABEL) as CategoryKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))}
        />
        <TextField label="Tartib raqami" inputMode="numeric" value={d.sort} onChange={(e) => set('sort', e.target.value)} error={local.sort ?? fail?.fields.sort} />
        <Checkbox label="Kassada ko'rsatish" checked={d.show_in_pos} onChange={(e) => set('show_in_pos', e.target.checked)} />
        <Checkbox label="Faol" checked={d.is_active} onChange={(e) => set('is_active', e.target.checked)} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => void leave()}>
            Bekor qilish
          </Button>
          <Button type="submit" loading={save.isPending}>
            Saqlash
          </Button>
        </div>
      </form>
    </Modal>
  )
}
