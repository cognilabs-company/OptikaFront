import { expect, type Page } from '@playwright/test'

export const USERS = {
  admin: ['demo.admin', 'DemoAdmin-2026'],
  manager: ['menejer', 'Menejer-2026'],
  cashier: ['kassir', 'Kassir-2026'],
  cashierSam: ['kassir.sam', 'KassirSam-2026'],
  optometrist: ['optometrist', 'Optometrist-2026'],
  master: ['usta', 'Usta-2026'],
  stock: ['omborchi', 'Omborchi-2026'],
  accountant: ['buxgalter', 'Buxgalter-2026'],
  treasurer: ['gaznachi', 'Gaznachi-2026'],
  callcenter: ['callcenter', 'Callcenter-2026'],
} as const

export async function login(page: Page, who: keyof typeof USERS) {
  const [l, p] = USERS[who]
  await page.goto('/login')
  await page.getByLabel('Login').fill(l)
  await page.getByLabel('Parol').fill(p)
  await page.getByRole('button', { name: 'Kirish' }).click()
  await expect(page.getByRole('heading', { name: /Xush kelibsiz/ })).toBeVisible({ timeout: 20_000 }) // the first load on a busy PC is slow
}

export async function logout(page: Page) {
  await page.getByRole('button', { name: /^Foydalanuvchi menyusi/ }).click()
  await page.getByRole('menuitem', { name: 'Chiqish' }).click()
  await expect(page).toHaveURL(/\/login$/)
}

/** Our Select (a combobox + listbox, not a native <select>): open it by its label and pick an option. */
export async function pick(page: Page, label: string | RegExp, option: string | RegExp) {
  await page.getByRole('combobox', { name: label }).click()
  await page.getByRole('listbox').getByRole('option', { name: option, exact: typeof option === 'string' }).click()
  await expect(page.getByRole('listbox')).toHaveCount(0)
}

/** The option texts of our Select (opens and closes it). */
export async function selectOptions(page: Page, label: string | RegExp): Promise<string[]> {
  await page.getByRole('combobox', { name: label }).click()
  const texts = await page.getByRole('listbox').getByRole('option').allInnerTexts()
  await page.keyboard.press('Escape')
  return texts.map((t) => t.trim())
}

/** Answers our confirm modal (the app never uses the browser's confirm()). */
export async function answerConfirm(page: Page, accept = true) {
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button').nth(accept ? 1 : 0).click()
  await expect(dialog).toBeHidden()
}

export function menu(page: Page) {
  return page.getByRole('navigation', { name: 'Asosiy menyu' })
}

/** "1 250 000 so'm" -> 1250000 */
export function sum(text: string | null): number {
  const t = (text ?? '').replace(/[^\d,−-]/g, '').replace(',', '.').replace('−', '-')
  return Number(t)
}

/** Admin API (Bearer, like a non-browser client) for test setup through the same Vite proxy. */
export async function adminApi(baseURL: string) {
  const { request } = await import('@playwright/test')
  const anon = await request.newContext({ baseURL })
  const r = await anon.post('/api/v1/auth/login', { data: { login: USERS.admin[0], password: USERS.admin[1] } })
  const token = ((await r.json()) as { access_token: string }).access_token
  await anon.dispose()
  return request.newContext({ baseURL, extraHTTPHeaders: { Authorization: `Bearer ${token}` } })
}

/** Sets the on-hand qty of products (by name search) in a branch to exact values, via stock adjustments. */
export async function setStock(baseURL: string, branchCode: string, target: Record<string, number>) {
  const api = await adminApi(baseURL)
  const branches = (await (await api.get('/api/v1/branches')).json()) as {
    id: string
    code: string
    warehouses: { stock_location_id: string }[]
  }[]
  const branch = branches.find((b) => b.code === branchCode)
  if (!branch) throw new Error(`branch ${branchCode}`)
  for (const [q, qty] of Object.entries(target)) {
    const v = ((await (await api.get('/api/v1/catalog/variants', { params: { q } })).json()) as {
      items: { id: string }[]
    }).items[0]
    if (!v) throw new Error(`variant ${q}`)
    const avail = (await (
      await api.get('/api/v1/stock/availability', { params: { branch_id: branch.id, variant_ids: v.id } })
    ).json()) as Record<string, string>
    const delta = qty - Number(avail[v.id] ?? 0)
    if (delta === 0) continue
    const res = await api.post('/api/v1/stock/adjust', {
      data: {
        location_id: branch.warehouses[0]?.stock_location_id,
        reason: 'opening',
        lines: [{ variant_id: v.id, qty_delta: String(delta), unit_cost: '100000' }],
      },
    })
    if (!res.ok()) throw new Error(`adjust ${q}: ${res.status()} ${await res.text()}`)
  }
  await api.dispose()
}

/** Sets a customer's credit limit to (current debt + headroom): credit tests stay repeatable. */
export async function setCreditHeadroom(baseURL: string, nameQuery: string, headroom: number) {
  const api = await adminApi(baseURL)
  const c = ((await (await api.get('/api/v1/customers', { params: { q: nameQuery } })).json()) as {
    items: { id: string }[]
  }).items[0]
  if (!c) throw new Error(`customer ${nameQuery}`)
  const { debt } = (await (await api.get(`/api/v1/pos/customers/${c.id}/debt`)).json()) as { debt: string }
  const res = await api.patch(`/api/v1/customers/${c.id}`, {
    data: { credit_limit: String(Number(debt) + headroom) },
  })
  if (!res.ok()) throw new Error(`credit limit: ${res.status()} ${await res.text()}`)
  await api.dispose()
}

