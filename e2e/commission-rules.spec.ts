import { expect, type Page, test } from '@playwright/test'

import { login } from './helpers'

/**
 * Stopping and deleting commission rules. The rules are a small world of the test's own (a stopped rule can never be
 * removed from a real database); the sign-in, the branches and the rest of the page are real.
 */
interface Rule {
  id: string
  role: 'doctor' | 'master' | 'seller'
  category_id: string | null
  pct: string
  valid_from: string
  valid_to: string | null
  can_delete: boolean
}

const day = (shift: number) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date())
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + shift)
  return d.toISOString().slice(0, 10)
}
const CATS = [
  { id: 'glasses', parent_id: null, name: 'Oynalar' },
  { id: 'special', parent_id: 'glasses', name: 'Maxsus oynalar' },
  { id: 'lab', parent_id: null, name: 'Laboratoriya' },
]
const FULL: Record<string, string> = { glasses: 'Oynalar', special: 'Oynalar / Maxsus oynalar', lab: 'Laboratoriya' }

const rule = (id: string, role: Rule['role'], category_id: string | null, pct: string, more: Partial<Rule> = {}): Rule => ({
  id, role, category_id, pct, valid_from: day(-60), valid_to: null, can_delete: false, ...more,
})

async function open(page: Page, rules: Rule[]) {
  const w = { rules, writes: [] as { method: string; path: string; body: unknown }[], refuseDelete: false }
  await page.route('**/api/v1/catalog/categories*', (r) =>
    r.fulfill({ json: CATS.map((c) => ({ ...c, kind: 'other', sort: 0, show_in_pos: true, is_active: true })) }),
  )
  await page.route('**/api/v1/commission/rules**', (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const [id, action] = url.pathname.split('/commission/rules')[1]?.split('/').slice(1) ?? []
    const out = (r: Rule) => ({
      ...r, doctor_id: null, doctor_name: null, branch_id: null, base: 'amount', note: null,
      category_name: r.category_id ? FULL[r.category_id] : null,
    })
    if (req.method() === 'GET') {
      const role = url.searchParams.get('role')
      const items = w.rules.filter((r) => !role || r.role === role).map(out)
      return route.fulfill({ json: { items, total: items.length, limit: 200, offset: 0 } })
    }
    const body: unknown = req.postDataJSON()
    w.writes.push({ method: req.method(), path: `${id}${action ? `/${action}` : ''}`, body })
    const r = w.rules.find((x) => x.id === id)
    if (!r) return route.fulfill({ status: 404, json: { error: { code: 'not_found', message: 'Qoida topilmadi' } } })
    if (req.method() === 'DELETE') {
      if (w.refuseDelete) {
        r.can_delete = false
        return route.fulfill({ status: 409, json: { error: { code: 'conflict', message: "Bu qoida bo'yicha komissiya hisoblangan" } } })
      }
      w.rules = w.rules.filter((x) => x !== r)
      for (const x of w.rules) if (x.role === r.role && x.category_id === r.category_id) x.valid_to = null
      return route.fulfill({ status: 204 })
    }
    if (action === 'stop') r.valid_to = (body as { valid_to: string }).valid_to
    return route.fulfill({ status: action === 'change' ? 201 : 200, json: out(r) })
  })
  await login(page, 'admin')
  await page.goto('/commission')
  await expect(page.getByRole('table')).toBeVisible()
  return w
}

const row = (page: Page, text: string) => page.getByRole('row').filter({ has: page.getByRole('cell', { name: text, exact: true }) })

