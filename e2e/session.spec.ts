import { expect, type Page, test } from '@playwright/test'

import { answerConfirm, login, menu, setStock, sum } from './helpers'

/**
 * The whole life of a shift on the Samarqand till (the other POS tests use Chilonzor): open, cash in/out, sale,
 * draft, close with a shortage, reopen, close with a surplus, and two screens working on the same till.
 */
test.describe.configure({ mode: 'serial' })

const openBtn = (page: Page) => page.getByRole('button', { name: 'Smenani ochish' })
const closeBtn = (page: Page) => page.getByRole('button', { name: 'Smenani yopish' })
const saleTab = (page: Page) => page.getByRole('tab', { name: 'Sotuv' })
const opening = (page: Page) => page.getByLabel("Boshlang'ich naqd (so'm)")
const counted = (page: Page) => page.getByLabel("Kassada sanalgan naqd (so'm)")
const x = (page: Page) => page.getByRole('region', { name: /X-hisobot/ })
const z = (page: Page) => page.getByRole('region', { name: /Smena yopildi/ })
const cell = (page: Page, name: RegExp, box = x) => box(page).getByRole('row', { name }).getByRole('cell')
const value = async (page: Page, name: RegExp) => sum(await cell(page, name).textContent())

async function toTill(page: Page) {
  await login(page, 'cashierSam')
  await menu(page).getByRole('link', { name: 'Kassa' }).click()
  await expect(openBtn(page).or(saleTab(page))).toBeVisible({ timeout: 20_000 })
}

async function toShift(page: Page) {
  await page.getByRole('tab', { name: /Smena/ }).click()
  await expect(cell(page, /Kutilgan naqd/)).toBeVisible()
}

async function open(page: Page, cash: string) {
  await opening(page).fill(cash)
  const differs = await page.getByText(/^Oxirgi yopilishdagidan/).isVisible()
  await openBtn(page).click()
  if (differs) await answerConfirm(page)
  await expect(saleTab(page)).toBeVisible()
}

async function cashMove(page: Page, direction: 'Olish (seyfga)' | 'Kiritish', amount: string, reason: string) {
  await page.getByText(direction, { exact: true }).click() // the radio itself is visually hidden
  await page.getByLabel("Summa (so'm)").fill(amount)
  await page.getByLabel('Sabab').fill(reason)
  await page.getByRole('button', { name: 'Saqlash' }).click()
}

async function close(page: Page, cash: number) {
  await counted(page).fill(String(cash))
  await closeBtn(page).click()
  await answerConfirm(page)
  await expect(z(page)).toBeVisible()
}

async function sell(page: Page) {
  await page.getByLabel('Mahsulot: shtrix-kod (Enter) yoki nom').fill('Biotrue')
  await page.getByRole('listbox', { name: 'Topilgan mahsulotlar' }).getByRole('option', { name: /Biotrue/ }).click()
  await page.getByRole('button', { name: "To'lovga o'tish" }).click()
}

test.beforeAll(async ({ baseURL, browser }) => {
  await setStock(baseURL ?? '', 'SAM', { Biotrue: 20 })
  // a failed earlier run may have left the shift open
  const page = await browser.newPage({ baseURL })
  await toTill(page)
  if (await saleTab(page).isVisible()) {
    await toShift(page)
    await page.waitForLoadState('networkidle')
    const drafts = page.getByRole('list', { name: 'Qoralama buyurtmalar' }).getByRole('button', { name: /bekor qilish/i })
    while ((await drafts.count()) > 0) {
      const before = await drafts.count()
      await drafts.first().click()
      await answerConfirm(page)
      await expect(drafts).toHaveCount(before - 1)
    }
    await close(page, Math.max(0, await value(page, /Kutilgan naqd/)))
  }
  await page.close()
})