async function branchAndVariant(api: Awaited<ReturnType<typeof adminApi>>, branchCode: string, q: string) {
  const branches = (await (await api.get('/api/v1/branches')).json()) as { id: string; code: string }[]
  const branch = branches.find((b) => b.code === branchCode)
  const v = ((await (await api.get('/api/v1/catalog/variants', { params: { q } })).json()) as {
    items: { id: string; barcode: string | null }[]
  }).items[0]
  if (!branch || !v) throw new Error(`${branchCode} / ${q}`)
  return { branch, v }
}

/** On-hand qty of a product (name search) in a branch, read through the admin API. */
export async function stockQty(baseURL: string, branchCode: string, q: string): Promise<number> {
  const api = await adminApi(baseURL)
  const { branch, v } = await branchAndVariant(api, branchCode, q)
  const avail = (await (
    await api.get('/api/v1/stock/availability', { params: { branch_id: branch.id, variant_ids: v.id } })
  ).json()) as Record<string, string>
  await api.dispose()
  return Number(avail[v.id] ?? 0)
}

export async function barcodeOf(baseURL: string, q: string): Promise<string> {
  const api = await adminApi(baseURL)
  const { v } = await branchAndVariant(api, 'CHL', q)
  await api.dispose()
  if (!v.barcode) throw new Error(`no barcode: ${q}`)
  return v.barcode
}

/** Cancels counts left open by earlier runs: a location allows one open count at a time. */
export async function cancelOpenCounts(baseURL: string) {
  const api = await adminApi(baseURL)
  const page = (await (await api.get('/api/v1/stock/counts', { params: { limit: 200 } })).json()) as {
    items: { id: string; status: string }[]
  }
  for (const c of page.items.filter((x) => x.status === 'in_progress')) {
    await api.post(`/api/v1/stock/counts/${c.id}/cancel`)
  }
  await api.dispose()
}

/**
 * "Sinov linza 01…" for the till's search: more goods than one page holds (the demo database has a dozen). `stock` by
 * number, undefined = never in stock; `failOnce`: the page at this offset is refused the first time. Returns the
 * offsets asked for.
 */
/** Printing in a test: no dialog, the printed document is kept (what the page tried to print, in order). */
export async function catchPrints(page: Page): Promise<string[]> {
  const sheets: string[] = []
  await page.exposeFunction('keepPrint', (html: string) => sheets.push(html))
  await page.addInitScript(() => {
    window.print = () => {
      void (window as unknown as { keepPrint: (s: string) => void }).keepPrint(document.documentElement.outerHTML)
      window.dispatchEvent(new Event('afterprint'))
    }
  })
  return sheets
}

/** The customer's exams as the server would list them: two for this sale's eyes, each with its own state. */
export async function fakeExams(page: Page, exams: { day: string; sph: string; order?: boolean; draft?: boolean }[]) {
  await page.route('**/api/v1/customers/*/exams', (route) =>
    route.fulfill({
      json: exams.map((e, i) => ({
        id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
        number: `EX-SINOV-${i + 1}`,
        customer_id: '00000000-0000-4000-8000-0000000000aa',
        branch_id: '00000000-0000-4000-8000-0000000000bb',
        order_id: e.order ? '00000000-0000-4000-8000-0000000000cc' : null,
        exam_at: `${e.day}T06:00:00Z`,
        diagnosis_type: 'retsept',
        status: e.draft ? 'draft' : 'confirmed',
        recommendation: null,
        optometrist_name: 'Sinov Optometrist',
        eyes: [
          { eye: 'OD', sph: e.sph, cyl: '-0.50', axis: 90, add_power: '1.50', pd_far: '31.5', va_far: '1.0', dominant: false },
          { eye: 'OS', sph: '-1.75', cyl: null, axis: null, add_power: '1.50', pd_far: '31.5', dominant: false },
        ],
        contact_lenses: [],
        created_at: `${e.day}T06:00:00Z`,
      })),
    }),
  )
}

export async function manyProducts(
  page: Page,
  { count, stock, failOnce }: { count: number; stock: (n: number) => string | undefined; failOnce?: number },
): Promise<number[]> {
  const asked: number[] = []
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
  let refuse = failOnce
  await page.route(/\/api\/v1\/catalog\/variants\?/, async (route) => {
    const p = new URL(route.request().url()).searchParams
    if (!p.get('q')?.startsWith('Sinov')) return route.fallback()
    const limit = Number(p.get('limit'))
    const offset = Number(p.get('offset') ?? 0)
    asked.push(offset)
    if (offset === refuse) {
      refuse = undefined
      return route.fulfill({ status: 422, json: { error: { code: 'validation', message: 'Rad etildi' } } })
    }
    const sample = (await (await page.request.get('/api/v1/catalog/variants', { params: { q: 'Biotrue' } })).json()) as { items: object[] }
    const all = Array.from({ length: count }, (_, i) => ({
      ...sample.items[0],
      id: id(i + 1),
      name: `Sinov linza ${String(i + 1).padStart(2, '0')}`,
      barcode: null,
    }))
    return route.fulfill({ json: { items: all.slice(offset, offset + limit), total: count, limit, offset } })
  })
  await page.route(/\/api\/v1\/stock\/availability\?/, (route) => {
    const ids = new URL(route.request().url()).searchParams.getAll('variant_ids')
    if (!ids[0]?.startsWith(id(0).slice(0, 24))) return route.fallback()
    const known = ids.map((v) => [v, stock(Number(v.slice(-12)))] as const).filter(([, q]) => q !== undefined)
    return route.fulfill({ json: Object.fromEntries(known) })
  })
  return asked
}
