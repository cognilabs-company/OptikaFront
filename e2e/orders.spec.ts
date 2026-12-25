import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

import { adminApi, answerConfirm, fakeExams, login, setStock } from './helpers'

/** Money actions of an existing order (Kassa → Buyurtmalar): every one opens in a dialog that fits a low monitor. */
interface Order {
  id: string
  number: string
  status: string
  amount_total: string
  deposit_total: string
}

let api: APIRequestContext
let session = ''
let customer = ''
let cash = ''
const variants: Record<string, string> = {}

test.use({ viewport: { width: 1366, height: 620 } }) // a 1366×768 monitor minus the browser's own bars
test.describe.configure({ mode: 'serial', timeout: 90_000 })

test.beforeAll(async ({ baseURL }) => {
  await setStock(baseURL ?? '', 'CHL', { Biotrue: 50, Polaroid: 20 })
  api = await adminApi(baseURL ?? '')
  const get = async (url: string, params = {}): Promise<unknown> =>
    (await api.get(`/api/v1${url}`, { params })).json()
  const branch = ((await get('/branches')) as { id: string; code: string }[]).find((b) => b.code === 'CHL')?.id
  const register = (
    (await get('/pos/registers', { branch_id: branch })) as {
      id: string
      methods: { id: string; type: string; is_active: boolean }[]
    }[]
  )[0]
  cash = register?.methods.find((m) => m.type === 'cash' && m.is_active)?.id ?? ''
  const open = (await get('/pos/sessions', { register_id: register?.id, status: 'open' })) as { items: { id: string }[] }
  session = open.items[0]?.id ?? ''
  if (!session) {
    const r = await api.post('/api/v1/pos/sessions', { data: { register_id: register?.id, opening_cash: '100000' } })
    session = ((await r.json()) as { id: string }).id
  }
  const first = async (url: string, q: string) =>
    ((await get(url, { q })) as { items: { id: string }[] }).items[0]?.id ?? ''
  customer = await first('/customers', 'Gulnora')
  for (const q of ['Biotrue', 'Polaroid']) variants[q] = await first('/catalog/variants', q)
})

test.afterAll(() => api.dispose())

async function post(url: string, data: unknown): Promise<Order> {
  const r = await api.post(`/api/v1/pos/orders${url}`, { data })
  expect(r.ok(), await r.text()).toBeTruthy()
  return (await r.json()) as Order
}

const draft = (lines: [string, string][]) =>
  post('', {
    session_id: session,
    customer_id: customer,
    lines: lines.map(([q, qty]) => ({ variant_id: variants[q], qty })),
  })

const preorder = async () =>
  post(`/${(await draft([['Polaroid', '1']])).id}/deposit`, { session_id: session, method_id: cash, amount: '50000' })

const paid = async (lines: [string, string][]) => {
  const o = await draft(lines)
  return post(`/${o.id}/pay`, { session_id: session, payments: [{ method_id: cash, amount: o.amount_total }] })
}

const read = async (id: string) => (await (await api.get(`/api/v1/pos/orders/${id}`)).json()) as Order

async function pickOrder(page: Page, number: string) {
  await page.getByLabel(/^Qidirish: raqam/).fill(number)
  await page.getByRole('list', { name: 'Buyurtmalar' }).getByRole('button', { name: number }).click()
  const detail = page.getByRole('article')
  await expect(detail.getByRole('heading', { name: number })).toBeVisible()
  return detail
}

async function openOrder(page: Page, number: string) {
  await login(page, 'manager')
  await page.goto('/pos')
  await page.getByRole('tab', { name: 'Buyurtmalar' }).click()
  return pickOrder(page, number)
}

const notice = (page: Page, text: string | RegExp) =>
  page.getByRole('article').getByRole('status').filter({ hasText: text })