test("ochish: noto'g'ri summa rad etiladi, to'g'ri summa X-hisobotga tushadi", async ({ page }) => {
  await toTill(page)
  for (const bad of ['-5000', 'abc']) {
    await opening(page).fill(bad)
    await openBtn(page).click()
    await expect(page.getByText("Summa noto'g'ri")).toBeVisible()
  }
  await open(page, '100 000')
  await toShift(page)
  await expect(cell(page, /Boshlang'ich naqd/)).toHaveText("100 000 so'm")
  await expect(cell(page, /Kutilgan naqd/)).toHaveText("100 000 so'm")
  await expect(cell(page, /Cheklar soni/)).toHaveText('0')
  await page.reload() // the shift is on the server, not in the tab
  await expect(saleTab(page)).toBeVisible()
})

test('kirim va chiqim: tekshiruvlar va kutilgan naqd', async ({ page }) => {
  await toTill(page)
  await toShift(page)
  await cashMove(page, 'Kiritish', '0', 'nol')
  await expect(page.getByText('Musbat summa kiriting')).toBeVisible()
  await cashMove(page, 'Kiritish', '30 000', '')
  await expect(page.getByText('Sababini yozing')).toBeVisible()

  await cashMove(page, 'Kiritish', '30 000', 'Mayda pul')
  await expect(page.getByText('Kassaga pul kiritildi')).toBeVisible()
  await expect(cell(page, /Kutilgan naqd/)).toHaveText("130 000 so'm")
  await cashMove(page, 'Olish (seyfga)', '20 000,50', 'Seyfga')
  await expect(page.getByText('Kassadan pul olindi')).toBeVisible()
  await expect(cell(page, /Kutilgan naqd/)).toHaveText("109 999,50 so'm")
  await expect(cell(page, /Kassaga kiritildi/)).toHaveText("30 000 so'm")
  await expect(cell(page, /Kassadan olindi/)).toHaveText("20 000,50 so'm")
  const sum = page.getByLabel("Summa (so'm)")
  await expect(sum).toHaveValue('') // ready for the next one

  await cashMove(page, 'Olish (seyfga)', '5 000 000', 'Ortiqcha')
  await expect(page.getByRole('alert')).toContainText("5 000 000 so'm olib bo'lmaydi")
  await expect(cell(page, /Kutilgan naqd/)).toHaveText("109 999,50 so'm")
  await cashMove(page, 'Kiritish', '99999999999999999999', 'Juda katta')
  await expect(page.getByRole('alert')).toContainText('Summa juda katta')
  await sum.fill('')
  await sum.pressSequentially('1250,567') // the third decimal is not taken
  await expect(sum).toHaveValue('1 250,56')
})

test('naqd sotuv kutilgan naqdni oshiradi, karta oshirmaydi', async ({ page }) => {
  await toTill(page)
  await toShift(page)
  const before = await value(page, /Kutilgan naqd/)
  await saleTab(page).click()
  for (const method of [/^Naqd/, /^(Karta|Uzcard|Humo|Terminal)/]) {
    await sell(page)
    await page.getByRole('button', { name: method }).first().click()
    await page.getByRole('button', { name: "To'lash" }).click()
    await expect(page.getByRole('status').filter({ hasText: "To'landi" })).toBeVisible()
    await page.getByRole('button', { name: 'Yangi sotuv' }).click()
  }
  await toShift(page)
  await expect(cell(page, /Cheklar soni/)).toHaveText('2')
  const total = await value(page, /^Sotuv/)
  expect(await value(page, /Kutilgan naqd/)).toBe(before + total / 2)
})

test('qoralama yopishni to\'xtatadi; bekor qilingach kamomad bilan yopiladi', async ({ page }) => {
  await toTill(page)
  await sell(page) // a server draft now exists, unpaid
  await expect(page.getByText(/^Jami \(S-/)).toBeVisible()
  await toShift(page)
  const expected = await value(page, /Kutilgan naqd/)

  await closeBtn(page).click()
  await expect(page.getByText("Summa noto'g'ri")).toBeVisible() // nothing counted yet

  await counted(page).fill(String(expected - 5000))
  await closeBtn(page).click()
  await answerConfirm(page)
  await expect(page.getByRole('alert')).toContainText('yakunlanmagan')
  await expect(z(page)).toHaveCount(0)

  await page.getByRole('list', { name: 'Qoralama buyurtmalar' }).getByRole('button').first().click()
  await answerConfirm(page)
  await expect(page.getByRole('list', { name: 'Qoralama buyurtmalar' })).toHaveCount(0)

  await closeBtn(page).click()
  await answerConfirm(page, false) // changed their mind: still open
  await expect(closeBtn(page)).toBeVisible()
  await expect(z(page)).toHaveCount(0)

  await close(page, expected - 5000)
  await expect(cell(page, /^Farq/, z)).toHaveText("-5 000 so'm")
  await page.getByRole('button', { name: 'Tushunarli' }).click()
  await expect(openBtn(page)).toBeVisible()
})

test('qayta ochish: oxirgi summa taklif qilinadi, boshqasi so\'raladi; yangi smena noldan; ortiqcha pul bilan yopiladi', async ({ page }) => {
  await toTill(page)
  // what the test before counted at closing is offered; another sum is asked about
  const offered = sum(await opening(page).inputValue())
  expect(offered).toBeGreaterThan(5000)
  await expect(page.getByText(/^Oxirgi yopilishda kassada/)).toBeVisible()
  await expect(page.getByText(/^Oxirgi yopilishdagidan/)).toHaveCount(0)
  await opening(page).fill('')
  await openBtn(page).click()
  await expect(page.getByText(/^Summani kiriting \(/)).toBeVisible()
  await opening(page).fill(String(offered - 5000).replace('.', ','))
  await expect(page.getByText(/^Oxirgi yopilishdagidan 5\s000\sso'm kam/)).toBeVisible()
  await openBtn(page).click()
  await expect(page.getByRole('alertdialog')).toContainText(/Kassadagi naqd 5\s000\sso'm kam/)
  await answerConfirm(page, false) // counts again
  await expect(openBtn(page)).toBeEnabled()
  await open(page, '0') // the money went to the safe
  await toShift(page)
  await expect(cell(page, /Kutilgan naqd/)).toHaveText("0 so'm")
  await expect(cell(page, /Cheklar soni/)).toHaveText('0')
  await close(page, 7000)
  await expect(cell(page, /^Farq/, z)).toHaveText("7 000 so'm")
})

test("ochish: oxirgi summa yuklanmasa ham kiritilgan summa yo'qolmaydi", async ({ page }) => {
  // the last test closed with 7 000; the server does not answer that question while the form loads
  const closed = (u: URL) => u.pathname.endsWith('/pos/sessions') && u.searchParams.get('status') === 'closed'
  await page.route(closed, (r) => r.fulfill({ status: 500, json: { detail: 'x' } }))
  await toTill(page)
  await expect(page.getByText("Oxirgi yopilishdagi summani yuklab bo'lmadi")).toBeVisible({ timeout: 20_000 })
  await expect(opening(page)).toHaveValue('') // no guess
  await opening(page).fill('3 000')
  await page.unroute(closed)
  await openBtn(page).click()
  await expect(page.getByRole('alertdialog')).toContainText(/Kassadagi naqd 4\s000\sso'm kam/) // answered by now
  await answerConfirm(page, false)
  await expect(opening(page)).toHaveValue('3 000')
})

test('ikki oyna: boshqa oynada ochilgan va yopilgan smena shu yerda ham yangilanadi', async ({ page, context }) => {
  await toTill(page)
  const other = await context.newPage()
  await other.goto('/pos')
  await expect(openBtn(other)).toBeVisible()

  await open(page, '10 000')
  await openBtn(other).click() // already open: leads into that shift instead of a dead end
  await expect(saleTab(other)).toBeVisible()
  await expect(other.getByText('smena allaqachon ochilgan')).toBeVisible()

  await toShift(page)
  await toShift(other)
  await expect(cell(other, /Boshlang'ich naqd/)).toHaveText("10 000 so'm")
  await close(page, 10_000)
  await expect(page.getByText('boshqa oynada yoki qurilmada yopilgan')).toHaveCount(0) // closed right here
  await counted(other).fill('10 000')
  await closeBtn(other).click()
  await answerConfirm(other)
  await expect(openBtn(other)).toBeVisible()
  await expect(other.getByText('boshqa oynada yoki qurilmada yopilgan')).toBeVisible()
})

test("ikki oyna: yopilgan smenada sotuv boshlansa, ochish formasiga o'tadi", async ({ page, context }) => {
  await toTill(page)
  await open(page, '0')
  const other = await context.newPage()
  await other.goto('/pos')
  await expect(saleTab(other)).toBeVisible()
  await toShift(page)
  await close(page, 0)

  await sell(other)
  await expect(openBtn(other)).toBeVisible()
  await expect(other.getByText('boshqa oynada yoki qurilmada yopilgan')).toBeVisible()
})
