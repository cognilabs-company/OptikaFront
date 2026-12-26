import { type APIRequestContext, expect, type Page, test } from '@playwright/test'

import { adminApi, answerConfirm, barcodeOf, fakeExams, manyProducts, setCreditHeadroom, setStock, stockQty, sum, USERS } from './helpers'

/**
 * The cashier's till inside the staff Mini App, on the real backend. Only what needs Telegram is faked: its script,
 * who the person is (`/tg/me`) and the PIN door (`/tg/session`, answered with an ordinary login of the demo cashier).
 */
test.use({ viewport: { width: 375, height: 667 }, hasTouch: true })

const PIN = '2580'
const SPA = { 'X-Requested-With': 'XMLHttpRequest' }

interface Order {
  id: string
  number: string
  status: string
  amount_total: string
  deposit_total: string
  delivery_status: string
  lines: { qty: string; qty_returned: string }[]
  payments: { amount: string }[]
}
interface Till {
  registerId: string
  sessionId: string
  cashId: string
  creditId: string
}

const rows = (page: Page) => page.getByRole('list', { name: 'Savatdagi mahsulotlar' }).getByRole('listitem')
const finder = (page: Page) => page.getByLabel('Mahsulot nomi yoki shtrix-kodi')
const toPay = (page: Page) => page.getByRole('button', { name: "To'lash", exact: true })
const tab = (page: Page, name: string | RegExp) => page.getByRole('navigation', { name: "Bo'limlar" }).getByRole('link', { name })
const paid = (page: Page) => page.getByRole('heading', { name: "To'landi" })
const card = (page: Page, text: string) =>
  page.getByRole('list', { name: "To'lanmagan sotuvlar" }).getByRole('listitem').filter({ hasText: text })