test("oldindan buyurtma: amallar scroll'siz ko'rinadi; depozit, keyin F1 va F10 bilan qolgani", async ({ page }) => {
  const o = await preorder()
  const detail = await openOrder(page, o.number)
  for (const name of ["Qolganini to'lash va berish", "Depozit qo'shish", 'Tayyor', 'Bekor qilish'])
    await expect(detail.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 })

  await detail.getByRole('button', { name: "Depozit qo'shish" }).click()
  const deposit = page.getByRole('dialog', { name: "Depozit qo'shish" })
  await expect(deposit.getByRole('button', { name: 'Depozitni olish' })).toBeInViewport({ ratio: 1 })
  await deposit.getByLabel("Depozit (so'm)").fill('30 000')
  await deposit.getByRole('button', { name: 'Depozitni olish' }).click()
  await expect(deposit).toBeHidden()
  await expect(notice(page, 'Depozit qabul qilindi')).toBeInViewport()
  expect(Number((await read(o.id)).deposit_total)).toBe(80_000)

  await detail.getByRole('button', { name: "Qolganini to'lash va berish" }).click()
  const submit = page.getByRole('dialog', { name: "Qolgan summani to'lash" }).getByRole('button', { name: "To'lash" })
  await page.keyboard.press('F10') // nothing chosen yet: must not pay
  await expect(submit).toBeDisabled()
  await page.keyboard.press('F1')
  await expect(submit).toBeEnabled()
  await expect(submit).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('F10')
  await expect(submit).toBeHidden()
  await expect(notice(page, "To'landi")).toBeInViewport()
  expect((await read(o.id)).status).toBe('paid')

  const receipt = detail.getByRole('button', { name: /chek/i })
  await expect(receipt).toHaveCount(1) // one button for one receipt
  const opened = page.context().waitForEvent('page') // no print agent on the test PC: a tab
  await receipt.click()
  const tab = await opened
  await tab.waitForURL(`**/pos/orders/${o.id}/receipt`)
  await tab.close()
})

test('oldindan buyurtmani bekor qilish: Ortga va Escape hech narsa qilmaydi, keyin depozit qaytadi', async ({ page }) => {
  const o = await preorder()
  const detail = await openOrder(page, o.number)
  const open = detail.getByRole('button', { name: 'Bekor qilish', exact: true })
  const dialog = page.getByRole('dialog', { name: 'Buyurtmani bekor qilish' })
  await open.click()
  await expect(dialog).toContainText("50 000 so'm")
  await dialog.getByRole('button', { name: 'Ortga' }).click()
  await expect(dialog).toBeHidden()
  await open.click()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  expect((await read(o.id)).status).toBe('preorder_open')

  await open.click()
  await dialog.getByRole('button', { name: 'Bekor qilish va depozitni qaytarish' }).click()
  await expect(notice(page, 'Bekor qilindi, depozit qaytarildi')).toBeInViewport()
  expect((await read(o.id)).status).toBe('cancelled')
  await expect(detail.getByRole('button', { name: /chek/i })).toHaveCount(0) // must not look like a paid one
})

test('qaytarish: soni tugmalar bilan, sabab bir bosishda; qisman, keyin qolgani', async ({ page }) => {
  const o = await paid([['Biotrue', '3'], ['Polaroid', '1']])
  const detail = await openOrder(page, o.number)
  const open = detail.getByRole('button', { name: 'Qaytarish', exact: true }).first()
  await open.click()
  const dialog = page.getByRole('dialog', { name: 'Qaytarish', exact: true })
  const submit = dialog.getByRole('button', { name: 'Qaytarish', exact: true })
  await expect(submit).toBeInViewport({ ratio: 1 })
  await expect(submit).toBeDisabled()
  const plus = dialog.getByRole('button', { name: /Biotrue.*: oshirish/ })
  for (let i = 0; i < 3; i++) await plus.click()
  await expect(plus).toBeDisabled() // no more than was sold
  await dialog.getByRole('button', { name: /Biotrue.*: kamaytirish/ }).click()
  await expect(dialog.getByLabel(/Biotrue.*: qaytariladigan soni/)).toHaveValue('2')
  await expect(submit).toBeDisabled() // the reason is required
  await dialog.getByRole('button', { name: 'Nuqsoni bor' }).click()
  await submit.click()
  await answerConfirm(page, false) // "no" keeps the form as it was filled in
  await expect(dialog.getByLabel('3. Sabab')).toHaveValue('Nuqsoni bor')
  await submit.click()
  await answerConfirm(page)
  await expect(notice(page, /Qaytarish rasmiylashtirildi: R/)).toBeInViewport()
  await expect(detail).toContainText('Qaytarilgan: 2')
  await expect(detail.getByRole('button', { name: 'Qaytarish chekini chop etish' })).toBeInViewport({ ratio: 1 })
  await expect(detail.getByRole('button', { name: 'Chekni chop etish' })).toBeInViewport({ ratio: 1 }) // the sale's own

  await open.click()
  await dialog.getByRole('button', { name: 'Hammasini qaytarish' }).click()
  await expect(dialog.getByLabel(/Biotrue.*: qaytariladigan soni/)).toHaveValue('1')
  await dialog.getByLabel('3. Sabab').fill('Qolgani ham')
  await submit.click()
  await answerConfirm(page)
  await expect(dialog).toBeHidden()
  await expect(open).toHaveCount(0) // nothing left to return
})

