import { expect, type Page, test } from '@playwright/test'

import {
  adminApi,
  answerConfirm,
  barcodeOf,
  cancelOpenCounts,
  login,
  logout,
  menu,
  pick as pickOption,
  selectOptions,
  setStock,
  stockQty,
} from './helpers'

test.describe.configure({ mode: 'serial' })

const BIO = 'Biotrue eritma 300 ml'
const POL = "Quyosh ko'zoynagi Polaroid PLD"

test.beforeAll(async ({ baseURL }) => {
  const url = baseURL ?? ''
  await setStock(url, 'CHL', { Biotrue: 30, Polaroid: 10 })
  await setStock(url, 'SAM', { Polaroid: 4 })
  await cancelOpenCounts(url)
})

const crumbs = (page: Page) => page.getByRole('navigation', { name: "Sahifa yo'li" })
const step = (page: Page) => page.getByRole('list', { name: "O'tkazma bosqichlari" }).locator('[aria-current="step"]')
const tabs = (page: Page) => page.getByRole('navigation', { name: "Ombor bo'limlari" })

async function openStock(page: Page, tab?: string) {
  await menu(page).getByRole('link', { name: 'Ombor' }).click()
  await expect(page.getByRole('heading', { name: 'Ombor', level: 1 })).toBeVisible()
  if (tab) await tabs(page).getByRole('link', { name: tab }).click()
}

async function pick(page: Page, q: string, name: string) {
  await page.getByLabel(/Mahsulot qo'shish/).fill(q)
  const literal = new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) // names may contain ( ) etc.
  await page.getByRole('list', { name: 'Topilgan mahsulotlar' }).getByRole('button', { name: literal }).click()
}

test("omborchi: bo'limlar, qoldiq tannarxsiz, mahsulot tarixiga o'tish", async ({ page }) => {
  await login(page, 'stock')
  await openStock(page)
  await expect(tabs(page).getByRole('link')).toHaveText([
    'Qoldiqlar',
    'Harakatlar',
    'Inventarizatsiya',
    "O'tkazmalar",
  ])
  await page.getByLabel('Qidirish: nom yoki shtrix-kod').fill('Biotrue')
  const row = page.getByRole('row', { name: new RegExp(BIO) })
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('CHL/Stock')
  // the quantity column by its header: the lot column shows only when it has data (or in Demo mode)
  const qtyCol = (await page.getByRole('columnheader').allTextContents()).findIndex((t) => t.trim() === 'Soni')
  await expect(row.getByRole('cell').nth(qtyCol)).toHaveText('30')
  await expect(page.getByRole('columnheader', { name: /Qiymati/ })).toHaveCount(0) // no cost.view

  await row.getByRole('link', { name: `${BIO}: harakatlar` }).click()
  await expect(page).toHaveURL(/\/stock\/moves\?variant=/)
  await expect(page.getByText(`Mahsulot: ${BIO}`)).toBeVisible()
  const moves = page.getByRole('row').filter({ hasText: BIO })
  await expect(moves.first()).toBeVisible()
  await pickOption(page, 'Turi', 'Sotuv')
  await expect(page).toHaveURL(/type=sale/)
})

