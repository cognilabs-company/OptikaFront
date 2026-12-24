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
const counted = (page: Page) => page.getByLabel("Sanalgan naqd (so'm)")
const left = (page: Page) => page.getByLabel("Kassada qoladi (so'm)")
const toSafe = (page: Page) => page.getByText('Seyfga topshiriladi', { exact: true }).locator('..').getByRole('status')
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

/** The window for moving cash by hand; closed again once the move is saved. */
const cashBox = (page: Page) => page.getByRole('dialog', { name: /^Kassa(ga pul kiritish|dan olish)/ })

async function cashMove(page: Page, direction: 'Olish (seyfga)' | 'Kiritish', amount: string, reason: string) {
  const box = cashBox(page)
  const title = direction === 'Kiritish' ? 'Kassaga pul kiritish' : 'Kassadan olish (seyfga)'
  if (!(await page.getByRole('dialog', { name: title }).isVisible())) {
    if (await box.isVisible()) await page.keyboard.press('Escape')
    await expect(box).toHaveCount(0)
    await page.getByRole('button', { name: direction, exact: true }).click()
  }
  await box.getByLabel("Summa (so'm)").fill(amount)
  await box.getByLabel('Sabab').fill(reason)
  await box.locator('button[type=submit]').click()
}

/** `cash` null: the ready sums are confirmed as they stand. */
async function close(page: Page, cash: number | null, stays = 0) {
  if (cash !== null) await counted(page).fill(String(cash))
  if (stays > 0) await left(page).fill(String(stays))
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
  await expect(cashBox(page)).toHaveCount(0) // done: the report is in sight again

  await cashMove(page, 'Olish (seyfga)', '5 000 000', 'Ortiqcha')
  await expect(page.getByRole('alert').filter({ hasText: "5 000 000 so'm olib bo'lmaydi" })).toBeVisible()
  await expect(cashBox(page)).toContainText(/Kassada 109\s999,50\sso'm bo'lishi kerak/)
  await cashMove(page, 'Kiritish', '99999999999999999999', 'Juda katta')
  await expect(page.getByRole('alert').filter({ hasText: 'Summa juda katta' })).toBeVisible()
  const sum = cashBox(page).getByLabel("Summa (so'm)")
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

  // both sums stand ready: what the shift should hold, and nothing stays in the drawer
  await expect.poll(async () => sum(await counted(page).inputValue())).toBe(expected)
  await expect(left(page)).toHaveValue('0')
  expect(sum(await toSafe(page).textContent())).toBe(expected)
  await counted(page).fill('')
  await closeBtn(page).click()
  await expect(page.getByText("Summa noto'g'ri")).toBeVisible()
  await counted(page).fill('0')
  await expect(page.getByText(/^Kutilgan naqddan .+ kam\. Bu farq hisobga yoziladi/)).toBeVisible()
  await left(page).fill('10')
  await closeBtn(page).click()
  await expect(page.getByText("Sanalgan naqddan ko'p qoldirib bo'lmaydi")).toBeVisible()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await left(page).fill('0')

  await counted(page).fill(String(expected - 5000))
  await closeBtn(page).click()
  await answerConfirm(page)
  await expect(page.getByRole('alert')).toContainText('yakunlanmagan')
  await expect(z(page)).toHaveCount(0)

  await page.getByRole('list', { name: 'Qoralama buyurtmalar' }).getByRole('button', { name: /bekor qilish/ }).first().click()
  await answerConfirm(page)
  await expect(page.getByRole('list', { name: 'Qoralama buyurtmalar' })).toHaveCount(0)

  await closeBtn(page).click()
  await answerConfirm(page, false) // changed their mind: still open
  await expect(closeBtn(page)).toBeVisible()
  await expect(z(page)).toHaveCount(0)

  await close(page, expected - 5000, 20_000)
  await expect(cell(page, /^Farq/, z)).toHaveText("-5 000 so'm")
  expect(sum(await cell(page, /Seyfga topshirildi/, z).textContent())).toBe(expected - 25_000)
  await expect(cell(page, /Kassada qoldi/, z)).toHaveText("20 000 so'm")
  await page.getByRole('button', { name: 'Tushunarli' }).click()
  await expect(openBtn(page)).toBeVisible()
})