async function openApp(page: Page, permissions: string[] = ['pos.sell'], path = '/tg-staff', who: keyof typeof USERS = 'cashier') {
  const api = await adminApi(test.info().project.use.baseURL ?? '')
  const branches = (await (await api.get('/api/v1/branches')).json()) as { id: string; code: string; name: string }[]
  await api.dispose()
  const branch = branches.find((b) => b.code === 'CHL')
  if (!branch) throw new Error('branch CHL')
  await page.route('https://telegram.org/js/telegram-web-app.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        const n = () => {}
        window.Telegram = { WebApp: {
          initData: 'user=1&hash=abc', colorScheme: 'light', isVersionAtLeast: () => true,
          ready: n, expand: n, close: n, onEvent: n, offEvent: n, setHeaderColor: n, setBackgroundColor: n,
          enableClosingConfirmation: n, disableClosingConfirmation: n, enableVerticalSwipes: n, disableVerticalSwipes: n,
          showConfirm: (m, cb) => setTimeout(() => cb(true), 0),
          BackButton: { show: n, hide: n, onClick: (f) => { window.__back = f }, offClick: n },
          HapticFeedback: { impactOccurred: n, notificationOccurred: n },
        } }`,
    }),
  )
  await page.route(/\/api\/v1\/tg\//, async (route) => {
    const req = route.request()
    expect(req.headers().authorization).toBe('tma user=1&hash=abc')
    const path = new URL(req.url()).pathname
    if (path.endsWith('/me')) {
      const cards = [{ employee_id: 'e1', branch_id: branch.id, branch_name: branch.name, position: 'cashier', permissions }]
      return route.fulfill({ json: { name: 'Kassir', is_master: false, permissions, cards, ready_count: 0 } })
    }
    if (path.endsWith('/session')) {
      const sent = req.postDataJSON() as { employee_id: string; pin: string }
      expect(sent.employee_id).toBe('e1')
      if (sent.pin !== PIN)
        return route.fulfill({ status: 401, json: { error: { code: 'unauthorized', message: "PIN noto'g'ri" } } })
      const [login, password] = USERS[who]
      const r = await page.request.post('/api/v1/auth/login', { data: { login, password }, headers: SPA }) // sets the cookie
      expect(r.ok()).toBeTruthy()
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ json: { name: 'Kassir', balance: '0', pending: '0', accrued: '0', paid: '0', by_branch: [] } })
  })
  await page.goto(path)
}

async function enterPin(page: Page, pin: string) {
  for (const d of pin) await page.getByRole('button', { name: d, exact: true }).click()
  await page.getByRole('button', { name: 'Kirish' }).click()
}

async function openTill(page: Page) {
  await openApp(page)
  await expect(page.getByRole('heading', { name: 'Kassa PIN kodi' })).toBeVisible({ timeout: 20_000 })
  await enterPin(page, PIN)
  const open = page.getByRole('button', { name: 'Smenani ochish' })
  await expect(open.or(finder(page))).toBeVisible({ timeout: 20_000 })
  if (await open.isVisible()) {
    await open.click() // the sum the drawer should hold is already filled in
    await expect(finder(page)).toBeVisible()
  }
}

/** The open shift and the cash method, as the till itself sees them (the page is signed in). */
async function till(api: APIRequestContext): Promise<Till> {
  const registers = (await (await api.get('/api/v1/pos/registers')).json()) as {
    id: string
    methods: { id: string; type: string }[]
  }[]
  const r = registers[0]
  const cash = r?.methods.find((m) => m.type === 'cash')
  const credit = r?.methods.find((m) => m.type === 'credit')
  if (!r || !cash) throw new Error('register')
  const sessions = (await (
    await api.get('/api/v1/pos/sessions', { params: { register_id: r.id, status: 'open', limit: 1 } })
  ).json()) as { items: { id: string }[] }
  const s = sessions.items[0]
  if (!s) throw new Error('no open shift')
  return { registerId: r.id, sessionId: s.id, cashId: cash.id, creditId: credit?.id ?? '' }
}

/** A sale begun on the shop's computer: parked under a name, or just left unpaid. */
async function computerSale(api: APIRequestContext, sessionId: string, label?: string, more = {}, qty = '1'): Promise<Order> {
  const v = ((await (await api.get('/api/v1/catalog/variants', { params: { q: 'Biotrue' } })).json()) as { items: { id: string }[] })
    .items[0]
  const r = await api.post('/api/v1/pos/orders', {
    headers: SPA,
    data: { session_id: sessionId, lines: [{ variant_id: v?.id, qty }], ...more },
  })
  expect(r.ok(), await r.text()).toBeTruthy()
  const order = (await r.json()) as Order
  if (label) expect((await api.post(`/api/v1/pos/orders/${order.id}/hold`, { headers: SPA, data: { label } })).ok()).toBeTruthy()
  return order
}

/** Something done to an order on the shop's computer. */
async function onComputer(api: APIRequestContext, path: string, data: unknown): Promise<Order> {
  const r = await api.post(`/api/v1/pos/orders/${path}`, { headers: SPA, data })
  expect(r.ok(), await r.text()).toBeTruthy()
  return (await r.json()) as Order
}

async function customerId(api: APIRequestContext): Promise<string> {
  const r = await api.get('/api/v1/customers', { params: { q: 'Gulnora' } })
  return ((await r.json()) as { items: { id: string }[] }).items[0]?.id ?? ''
}

const read = async (api: APIRequestContext, id: string) => (await (await api.get(`/api/v1/pos/orders/${id}`)).json()) as Order

async function addByCode(page: Page, code: string) {
  await finder(page).fill(code)
  await finder(page).press('Enter')
  await expect(finder(page)).toHaveValue('')
}

const pickCash = (page: Page) => page.getByRole('button', { name: /^Naqd/ }).click()

let code = ''
test.beforeAll(async ({ baseURL }) => {
  await setStock(baseURL ?? '', 'CHL', { Biotrue: 50 })
  code = await barcodeOf(baseURL ?? '', 'Biotrue')
})

test('without the right to sell there is no till, and the ERP is never asked', async ({ page }) => {
  const erp: string[] = []
  page.on('request', (r) => {
    const p = new URL(r.url()).pathname
    if (p.startsWith('/api/') && !p.startsWith('/api/v1/tg/')) erp.push(p)
  })
  await openApp(page, [], '/tg-staff/pos')
  await expect(page).toHaveURL(/\/tg-staff$/)
  await expect(page.getByRole('heading', { name: /balans/i }).first()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('link', { name: 'Sotuv', exact: true })).toHaveCount(0)
  expect(erp).toEqual([])
})

test('a wrong PIN is refused, the right one opens the till', async ({ page }) => {
  await openApp(page)
  await enterPin(page, '0000')
  await expect(page.getByText("PIN noto'g'ri")).toBeVisible()
  await expect(page.getByRole('status', { name: "0 ta raqam kiritildi" })).toBeVisible() // empty again
  await enterPin(page, PIN)
  await expect(finder(page).or(page.getByRole('button', { name: 'Smenani ochish' }))).toBeVisible({ timeout: 20_000 })
})

test('the browser holds the cookie back (Telegram Web): it says where the till opens', async ({ page }) => {
  await openApp(page)
  await page.route('**/api/v1/tg/session', (route) => route.fulfill({ status: 204 })) // the PIN is right, no cookie sticks
  await enterPin(page, PIN)
  await expect(page.getByText('Kassa bu yerda ochilmaydi. Telefondagi Telegram ilovasidan oching')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Kassa PIN kodi' })).toBeVisible()
})

test('a look at the balance does not ask for the PIN again, and the cart waits; a fresh start does ask', async ({ page }) => {
  await openTill(page)
  await addByCode(page, code)
  await tab(page, 'Balans').click()
  await expect(page).toHaveURL(/\/balance$/)
  await expect(page.getByText("bugungi sotuvlar ertaga qo'shiladi")).toBeVisible() // or a seller takes the 0 for a mistake
  await tab(page, /^Sotuv$/).click()
  await expect(rows(page)).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Kassa PIN kodi' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Kassa PIN kodi' })).toBeVisible({ timeout: 20_000 })
})

test('a sale by a typed barcode: change is shown, the stock and the list know it', async ({ page, baseURL }) => {
  await openTill(page)
  const before = await stockQty(baseURL ?? '', 'CHL', 'Biotrue')
  await addByCode(page, code)
  await addByCode(page, code) // the same code twice = two pieces of one line
  await expect(rows(page)).toHaveCount(1)
  await expect(page.getByLabel(/Biotrue.*: soni/)).toHaveValue('2')
  await page.getByRole('button', { name: /Biotrue.*: kamaytirish/ }).click()
  await expect(page.getByLabel(/Biotrue.*: soni/)).toHaveValue('1')

  await toPay(page).click()
  await pickCash(page)
  await page.getByRole('button', { name: '+100k' }).click()
  await toPay(page).click()
  await expect(paid(page)).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Qaytim' })).toContainText(/100\s000/)
  const number = (await page.getByText(/S-CHL-\d+/).first().textContent())?.match(/S-CHL-\d+/)?.[0] ?? '?'
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()
  await expect(rows(page)).toHaveCount(0)

  await tab(page, 'Sotuvlar').click()
  const sale = page.getByRole('list', { name: 'Sotuvlar' }).getByRole('listitem').filter({ hasText: number })
  await expect(sale).toBeVisible()
  await sale.getByRole('button').click()
  await expect(page.getByRole('heading', { name: number })).toBeVisible()
  await expect(page.getByLabel('Mahsulotlar')).toContainText(/Biotrue.*×\s1/)
  await expect(page.getByLabel("To'lovlar")).toContainText('Naqd')
  await page.evaluate(() => (window as unknown as { __back: () => void }).__back())
  await expect(sale).toBeVisible()
  expect(await stockQty(baseURL ?? '', 'CHL', 'Biotrue')).toBe(before - 1)
})

test('an unknown code says so and adds nothing', async ({ page }) => {
  await openTill(page)
  await finder(page).fill('9999999999994')
  await finder(page).press('Enter')
  await expect(page.getByText(/shtrix-kodli mahsulot topilmadi/)).toBeVisible()
  await page.getByRole('button', { name: 'Qidiruvni tozalash' }).click()
  await expect(rows(page)).toHaveCount(0)
})

for (const negative of [false, true])
  test(`search with "hide what is out of stock", selling below zero ${negative ? 'allowed' : 'forbidden'}`, async ({ page }) => {
    await page.route(/\/api\/v1\/pos\/registers(\?|$)/, async (route) => {
      const r = await route.fetch()
      const list = (await r.json()) as object[]
      await route.fulfill({ json: list.map((x) => ({ ...x, hide_out_of_stock: true, allow_negative_stock: negative, show_stock_qty: true })) })
    })
    const asked = await manyProducts(page, { count: 47, stock: (n) => (n > 25 ? '3' : n % 2 ? '0' : undefined) })
    await openTill(page)
    await finder(page).fill('Sinov')
    const found = page.getByRole('list', { name: 'Topilgan mahsulotlar' }).getByRole('listitem')
    if (negative) {
      // what may be sold is found, in stock or not; the rest comes with scrolling
      await expect(found).toHaveCount(20)
      await expect(found.first()).toContainText('omborda 0 ta')
      expect(asked).toEqual([0])
      await found.last().scrollIntoViewIfNeeded()
      await expect(found).toHaveCount(40)
      await found.last().scrollIntoViewIfNeeded()
      await expect(found).toHaveCount(47)
    } else {
      // the first 25 are out of stock: not "nothing found", the list looks further by itself
      await expect(found).toHaveCount(15)
      await expect(found.first()).toContainText('Sinov linza 26')
      await found.last().scrollIntoViewIfNeeded()
      await expect(found).toHaveCount(22)
    }
    expect(asked).toEqual([0, 20, 40])
    await expect(page.getByText('Yuklanmoqda…')).toHaveCount(0)
  })

test("the computer's parked cart and its unfinished sale are finished on the phone", async ({ page }) => {
  await openTill(page)
  const api = page.request
  const { sessionId, cashId } = await till(api)
  const label = `Telefon ${Date.now()}`
  const parked = await computerSale(api, sessionId, label)
  const left = await computerSale(api, sessionId)
  const elsewhere = await computerSale(api, sessionId)

  // parked: becomes this phone's cart
  await tab(page, /Kutishda/).click()
  await page.getByRole('button', { name: 'Yangilash' }).click()
  await expect(tab(page, /Kutishda/)).toContainText(/\d/)
  await card(page, label).getByRole('button', { name: 'Davom ettirish' }).click()
  await expect(rows(page)).toHaveCount(1)
  await toPay(page).click()
  await pickCash(page)
  await toPay(page).click()
  await expect(paid(page)).toBeVisible()
  expect((await read(api, parked.id)).status).toBe('paid') // the same sale, not a second one
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()

  // left unpaid: straight to the money
  await tab(page, /Kutishda/).click()
  await card(page, left.number).getByRole('button', { name: "To'lash" }).click()
  await pickCash(page)
  await toPay(page).click()
  await expect(paid(page)).toBeVisible()
  await page.getByRole('button', { name: 'Yangi sotuv' }).click()
  await expect(finder(page)).toBeVisible()
  expect((await read(api, left.id)).status).toBe('paid')

  // paid on the computer while the phone still shows it: the money is not asked for again
  await tab(page, /Kutishda/).click()
  await expect(card(page, elsewhere.number)).toBeVisible()
  const pay = await api.post(`/api/v1/pos/orders/${elsewhere.id}/pay`, {
    headers: SPA,
    data: { session_id: sessionId, payments: [{ method_id: cashId, amount: elsewhere.amount_total }] },
  })
  expect(pay.ok(), await pay.text()).toBeTruthy()
  await card(page, elsewhere.number).getByRole('button', { name: "To'lash" }).click()
  await expect(page.getByText("Bu sotuv allaqachon to'langan")).toBeVisible()
  await expect(toPay(page)).toHaveCount(0)
  expect((await read(api, elsewhere.id)).payments).toHaveLength(1)
})

test('a cart put on hold on the phone waits under its name, and can be cancelled', async ({ page }) => {
  await openTill(page)
  await addByCode(page, code)
  const label = `Kutish ${Date.now()}`
  await page.getByRole('button', { name: 'Kutish', exact: true }).click()
  const box = page.getByRole('dialog')
  await box.getByRole('textbox').fill(label)
  await box.locator('button[type=submit]').click()
  await expect(box).toHaveCount(0)
  await expect(rows(page)).toHaveCount(0)
  await tab(page, /Kutishda/).click()
  await card(page, label).getByRole('button', { name: /bekor qilish/ }).click()
  await expect(card(page, label)).toHaveCount(0)
})

test('the answer to the payment is lost on the way: counted as paid, once', async ({ page }) => {
  await openTill(page)
  await addByCode(page, code)
  await toPay(page).click()
  await pickCash(page)
  let id = ''
  let sent = 0
  await page.route(/\/pos\/orders\/[^/]+\/pay$/, async (route) => {
    sent += 1
    id = /orders\/([^/]+)\/pay/.exec(route.request().url())?.[1] ?? ''
    await route.fetch() // the server took it…
    await route.abort('connectionreset') // …and the phone never heard
  })
  await toPay(page).click()
  await expect(paid(page)).toBeVisible()
  expect(sent).toBe(1)
  expect((await read(page.request, id)).payments).toHaveLength(1)
})

test('the session runs out with a full cart: the PIN again, and the cart is still there', async ({ page }) => {
  await openTill(page)
  await addByCode(page, code)
  await page.context().clearCookies()
  await toPay(page).click()
  await expect(page.getByText('Kirish vaqti tugadi, PIN kodni qayta kiriting')).toBeVisible()
  await enterPin(page, PIN)
  await expect(rows(page)).toHaveCount(1)
  await toPay(page).click()
  await expect(page.getByRole('heading', { name: "To'lov" })).toBeVisible()
  await page.evaluate(() => (window as unknown as { __back: () => void }).__back())
  await page.getByRole('button', { name: 'Sotuvni bekor qilish' }).click() // leave no unpaid sale behind
  await expect(rows(page)).toHaveCount(0)
})

/** A camera that sees one EAN-13 barcode; `show` puts another product in front of it. */
async function fakeCamera(page: Page, first: string) {
  await page.addInitScript((ean) => {
    const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
    const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
    const inverse = (s: string) => s.replace(/./g, (c) => (c === '0' ? '1' : '0'))
    const barsOf = (digits: string) => {
      const [first = 0, ...d] = [...digits].map(Number)
      const left = d.slice(0, 6).map((n, i) => {
        const odd = L[n] ?? ''
        return PARITY[first]?.[i] === 'L' ? odd : [...inverse(odd)].reverse().join('')
      })
      const right = d.slice(6).map((n) => inverse(L[n] ?? ''))
      return `101${left.join('')}01010${right.join('')}101`
    }
    let bits = barsOf(ean)
    const tracks: MediaStreamTrack[] = []
    Object.assign(window, { __show: (next: string) => (bits = barsOf(next)), __cameras: () => tracks.map((t) => t.readyState) })
    navigator.mediaDevices.getUserMedia = () => {
      const c = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 })
      const g = c.getContext('2d')
      const draw = () => {
        if (!g) return
        g.fillStyle = 'white'
        g.fillRect(0, 0, 1280, 720)
        g.fillStyle = 'black'
        ;[...bits].forEach((b, i) => b === '1' && g.fillRect(400 + i * 5, 220, 5, 280))
      }
      draw()
      window.setInterval(draw, 100)
      const stream = c.captureStream(10)
      tracks.push(...stream.getTracks())
      return Promise.resolve(stream)
    }
  }, first)
  return (next: string) => page.evaluate((c) => (window as unknown as { __show: (c: string) => void }).__show(c), next)
}

test('the camera reads a barcode: one look is one piece', async ({ page }) => {
  await fakeCamera(page, code)
  await openTill(page)
  await page.getByRole('button', { name: 'Skanerlash' }).first().click()
  const done = page.getByRole('button', { name: /^Tayyor/ })
  await expect(done).toHaveText(/savatda 1 ta/, { timeout: 20_000 })
  await page.waitForTimeout(2_500) // the box is still in front of the camera
  await expect(done).toHaveText(/savatda 1 ta/)
  await done.click()
  await expect(rows(page)).toContainText(['Biotrue'])
})

test('the camera is asked for once for many scans, and given back when idle or when the app is left', async ({ page }) => {
  await page.clock.install()
  await fakeCamera(page, code)
  await openTill(page)
  // every request for the camera so far, and whether it is still on (Telegram on Android asks the person at each one)
  const cameras = () => page.evaluate(() => (window as unknown as { __cameras: () => string[] }).__cameras())
  const scan = async (units: number) => {
    await page.getByRole('button', { name: 'Skanerlash' }).first().click()
    const done = page.getByRole('button', { name: /^Tayyor/ })
    await expect(done).toHaveText(new RegExp(`savatda ${units} ta`), { timeout: 20_000 })
    await done.click()
    await expect(finder(page)).toBeVisible()
  }
  await scan(1)
  await scan(2)
  await scan(3)
  expect(await cameras()).toEqual(['live'])

  await page.clock.fastForward('05:01')
  await expect.poll(cameras).toEqual(['ended'])
  await scan(4)
  expect(await cameras()).toEqual(['ended', 'live'])

  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  expect(await cameras()).toEqual(['ended', 'ended'])
})

test('slow internet: a product shown while the one before it is still being looked up is not lost', async ({ page, baseURL }) => {
  const other = await barcodeOf(baseURL ?? '', 'Polaroid')
  const show = await fakeCamera(page, code)
  await openTill(page)
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  const asked: string[] = []
  await page.route(/\/catalog\/barcode\//, async (route) => {
    const c = new URL(route.request().url()).pathname.split('/').pop() ?? ''
    asked.push(c)
    if (c === code) await held
    await route.continue()
  })
  await page.getByRole('button', { name: 'Skanerlash' }).first().click()
  await expect.poll(() => asked).toEqual([code])
  await show(other)
  await expect.poll(() => asked).toEqual([code, other]) // asked for at once, the first is still waiting
  await page.waitForTimeout(1_000) // it leaves the picture before the first answer comes
  answer()
  const done = page.getByRole('button', { name: /^Tayyor/ })
  await expect(done).toHaveText(/savatda 2 ta/)
  await done.click()
  await expect(rows(page)).toHaveCount(2)
})

test('a pre-order: one more deposit, ready, the rest of the money, and back to the same list', async ({ page }) => {
  await openTill(page)
  const api = page.request
  const { sessionId, cashId } = await till(api)
  const draft = await computerSale(api, sessionId, undefined, { customer_id: await customerId(api) })
  await onComputer(api, `${draft.id}/deposit`, { session_id: sessionId, method_id: cashId, amount: '10000' })

  await tab(page, 'Sotuvlar').click()
  await page.getByText('Depozit', { exact: true }).click()
  const inList = (name: string) => page.getByRole('list', { name }).getByRole('listitem').filter({ hasText: draft.number })
  await inList('Kutilmoqda').getByRole('button').click()
  await page.getByRole('button', { name: "Depozit qo'shish" }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByLabel("Depozit (so'm)").fill('5 000')
  await sheet.getByRole('button', { name: 'Depozitni olish' }).click()
  await expect(sheet).toHaveCount(0)
  expect(Number((await read(api, draft.id)).deposit_total)).toBe(15_000)

  await page.getByRole('button', { name: 'Tayyor', exact: true }).click()
  await expect(page.getByText('Oldindan buyurtma: tayyor')).toBeVisible()
  await page.evaluate(() => (window as unknown as { __back: () => void }).__back())
  await inList('Tayyor').getByRole('button').click()
  const pay = page.getByRole('button', { name: "Qolganini to'lash va berish" })
  await pay.click()
  await expect(page.getByRole('heading', { name: "To'lov" })).toBeVisible()
  await page.evaluate(() => (window as unknown as { __back: () => void }).__back()) // changed their mind: the order again
  await pay.click()
  await pickCash(page)
  await toPay(page).click()
  await expect(paid(page)).toBeVisible()
  const after = await read(api, draft.id)
  expect(after.status).toBe('paid')
  expect(after.payments.reduce((t, p) => t + Number(p.amount), 0)).toBe(Number(after.amount_total))
})

test('a debt is taken without a cart, and the debt goes down by exactly that', async ({ page, baseURL }) => {
  await setCreditHeadroom(baseURL ?? '', 'Gulnora', 1_000_000)
  await openTill(page)
  const api = page.request
  const { sessionId, creditId } = await till(api)
  const customer = await customerId(api)
  const o = await computerSale(api, sessionId, undefined, { customer_id: customer })
  await onComputer(api, `${o.id}/pay`, { session_id: sessionId, payments: [{ method_id: creditId, amount: o.amount_total }] })
  const debt = async () => Number(((await (await api.get(`/api/v1/pos/customers/${customer}/debt`)).json()) as { debt: string }).debt)
  const before = await debt()

  await tab(page, 'Sotuvlar').click()
  await page.getByText('Qarz', { exact: true }).click()
  const row = page.getByRole('list', { name: 'Mijozlar' }).getByRole('button', { name: /Gulnora/ })
  await expect(row).toContainText("so'm") // among the debtors, with the sum
  await page.getByLabel('Mijoz ismi yoki telefoni').fill('Gulnora')
  await row.first().click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: new RegExp(o.number) }).click() // the order it is paid for
  await sheet.getByRole('button', { name: /^Naqd/ }).click()
  await sheet.getByRole('textbox', { name: /^Naqd/ }).fill('1 000')
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/debt-tg.png` })
  await sheet.getByRole('button', { name: /qabul qilish/i }).click()
  await expect(sheet.getByText("Qarz to'lovi qabul qilindi")).toBeVisible()
  expect(await debt()).toBe(before - 1_000)
})