test("qaytarib, qayta sotish: savatga tushadi; boshqa bo'limda F10 uni to'lab yubormaydi", async ({ page }) => {
  const o = await paid([['Biotrue', '1']])
  const detail = await openOrder(page, o.number)
  await detail.getByRole('button', { name: 'Qaytarib, qayta sotish' }).click()
  // a slow customer answer must not leave the cart without its customer (or change it after "To'lovga o'tish")
  await page.route(`**/api/v1/customers/${customer}`, async (route) => {
    await new Promise((r) => setTimeout(r, 1000))
    await route.continue()
  })
  const dialog = page.getByRole('dialog', { name: 'Qaytarib, qayta sotish' })
  await expect(dialog.getByLabel(/Biotrue.*: qaytariladigan soni/)).toHaveValue('1') // the only piece is chosen
  await dialog.getByRole('button', { name: 'Xato urilgan' }).click()
  await dialog.getByRole('button', { name: 'Qaytarish va savatga yuklash' }).click()
  await answerConfirm(page)
  await expect(page.getByRole('tab', { name: 'Sotuv' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByLabel(/Biotrue.*: soni/)).toHaveValue('1')

  // the new sale is one key away from being paid; that key belongs to the Sale tab only
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await page.getByRole('button', { name: /^Naqd/ }).click()
  await expect(page.getByRole('button', { name: "To'lash" })).toBeEnabled()
  const number = /\((S-[^)]+)\)/.exec((await page.getByText(/^Jami \(S-/).textContent()) ?? '')?.[1] ?? ''
  expect(number).not.toBe('')
  await page.getByRole('tab', { name: 'Buyurtmalar' }).click()
  await page.keyboard.press('F10')
  await page.waitForTimeout(1500)
  await pickOrder(page, number)
  await expect(detail).toContainText('Qoralama') // still unpaid

  await detail.getByRole('button', { name: "To'lash" }).click()
  const pay = page.getByRole('dialog', { name: "Qoralamani to'lash" })
  await pay.getByRole('button', { name: /^Naqd/ }).click()
  await pay.getByRole('button', { name: "To'lash" }).click()
  await expect(notice(page, "To'landi")).toBeInViewport()
})

test("sotuvdan keyin: P chekni ochadi, boshqa bo'limda ochmaydi; Enter yangi sotuv boshlaydi", async ({ page }) => {
  await login(page, 'cashier')
  await page.goto('/pos')
  const search = page.getByLabel('Mahsulot: shtrix-kod (Enter) yoki nom')
  await search.fill('Polaroid')
  await page.getByRole('listbox', { name: 'Topilgan mahsulotlar' }).getByRole('option').first().click()
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await page.getByRole('button', { name: /^Naqd/ }).click()
  await page.keyboard.press('F10')
  await expect(page.getByRole('button', { name: 'Yangi sotuv' })).toBeFocused()

  const opened = page.context().waitForEvent('page')
  await page.keyboard.press('p')
  const tab = await opened
  await tab.waitForURL(/\/receipt$/)
  await tab.close()
  await expect(search).toHaveValue('')

  await page.getByRole('tab', { name: 'Buyurtmalar' }).click()
  await page.keyboard.press('p')
  await page.waitForTimeout(1500)
  expect(page.context().pages()).toHaveLength(1)

  await page.getByRole('tab', { name: 'Sotuv' }).click()
  await page.getByRole('button', { name: 'Yangi sotuv' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText("Savat bo'sh")).toBeVisible()
  await expect(search).toBeFocused() // ready for the next scan
})

test("ma'lumotni o'zgartirish: eskiroq bo'sh retsept ham chiqadi, ishlatilganlari chiqmaydi", async ({ page }) => {
  const o = await paid([['Biotrue', '1']])
  const used = Array.from({ length: 6 }, (_, i) => ({ day: `2026-12-${20 - i}`, sph: '-3.00', order: true }))
  await fakeExams(page, [...used, { day: '2026-11-02', sph: '-2.25' }])
  const detail = await openOrder(page, o.number)
  await detail.getByRole('button', { name: "Ma'lumotni o'zgartirish" }).click()
  const group = page.getByRole('dialog').getByRole('group', { name: 'Retseptlar' })
  await expect(group.getByRole('checkbox')).toHaveCount(1)
  await expect(group.getByRole('checkbox', { name: 'EX-SINOV-7 · 2 Noyabr 2026 · OD -2,25/-0,50 · OS -1,75' })).toBeEnabled()
})
