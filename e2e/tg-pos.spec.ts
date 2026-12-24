import { type APIRequestContext, expect, type Page, test } from '@playwright/test'

import { adminApi, barcodeOf, setStock, stockQty, USERS } from './helpers'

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
  payments: { amount: string }[]
}
interface Till {
  sessionId: string
  cashId: string
}

const rows = (page: Page) => page.getByRole('list', { name: 'Savatdagi mahsulotlar' }).getByRole('listitem')
const finder = (page: Page) => page.getByLabel('Mahsulot nomi yoki shtrix-kodi')
const toPay = (page: Page) => page.getByRole('button', { name: "To'lash", exact: true })
const tab = (page: Page, name: string | RegExp) => page.getByRole('navigation', { name: "Bo'limlar" }).getByRole('link', { name })
const paid = (page: Page) => page.getByRole('heading', { name: "To'landi" })
const card = (page: Page, text: string) =>
  page.getByRole('list', { name: "To'lanmagan sotuvlar" }).getByRole('listitem').filter({ hasText: text })

async function openApp(page: Page, permissions: string[] = ['pos.sell'], path = '/tg-staff') {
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
      const [login, password] = USERS.cashier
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
  if (!r || !cash) throw new Error('register')
  const sessions = (await (
    await api.get('/api/v1/pos/sessions', { params: { register_id: r.id, status: 'open', limit: 1 } })
  ).json()) as { items: { id: string }[] }
  const s = sessions.items[0]
  if (!s) throw new Error('no open shift')
  return { sessionId: s.id, cashId: cash.id }
}

/** A sale begun on the shop's computer: parked under a name, or just left unpaid. */
async function computerSale(api: APIRequestContext, sessionId: string, label?: string): Promise<Order> {
  const v = ((await (await api.get('/api/v1/catalog/variants', { params: { q: 'Biotrue' } })).json()) as { items: { id: string }[] })
    .items[0]
  const r = await api.post('/api/v1/pos/orders', {
    headers: SPA,
    data: { session_id: sessionId, lines: [{ variant_id: v?.id, qty: '1' }] },
  })
  expect(r.ok(), await r.text()).toBeTruthy()
  const order = (await r.json()) as Order
  if (label) expect((await api.post(`/api/v1/pos/orders/${order.id}/hold`, { headers: SPA, data: { label } })).ok()).toBeTruthy()
  return order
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
  await expect(sale).toContainText(/Biotrue.*×\s1/)
  await expect(sale).toContainText('Naqd')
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

test('the camera reads a barcode: one look is one piece', async ({ page }) => {
  await page.addInitScript((ean) => {
    const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
    const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
    const inverse = (s: string) => s.replace(/./g, (c) => (c === '0' ? '1' : '0'))
    const [first = 0, ...d] = [...ean].map(Number)
    const left = d.slice(0, 6).map((n, i) => {
      const odd = L[n] ?? ''
      return PARITY[first]?.[i] === 'L' ? odd : [...inverse(odd)].reverse().join('')
    })
    const right = d.slice(6).map((n) => inverse(L[n] ?? ''))
    const bits = `101${left.join('')}01010${right.join('')}101`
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
      return Promise.resolve(c.captureStream(10))
    }
  }, code)
  await openTill(page)
  await page.getByRole('button', { name: 'Skanerlash' }).first().click()
  const done = page.getByRole('button', { name: /^Tayyor/ })
  await expect(done).toHaveText(/savatda 1 ta/, { timeout: 20_000 })
  await page.waitForTimeout(2_500) // the box is still in front of the camera
  await expect(done).toHaveText(/savatda 1 ta/)
  await done.click()
  await expect(rows(page)).toContainText(['Biotrue'])
})