test('qayta ochish: kassada qoldirilgan summa taklif qilinadi, farq izohi bilan yoziladi; ortiqcha pul bilan yopiladi', async ({ page }) => {
  await toTill(page)
  // what the test before left in the drawer is offered (not what it counted); another sum is asked about
  await expect(opening(page)).toHaveValue('20 000')
  await expect(page.getByText(/^Oxirgi yopilishda kassada/)).toBeVisible()
  await expect(page.getByText(/^Oxirgi yopilishdagidan/)).toHaveCount(0)
  await opening(page).fill('')
  await openBtn(page).click()
  await expect(page.getByText(/^Summani kiriting \(/)).toBeVisible()
  await expect(page.getByLabel('Farq sababi (ixtiyoriy)')).toHaveCount(0)
  await opening(page).fill('15 000')
  await expect(page.getByText(/^Oxirgi yopilishdagidan 5\s000\sso'm kam/)).toBeVisible()
  await openBtn(page).click()
  await expect(page.getByRole('alertdialog')).toContainText(/Kassadagi naqd 5\s000\sso'm kam/)
  await expect(page.getByRole('alertdialog')).toContainText("kamomad bo'lib yoziladi")
  await answerConfirm(page, false) // counts again
  await expect(openBtn(page)).toBeEnabled()
  await opening(page).fill('0')
  await page.getByLabel('Farq sababi (ixtiyoriy)').fill('Mayda pul olingan')
  await open(page, '0')
  await expect(page.getByText(/^Ochilishdagi farq: -20\s000\sso'm \(Mayda pul olingan\)/)).toBeVisible()
  await toShift(page)
  await expect(cell(page, /Ochilishdagi farq/)).toHaveText("-20 000 so'm")
  await expect(cell(page, /Farq sababi/)).toHaveText('Mayda pul olingan')
  await expect(cell(page, /Kutilgan naqd/)).toHaveText("0 so'm")
  await expect(cell(page, /Cheklar soni/)).toHaveText('0')
  await close(page, 7000, 7000)
  await expect(cell(page, /^Farq/, z).first()).toHaveText('Mayda pul olingan')
  await expect(z(page).getByRole('row', { name: /^Farq 7/ })).toBeVisible()
  await expect(cell(page, /Seyfga topshirildi/, z)).toHaveText("0 so'm")
})

test("ochish: oxirgi summa yuklanmasa ham kiritilgan summa yo'qolmaydi", async ({ page }) => {
  // the last test left 7 000 in the drawer; the server does not answer that question while the form loads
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

test('kunlik tartib: tayyor summalar tasdiqlanadi, ertasi kuni kassa farqsiz 0 dan boshlanadi', async ({ page }) => {
  await toTill(page)
  await expect(opening(page)).toHaveValue('0') // the last close left nothing
  await openBtn(page).click()
  await expect(saleTab(page)).toBeVisible() // no question
  await sell(page)
  await page.getByRole('button', { name: /^Naqd/ }).first().click()
  await page.getByRole('button', { name: "To'lash" }).click()
  await expect(page.getByRole('status').filter({ hasText: "To'landi" })).toBeVisible()
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()
  await toShift(page)
  await expect(cell(page, /Ochilishdagi farq/)).toHaveCount(0)
  await expect.poll(() => value(page, /Kutilgan naqd/)).toBeGreaterThan(0)
  const day = await value(page, /Kutilgan naqd/)
  await close(page, null)
  await expect(cell(page, /^Farq/, z)).toHaveText("0 so'm")
  expect(sum(await cell(page, /Seyfga topshirildi/, z).textContent())).toBe(day)
  await page.getByRole('button', { name: 'Tushunarli' }).click()
  await expect(opening(page)).toHaveValue('0')
})

test("yakunlanmagan sotuv shu yerdan to'lanadi, kutishdagisi savatga qaytadi; 1024×768 da scroll'siz", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await toTill(page)
  await open(page, '0')
  await sell(page) // a draft nobody finished: the page is reloaded and the cart is gone
  await expect(page.getByText(/^Jami \(S-/)).toBeVisible()
  await page.reload()
  await expect(saleTab(page)).toBeVisible()
  await sell(page)
  await expect(page.getByText(/^Jami \(S-/)).toBeVisible()
  await page.getByRole('button', { name: "Kutishga qo'yish" }).click()
  await page.getByLabel('Belgi (ixtiyoriy)').fill('Qizil kurtka')
  await page.getByRole('dialog').getByRole('button', { name: "Kutishga qo'yish" }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await toShift(page)
  const drafts = page.getByRole('list', { name: 'Qoralama buyurtmalar' }).getByRole('listitem')
  await expect(drafts).toHaveCount(2)
  await expect(closeBtn(page)).toBeInViewport({ ratio: 1 }) // two drafts and still nothing to scroll for
  const plain = drafts.filter({ hasNotText: 'Qizil kurtka' })
  await expect(plain).toContainText('Biotrue') // the cashier sees which sale it is
  const number = /S-[A-Z]+-\d+/.exec((await plain.textContent()) ?? '')?.[0] ?? ''

  await plain.getByRole('button', { name: "To'lash" }).click() // no searching for the number
  const pay = page.getByRole('dialog').filter({ hasText: number })
  await pay.getByRole('button', { name: /^Naqd/ }).click()
  await pay.getByRole('button', { name: "To'lash" }).click()
  await expect(page.getByRole('article').getByRole('status').filter({ hasText: "To'landi" })).toBeVisible()
  await toShift(page)
  await expect(drafts).toHaveCount(1)
  await page.getByRole('tab', { name: 'Buyurtmalar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0) // coming back later does not ask for money again

  await toShift(page)
  await drafts.getByRole('button', { name: 'Davom ettirish' }).click()
  await expect(saleTab(page)).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByLabel(/Biotrue.*: soni/)).toBeVisible()
  await toShift(page)
  await drafts.getByRole('button', { name: "Savatga o'tish" }).click() // the cart's own draft
  await expect(saleTab(page)).toHaveAttribute('aria-selected', 'true')
  await toShift(page)
  await drafts.getByRole('button', { name: /bekor qilish/ }).click()
  await answerConfirm(page)
  await expect(drafts).toHaveCount(0)
  await close(page, null)
  await expect(cell(page, /^Farq/, z)).toHaveText("0 so'm")
})

test('yopish: boshqa oynada sotuv bo\'lsa, tegilmagan summa yangilanib yopiladi', async ({ page, context }) => {
  await toTill(page)
  await open(page, '0')
  await toShift(page)
  await expect(counted(page)).toHaveValue('0')
  const other = await context.newPage()
  await other.goto('/pos')
  await expect(saleTab(other)).toBeVisible()
  await toShift(other)
  await cashMove(other, 'Kiritish', '40 000', 'Mayda pul')
  await expect(other.getByText('Kassaga pul kiritildi')).toBeVisible()
  await close(page, null) // the form was drawn before that money came in
  await expect(cell(page, /^Farq/, z)).toHaveText("0 so'm")
  await expect(cell(page, /Seyfga topshirildi/, z)).toHaveText("40 000 so'm")
})

test("yopish: tasdiq oynasi ochiq turganda pul tushsa, to'xtaydi va yangi summa bilan qayta so'raladi", async ({ page, context }) => {
  await toTill(page)
  await open(page, '0')
  await toShift(page)
  const other = await context.newPage()
  await other.goto('/pos')
  await expect(saleTab(other)).toBeVisible()
  await toShift(other)

  await expect(counted(page)).toHaveValue('0')
  await closeBtn(page).click()
  await expect(page.getByRole('alertdialog')).toContainText(/Seyfga 0\sso'm topshiriladi/)
  await cashMove(other, 'Kiritish', '30 000', 'Mayda pul')
  await expect(other.getByText('Kassaga pul kiritildi')).toBeVisible()
  await answerConfirm(page)
  await expect(page.getByRole('alert').filter({ hasText: /yangi to'lov bor: kutilgan naqd endi 30\s000/ })).toBeVisible()
  await expect(z(page)).toHaveCount(0) // still open, nothing booked
  await expect(counted(page)).toHaveValue('30 000') // the untouched sum follows

  await close(page, null)
  await expect(cell(page, /^Farq/, z)).toHaveText("0 so'm")
  await expect(cell(page, /Seyfga topshirildi/, z)).toHaveText("30 000 so'm")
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
