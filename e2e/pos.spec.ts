import { expect, type Page, test } from '@playwright/test'

import { adminApi, answerConfirm, catchPrints, fakeExams, login, logout, manyProducts, menu, pick, setCreditHeadroom, setStock, stockQty, sum } from './helpers'

interface Variant {
  id: string
  name: string
  barcode: string | null
}

async function variant(page: Page, q: string): Promise<Variant> {
  const r = await page.request.get('/api/v1/catalog/variants', { params: { q } })
  expect(r.ok()).toBeTruthy()
  const v = ((await r.json()) as { items: Variant[] }).items[0]
  if (!v) throw new Error(`variant not found: ${q}`)
  return v
}

/** Kassa page with an open session (opens one with 100 000 if needed). */
async function openPos(page: Page) {
  await menu(page).getByRole('link', { name: 'Kassa' }).click()
  const openBtn = page.getByRole('button', { name: 'Smenani ochish' })
  const sale = page.getByRole('tab', { name: 'Sotuv' })
  await expect(openBtn.or(sale)).toBeVisible({ timeout: 20_000 }) // the first load on a slow PC
  if (await openBtn.isVisible()) {
    await page.getByLabel("Boshlang'ich naqd (so'm)").fill('100 000')
    await openBtn.click()
    // not the sum the last shift was closed with: asked once more
    const ask = page.getByRole('alertdialog')
    await expect(ask.or(sale)).toBeVisible()
    if (await ask.isVisible()) await answerConfirm(page)
  }
  await expect(sale).toBeVisible()
}

const search = (page: Page) => page.getByLabel('Mahsulot: shtrix-kod (Enter) yoki nom')
const cart = (page: Page) => page.getByRole('table')
const row = (page: Page, name: RegExp) => cart(page).getByRole('row', { name })

async function addByName(page: Page, q: string, name: RegExp) {
  await search(page).fill(q)
  await page.getByRole('listbox', { name: 'Topilgan mahsulotlar' }).getByRole('option', { name }).click()
  await expect(row(page, name)).toBeVisible()
}

test.describe.configure({ mode: 'serial' })

// known stock before the suite: repeatable runs, and an exact "not enough stock" case
test.beforeAll(async ({ baseURL }) => {
  await setStock(baseURL ?? '', 'CHL', {
    'Ray-Ban': 20,
    Biotrue: 50,
    Kids: 20,
    Polaroid: 20,
    Silhouette: 2,
    Acuvue: 20,
  })
  await setCreditHeadroom(baseURL ?? '', 'Timur', 1_000_000)
  await setCreditHeadroom(baseURL ?? '', 'Akmal', 100_000)
})

const MONTH = /^(Yanvar|Fevral|Mart|Aprel|May|Iyun|Iyul|Avgust|Sentabr|Oktabr|Noyabr|Dekabr) \d{4}$/

test.beforeEach(async ({ page }) => {
  await login(page, 'cashier')
  await openPos(page)
})