test('paid earlier, handed over now', async ({ page, baseURL }) => {
  await openTill(page)
  const api = page.request
  const { registerId, sessionId, cashId } = await till(api)
  const admin = await adminApi(baseURL ?? '')
  const all = (await (await admin.get('/api/v1/pos/registers')).json()) as { id: string; ship_later: boolean; methods: { id: string }[] }[]
  const register = all.find((r) => r.id === registerId)
  const was = register?.ship_later ?? false
  const allow = async (ship_later: boolean) => {
    const data = { ...register, method_ids: register?.methods.map((m) => m.id), ship_later }
    const r = await admin.put(`/api/v1/pos/registers/${registerId}`, { data })
    expect(r.ok(), await r.text()).toBeTruthy()
  }
  await allow(true)
  let o: Order
  try {
    o = await computerSale(api, sessionId, undefined, { ship_later: true })
    await onComputer(api, `${o.id}/pay`, { session_id: sessionId, payments: [{ method_id: cashId, amount: o.amount_total }] })
  } finally {
    await allow(was)
    await admin.dispose()
  }
  await tab(page, 'Sotuvlar').click()
  await page.getByLabel('Mijoz, telefon yoki chek raqami').fill(o.number)
  await page.getByRole('list', { name: 'Barcha smenalardan' }).getByRole('button', { name: o.number }).click()
  await page.getByRole('button', { name: 'Topshirish' }).click()
  await expect(page.getByText('Yakunlangan')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Topshirish' })).toHaveCount(0)
  expect((await read(api, o.id)).delivery_status).toBe('delivered')
})

test('a refund: no button without the right to it; the goods come back to the stock, piece by piece', async ({ page, baseURL }) => {
  await openTill(page)
  const { sessionId, cashId } = await till(page.request)
  const draft = await computerSale(page.request, sessionId, undefined, {}, '2')
  const payments = [{ method_id: cashId, amount: draft.amount_total }]
  await onComputer(page.request, `${draft.id}/pay`, { session_id: sessionId, payments })
  const refund = page.getByRole('button', { name: 'Qaytarish', exact: true })
  await tab(page, 'Sotuvlar').click()
  await page.getByRole('list').getByRole('button', { name: draft.number }).click()
  await expect(page.getByLabel('Mahsulotlar')).toBeVisible()
  await expect(refund).toHaveCount(0) // the demo cashier's role has no refunds

  await page.unrouteAll({ behavior: 'wait' })
  await openApp(page, undefined, `/tg-staff/pos/sales?id=${draft.id}`, 'admin')
  await enterPin(page, PIN)
  await expect(refund).toBeVisible()
  const stock = await stockQty(baseURL ?? '', 'CHL', 'Biotrue')
  await refund.click()
  const sheet = page.getByRole('dialog')
  const send = sheet.getByRole('button', { name: 'Qaytarish', exact: true })
  await sheet.getByRole('button', { name: /oshirish$/ }).click() // one of the two
  await expect(send).toBeDisabled() // no reason yet
  await sheet.getByRole('button', { name: 'Nuqsoni bor' }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await send.click()
  await answerConfirm(page)
  await expect(page.getByText(/Qaytarish rasmiylashtirildi: R/)).toBeVisible()
  await expect(sheet).toHaveCount(0)
  expect(Number((await read(page.request, draft.id)).lines[0]?.qty_returned)).toBe(1)
  expect(await stockQty(baseURL ?? '', 'CHL', 'Biotrue')).toBe(stock + 1)

  await refund.click() // a single piece is left: it is chosen by itself
  await sheet.getByRole('button', { name: 'Nuqsoni bor' }).click()
  await send.click()
  await answerConfirm(page)
  await expect(refund).toHaveCount(0) // nothing left to give back
  expect(Number((await read(page.request, draft.id)).lines[0]?.qty_returned)).toBe(2)
})

test('refund and sell again: the goods and the customer land in the cart, what was in it is asked about first', async ({ page }) => {
  await openApp(page, undefined, undefined, 'admin')
  await expect(page.getByRole('heading', { name: 'Kassa PIN kodi' })).toBeVisible({ timeout: 20_000 })
  await enterPin(page, PIN)
  await addByCode(page, code)
  await toPay(page).click() // a sale begun and left unpaid: its draft must not stay behind
  await expect(page.getByRole('heading', { name: "To'lov" })).toBeVisible()
  await page.evaluate(() => (window as unknown as { __back: () => void }).__back())
  const { sessionId, cashId } = await till(page.request)
  const unpaid = async () => {
    const params = { session_id: sessionId, status: 'draft', limit: 100 }
    return ((await (await page.request.get('/api/v1/pos/orders', { params })).json()) as { items: Order[] }).items.length
  }
  const drafts = await unpaid()
  const o = await computerSale(page.request, sessionId, undefined, { customer_id: await customerId(page.request) }, '3')
  await onComputer(page.request, `${o.id}/pay`, { session_id: sessionId, payments: [{ method_id: cashId, amount: o.amount_total }] })

  await tab(page, 'Sotuvlar').click()
  await page.getByRole('list').getByRole('button', { name: o.number }).click()
  await page.getByRole('button', { name: 'Qaytarib, qayta sotish' }).click()
  await answerConfirm(page) // the cart is not empty
  const sheet = page.getByRole('dialog', { name: 'Qaytarib, qayta sotish' })
  const more = sheet.getByRole('button', { name: /oshirish$/ })
  await more.click()
  await more.click() // two of the three
  await sheet.getByRole('button', { name: 'Xato urilgan' }).click()
  await sheet.getByRole('button', { name: 'Qaytarib, savatga' }).click()
  await answerConfirm(page)
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page).first()).toContainText('Biotrue')
  await expect(page.getByText(/Gulnora/).first()).toBeVisible()
  expect(Number((await read(page.request, o.id)).lines[0]?.qty_returned)).toBe(2)
  expect(await unpaid()).toBe(drafts - 1)

  await toPay(page).click()
  await pickCash(page)
  await toPay(page).click()
  await expect(paid(page)).toBeVisible()
  const params = { session_id: sessionId, limit: 5 }
  const sold = ((await (await page.request.get('/api/v1/pos/orders', { params })).json()) as { items: Order[] }).items
  const again = sold.find((x) => x.status === 'paid' && x.id !== o.id && Number(x.lines[0]?.qty) === 2)
  expect(Number(again?.amount_total)).toBe((Number(o.amount_total) / 3) * 2)
})