test("buxgalter tannarxni ko'radi; kassir faqat ko'radi, kirim/inventarizatsiya yopiq", async ({ page }) => {
  await login(page, 'accountant')
  await openStock(page)
  await expect(page.getByRole('columnheader', { name: 'Qiymati (tannarx)' })).toBeVisible()
  await logout(page)

  await login(page, 'cashier')
  await openStock(page)
  await expect(tabs(page).getByRole('link')).toHaveText(['Qoldiqlar', 'Harakatlar', "O'tkazmalar"])
  await tabs(page).getByRole('link', { name: "O'tkazmalar" }).click()
  await expect(page.getByRole('heading', { name: /Yangi o'tkazma/ })).toHaveCount(0)
  await page.goto('/stock/adjust')
  await expect(page.getByText("Bu bo'limga ruxsatingiz yo'q")).toBeVisible()
  await page.goto('/stock/counts')
  await expect(page.getByText("Bu bo'limga ruxsatingiz yo'q")).toBeVisible()
})

test('Samarqand kassiri faqat o\'z filiali qoldig\'ini ko\'radi', async ({ page }) => {
  await login(page, 'cashierSam')
  await openStock(page)
  await expect(page.getByText('Filial: Samarqand')).toBeVisible()
  const locations = page.getByRole('row').filter({ has: page.getByRole('cell') }).getByRole('cell').nth(1)
  await expect(locations.first()).toHaveText('SAM/Stock')
  await expect(page.getByRole('cell', { name: 'CHL/Stock' })).toHaveCount(0)
})

test("kirim va kamomad tuzatishi qoldiqni o'zgartiradi; noto'g'ri soni saqlanmaydi", async ({ page, baseURL }) => {
  await login(page, 'manager') // only manager and admin correct stock
  await openStock(page, 'Kirim / spisanie')
  await pick(page, 'Biotrue', BIO)
  await expect(page.getByRole('row', { name: new RegExp(BIO) }).getByRole('cell').nth(1)).toHaveText('30')
  await page.getByLabel(`${BIO}: soni`).fill('0')
  await expect(page.getByText('Noldan farqli son')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Saqlash' })).toBeDisabled()

  await page.getByLabel(`${BIO}: soni`).fill('5')
  await page.getByLabel(`${BIO}: tannarx`).fill('55 000')
  await page.getByRole('button', { name: 'Saqlash' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Saqlandi' })).toContainText('1 ta harakat')
  expect(await stockQty(baseURL ?? '', 'CHL', 'Biotrue')).toBe(35)

  await pick(page, 'Biotrue', BIO)
  await page.getByLabel(`${BIO}: soni`).fill('-3')
  await expect(page.getByLabel(`${BIO}: tannarx`)).toBeDisabled() // outgoing: valued at average cost
  await page.getByRole('button', { name: 'Saqlash' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Saqlandi' })).toContainText('Tuzatish')
  expect(await stockQty(baseURL ?? '', 'CHL', 'Biotrue')).toBe(32)
})

test("saqlanmagan qatorlar bilan chiqishda so'raladi; filtrlar va sahifa URL'da qoladi", async ({ page }) => {
  await login(page, 'manager') // only manager and admin correct stock
  await openStock(page, 'Kirim / spisanie')
  await pick(page, 'Biotrue', BIO)

  // "stay": the modal is answered with "Sahifada qolish" and the row is still there
  await tabs(page).getByRole('link', { name: 'Qoldiqlar' }).click()
  await expect(page.getByRole('alertdialog')).toContainText("Saqlanmagan o'zgarishlar bor")
  await answerConfirm(page, false)
  await expect(page).toHaveURL(/\/stock\/adjust/)
  await expect(page.getByLabel(`${BIO}: soni`)).toBeVisible()

  // "leave": the next page opens
  await tabs(page).getByRole('link', { name: 'Qoldiqlar' }).click()
  await answerConfirm(page)
  await expect(page).toHaveURL((u) => u.pathname === '/stock')

  // stock list filters survive a reload
  await page.getByLabel('Qidirish: nom yoki shtrix-kod').fill('Biotrue')
  await page.getByLabel("Nol qoldiqlarni ham ko'rsatish").check()
  await expect(page).toHaveURL(/q=Biotrue/)
  await expect(page).toHaveURL(/zero=1/)
  await page.reload()
  await expect(page.getByLabel('Qidirish: nom yoki shtrix-kod')).toHaveValue('Biotrue')
  await expect(page.getByLabel("Nol qoldiqlarni ham ko'rsatish")).toBeChecked()
  await expect(page.getByRole('row', { name: new RegExp(BIO) })).toHaveCount(1)
})

test('spisanie: hisobdan chiqadi va harakatlarda izohi bilan ko\'rinadi', async ({ page, baseURL }) => {
  await login(page, 'manager') // only manager and admin correct stock
  await openStock(page, 'Kirim / spisanie')
  await page.getByLabel('Spisanie (hisobdan chiqarish)').check()
  await pick(page, 'Biotrue', BIO)
  await page.getByLabel(`${BIO}: soni`).fill('2')
  await page.getByLabel(/^Izoh/).fill('Singan qadoq')
  await page.getByRole('button', { name: 'Hisobdan chiqarish' }).click()
  await answerConfirm(page)
  await expect(page.getByRole('status').filter({ hasText: 'Saqlandi' })).toContainText('Spisanie')
  expect(await stockQty(baseURL ?? '', 'CHL', 'Biotrue')).toBe(30)

  await tabs(page).getByRole('link', { name: 'Harakatlar' }).click()
  await pickOption(page, 'Turi', 'Spisanie')
  const first = page.getByRole('row').nth(1)
  await expect(first).toContainText(BIO)
  await expect(first).toContainText('Singan qadoq')
  await expect(first).toContainText('Spisanie (yaroqsiz)')
})

const LOT_PRODUCT = 'Linza eritmasi (partiyali)'

/**
 * A lot-tracked product (demo data has none); created once, reused by later runs. It lives in "Kontakt linzalar",
 * away from "Eritmalar", which the count test counts in full.
 */
async function lotProduct(url: string): Promise<string> {
  const api = await adminApi(url)
  const cats = (await (await api.get('/api/v1/catalog/categories')).json()) as { id: string; name: string }[]
  const category = cats.find((c) => c.name === 'Kontakt linzalar') ?? cats[0]
  const found = (await (await api.get('/api/v1/catalog/variants', { params: { q: LOT_PRODUCT } })).json()) as {
    items: { id: string; product_id: string }[]
  }
  const v = found.items[0]
  if (v) {
    await api.patch(`/api/v1/catalog/products/${v.product_id}`, { data: { category_id: category?.id } })
    return v.id
  }
  const r = await api.post('/api/v1/catalog/products', {
    data: { name: LOT_PRODUCT, category_id: category?.id, sale_price: '45000', track_lot: true },
  })
  expect(r.ok()).toBeTruthy()
  return ((await r.json()) as { variants: { id: string }[] }).variants[0]?.id ?? ''
}

async function lotQty(url: string, variantId: string, lot: string): Promise<number> {
  const api = await adminApi(url)
  const quants = (await (
    await api.get('/api/v1/stock/quants', { params: { variant_id: variantId, limit: 100 } })
  ).json()) as { items: { lot: string | null; quantity: string; location: string }[] }
  return quants.items
    .filter((q) => q.lot === lot && q.location.startsWith('CHL'))
    .reduce((s, q) => s + Number(q.quantity), 0)
}

test('partiyali mahsulot: kirimda partiya va muddat, spisanieda aniq partiya tanlanadi', async ({ page, baseURL }) => {
  const url = baseURL ?? ''
  const vid = await lotProduct(url)
  // new lots every run (the dev DB keeps earlier ones): a new lot asks for its expiry, an existing one does not
  const run = Date.now().toString(36)
  const [A, B] = [`A-${run}`, `B-${run}`]
  await login(page, 'manager') // only manager and admin correct stock
  await openStock(page, 'Kirim / spisanie')

  // incoming: the lot name is required, the expiry is asked for
  for (const [lot, expiry, qty] of [
    [A, '2027-06-30', '5'],
    [B, '2027-01-31', '3'],
  ] as const) {
    await pick(page, 'partiyali', LOT_PRODUCT)
    await page.getByLabel(`${LOT_PRODUCT}: soni`).fill(qty)
    await page.getByLabel(`${LOT_PRODUCT}: tannarx`).fill('20 000')
    await expect(page.getByText('Partiya nomi kerak')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Saqlash' })).toBeDisabled()
    await page.getByLabel(`${LOT_PRODUCT}: partiya`).fill(lot)
    await page.getByLabel(`${LOT_PRODUCT}: yaroqlilik muddati`).fill(expiry)
    await page.getByRole('button', { name: 'Saqlash' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Saqlandi' })).toBeVisible()
  }
  expect(await lotQty(url, vid, A)).toBe(5)
  expect(await lotQty(url, vid, B)).toBe(3)

  // taking stock out needs a lot that is here
  await pick(page, 'partiyali', LOT_PRODUCT)
  await page.getByLabel(`${LOT_PRODUCT}: soni`).fill('-1')
  await page.getByLabel(`${LOT_PRODUCT}: partiya`).fill(`yoq-${run}`)
  await expect(page.getByText("Bu joyda bunday partiya yo'q")).toBeVisible()
  await expect(page.getByLabel(`${LOT_PRODUCT}: yaroqlilik muddati`)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Saqlash' })).toBeDisabled()
  await page.getByRole('button', { name: `${LOT_PRODUCT}: o'chirish` }).click()

  // write-off of the later-expiring lot (FIFO would take L-B first)
  await page.getByLabel('Spisanie (hisobdan chiqarish)').check()
  await pick(page, 'partiyali', LOT_PRODUCT)
  const lotLabel = `${LOT_PRODUCT}: partiya`
  expect(await selectOptions(page, lotLabel)).toContain('Eng yaqin muddatdan (FIFO)')
  await pickOption(page, lotLabel, new RegExp(`^${A}`))
  await page.getByLabel(`${LOT_PRODUCT}: soni`).fill('2')
  await page.getByRole('button', { name: 'Hisobdan chiqarish' }).click()
  await answerConfirm(page)
  await expect(page.getByRole('status').filter({ hasText: 'Saqlandi' })).toContainText('Spisanie')
  expect(await lotQty(url, vid, A)).toBe(3)
  expect(await lotQty(url, vid, B)).toBe(3)
})

test("inventarizatsiya: skaner +1, farq, qo'llash; ikkinchisi bloklanadi va bekor qilinadi", async ({
  page,
  baseURL,
}) => {
  const barcode = await barcodeOf(baseURL ?? '', 'Biotrue')
  await login(page, 'manager') // only manager and admin correct stock
  await openStock(page, 'Inventarizatsiya')
  await pickOption(page, 'Kategoriya (ixtiyoriy)', 'Eritmalar')
  await page.getByRole('button', { name: 'Boshlash' }).click()
  await expect(page).toHaveURL(/\/stock\/counts\/[\w-]+$/)
  await expect(page.getByText('Sanalmoqda', { exact: true })).toBeVisible()
  const row = page.getByRole('row', { name: new RegExp(BIO) })
  await expect(row.getByRole('cell').nth(2)).toHaveText('30') // expected

  // a scanner types fast: three codes in a row, without waiting for the lookups
  const scan = page.getByLabel(/Skanerlash/)
  for (let i = 0; i < 3; i++) {
    await scan.pressSequentially(barcode, { delay: 0 })
    await scan.press('Enter')
  }
  await expect(page.getByLabel(`${BIO}: sanaldi`)).toHaveValue('3')
  await page.getByLabel(`${BIO}: sanaldi`).fill('28')
  await expect(row.getByRole('cell').nth(4)).toHaveText('-2')
  await expect(page.getByText("Saqlanmagan o'zgarishlar bor")).toBeVisible()
  await page.getByRole('button', { name: 'Saqlash' }).click()
  await expect(page.getByText("Saqlanmagan o'zgarishlar bor")).toHaveCount(0)
  await expect(page.getByLabel(`${BIO}: sanaldi`)).toHaveValue('28') // came back from the server

  await page.getByRole('button', { name: /Qo'llash/ }).click()
  await answerConfirm(page)
  await expect(page.getByText("Qo'llangan", { exact: true })).toBeVisible()
  await expect(page.getByLabel(`${BIO}: sanaldi`)).toHaveCount(0) // read-only now
  expect(await stockQty(baseURL ?? '', 'CHL', 'Biotrue')).toBe(28)

  // a second open count on the same location is refused until the first is closed
  await crumbs(page).getByRole('link', { name: 'Inventarizatsiya' }).click()
  await page.getByRole('button', { name: 'Boshlash' }).click()
  await expect(page).toHaveURL(/\/stock\/counts\/[\w-]+$/)
  const openUrl = page.url()
  await crumbs(page).getByRole('link', { name: 'Inventarizatsiya' }).click()
  await page.getByRole('button', { name: 'Boshlash' }).click()
  await expect(page.getByRole('alert')).toContainText('tugallanmagan inventarizatsiya bor')
  await page.goto(openUrl)
  await page.getByRole('button', { name: 'Bekor qilish' }).click()
  await answerConfirm(page)
  await expect(page.getByText('Bekor qilingan', { exact: true })).toBeVisible()
  expect(await stockQty(baseURL ?? '', 'CHL', 'Biotrue')).toBe(28) // cancelling changes nothing
})

test("o'tkazma: Chilonzor → Samarqand, jo'natish, qisman qabul (kamomad)", async ({ page, baseURL }) => {
  const url = baseURL ?? ''
  await login(page, 'stock')
  await openStock(page, "O'tkazmalar")
  await expect(page.getByRole('combobox', { name: 'Qaysi filialga' })).toContainText(/.+/)
  await page.getByRole('button', { name: "O'tkazma yaratish" }).click()
  await expect(page.getByRole('heading', { name: /Chilonzor → Samarqand/ })).toBeVisible()
  const number = ((await page.getByRole('heading', { name: /Chilonzor → Samarqand/ }).textContent()) ?? '').split(':')[0]

  await pick(page, 'Polaroid', POL)
  await page.getByLabel(`${POL}: soni`).fill('3')
  await expect(page.getByRole('button', { name: "Jo'natish" })).toBeDisabled() // save first
  await page.getByRole('button', { name: 'Saqlash' }).click()
  await expect(page.getByRole('button', { name: "Jo'natish" })).toBeEnabled()
  await page.getByRole('button', { name: "Jo'natish" }).click()
  await answerConfirm(page)
  await expect(step(page)).toContainText("Jo'natildi")
  expect(await stockQty(url, 'CHL', 'Polaroid')).toBe(7)

  // the stock keeper also works in Samarqand: receives 2 of 3
  await page.getByLabel(`${POL}: keldi`).fill('2')
  await page.getByRole('button', { name: 'Qabul qilish' }).click()
  await answerConfirm(page)
  await expect(step(page)).toContainText('Qabul qilindi')
  await expect(page.getByRole('row', { name: new RegExp(POL) }).getByRole('cell').nth(2)).toHaveText('2')
  expect(await stockQty(url, 'SAM', 'Polaroid')).toBe(6)

  await crumbs(page).getByRole('link', { name: "O'tkazmalar" }).click()
  await expect(page.getByRole('row', { name: new RegExp(number) })).toContainText('Qabul qilindi')
})

test("Samarqand kassiri yo'ldagi o'tkazmani qabul qiladi, jo'natuvchi boshqasini bekor qiladi", async ({ page, baseURL }) => {
  // the cashier role has transfer.manage + transfer.receive (shop feedback, step 25)
  const url = baseURL ?? ''
  await login(page, 'stock')
  const sendOne = async () => {
    await openStock(page, "O'tkazmalar")
    await page.getByRole('button', { name: "O'tkazma yaratish" }).click()
    await pick(page, 'Polaroid', POL)
    await page.getByRole('button', { name: 'Saqlash' }).click()
    await page.getByRole('button', { name: "Jo'natish" }).click()
    await answerConfirm(page)
    await expect(step(page)).toContainText("Jo'natildi")
    return page.url()
  }
  const toReceive = await sendOne()
  const toCancel = await sendOne()
  await logout(page)

  const samBefore = await stockQty(url, 'SAM', 'Polaroid')
  await login(page, 'cashierSam')
  await page.goto(toReceive)
  await expect(page.getByRole('button', { name: 'Qabul qilish' })).toBeVisible()
  await page.getByRole('button', { name: 'Qabul qilish' }).click()
  await answerConfirm(page)
  await expect(step(page)).toContainText('Qabul qilindi')
  expect(await stockQty(url, 'SAM', 'Polaroid')).toBe(samBefore + 1)
  await logout(page)

  // the sender cancels the other one: goods return to Chilonzor
  const before = await stockQty(url, 'CHL', 'Polaroid')
  await login(page, 'stock')
  await page.goto(toCancel)
  await page.getByRole('button', { name: 'Bekor qilish' }).click()
  await answerConfirm(page)
  await expect(page.getByText('Bekor qilingan', { exact: true })).toBeVisible()
  expect(await stockQty(url, 'CHL', 'Polaroid')).toBe(before + 1)
})