test('naqd sotuv: nom va skaner bilan qo\'shish, soni, chegirma, qaytim, chek', async ({ page }) => {
  await search(page).fill('Ray-Ban')
  await expect(page.getByRole('listbox', { name: 'Topilgan mahsulotlar' })).toContainText('qoldiq:')
  await addByName(page, 'Ray-Ban', /Ray-Ban RB5154/)

  const bio = await variant(page, 'Biotrue')
  expect(bio.barcode).toBeTruthy()
  for (let i = 0; i < 2; i++) {
    await search(page).fill(bio.barcode ?? '')
    await search(page).press('Enter')
    await expect(page.getByText(`Savatga qo'shildi: ${bio.name}`)).toBeVisible()
  }
  await expect(page.getByLabel(`${bio.name}: soni`)).toHaveValue('2') // scanned twice = qty 2
  await page.getByLabel(`${bio.name}: soni`).fill('3')

  await search(page).fill('0000000000000')
  await search(page).press('Enter')
  await expect(page.getByRole('alert')).toContainText('topilmadi')

  await page.getByLabel(/Ray-Ban RB5154: chegirma foizi/).fill('5')
  // 1 250 000 × 0.95 + 95 000 × 3 = 1 472 500
  await expect(page.getByText('Jami (taxminiy)').locator('../..')).toContainText("1 472 500 so'm")

  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  const due = page.getByText(/^Jami \(S-/).locator('..')
  await expect(due).toContainText("1 472 500 so'm") // the server's total equals the preview
  await expect(page.getByText("Yana 1 472 500 so'm to'lanishi kerak")).toBeVisible()
  await expect(page.getByRole('button', { name: "To'lash" })).toBeDisabled()

  await page.getByRole('button', { name: /^Naqd/ }).click()
  await page.getByLabel('Naqd', { exact: true }).fill('1 500 000')
  await expect(page.getByText('Qaytim').locator('..')).toContainText("27 500 so'm")
  await page.getByRole('button', { name: "To'lash" }).click()

  const done = page.getByRole('status').filter({ hasText: "To'landi" })
  await expect(done).toContainText("27 500 so'm")
  const opened = page.context().waitForEvent('page') // no print agent on the test PC: the receipt opens in a tab
  await page.getByRole('button', { name: 'Chekni chop etish' }).click()
  const tab = await opened
  await tab.waitForURL(/\/receipt$/)
  const receipt = await page.request.get(tab.url())
  await tab.close()
  expect(receipt.status()).toBe(200)
  expect(await receipt.text()).toContain('Ray-Ban')
  expect(receipt.headers()['content-security-policy']).toContain("default-src 'none'")

  await page.getByRole('button', { name: 'Yangi sotuv' }).click()
  await expect(page.getByText("Savat bo'sh")).toBeVisible()
  await expect(search(page)).toBeFocused() // ready for the next scan
})

test('qarz mijozsiz bo\'lmaydi; aralash to\'lov: karta + qarz', async ({ page }) => {
  await addByName(page, 'Kids', /Kids-01/)
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await expect(page.getByRole('button', { name: /^Qarz(?! to)/ })).toBeDisabled()
  await expect(page.getByText('Mijoz kerak')).toBeVisible()
  await expect(page.getByRole('button', { name: "To'lash" })).toBeDisabled()

  // choosing a customer changes the sale: the draft must be re-saved before paying
  await page.getByLabel(/Mijoz \(ixtiyoriy\)/).fill('Timur')
  await page.getByRole('list', { name: 'Topilgan mijozlar' }).getByRole('button', { name: /Timur Rasulov/ }).click()
  await expect(page.getByRole('button', { name: "To'lovga o'tish" })).toBeVisible()
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()

  await page.getByRole('button', { name: /^Karta/ }).click()
  await page.getByLabel('Karta (Uzcard/Humo)', { exact: true }).fill('150000')
  await page.getByRole('button', { name: /^Qarz(?! to)/ }).click()
  await expect(page.getByLabel('Qarz', { exact: true })).toHaveValue('200 000')
  await page.getByRole('button', { name: "To'lash" }).click()
  const done = page.getByRole('status').filter({ hasText: "To'landi" })
  await expect(done.getByText('Qarzga', { exact: true }).locator('..')).toContainText("200 000 so'm")
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()
})

test('karta bilan aniq to\'lov qaytimsiz o\'tadi; ortiqcha karta to\'lovi taqiqlanadi', async ({ page }) => {
  await addByName(page, 'Polaroid', /Polaroid/)
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await page.getByRole('button', { name: /^Karta/ }).click()
  await page.getByLabel('Karta (Uzcard/Humo)', { exact: true }).fill('900000')
  await expect(page.getByText("Ortiqcha to'lov faqat naqd puldan qaytim bo'lishi mumkin")).toBeVisible()
  await page.getByLabel('Karta (Uzcard/Humo)', { exact: true }).fill('890 000')
  await expect(page.getByText('Qaytim')).toHaveCount(0)
  await page.getByRole('button', { name: "To'lash" }).click()
  await expect(page.getByRole('status').filter({ hasText: "To'landi" })).toBeVisible()
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()
})

test("chegirma limitsiz ishlaydi, noto'g'ri soni to'lovga o'tkazmaydi", async ({ page }) => {
  await addByName(page, 'Silhouette', /Silhouette/)
  await page.getByLabel(/Silhouette 5500: chegirma foizi/).fill('15')
  await expect(page.getByRole('button', { name: "To'lovga o'tish" })).toBeEnabled()
  await page.getByLabel(/Silhouette 5500: soni/).fill('0')
  await expect(page.getByRole('button', { name: "To'lovga o'tish" })).toBeDisabled()
  await page.getByLabel(/Silhouette 5500: soni/).fill('1')
  await expect(page.getByRole('button', { name: "To'lovga o'tish" })).toBeEnabled()
  await page.getByRole('button', { name: /Silhouette 5500: o'chirish/ }).click()
  await expect(page.getByText("Savat bo'sh")).toBeVisible()
})

test("chegirma summa bilan: so'm, yakuniy summa va chekdan umumiy chegirma", async ({ page }) => {
  await addByName(page, 'Acuvue', /Acuvue Oasys/)
  // 20 000 off a 320 000 item: the % and the final sum follow
  await page.getByLabel(/Acuvue Oasys.*: chegirma summasi/).fill('20 000')
  await expect(page.getByLabel(/Acuvue Oasys.*: chegirma foizi/)).toHaveValue('6,25')
  await expect(page.getByLabel(/Acuvue Oasys.*: yakuniy summa/)).toHaveValue('300 000')
  // "sell it for 310 000": the sum off becomes 10 000
  await page.getByLabel(/Acuvue Oasys.*: yakuniy summa/).fill('310 000')
  await expect(page.getByLabel(/Acuvue Oasys.*: chegirma summasi/)).toHaveValue('10 000')
  await expect(page.getByText('Jami (taxminiy)').locator('../..')).toContainText("310 000 so'm")

  // a discount on the whole receipt is spread over the lines: 415 000 − 15 000 = 400 000
  await addByName(page, 'Biotrue', /Biotrue/)
  await page.getByLabel('Umumiy chegirma summasi').fill('15 000')
  await expect(page.getByText(/Chegirma 15\s000\sso'm \(3,6%\), jami 400\s000\sso'm/)).toBeVisible()
  await page.getByRole('button', { name: "Qo'llash" }).click()
  await expect(page.getByText('Jami (taxminiy)').locator('../..')).toContainText("400 000 so'm")

  // the server agrees to the tiyin (sums are sent as sums, not rounded percentages)
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await expect(page.getByText(/^Jami \(S-/).locator('..')).toContainText("400 000 so'm")
  await page.getByRole('button', { name: /^Naqd/ }).click()
  await page.getByLabel('Naqd', { exact: true }).fill('400 000')
  await page.getByRole('button', { name: "To'lash" }).click()
  await expect(page.getByRole('status').filter({ hasText: "To'landi" })).toBeVisible()
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()
})

test("kassada yangi mijoz: qidiruvdan qo'shiladi va savatga biriktiriladi", async ({ page }) => {
  const phone = `+99890${String(Date.now()).slice(-7)}`
  await page.getByLabel(/Mijoz \(ixtiyoriy\)/).fill(phone)
  await expect(page.getByText('Mijoz topilmadi')).toBeVisible()
  await page.getByRole('button', { name: 'Yangi', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Yangi mijoz' })
  await expect(dialog.getByLabel('Telefon', { exact: true })).toHaveValue(phone.replace(/^\+998(..)(...)(..)(..)$/, '$1 $2 $3 $4')) // what was searched for
  await dialog.getByLabel('F.I.Sh.').fill("E2E Ko'chadan Kelgan")
  await dialog.getByRole('button', { name: 'Saqlash' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText("E2E Ko'chadan Kelgan", { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Olib tashlash' }).click()
})

test('qoldiq yetmasa: ogohlantirish, server sotuvni rad etadi', async ({ page }) => {
  await addByName(page, 'Silhouette', /Silhouette/)
  await page.getByLabel(/Silhouette 5500: soni/).fill('3') // only 2 in stock
  await expect(row(page, /Silhouette/)).toContainText('Omborda faqat 2 ta bor')
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await page.getByRole('button', { name: /^Naqd/ }).click()
  await page.getByRole('button', { name: "To'lash" }).click()
  await expect(page.getByRole('alert')).toContainText('Qoldiq yetarli emas')
  // the cashier fixes the qty: the stale draft is rewritten, then the sale goes through
  await page.getByLabel(/Silhouette 5500: soni/).fill('2')
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await expect(page.getByLabel('Naqd', { exact: true })).toHaveValue(/^4\s800\s000$/) // still chosen, for the new sum
  await page.getByRole('button', { name: "To'lash" }).click()
  await expect(page.getByRole('status').filter({ hasText: "To'landi" })).toContainText("4 800 000 so'm")
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()
})

test('qoralamadan keyin savat o\'zgarsa, yangi summa bilan qayta saqlanadi', async ({ page }) => {
  await addByName(page, 'Biotrue', /Biotrue/)
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await expect(page.getByText(/^Jami \(S-/).locator('..')).toContainText("95 000 so'm")
  await page.getByLabel(/Biotrue eritma 300 ml: soni/).fill('2')
  await page.getByRole('button', { name: "To'lovga o'tish" }).click() // PATCH of the same draft
  await expect(page.getByText(/^Jami \(S-/).locator('..')).toContainText("190 000 so'm")
  await page.getByRole('button', { name: /^Naqd/ }).click()
  await page.getByRole('button', { name: "To'lash" }).click()
  await expect(page.getByRole('status').filter({ hasText: "To'landi" })).toContainText("190 000 so'm")
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()
})

test("to'lov usuli tanlangach savat o'zgarsa, usul saqlanadi va yangi summani oladi", async ({ page }) => {
  const pay = page.getByRole('button', { name: "To'lovga o'tish" })
  const methods = page.getByRole('group', { name: "To'lov usullari" })
  const cash = methods.getByRole('button', { name: /^Naqd/ })
  const card = methods.getByRole('button', { name: /^Karta/ })
  const qty = page.getByLabel(/Biotrue eritma 300 ml: soni/)
  await addByName(page, 'Biotrue', /Biotrue/)
  await pay.click()
  await cash.click()
  await qty.fill('2')
  await pay.click()
  await expect(cash).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Naqd', { exact: true })).toHaveValue(/^190\s000$/)

  // two methods: the first keeps its sum, the last one takes the rest
  await page.getByLabel('Naqd', { exact: true }).fill('50 000')
  await card.click()
  await qty.fill('3')
  await pay.click()
  await expect(page.getByLabel('Naqd', { exact: true })).toHaveValue(/^50\s000$/)
  await expect(page.getByRole('textbox', { name: /^Karta/ })).toHaveValue(/^235\s000$/)

  // a total below the first sum: never an overpayment nobody typed
  await qty.fill('1')
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await expect(page.getByLabel('Naqd', { exact: true })).toHaveValue(/^50\s000$/)
  await expect(page.getByRole('textbox', { name: /^Karta/ })).toHaveValue(/^45\s000$/)
  await page.getByRole('button', { name: "To'lash" }).click()
  await expect(page.getByRole('status').filter({ hasText: "To'landi" })).toContainText("95 000 so'm")
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()

  // the next sale starts with nothing chosen
  await addByName(page, 'Biotrue', /Biotrue/)
  await pay.click()
  await expect(cash).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Sotuvni bekor qilish' }).click()
  await answerConfirm(page)
})

test("kichik monoblok: hamma tablar ko'rinib turadi, oddiy va POS rejimda", async ({ page }) => {
  const strip = page.getByRole('tablist', { name: "Kassa bo'limlari" })
  const fits = async (width: number) => {
    await page.setViewportSize({ width, height: 768 })
    await expect(strip.getByRole('tab')).toHaveCount(5)
    await expect.poll(() => strip.evaluate((el) => el.scrollWidth - el.clientWidth), `${width}px`).toBeLessThanOrEqual(0)
  }
  for (const width of [1024, 1280, 1366]) await fits(width)
  await page.getByRole('button', { name: "POS rejimiga o'tish" }).click()
  for (const width of [1024, 1280, 1366]) await fits(width)
})

test('xizmat (qoldiqsiz) sotiladi; sotuvdan keyin qoldiq kamayadi', async ({ page }) => {
  const ray = await variant(page, 'Ray-Ban')
  const before = await page.request.get('/api/v1/stock/availability', {
    params: { branch_id: await chlId(page), variant_ids: ray.id },
  })
  const qtyBefore = Number(((await before.json()) as Record<string, string>)[ray.id])

  await addByName(page, 'tekshiruvi', /Ko'z tekshiruvi/)
  await addByName(page, 'Ray-Ban', /Ray-Ban RB5154/)
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await page.getByRole('button', { name: /^Naqd/ }).click()
  await page.getByRole('button', { name: "To'lash" }).click()
  await expect(page.getByRole('status').filter({ hasText: "To'landi" })).toContainText("1 300 000 so'm")

  const after = await page.request.get('/api/v1/stock/availability', {
    params: { branch_id: await chlId(page), variant_ids: ray.id },
  })
  expect(Number(((await after.json()) as Record<string, string>)[ray.id])).toBe(qtyBefore - 1)
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()
})

test('PIN bilan kirgan sotuvchi buyurtmada sotuvchi bo\'lib yoziladi', async ({ page }) => {
  await menu(page).getByRole('link', { name: 'Xodim (PIN)' }).click()
  await page.getByRole('list', { name: 'Xodimlar' }).getByRole('button', { name: /Ulug'bek Saidov/ }).click()
  await page.getByLabel("Ulug'bek Saidov: PIN").fill('2222')
  await page.getByRole('button', { name: 'Kirish' }).click()
  await expect(page).toHaveURL(/\/$/) // the PIN switch has finished (previous identity's cache dropped)
  await openPos(page)
  await addByName(page, 'sozlash', /Ramkani sozlash/)
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await page.getByRole('button', { name: /^Naqd/ }).click()
  await page.getByRole('button', { name: "To'lash" }).click()
  const status = page.getByRole('status').filter({ hasText: "To'landi" })
  const number = ((await status.textContent()) ?? '').match(/To'landi: ([A-Z]+-[A-Z]+-\d+)/)?.[1]

  expect(number).toBeTruthy()
  // with the PIN token the cashier screen sees this employee's own orders (no pos.order.read_all)
  const orders = await page.request.get('/api/v1/pos/orders', { params: { q: number ?? '' } })
  const order = ((await orders.json()) as { items: { number: string; seller_id: string }[] }).items.find(
    (o) => o.number === number,
  )
  const emps = await page.request.get('/api/v1/employees', { params: { q: "Ulug'bek" } })
  const ulugbek = ((await emps.json()) as { items: { id: string }[] }).items[0]
  expect(order?.seller_id).toBe(ulugbek?.id)
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()
})

test('xaridor ketdi: sotuvni bekor qilish qoralamani ham bekor qiladi', async ({ page }) => {
  await addByName(page, 'Acuvue', /Acuvue/)
  await page.getByRole('button', { name: "To'lovga o'tish" }).click() // a server draft now exists
  await expect(page.getByText(/^Jami \(S-/)).toBeVisible()
  const number = ((await page.getByText(/^Jami \(S-/).textContent()) ?? '').match(/\(([^)]+)\)/)?.[1]
  await page.getByRole('button', { name: 'Sotuvni bekor qilish' }).click()
  await answerConfirm(page)
  await expect(page.getByText("Savat bo'sh")).toBeVisible()

  const r = await page.request.get('/api/v1/pos/orders', { params: { q: number ?? '' } })
  const order = ((await r.json()) as { items: { number: string; status: string }[] }).items[0]
  expect(order?.status).toBe('cancelled')
})

test("klaviatura: ↓/↑ natijalar bo'ylab yuradi, Enter tanlanganini qo'shadi", async ({ page }) => {
  const box = search(page)
  await box.fill('Ramka')
  const list = page.getByRole('listbox', { name: 'Topilgan mahsulotlar' })
  await expect(list.getByRole('option').nth(1)).toBeVisible() // at least two frames
  await box.press('ArrowDown')
  await box.press('ArrowDown')
  await box.press('ArrowUp')
  const first = list.getByRole('option').first()
  await expect(first).toHaveAttribute('aria-selected', 'true')
  await expect(box).toHaveAttribute('aria-activedescendant', (await first.getAttribute('id')) ?? '')
  const name = (await first.locator('span.font-medium').textContent()) ?? ''
  await box.press('Enter')
  await expect(page.getByText(`Savatga qo'shildi: ${name}`)).toBeVisible()
  await expect(cart(page).getByRole('row', { name: new RegExp(name) })).toHaveCount(1)
  await expect(box).toBeFocused() // ready for the next scan
  await expect(box).toHaveValue('')

  await page.getByRole('button', { name: 'Sotuvni bekor qilish' }).click()
  await answerConfirm(page)
  await expect(page.getByText("Savat bo'sh")).toBeVisible()
})

test("qidiruv: 20 tadan chiqadi, pastga tushganda keyingilari o'zi yuklanadi", async ({ page }) => {
  const asked = await manyProducts(page, { count: 47, stock: (n) => (n === 1 ? undefined : '3'), failOnce: 40 })
  const box = search(page)
  await box.fill('Sinov')
  const options = page.getByRole('listbox', { name: 'Topilgan mahsulotlar' }).getByRole('option')
  await expect(options).toHaveCount(20)
  await expect(options.first()).toContainText('qoldiq: 0') // never in stock: still found
  await page.waitForTimeout(500)
  expect(asked).toEqual([0]) // nothing more until the list is scrolled
  await options.last().hover() // hover scrolls it into view
  await expect(options).toHaveCount(40)
  await options.last().hover()
  await page.getByRole('button', { name: 'Qayta urinish' }).click() // the third page was refused
  await expect(options).toHaveCount(47)
  await expect(page.getByText('Yuklanmoqda…')).toHaveCount(0)
  expect(asked).toEqual([0, 20, 40, 40])
  await expect(box).toBeFocused()
  await options.last().hover()
  await expect(options.last()).toHaveAttribute('aria-selected', 'true')
  await box.press('ArrowDown') // after the very last one the first again
  await expect(options.first()).toHaveAttribute('aria-selected', 'true')
  await box.press('Escape')
})

test("skaner: javobni kutmasdan ketma-ket kelgan kodlar yo'qolmaydi", async ({ page }) => {
  const bio = await variant(page, 'Biotrue')
  const box = search(page)
  for (let i = 0; i < 3; i++) {
    await box.fill(bio.barcode ?? '') // a scanner types the code and Enter at once, no waiting in between
    await box.press('Enter')
  }
  await expect(page.getByLabel(`${bio.name}: soni`)).toHaveValue('3')
  await page.getByRole('button', { name: 'Sotuvni bekor qilish' }).click()
  await answerConfirm(page)
  await expect(page.getByText("Savat bo'sh")).toBeVisible()
})

const ordersTab = (page: Page) => page.getByRole('tab', { name: 'Buyurtmalar' })

/** Opens an order in the "Buyurtmalar" tab by its number. */
async function openOrder(page: Page, number: string) {
  await ordersTab(page).click()
  await page.getByLabel('Qidirish: raqam, mijoz yoki telefon').fill(number)
  await page.getByRole('list', { name: 'Buyurtmalar' }).getByRole('button', { name: new RegExp(number) }).click()
  await expect(page.getByRole('heading', { name: number })).toBeVisible()
}

async function pickCustomer(page: Page, q: string, name: RegExp) {
  await page.getByLabel(/Mijoz \(ixtiyoriy\)/).fill(q)
  await page.getByRole('list', { name: 'Topilgan mijozlar' }).getByRole('button', { name }).click()
}

test("oldindan buyurtma: depozit, tayyor, olib ketishda qolganini to'lash", async ({ page }) => {
  await addByName(page, 'Polaroid', /Polaroid/)
  await pickCustomer(page, 'Gulnora', /Gulnora Saidova/)
  await page.getByLabel('Oldindan buyurtma (depozit)').check()
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await expect(page.getByRole('button', { name: 'Depozitni olish' })).toBeDisabled() // nothing typed yet
  await expect(page.getByText('Depozit summasini kiriting')).toBeVisible()
  await page.getByLabel("Depozit (so'm)").fill('50 000')
  await page.getByRole('button', { name: 'Depozitni olish' }).click()
  const done = page.getByRole('status').filter({ hasText: 'Oldindan buyurtma qabul qilindi' })
  await expect(done).toContainText("Olib ketishda to'lanadi")
  const number = /qabul qilindi: (S-[A-Z]+-\d+)/.exec((await done.textContent()) ?? '')?.[1] ?? ''
  expect(number).not.toBe('')
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()

  await openOrder(page, number)
  const detail = page.getByRole('article')
  await expect(detail).toContainText('Oldindan buyurtma: kutilmoqda')
  await detail.getByRole('button', { name: 'Tayyor', exact: true }).click()
  await expect(detail.getByRole('status').filter({ hasText: 'Tayyor deb belgilandi' })).toBeVisible()
  await expect(detail).toContainText('Oldindan buyurtma: tayyor')

  await detail.getByRole('button', { name: "Qolganini to'lash va berish" }).click()
  await detail.getByRole('button', { name: /^Naqd/ }).click()
  await detail.getByRole('dialog').getByRole('button', { name: "To'lash" }).click()
  await expect(detail.getByRole('status').filter({ hasText: "To'landi" })).toBeVisible()
  await expect(detail).toContainText('Yakunlangan')
})

test("qarzni to'lash: mijoz tanlanganda qarz ko'rinadi va kamayadi", async ({ page }) => {
  await pickCustomer(page, 'Timur', /Timur Rasulov/)
  const debtLine = page.getByText(/^Mijozning qarzi:/)
  await expect(debtLine).toBeVisible() // the earlier credit sale left a debt
  const before = sum(await debtLine.locator('strong').textContent())
  await page.getByRole('button', { name: "Qarz to'lovi" }).click()
  const box = page.getByRole('dialog', { name: "Qarz to'lovi" })
  const form = box.getByRole('form', { name: "Qarz to'lovi" })
  const take = form.getByRole('button', { name: /qabul qilish/i })
  await expect(form.getByRole('button', { pressed: true })).toHaveCount(0) // never cash by itself
  await expect(take).toBeDisabled()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debt-1.png` })
  const cash = form.getByRole('textbox', { name: /^Naqd/ })
  const card = form.getByRole('textbox', { name: /^Karta/ })
  // several unpaid orders: the money is for the one that is picked (the newest here)
  const orders = form.getByRole('group', { name: 'Qaysi buyurtma uchun?' }).getByRole('button', { name: /^S-/ })
  const owes = sum(await orders.last().locator('> span').last().textContent())
  await orders.last().click()
  await page.keyboard.press('F1') // as in a sale: the method takes all that is owed for it
  expect(sum(await cash.inputValue())).toBe(owes)
  await expect(take).toBeEnabled()
  await cash.fill(String(owes + 1))
  await expect(form.getByText("undan ko'p olib bo'lmaydi")).toBeVisible()
  await expect(take).toBeDisabled()

  // everybody pays in their own way: some cash and some by card, taken together
  const posts: { method_id: string; amount: string }[] = []
  page.on('request', (r) => r.url().endsWith('/pay-debt') && posts.push(r.postDataJSON() as (typeof posts)[number]))
  await cash.fill('50 000')
  await form.getByRole('button', { name: /^Karta/ }).first().click()
  expect(sum(await card.inputValue())).toBe(owes - 50000) // the rest
  await card.fill('1 000')
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debt-2.png` })
  await page.keyboard.press('F10')
  await expect(box.getByText("Qarz to'lovi qabul qilindi")).toBeVisible()
  await expect(box.getByRole('status')).toContainText(/Naqd.*50\s000.*Karta.*1\s000/)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debt-3.png` })
  const registers = (await (await page.request.get('/api/v1/pos/registers')).json()) as { methods: { id: string; type: string }[] }[]
  const typeOf = (id: string) => registers.flatMap((r) => r.methods).find((m) => m.id === id)?.type
  expect(posts.map((p) => [typeOf(p.method_id), Number(p.amount)])).toEqual([['cash', 50000], ['card', 1000]])
  await expect.poll(async () => sum(await debtLine.locator('strong').textContent())).toBe(before - 51000)

  // the second one is refused: the first stays taken, and only the refused one is asked for again
  await box.getByRole('button', { name: "Yana to'lov" }).click()
  let refuse = true
  await page.route('**/pay-debt', (route) => {
    const cardOne = typeOf((route.request().postDataJSON() as { method_id: string }).method_id) === 'card'
    if (cardOne && refuse) return route.fulfill({ status: 422, json: { detail: 'Terminal rad etdi' } })
    return route.continue()
  })
  await orders.last().click()
  await page.keyboard.press('F1')
  await cash.fill('2 000')
  await form.getByRole('button', { name: /^Karta/ }).first().click()
  await card.fill('3 000')
  await take.click()
  await expect(form.getByText("bo'yicha to'lov qabul qilinmadi")).toBeVisible()
  await expect(form.getByRole('status')).toContainText(/Naqd.*2\s000/)
  await expect(cash).toHaveCount(0)
  await expect(card).toHaveValue(/^3\s000$/)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debt-5.png` })
  refuse = false
  posts.length = 0
  await take.click()
  await expect(box.getByRole('status')).toContainText(/Naqd.*2\s000.*Karta.*3\s000/)
  expect(posts).toHaveLength(1)
  await page.unroute('**/pay-debt')
  await box.getByRole('button', { name: 'Tayyor' }).click()
  await expect(box).toHaveCount(0)
  await expect.poll(async () => sum(await debtLine.locator('strong').textContent())).toBe(before - 56000)

  // the same window from the list of debtors
  await page.getByRole('tab', { name: 'Mijozlar' }).click()
  await page.getByLabel('Faqat qarzi borlar').check()
  await page.getByRole('button', { name: "Timur Rasulov: qarzni to'lash" }).click()
  await expect(box).toContainText('Timur Rasulov')
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debt-4.png` })
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)
  await page.getByRole('tab', { name: 'Sotuv' }).click()
  await page.getByRole('button', { name: 'Olib tashlash' }).click()
})

test("qaytarish: menejer sotuvni qisman qaytaradi, tovar omborga qaytadi", async ({ page, baseURL }) => {
  await logout(page)
  await login(page, 'manager')
  await openPos(page)
  const before = await stockQty(baseURL ?? '', 'CHL', 'Kids')
  await addByName(page, 'Kids', /Kids-01/)
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await page.getByRole('button', { name: /^Naqd/ }).click()
  await page.getByRole('button', { name: "To'lash" }).click()
  const paid = page.getByRole('status').filter({ hasText: "To'landi:" })
  const number = /To'landi: (S-[A-Z]+-\d+)/.exec((await paid.textContent()) ?? '')?.[1] ?? ''
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()
  expect(await stockQty(baseURL ?? '', 'CHL', 'Kids')).toBe(before - 1)

  await openOrder(page, number)
  const detail = page.getByRole('article')
  await detail.getByRole('button', { name: 'Qaytarish', exact: true }).click()
  const form = detail.getByRole('form', { name: 'Qaytarish' })
  await expect(form.getByLabel(/Kids.*: qaytariladigan soni/)).toHaveValue('1') // the only piece is already chosen
  await expect(form.getByRole('button', { name: 'Qaytarish', exact: true })).toBeDisabled() // reason required
  await form.getByLabel('Sabab').fill("O'lcham mos kelmadi")
  await form.getByRole('button', { name: 'Qaytarish', exact: true }).click()
  await answerConfirm(page)
  await expect(detail.getByRole('status').filter({ hasText: /Qaytarish rasmiylashtirildi: R/ })).toBeVisible()
  await expect(detail.getByRole('button', { name: 'Qaytarish chekini chop etish' })).toBeVisible()
  await expect(detail).toContainText('Qaytarilgan: 1')
  await expect(detail.getByRole('button', { name: 'Qaytarish', exact: true })).toHaveCount(0) // nothing left
  expect(await stockQty(baseURL ?? '', 'CHL', 'Kids')).toBe(before)
})

/** Takes all the cash of the open shift to the safe through the API: the drawer is empty. */
async function emptyDrawer(page: Page) {
  const me = await page.request.get('/api/v1/pos/sessions', { params: { status: 'open', limit: 50 } })
  const s = ((await me.json()) as { items: { id: string; number: string }[] }).items.find((x) => x.number.includes('CHL'))
  const cash = ((await (await page.request.get(`/api/v1/pos/sessions/${s?.id}`)).json()) as { expected_cash: string }).expected_cash
  if (Number(cash) > 0) {
    const headers = { 'X-Requested-With': 'XMLHttpRequest' }
    const data = { direction: 'out', amount: cash, reason: 'e2e: seyfga' }
    expect((await page.request.post(`/api/v1/pos/sessions/${s?.id}/cash`, { data, headers })).ok()).toBeTruthy()
  }
}

const drawerCash = async (page: Page) => {
  const list = await page.request.get('/api/v1/pos/sessions', { params: { status: 'open', limit: 50 } })
  const s = ((await list.json()) as { items: { id: string; number: string }[] }).items.find((x) => x.number.includes('CHL'))
  return Number(((await (await page.request.get(`/api/v1/pos/sessions/${s?.id}`)).json()) as { expected_cash: string }).expected_cash)
}

async function sellByCard(page: Page): Promise<string> {
  await page.getByRole('tab', { name: 'Sotuv' }).click()
  await addByName(page, 'Kids', /Kids-01/)
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await page.getByRole('button', { name: /^(Karta|Uzcard|Humo|Terminal)/ }).first().click()
  await page.getByRole('button', { name: "To'lash" }).click()
  const paid = page.getByRole('status').filter({ hasText: "To'landi:" })
  const number = /To'landi: (S-[A-Z]+-\d+)/.exec((await paid.textContent()) ?? '')?.[1] ?? ''
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()
  return number
}

test("bo'sh kassadan naqd qaytarish: yetmagan pul seyfdan bitta tasdiq bilan kiritiladi", async ({ page }) => {
  await logout(page)
  await login(page, 'manager')
  await openPos(page)
  const numbers = [await sellByCard(page), await sellByCard(page)]
  await emptyDrawer(page)

  await openOrder(page, numbers[0] ?? '')
  const detail = page.getByRole('article')
  await detail.getByRole('button', { name: 'Qaytarish', exact: true }).click()
  const form = detail.getByRole('form', { name: 'Qaytarish' })
  const note = form.getByText(/^Kassada 0\sso'm naqd bor\. Yetmagan .+\sso'm seyfdan kiritiladi/)
  await expect(note).toBeVisible()
  await form.getByRole('button', { name: /^(Karta|Uzcard|Humo|Terminal)/ }).first().click()
  await expect(note).toHaveCount(0) // a card needs no cash
  await form.getByRole('button', { name: /^Naqd/ }).click()
  await form.getByRole('button', { name: "O'lcham mos kelmadi" }).click()
  await form.getByRole('button', { name: 'Qaytarish', exact: true }).click()
  await expect(page.getByRole('alertdialog')).toContainText('seyfdan kiritiladi')
  await answerConfirm(page)
  await expect(detail.getByRole('status').filter({ hasText: /Qaytarish rasmiylashtirildi: R/ })).toBeVisible()
  await expect(page.getByRole('alertdialog')).toBeHidden() // asked once
  await expect(page.getByText(/^Seyfdan kassaga .+ kiritildi/)).toBeVisible()
  expect(await drawerCash(page)).toBe(0) // safe → drawer → customer

  // the screen believed there was enough cash: the server's answer is asked about; "no" changes nothing
  await page.route(/\/pos\/sessions\/[0-9a-f-]+$/, async (r) => {
    const res = await r.fetch()
    await r.fulfill({ response: res, json: { ...((await res.json()) as object), expected_cash: '99000000.00' } })
  })
  await page.reload()
  await openOrder(page, numbers[1] ?? '')
  await detail.getByRole('button', { name: 'Qaytarish', exact: true }).click()
  await form.getByRole('button', { name: "O'lcham mos kelmadi" }).click()
  await expect(note).toHaveCount(0)
  for (const yes of [false, true]) {
    await form.getByRole('button', { name: 'Qaytarish', exact: true }).click()
    await answerConfirm(page)
    await expect(page.getByRole('alertdialog')).toContainText('Kassada naqd yetarli emas')
    await answerConfirm(page, yes)
    if (!yes) {
      await expect(page.getByRole('alert')).toContainText('avval seyfdan')
      expect(await drawerCash(page)).toBe(0)
    }
  }
  await expect(detail.getByRole('status').filter({ hasText: /Qaytarish rasmiylashtirildi: R/ })).toBeVisible()
  expect(await drawerCash(page)).toBe(0)
})

test("seyfdan kiritilgach qaytarish yiqilsa: pul kassada qolgani aytiladi, qayta urinish yana kiritmaydi", async ({ page }) => {
  await logout(page)
  await login(page, 'manager')
  await openPos(page)
  const number = await sellByCard(page)
  await emptyDrawer(page)
  await openOrder(page, number)
  const detail = page.getByRole('article')
  await detail.getByRole('button', { name: 'Qaytarish', exact: true }).click()
  const form = detail.getByRole('form', { name: 'Qaytarish' })
  await expect(form.getByText(/seyfdan kiritiladi/)).toBeVisible()
  let tries = 0
  await page.route(/\/pos\/orders\/[0-9a-f-]+\/refund$/, (r) =>
    ++tries === 2 // the cash is in by now, but the payout is refused for another reason
      ? r.fulfill({ status: 422, json: { error: { code: 'validation_failed', message: 'Sinov sababi' } } })
      : r.continue(),
  )
  await form.getByRole('button', { name: "O'lcham mos kelmadi" }).click()
  await form.getByRole('button', { name: 'Qaytarish', exact: true }).click()
  await answerConfirm(page)
  await expect(form.getByRole('alert').filter({ hasText: /kassaga kiritildi, lekin qaytarish bajarilmadi: Sinov sababi\. Pul kassada turibdi/ })).toBeVisible()
  const inDrawer = await drawerCash(page)
  expect(inDrawer).toBeGreaterThan(0)
  await expect(form.getByText(/seyfdan kiritiladi/)).toHaveCount(0) // enough cash now
  await form.getByRole('button', { name: 'Qaytarish', exact: true }).click()
  await answerConfirm(page)
  await expect(detail.getByRole('status').filter({ hasText: /Qaytarish rasmiylashtirildi: R/ })).toBeVisible()
  expect(tries).toBe(3)
  expect(await drawerCash(page)).toBe(0) // brought in once, paid out once
})

test("bo'sh kassadan depozitni qaytarish: pul seyfdan kiritiladi, javob yo'qolsa ham ikki marta emas", async ({ page }) => {
  await addByName(page, 'Polaroid', /Polaroid/)
  await pickCustomer(page, 'Gulnora', /Gulnora Saidova/)
  await page.getByLabel('Oldindan buyurtma (depozit)').check()
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await page.getByLabel("Depozit (so'm)").fill('50 000')
  await page.getByRole('button', { name: 'Depozitni olish' }).click()
  const done = page.getByRole('status').filter({ hasText: 'Oldindan buyurtma qabul qilindi' })
  const number = /qabul qilindi: (S-[A-Z]+-\d+)/.exec((await done.textContent()) ?? '')?.[1] ?? ''
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()
  await emptyDrawer(page)

  await openOrder(page, number)
  const detail = page.getByRole('article')
  await detail.getByRole('button', { name: 'Bekor qilish', exact: true }).click()
  const form = page.getByRole('form', { name: 'Buyurtmani bekor qilish' })
  await expect(form.getByText(/^Kassada 0\sso'm naqd bor\. Yetmagan 50\s000\sso'm seyfdan kiritiladi/)).toBeVisible()
  let moves = 0
  await page.route(/\/pos\/sessions\/[0-9a-f-]+\/cash$/, async (r) => {
    if (r.request().method() !== 'POST') return r.continue()
    moves++
    await r.fetch() // recorded, but the answer never arrives
    await r.abort()
  })
  await form.getByRole('button', { name: 'Bekor qilish va depozitni qaytarish' }).click()
  await expect(detail.getByRole('status').filter({ hasText: 'Bekor qilindi, depozit qaytarildi' })).toBeVisible()
  expect(moves).toBe(1)
  expect(await drawerCash(page)).toBe(0)
})

/** A fresh confirmed exam for a customer (each run links its own: a linked exam is taken) and a doctor at CHL. */
async function examAndDoctor(url: string, customerQ: string): Promise<{ exam: string; doctor: string }> {
  const api = await adminApi(url)
  const branches = (await (await api.get('/api/v1/branches')).json()) as { id: string; code: string }[]
  const chl = branches.find((b) => b.code === 'CHL')?.id
  const doctor = 'Dr. E2E Shifokor'
  const docs = (await (await api.get('/api/v1/doctors', { params: { q: doctor } })).json()) as unknown[]
  if (docs.length === 0) await api.post('/api/v1/doctors', { data: { full_name: doctor, branch_ids: [chl] } })
  const cust = ((await (await api.get('/api/v1/customers', { params: { q: customerQ } })).json()) as {
    items: { id: string }[]
  }).items[0]
  const r = await api.post('/api/v1/exams', {
    data: {
      customer_id: cust?.id,
      branch_id: chl,
      eyes: [
        { eye: 'OD', sph: '-2.00', cyl: '-0.50', axis: 90, pd_far: '31' },
        { eye: 'OS', sph: '-1.75', pd_far: '31' },
      ],
    },
  })
  expect(r.ok()).toBeTruthy()
  const exam = (await r.json()) as { id: string; number: string }
  expect((await api.post(`/api/v1/exams/${exam.id}/confirm`)).ok()).toBeTruthy()
  await api.dispose()
  return { exam: exam.number, doctor }
}

test("retsept: mijoz ko'rigi va shifokor buyurtmaga bog'lanadi", async ({ page, baseURL }) => {
  const { exam, doctor } = await examAndDoctor(baseURL ?? '', 'Gulnora')
  const sheets = await catchPrints(page)
  await page.reload() // the till loaded its doctor list before this test added one
  await expect(page.getByRole('tab', { name: 'Sotuv' })).toBeVisible()
  await addByName(page, 'Kids', /Kids-01/)
  // doctor, master and prescription live in a dialog opened from the checkout column
  const openPanel = page.getByRole('button', { name: /^Usta, laboratoriya, shifokor/ })
  const panel = page.getByRole('dialog', { name: 'Laboratoriya, usta, shifokor va retsept' })
  const closePanel = async () => {
    await panel.getByRole('button', { name: 'Tayyor' }).click()
    await expect(panel).toBeHidden()
  }
  await openPanel.click()
  // no customer, no prescription: the window is about the services and the people only, and leads to the customer
  await expect(panel.getByRole('heading', { name: 'Mijozning retsepti' })).toHaveCount(0)
  await panel.getByRole('button', { name: 'Mijozni tanlang' }).click()
  await expect(panel).toBeHidden()
  await expect(page.getByPlaceholder('Mijoz: ism yoki telefon...')).toBeFocused()
  await pickCustomer(page, 'Gulnora', /Gulnora Saidova/)
  await expect(openPanel).toContainText('Retsept bor')
  await openPanel.click()
  const examBox = panel.getByRole('checkbox', { name: new RegExp(exam) })
  await expect(panel.getByRole('table', { name: new RegExp(exam) })).toContainText('-2,00')
  // a readable date, not the raw "2026-12-22T12:09:16Z"
  const card = panel.getByRole('listitem').filter({ hasText: exam })
  await expect(card).toContainText(/\d{1,2} [A-Z][a-z]+ \d{4}/)
  await card.getByRole('button', { name: 'Batafsil' }).click()
  await card.getByRole('button', { name: `${exam}: chop etish` }).click()
  await expect.poll(() => sheets.length).toBe(1)
  for (const text of [exam, 'Gulnora Saidova', 'Chilonzor', '-2,00', '-0,50', '90°', '-1,75']) expect(sheets[0]).toContain(text)
  expect(sheets[0]).not.toContain('>ADD<') // nothing measured, no empty column
  await expect(page.locator('iframe')).toHaveCount(0) // nothing is left behind
  expect(page.context().pages()).toHaveLength(1) // and no other window
  await expect(examBox).not.toBeChecked() // the details do not link it
  await examBox.check()
  await pick(page, "Yo'llagan shifokor", doctor)
  await expect(panel.getByRole('combobox', { name: "Yo'llanma turi" })).toContainText("Retsept (ko'zoynak)")
  await closePanel()
  await expect(openPanel).toContainText('1 ta retsept')
  await expect(openPanel).toContainText('OD -2,00/-0,50 · OS -1,75')

  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
  await page.getByRole('button', { name: /^Naqd/ }).click()
  await page.getByRole('button', { name: "To'lash" }).click()
  const paid = page.getByRole('status').filter({ hasText: "To'landi:" })
  const number = /To'landi: (S-[A-Z]+-\d+)/.exec((await paid.textContent()) ?? '')?.[1] ?? ''
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()

  await openOrder(page, number)
  const detail = page.getByRole('article')
  await expect(detail).toContainText(doctor)
  await expect(detail).toContainText("Retsept (ko'zoynak)")
  await detail.getByRole('button', { name: `${exam}: chop etish` }).click()
  await expect.poll(() => sheets.length).toBe(2)

  // the exam is taken now: another sale for the same customer cannot link it again
  await page.getByRole('tab', { name: 'Sotuv' }).click()
  await pickCustomer(page, 'Gulnora', /Gulnora Saidova/)
  await openPanel.click()
  await expect(panel.getByRole('button', { name: /^(Ishlatilgan|Boshqa) retseptlar/ })).toBeVisible()
  await expect(panel.getByRole('checkbox', { name: new RegExp(exam) })).toHaveCount(0)
  await closePanel()
  await page.getByRole('button', { name: 'Olib tashlash' }).click()
})

test("retsept: ishlatilganlari yig'iladi, eskiroq bo'sh retsept topiladi, retsepti yo'q mijozda joy olmaydi", async ({ page }) => {
  const used = Array.from({ length: 6 }, (_, i) => ({ day: `2026-12-${20 - i}`, sph: '-3.00', order: true }))
  await fakeExams(page, [...used, { day: '2026-11-02', sph: '-2.25' }])
  await pickCustomer(page, 'Gulnora', /Gulnora Saidova/)
  const openPanel = page.getByRole('button', { name: /^Usta, laboratoriya, shifokor/ })
  await expect(openPanel).toContainText('Retsept bor: 2 Noyabr 2026')
  await openPanel.click()
  const panel = page.getByRole('dialog', { name: 'Laboratoriya, usta, shifokor va retsept' })
  // the places the cashiers know: the people on the left, the lab services on the right, prescription or not
  const servicesOnTheRight = async () => {
    const people = await panel.getByRole('combobox', { name: 'Usta (bonus uchun)' }).boundingBox()
    const services = await panel.getByRole('region', { name: 'Optik laboratoriya xizmatlari' }).boundingBox()
    expect(services?.x ?? 0).toBeGreaterThan((people?.x ?? 0) + (people?.width ?? 0))
  }
  await servicesOnTheRight()
  // the free one is older than five used ones: it is the only one to tick, the used ones are one line
  await expect(panel.getByRole('checkbox')).toHaveCount(1)
  await expect(panel.getByRole('table')).toHaveCount(1)
  await panel.getByRole('listitem').filter({ has: page.getByRole('table') }).click() // anywhere on the card
  await expect(panel.getByRole('checkbox')).toBeChecked()
  await panel.getByRole('button', { name: 'Ishlatilgan retseptlar (6)' }).click()
  await expect(panel.getByRole('list', { name: "Bog'lab bo'lmaydigan retseptlar" }).getByRole('listitem')).toHaveCount(6)
  await panel.getByRole('button', { name: 'Tayyor' }).click()
  await expect(openPanel).toContainText('OD -2,25/-0,50 · OS -1,75')
  await page.getByRole('button', { name: 'Olib tashlash' }).click()

  await page.unroute('**/api/v1/customers/*/exams')
  await fakeExams(page, [])
  await page.reload()
  await pickCustomer(page, 'Gulnora', /Gulnora Saidova/)
  await openPanel.click()
  await servicesOnTheRight()
  await expect(panel).toContainText("Bu mijozda retsept yo'q.")
  await expect(panel.getByRole('checkbox')).toHaveCount(0)
  await panel.getByRole('button', { name: 'Tayyor' }).click()
  await expect(openPanel).not.toContainText('Retsept bor')
  await page.getByRole('button', { name: 'Olib tashlash' }).click()
})

test("To'lovlar va Buyurtmalar guruhida oy nomi bilan yoziladi (2026-12 emas)", async ({ page }) => {
  await page.getByRole('tab', { name: "To'lovlar" }).click()
  await page.getByText('Hammasi', { exact: true }).first().click()
  await expect(page.getByRole('rowheader', { name: MONTH }).first()).toBeVisible()
  await expect(page.getByText(/^\d{4}-\d{2}$/)).toHaveCount(0)

  await page.getByRole('tab', { name: 'Buyurtmalar' }).click()
  await page.getByRole('button', { name: /^Filtr/ }).click()
  await pick(page, 'Guruhlash', 'Oy → Kun')
  await expect(page.getByRole('button', { name: MONTH }).or(page.getByRole('rowheader', { name: MONTH })).first()).toBeVisible()
  await expect(page.getByText(/^\d{4}-\d{2}$/)).toHaveCount(0)
})

test('smena: X-hisobot, seyfga pul olish, Z bilan yopish (farq 0)', async ({ page }) => {
  await page.getByRole('tab', { name: /Smena/ }).click()
  // drafts left by abandoned sales block closing: the list lets the cashier cancel them
  const drafts = page.getByRole('list', { name: 'Qoralama buyurtmalar' })
  await page.waitForLoadState('networkidle') // the drafts query has answered
  while ((await drafts.getByRole('button', { name: /bekor qilish/ }).count()) > 0) {
    const before = await drafts.getByRole('listitem').count()
    await drafts.getByRole('button', { name: /bekor qilish/ }).first().click()
    await answerConfirm(page)
    await expect(drafts.getByRole('listitem')).toHaveCount(before - 1)
  }
  const x = page.getByRole('region', { name: /X-hisobot/ })
  await expect(x.getByRole('row', { name: /Cheklar soni/ })).not.toContainText(/\b0$/)

  const outRow = x.getByRole('row', { name: /Kassadan olindi/ }).getByRole('cell')
  await expect(outRow).toBeVisible()
  const outBefore = sum(await outRow.textContent())
  await page.getByRole('button', { name: 'Olish (seyfga)' }).click()
  const box = page.getByRole('dialog', { name: 'Kassadan olish (seyfga)' })
  await box.getByLabel("Summa (so'm)").fill('50000')
  await box.getByLabel('Sabab').fill('Seyfga topshirildi')
  await box.getByRole('button', { name: 'Olish', exact: true }).click()
  await expect(page.getByText('Kassadan pul olindi')).toBeVisible()
  await expect.poll(async () => sum(await outRow.textContent())).toBe(outBefore + 50000)

  const expected = sum(await x.getByRole('row', { name: /Kutilgan naqd/ }).getByRole('cell').textContent())
  await page.getByLabel("Sanalgan naqd (so'm)").fill(String(expected))
  await page.getByRole('button', { name: 'Smenani yopish' }).click()
  await answerConfirm(page)

  const z = page.getByRole('region', { name: /Smena yopildi/ })
  await expect(z).toBeVisible()
  await expect(z.getByRole('row', { name: /^Farq/ })).toContainText("0 so'm")
  await expect(z.getByRole('row', { name: /Kassada qoldi/ })).toContainText("0 so'm")
  expect(sum(await z.getByRole('row', { name: /Seyfga topshirildi/ }).getByRole('cell').textContent())).toBe(expected)
  await page.getByRole('button', { name: 'Tushunarli' }).click()
  await expect(page.getByRole('button', { name: 'Smenani ochish' })).toBeVisible()
})

test('Samarqand kassiri faqat o\'z filiali kassasini ko\'radi', async ({ page }) => {
  await logout(page) // waits for the server to end the session
  await login(page, 'cashierSam')
  await menu(page).getByRole('link', { name: 'Kassa' }).click()
  await expect(page.getByText(/Samarqand kassa 1/).first()).toBeVisible() // shown with or without an open shift
  await expect(page.getByText(/Chilonzor kassa 1/)).toHaveCount(0)
})

async function chlId(page: Page): Promise<string> {
  const r = await page.request.get('/api/v1/branches')
  return ((await r.json()) as { id: string; code: string }[]).find((b) => b.code === 'CHL')?.id ?? ''
}