// the last one: it closes the shift that the others sell on
test('the shift: cash in, the closing with its report, a new shift, and the old sale is still found', async ({ page }) => {
  await openTill(page)
  const api = page.request
  const { sessionId, cashId } = await till(api)
  const drafts = (await (await api.get('/api/v1/pos/orders', { params: { session_id: sessionId, status: 'draft', limit: 100 } })).json()) as {
    items: Order[]
  }
  for (const d of drafts.items) await onComputer(api, `${d.id}/cancel`, undefined) // left by other tests: they block closing
  const sold = await computerSale(api, sessionId)
  await onComputer(api, `${sold.id}/pay`, { session_id: sessionId, payments: [{ method_id: cashId, amount: sold.amount_total }] })

  await tab(page, 'Smena').click()
  const expected = page.getByRole('row', { name: /^Kutilgan naqd/ }).getByRole('cell')
  await expect(expected).toBeVisible()
  // a long payment name wraps: the report never scrolls sideways, on the narrowest phone too
  await page.setViewportSize({ width: 320, height: 640 })
  const wider = () =>
    page.getByRole('table').evaluate((t) => [t.scrollWidth - (t.parentElement?.clientWidth ?? 0), document.documentElement.scrollWidth - innerWidth])
  expect(Math.max(...(await wider()))).toBeLessThanOrEqual(0)
  await page.setViewportSize({ width: 375, height: 700 })
  const before = sum(await expected.textContent())
  await page.getByRole('button', { name: 'Kiritish', exact: true }).click()
  const move = page.getByRole('dialog')
  await move.getByLabel("Summa (so'm)").fill('7 000')
  await move.getByLabel('Sabab').fill('Mayda pul')
  await move.getByRole('button', { name: 'Kiritish', exact: true }).click()
  await expect(move).toHaveCount(0)
  await expect.poll(async () => sum(await expected.textContent())).toBe(before + 7_000)

  await page.getByRole('button', { name: 'Smenani yopish' }).click()
  await expect(page.getByText('Smena kompyuterdagi kassada ham yopiladi')).toBeVisible()
  await answerConfirm(page)
  await expect(page.getByRole('heading', { name: /^Smena yopildi/ })).toBeVisible()
  await page.getByRole('button', { name: 'Tushunarli' }).click()
  await page.getByRole('button', { name: 'Smenani ochish' }).click()
  await expect(finder(page)).toBeVisible()
  expect((await till(api)).sessionId).not.toBe(sessionId)

  await tab(page, 'Sotuvlar').click()
  await page.getByLabel('Mijoz, telefon yoki chek raqami').fill(sold.number)
  await expect(page.getByRole('list', { name: 'Barcha smenalardan' }).getByRole('listitem')).toHaveCount(1)
})

