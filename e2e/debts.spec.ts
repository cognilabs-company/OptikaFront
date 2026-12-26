import { type APIRequestContext, expect, type Page, test } from '@playwright/test'

import { adminApi, answerConfirm, login, logout, menu, setStock } from './helpers'

const SPA = { 'X-Requested-With': 'XMLHttpRequest' }

/** The till with an open shift (opened here when it is closed). */
async function openPos(page: Page) {
  await menu(page).getByRole('link', { name: 'Kassa' }).click()
  const open = page.getByRole('button', { name: 'Smenani ochish' })
  const sale = page.getByRole('tab', { name: 'Sotuv' })
  await expect(open.or(sale)).toBeVisible({ timeout: 20_000 })
  if (await open.isVisible()) {
    await page.getByLabel("Boshlang'ich naqd (so'm)").fill('100 000')
    await open.click()
    const ask = page.getByRole('alertdialog')
    await expect(ask.or(sale)).toBeVisible()
    if (await ask.isVisible()) await answerConfirm(page)
  }
  await expect(sale).toBeVisible()
}

async function post<T>(api: APIRequestContext, path: string, data: unknown): Promise<T> {
  const r = await api.post(`/api/v1${path}`, { headers: SPA, data })
  expect(r.ok(), await r.text()).toBeTruthy()
  return (await r.json()) as T
}

/** A new customer who took goods on credit at the open till of the logged-in user. */
async function creditSale(page: Page, baseURL: string, same?: { name: string; customer: string }) {
  const n = String(Date.now()).slice(-7)
  const name = same?.name ?? `E2E Qarzdor ${n}`
  const admin = await adminApi(baseURL)
  const customer = same
    ? { id: same.customer }
    : await post<{ id: string }>(admin, '/customers', { full_name: name, phone: `+99893${n}`, credit_limit: '5000000' })
  await admin.dispose()
  const api = page.request
  const [reg] = (await (await api.get('/api/v1/pos/registers')).json()) as { id: string; methods: { id: string; type: string }[] }[]
  const method = (type: string) => reg?.methods.find((m) => m.type === type)?.id ?? ''
  const session = ((await (
    await api.get('/api/v1/pos/sessions', { params: { register_id: reg?.id ?? '', status: 'open', limit: 1 } })
  ).json()) as { items: { id: string }[] }).items[0]?.id
  const item = ((await (await api.get('/api/v1/catalog/variants', { params: { q: 'Biotrue' } })).json()) as { items: { id: string }[] })
    .items[0]?.id
  const order = await post<{ id: string; number: string; amount_total: string }>(api, '/pos/orders', {
    session_id: session,
    customer_id: customer.id,
    lines: [{ variant_id: item, qty: '1' }],
  })
  await post(api, `/pos/orders/${order.id}/pay`, {
    session_id: session,
    payments: [{ method_id: method('credit'), amount: order.amount_total }],
  })
  const payDebt = (amount: string) =>
    post(api, `/pos/customers/${customer.id}/pay-debt`, { session_id: session, method_id: method('cash'), amount, order_id: order.id })
  return { name, customer: customer.id, order, payDebt }
}

/** 69000 -> "69\s000": sums are shown with a non-breaking space. */
const digits = (t: string | number) => String(Math.round(Number(t))).replace(/\B(?=(\d{3})+$)/g, '\\s')

test.beforeAll(async ({ baseURL }) => {
  await setStock(baseURL ?? '', 'CHL', { Biotrue: 50 })
})