test("ishlatilgan qoida: o'chmaydi, sababi va keyingi foiz ko'rinadi, bugun oxirgi kun bo'ladi", async ({ page }) => {
  const w = await open(page, [rule('a', 'doctor', 'glasses', '8'), rule('b', 'doctor', 'special', '10'), rule('m', 'master', 'lab', '80')])
  const special = row(page, 'Oynalar / Maxsus oynalar')
  await expect(special.getByRole('button', { name: /^O'chirish/ })).toHaveCount(0)
  await special.getByRole('button', { name: /^To'xtatish/ }).click()
  const box = page.getByRole('dialog', { name: "Qoidani to'xtatish" })
  await expect(box).toContainText("Nega o'chirib bo'lmaydi?")
  await expect(box).toContainText('Ertadan8% ("Oynalar" qoidasi)') // the parent category takes over
  await box.getByRole('button', { name: "To'xtatish", exact: true }).click()
  await expect(box).toHaveCount(0)
  await expect(page.getByText("Qoida to'xtatildi, bugun oxirgi kun")).toBeVisible()
  expect(w.writes).toEqual([{ method: 'POST', path: 'b/stop', body: { valid_to: day(0) } }])
  await expect(special).toContainText('Bugun oxirgi kun')
  await expect(special.getByRole('button', { name: /Foizni|To'xtatish/ })).toHaveCount(0)

  await row(page, 'Laboratoriya').getByRole('button', { name: /^To'xtatish/ }).click()
  await expect(box).toContainText("ErtadanKomissiya yozilmaydi: boshqa mos qoida yo'q")
  await expect(box.getByRole('button', { name: "0% qo'yish" })).toHaveCount(0) // stopping already means no commission
})

test("ishlatilmagan qoida: butunlay o'chadi; shu orada savdo bo'lsa, oyna to'xtatishga o'tadi", async ({ page }) => {
  const w = await open(page, [rule('s', 'seller', null, '2', { can_delete: true, valid_from: day(0) }), rule('a', 'doctor', 'glasses', '8', { can_delete: true })])
  await row(page, 'Oynalar').getByRole('button', { name: /^O'chirish/ }).click()
  const del = page.getByRole('dialog', { name: "Qoidani o'chirish" })
  w.refuseDelete = true
  await del.getByRole('button', { name: "O'chirish", exact: true }).click()
  const stop = page.getByRole('dialog', { name: "Qoidani to'xtatish" })
  await expect(stop).toContainText("Shu orada bu qoida bo'yicha savdo bo'ldi")
  await stop.getByRole('button', { name: 'Bekor qilish' }).click()

  w.refuseDelete = false
  await row(page, 'Hamma kategoriya').getByRole('button', { name: /^O'chirish/ }).click()
  await expect(del).toContainText("o'z kartasidagi foizi ishlaydi")
  await del.getByRole('button', { name: "O'chirish", exact: true }).click()
  await expect(page.getByText("Qoida o'chirildi")).toBeVisible()
  await expect(del).toHaveCount(0)
  await expect(row(page, 'Hamma kategoriya')).toHaveCount(0)
  expect(w.writes.map((x) => `${x.method} ${x.path}`)).toEqual(['DELETE a', 'DELETE s'])
})

test("rejadagi foiz bor: avval o'sha o'chiriladi, keyin to'xtatish oynasi o'zi qaytadi", async ({ page }) => {
  const w = await open(page, [
    rule('m', 'master', 'lab', '80', { valid_to: day(9) }),
    rule('n', 'master', 'lab', '85', { valid_from: day(10), can_delete: true }),
  ])
  await expect(row(page, 'Laboratoriya')).toContainText('dan 85%')
  await row(page, 'Laboratoriya').getByRole('button', { name: /^To'xtatish/ }).click()
  const first = page.getByRole('dialog', { name: "Avval rejadagi foizni o'chiring" })
  await first.getByRole('button', { name: "Rejadagi 85% ni ko'rish" }).click()
  const del = page.getByRole('dialog', { name: "Qoidani o'chirish" })
  await expect(del).toContainText('Bundan oldingi foiz 80% edi')
  await del.getByRole('button', { name: "O'chirish", exact: true }).click()
  await expect(page.getByRole('dialog', { name: "Qoidani to'xtatish" })).toBeVisible()
  expect(w.writes.map((x) => `${x.method} ${x.path}`)).toEqual(['DELETE n'])
})

test("to'xtaganlar yashirin turadi; 0% qo'yish ertadan boshlanadi", async ({ page }) => {
  const w = await open(page, [rule('a', 'doctor', 'glasses', '8'), rule('c', 'doctor', null, '3'), rule('o', 'doctor', 'lab', '5', { valid_to: day(-3) })])
  await expect(row(page, 'Laboratoriya')).toHaveCount(0)
  await page.getByRole('button', { name: "To'xtagan qoidalar (1)" }).click()
  await expect(row(page, 'Laboratoriya')).toContainText("To'xtagan")
  await expect(row(page, 'Laboratoriya').getByRole('button')).toHaveCount(0)

  await page.getByRole('button', { name: "Qoidani o'chirish va to'xtatish farqi" }).click()
  await expect(page.getByText("Qaysi tugma chiqishini tizim o'zi aniqlaydi")).toBeVisible()

  await row(page, 'Oynalar').getByRole('button', { name: /^To'xtatish/ }).click()
  await page.getByRole('button', { name: "0% qo'yish" }).click()
  const change = page.getByRole('dialog', { name: "Foizni o'zgartirish" })
  await expect(change).toContainText('Komissiya yozilmaydi, umumiy foiz ham ishlamaydi')
  await change.getByRole('button', { name: 'Saqlash' }).click()
  await expect(change).toHaveCount(0)
  expect(w.writes).toEqual([{ method: 'POST', path: 'a/change', body: { pct: '0', base: null, valid_from: day(1) } }])
})