test('a prescription: said on the sale when there is one, linked with a tap, silent when there is none', async ({ page }) => {
  await fakeExams(page, [
    { day: '2026-12-20', sph: '-3.00', order: true },
    { day: '2026-11-02', sph: '-2.25' },
  ])
  await openTill(page)
  await addByCode(page, code)
  const sheet = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Usta', exact: true }).click()
  await expect(sheet.getByRole('checkbox')).toHaveCount(0)
  // no customer yet: the sheet leads to the customer
  await sheet.getByRole('button', { name: 'Mijozni tanlang' }).click()
  await sheet.getByPlaceholder('Mijoz: ism yoki telefon...').fill('Gulnora')
  await sheet.getByRole('button', { name: /Gulnora Saidova/ }).click()
  await sheet.getByRole('button', { name: 'Tayyor' }).click()

  const strip = page.getByRole('button', { name: /^Retsept/ })
  await expect(strip).toHaveText('Retsept bor: OD -2,25/-0,50 · OS -1,75')
  await strip.click()
  await expect(sheet.getByRole('checkbox')).toHaveCount(1)
  await sheet.getByRole('listitem').filter({ has: page.getByRole('table') }).click() // anywhere on the card
  await expect(sheet.getByRole('checkbox')).toBeChecked()
  await sheet.getByRole('button', { name: 'Batafsil' }).click()
  await expect(sheet).toContainText('Sinov Optometrist')
  await expect(sheet.getByRole('button', { name: /chop etish/ })).toHaveCount(0) // nothing to print with on a phone
  const table = await sheet.getByRole('table').boundingBox()
  expect((table?.x ?? 0) + (table?.width ?? 999)).toBeLessThan(375) // five columns fit without scrolling sideways
  await sheet.getByRole('button', { name: 'Tayyor' }).click()
  await expect(strip).toHaveText('Retsept: OD -2,25/-0,50 · OS -1,75')
})