test("a debtor of another branch is found at this till and pays here; that branch's orders stay closed", async ({ page, baseURL }) => {
  await login(page, 'cashier') // sells on credit in Chilonzor
  await openPos(page)
  const { name, order } = await creditSale(page, baseURL ?? '')
  await logout(page)

  await login(page, 'cashierSam')
  await openPos(page)
  await page.getByRole('tab', { name: 'Mijozlar' }).click()
  await page.getByLabel('Qidiruv: ism yoki telefon').fill(name)
  const row = page.getByRole('row', { name: new RegExp(name) })
  await expect(row).toContainText('Xarid qilgan: Chilonzor')
  await expect(row).toContainText(new RegExp(digits(order.amount_total)))
  await expect(row.getByRole('button', { name, exact: true })).toHaveCount(0)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debts-1.png` })

  await row.getByRole('button', { name: `${name}: qarzni to'lash` }).click()
  const box = page.getByRole('dialog', { name: "Qarz to'lovi" })
  await box.getByRole('button', { name: /^Naqd/ }).click()
  await box.getByRole('textbox', { name: /^Naqd/ }).fill('1 000')
  await box.getByRole('button', { name: /qabul qilish/i }).click()
  await expect(box.getByText("Qarz to'lovi qabul qilindi")).toBeVisible()
  await box.getByRole('button', { name: 'Tayyor' }).click()
  await expect(row).toContainText(new RegExp(digits(Number(order.amount_total) - 1000)))
})

test('what is left of the debt goes down on the order itself, and a paid debt is refunded in money', async ({ page, baseURL }) => {
  await login(page, 'manager')
  await openPos(page)
  const { customer, order, payDebt } = await creditSale(page, baseURL ?? '')
  const total = Number(order.amount_total)
  const line = page.getByRole('row', { name: new RegExp(order.number) })
  const left = line.getByRole('cell').last()
  const openPurchases = async () => {
    await page.goto(`/customers/${customer}`)
    await page.getByRole('tab', { name: 'Xaridlar' }).click()
  }

  await payDebt('1000')
  await openPurchases()
  await expect(left).toHaveText(new RegExp(`^${digits(total - 1000)}\\s`))
  await payDebt(String(total - 1000))
  await openPurchases()
  await expect(left).toHaveText(/^0\s/)
  await expect(line).toContainText(new RegExp(digits(total))) // the sum sold on credit is still there
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debts-2.png` })

  await openPos(page)
  await page.getByRole('tab', { name: 'Buyurtmalar' }).click()
  await page.getByLabel('Qidirish: raqam, mijoz yoki telefon').fill(order.number)
  await page.getByRole('list', { name: 'Buyurtmalar' }).getByRole('button', { name: new RegExp(order.number) }).click()
  const detail = page.getByRole('article')
  await expect(detail.getByText("Qarz qoldig'i").locator('..')).toContainText(/i0\s/)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debts-3.png` })
  await detail.getByRole('button', { name: 'Qaytarish', exact: true }).click()
  const form = detail.getByRole('form', { name: 'Qaytarish' })
  await expect(form).toBeVisible()
  await expect(form.getByText('Qarzga sotilgan:')).toHaveCount(0) // nothing is owed any more: all of it is paid out
  await form.getByRole('button', { name: 'Hammasini qaytarish' }).or(form.getByRole('button', { name: 'Tozalash' })).waitFor()
  await expect(form.getByText('Taxminan qaytariladi').locator('..')).toContainText(new RegExp(digits(total)))
})

test('a refund while the customer owes for another order: what goes to the debt and what is handed over', async ({ page, baseURL }) => {
  await login(page, 'manager')
  await openPos(page)
  const first = await creditSale(page, baseURL ?? '')
  const second = await creditSale(page, baseURL ?? '', first)
  const total = Number(second.order.amount_total)
  await second.payDebt(String(total))
  await first.payDebt(String(total - 30_000)) // 30 000 is still owed for the first one

  await page.getByRole('tab', { name: 'Buyurtmalar' }).click()
  await page.getByLabel('Qidirish: raqam, mijoz yoki telefon').fill(second.order.number)
  await page.getByRole('list', { name: 'Buyurtmalar' }).getByRole('button', { name: new RegExp(second.order.number) }).click()
  const detail = page.getByRole('article')
  await detail.getByText(/^To'lovlar \(2\)/).click()
  await expect(detail.getByText(/^Qarzga yozildi · /)).toBeVisible() // not "a payment"
  await detail.getByRole('button', { name: 'Qaytarish', exact: true }).click()
  const form = detail.getByRole('form', { name: 'Qaytarish' })
  await expect(form.getByText('Mijozga beriladi').locator('..')).toContainText(new RegExp(`${digits(total - 30_000)}\\s`))
  await expect(form.getByText('Qarzdan ayiriladi:')).toContainText(/30\s000/)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debts-9.png` })
  await form.getByLabel('Sabab').fill("O'lcham mos kelmadi")
  await form.getByRole('button', { name: 'Qaytarish', exact: true }).click()
  await expect(page.getByRole('alertdialog')).toContainText(/Qarzdan ayiriladi: ~30\s000/)
  await answerConfirm(page)
  // the server's own figures: the same as was promised
  await expect(detail.getByRole('status').filter({ hasText: 'Qaytarish rasmiylashtirildi' })).toContainText(
    new RegExp(`Qarzdan ayirildi: 30\\s000\\sso'm, mijozga beriladi: ${digits(total - 30_000)}\\sso'm`),
  )
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debts-10.png` })
})

test('two orders on credit: the money goes to the one that was picked, and stays in its history', async ({ page, baseURL }) => {
  await login(page, 'manager')
  await openPos(page)
  const first = await creditSale(page, baseURL ?? '')
  const second = await creditSale(page, baseURL ?? '', first)
  const total = Number(second.order.amount_total)

  // the customer's page: both orders are listed, and the money can be taken right there
  await page.goto(`/customers/${first.customer}`)
  await page.getByRole('tab', { name: 'Qarz' }).click()
  const unpaid = page.getByRole('region', { name: 'Qarzga olingan buyurtmalar' })
  await expect(unpaid.locator('tbody tr')).toHaveCount(2)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debts-4.png` })
  await unpaid.getByRole('button', { name: "Qarz to'lovini qabul qilish" }).click()

  const box = page.getByRole('dialog', { name: "Qarz to'lovi" })
  const take = box.getByRole('button', { name: /qabul qilish/i })
  await expect(box.getByText("Qaysi buyurtma uchun to'layotganini tanlang")).toBeVisible() // nothing is guessed
  await expect(box.getByRole('button', { name: new RegExp(first.order.number) })).toHaveText(/\d+ [A-Z][a-z]+, \d\d:\d\d · Chilonzor/)
  await expect(take).toBeDisabled()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debts-5.png` })
  await box.getByRole('button', { name: /^Naqd/ }).click() // the method may come first: it waits for the order
  const cash = box.getByRole('textbox', { name: /^Naqd/ })
  await expect(cash).toHaveValue('')
  await expect(take).toBeDisabled()
  await box.getByRole('button', { name: new RegExp(second.order.number) }).click() // the newer one
  await expect(cash).toHaveValue(new RegExp(`^${digits(total)}$`)) // what that order owes, not both
  await cash.fill(String(total + 1000))
  await expect(take).toBeDisabled()
  await cash.fill('5 000')
  await box.getByRole('button', { name: /^Karta/ }).click()
  await box.getByRole('textbox', { name: /^Karta/ }).fill('2 000')
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debts-6.png` })
  await take.click()
  const done = box.getByRole('status')
  await expect(done).toContainText("Qarz to'lovi qabul qilindi")
  await expect(done).toContainText(second.order.number)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debts-7.png` })
  await box.getByRole('button', { name: 'Tayyor' }).click()

  const left = (number: string) => unpaid.getByRole('row', { name: new RegExp(number) }).getByRole('cell').last()
  await expect(left(second.order.number)).toHaveText(new RegExp(`^${digits(total - 7000)}\\s`))
  await expect(left(first.order.number)).toHaveText(new RegExp(`^${digits(first.order.amount_total)}\\s`))

  // the order itself keeps both payments
  await openPos(page)
  await page.getByRole('tab', { name: 'Buyurtmalar' }).click()
  await page.getByLabel('Qidirish: raqam, mijoz yoki telefon').fill(second.order.number)
  await page.getByRole('list', { name: 'Buyurtmalar' }).getByRole('button', { name: new RegExp(second.order.number) }).click()
  const detail = page.getByRole('article')
  await detail.getByText(/^To'lovlar \(3\)/).click()
  await expect(detail.getByText(/Qarz to'lovi, Naqd/).locator('..')).toContainText(/5\s000/)
  await expect(detail.getByText(/Qarz to'lovi, Karta/).locator('..')).toContainText(/2\s000/)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debts-8.png` })
})
