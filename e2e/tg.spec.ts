import { expect, type Page, test } from '@playwright/test'

/**
 * The staff Telegram Mini App. Telegram itself is faked (its script is replaced) and so is the API: a real sign-in
 * needs the bot's token. The fake server keeps the rules that matter: who may enter, and a job's moves.
 */
test.use({ viewport: { width: 375, height: 700 }, hasTouch: true })

const INIT_DATA = 'user=%7B%22id%22%3A1001%7D&auth_date=1&hash=abc'
const BRANCHES = ['Chilonzor', 'Samarqand']
const LABEL = { new: '🆕 Yangi', in_progress: '🔧 Jarayonda', ready: '✅ Tayyor' } as const
type Status = keyof typeof LABEL

interface Job {
  id: string
  status: Status
  mine: boolean
  overdue?: boolean
}
interface World {
  initData: string
  scheme: 'light' | 'dark'
  master: boolean
  branches: number
  jobs: Job[]
  /** every /tg request answers with this error */
  deny?: { status: number; message: string }
  /** the next status change is refused */
  refuse?: string
  auth: (string | undefined)[]
  erpCalls: string[]
}

const row = (j: Job) => ({
  id: j.id,
  number: `WJ-${j.id}`,
  status: j.status,
  status_label: LABEL[j.status],
  due_date: j.overdue ? '2020-01-02' : '2099-01-02',
  due_label: j.overdue ? '02.01 (kechikdi!)' : '02.01',
  branch_name: BRANCHES[0],
  order_number: `S-${j.id}`,
  customer_name: `Mijoz ${j.id}`,
})

function detail(j: Job) {
  const moves = !j.mine
    ? [{ status: 'in_progress', label: '✋ Olaman' }]
    : j.status === 'ready'
      ? [{ status: 'in_progress', label: '↩️ Qayta ishga' }]
      : [
          { status: 'ready', label: '✅ Tayyor' },
          { status: 'out_of_stock', label: "📦 Material yo'q" },
          { status: 'special_order', label: '🚚 Maxsus buyurtma' },
        ]
  return {
    ...row(j),
    master_name: j.mine ? 'Usta Aliyev' : null,
    is_mine: j.mine,
    note: "Ramka bilan ehtiyot bo'ling",
    lines: [
      { name: 'Linza 1.56 HMC', eye: 'OD', qty: '1.000' },
      { name: 'Linza 1.56 HMC', eye: 'OS', qty: '1.000' },
      { name: 'Oprava Ray-Ban', eye: null, qty: '1.000' },
    ],
    rx: [
      { eye: 'OD', sph: '1.25', cyl: '-0.50', axis: 90, add_power: null, pd_far: '31.5' },
      { eye: 'OS', sph: '-2.00', cyl: null, axis: null, add_power: '1.00', pd_far: '32.0' },
    ],
    moves,
  }
}

async function open(page: Page, init: Partial<World> = {}, path = '/tg-staff'): Promise<World> {
  const w: World = {
    initData: INIT_DATA,
    scheme: 'light',
    master: true,
    branches: 1,
    jobs: [
      { id: '1', status: 'in_progress', mine: true, overdue: true },
      { id: '2', status: 'ready', mine: true },
      { id: '3', status: 'new', mine: false },
    ],
    auth: [],
    erpCalls: [],
    ...init,
  }
  await page.route('https://telegram.org/js/telegram-web-app.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        const calls = (window.__tg = { ready: 0, expand: 0, close: 0, haptic: [], confirms: [], answer: true, back: null })
        const themed = []
        window.Telegram = { WebApp: {
          initData: ${JSON.stringify(w.initData)}, colorScheme: ${JSON.stringify(w.scheme)},
          isVersionAtLeast: () => true,
          ready: () => calls.ready++, expand: () => calls.expand++, close: () => calls.close++,
          onEvent: (e, f) => themed.push(f), offEvent: () => {},
          setHeaderColor: (c) => { calls.header = c }, setBackgroundColor: () => {},
          showConfirm: (m, cb) => { calls.confirms.push(m); setTimeout(() => cb(calls.answer), 0) },
          BackButton: { show: () => {}, hide: () => {}, onClick: (f) => { calls.back = f }, offClick: () => { calls.back = null } },
          HapticFeedback: { impactOccurred: (s) => calls.haptic.push(s), notificationOccurred: (s) => calls.haptic.push(s) },
        } }
        calls.theme = (s) => { window.Telegram.WebApp.colorScheme = s; themed.forEach((f) => f()) }`,
    }),
  )
  page.on('request', (r) => {
    const p = new URL(r.url()).pathname
    if (p.startsWith('/api/') && !p.startsWith('/api/v1/tg/')) w.erpCalls.push(p)
  })
  await page.route(/\/api\/v1\/tg\//, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const p = url.pathname.replace('/api/v1/tg', '')
    w.auth.push(req.headers().authorization)
    const error = (status: number, message: string) => route.fulfill({ status, json: { error: { code: 'x', message } } })
    if (w.deny) return error(w.deny.status, w.deny.message)
    if (p === '/me') {
      const cards = BRANCHES.slice(0, w.branches).map((branch_name, i) => ({
        employee_id: `e${i}`,
        branch_id: `b${i}`,
        branch_name,
        position: w.master ? 'master' : 'seller',
        permissions: w.master ? ['workshop.read', 'workshop.update'] : [],
      }))
      const ready_count = w.jobs.filter((j) => j.mine && j.status === 'ready').length
      return route.fulfill({ json: { name: 'Usta Aliyev', is_master: w.master, cards, ready_count } })
    }
    if (p === '/balance') {
      const by_branch = BRANCHES.slice(0, w.branches).map((branch_name) => ({ branch_name, balance: '750000.00' }))
      return route.fulfill({
        json: { name: 'Usta Aliyev', balance: '1500000.00', pending: '80000.00', accrued: '2000000.00', paid: '500000.00', by_branch },
      })
    }
    if (p === '/jobs') {
      const scope = url.searchParams.get('scope')
      const all = w.jobs.filter((j) =>
        scope === 'free' ? !j.mine : j.mine && (scope === 'ready') === (j.status === 'ready'),
      )
      const [limit, offset] = [Number(url.searchParams.get('limit')), Number(url.searchParams.get('offset'))]
      const items = all.slice(offset, offset + limit).map((j) => ({ ...row(j), overdue: !!j.overdue }))
      return route.fulfill({ json: { items, total: all.length, limit, offset } })
    }
    const job = w.jobs.find((j) => j.id === p.split('/')[2])
    if (!job) return error(404, 'Ish topilmadi')
    if (req.method() === 'POST') {
      if (w.refuse) {
        const message = w.refuse
        w.refuse = undefined
        return error(409, message)
      }
      job.status = (req.postDataJSON() as { status: Status }).status
      job.mine = true
      const message = job.status === 'ready' ? 'Tayyor! Kassaga xabar ketdi' : 'Ish sizda: boshlandi'
      return route.fulfill({ json: { message, job: detail(job) } })
    }
    return route.fulfill({ json: detail(job) })
  })
  await page.goto(path)
  return w
}

const tg = <T>(page: Page, expr: string) => page.evaluate<T>(`window.__tg.${expr}`)
const tab = (page: Page, name: RegExp) => page.getByRole('navigation', { name: "Ishlar ro'yxati" }).getByRole('link', { name })
const back = (page: Page) => page.evaluate('window.__tg.back()')

test("Telegram'siz ochilsa: botga yuboradi, ERP login chiqmaydi", async ({ page }) => {
  const w = await open(page, { initData: '' })
  await expect(page.getByRole('heading', { name: "Ilovani Telegram'dagi bot ichidan oching" })).toBeVisible()
  await expect(page).toHaveURL(/\/tg-staff$/)
  expect(w.auth).toHaveLength(0)
})

test("usta: uch ro'yxat, imzo har so'rovda, ERP'ga so'rov ketmaydi", async ({ page }) => {
  const w = await open(page)
  await expect(page.getByRole('heading', { name: 'Usta Aliyev' })).toBeVisible()
  await expect(page.getByRole('link', { name: /WJ-1/ })).toContainText('Mijoz 1')
  await expect(page.getByText('02.01 (kechikdi!)')).toHaveClass(/text-danger/)
  await expect(page.getByText('WJ-2')).toHaveCount(0)

  await expect(tab(page, /Tayyor/)).toHaveText('Tayyor(1)')
  await tab(page, /Tayyor/).click()
  await expect(page.getByRole('link', { name: /WJ-2/ })).toBeVisible()
  await tab(page, /Bo'sh/).click()
  await expect(page.getByRole('link', { name: /WJ-3/ })).toBeVisible()

  expect(await tg(page, 'ready')).toBeGreaterThan(0)
  expect(await tg(page, 'expand')).toBeGreaterThan(0)
  expect(new Set(w.auth)).toEqual(new Set([`tma ${INIT_DATA}`]))
  expect(w.erpCalls.filter((p) => !p.endsWith('/health'))).toEqual([])
  // Telegram's sign-in data stays in memory
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain('hash=')
})

test("bo'sh ishni olish: xabar, karta va ro'yxatlar yangilanadi, orqaga tugmasi ro'yxatga qaytaradi", async ({ page }) => {
  await open(page)
  await tab(page, /Bo'sh/).click()
  await page.getByRole('link', { name: /WJ-3/ }).click()
  await expect(page.getByRole('heading', { name: 'WJ-3' })).toBeVisible()
  await expect(page.getByText('Hali olinmagan')).toBeVisible()

  await page.getByRole('button', { name: 'Olaman' }).click()
  await expect(page.getByText('Ish sizda: boshlandi')).toBeVisible()
  await expect(page.getByText('Siz', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: "Material yo'q" })).toBeVisible()
  expect(await tg(page, 'haptic')).toEqual(['light', 'success'])

  await back(page)
  await expect(page).toHaveURL(/tab=free$/)
  await expect(page.getByText("Hozir ish yo'q")).toBeVisible()
  await tab(page, /Mening/).click()
  await expect(page.getByRole('link', { name: /WJ-3/ })).toBeVisible()
})

test("ish kartasi: retsept belgisi bilan, Tayyor faqat tasdiqdan keyin", async ({ page }) => {
  await open(page)
  await page.getByRole('link', { name: /WJ-1/ }).click()
  await expect(page.getByRole('row', { name: /^OD/ }).getByRole('cell')).toHaveText(['+1,25', '-0,50', '90', '—', '31,5'])
  await expect(page.getByRole('row', { name: /^OS/ }).getByRole('cell')).toHaveText(['-2,00', '—', '—', '+1,00', '32'])
  await expect(page.getByText("Ramka bilan ehtiyot bo'ling")).toBeVisible()

  await page.evaluate('window.__tg.answer = false')
  await page.getByRole('button', { name: 'Tayyor' }).click()
  await expect.poll(() => tg<string[]>(page, 'confirms').then((c) => c.length)).toBe(1)
  await expect(page.getByRole('button', { name: "Material yo'q" })).toBeEnabled()

  await page.evaluate('window.__tg.answer = true')
  await page.getByRole('button', { name: 'Tayyor' }).click()
  await expect(page.getByText('Tayyor! Kassaga xabar ketdi')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Qayta ishga' })).toBeVisible()
  await back(page)
  await expect(tab(page, /Tayyor/)).toHaveText('Tayyor(2)')
})

test("409: server sababi chiqadi va ro'yxat yangilanadi; topilmagan ish: xabar", async ({ page }) => {
  const w = await open(page)
  await tab(page, /Bo'sh/).click()
  await page.getByRole('link', { name: /WJ-3/ }).click()
  w.refuse = 'Bu ishni boshqa usta oldi'
  await page.getByRole('button', { name: 'Olaman' }).click()
  await expect.poll(() => w.refuse).toBeUndefined() // refused first, only then is the job gone
  w.jobs = w.jobs.filter((j) => j.id !== '3')
  await expect(page.getByText('Bu ishni boshqa usta oldi')).toBeVisible()
  expect(await tg(page, 'haptic')).toEqual(['light', 'error'])
  await page.getByRole('button', { name: 'Yangilash' }).click()
  await expect(page.getByText('Ish topilmadi')).toBeVisible()
  await back(page)
  await expect(page.getByText("Hozir ish yo'q")).toBeVisible()
})

test('uzun ro\'yxat: "Yana yuklash" qolganini qo\'shadi', async ({ page }) => {
  await open(page, { jobs: Array.from({ length: 60 }, (_, i) => ({ id: String(i + 1), status: 'new', mine: true })) })
  const rows = page.locator('main ul > li')
  await expect(rows).toHaveCount(50)
  await page.getByRole('button', { name: 'Yana yuklash' }).click()
  await expect(rows).toHaveCount(60)
  await expect(page.getByRole('button', { name: 'Yana yuklash' })).toHaveCount(0)
})

test("usta bo'lmagan xodim: faqat balans; ikki filial: filiallar bo'yicha", async ({ page }) => {
  const w = await open(page, { master: false, branches: 2 })
  await expect(page.getByRole('heading', { name: 'Balans' })).toBeVisible()
  await expect(page.getByText(/^1\s500\s000/)).toBeVisible()
  await expect(page.getByText('Samarqand')).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await page.goto('/tg-staff/jobs/1')
  await expect(page.getByRole('heading', { name: 'Balans' })).toBeVisible()
  expect(w.erpCalls.filter((p) => !p.endsWith('/health'))).toEqual([])
})

test("ustaning ikki filiali bo'lsa, ish qatorida filial ko'rinadi; Balans pastki menyuda", async ({ page }) => {
  await open(page, { branches: 2 })
  await expect(page.getByRole('link', { name: /WJ-1/ })).toContainText('Chilonzor')
  await page.getByRole('navigation', { name: "Bo'limlar" }).getByRole('link', { name: 'Balans' }).click()
  await expect(page.getByText('Olishingiz mumkin')).toBeVisible()
  await expect(page.getByText("ertaga qo'shiladi")).toHaveCount(0) // a master's share is written at once
})

test('401 va 403: nima qilish kerakligi yoziladi; ilova ochiq turganda ham', async ({ page }) => {
  const w = await open(page)
  await expect(page.getByRole('link', { name: /WJ-1/ })).toBeVisible()
  w.deny = { status: 401, message: 'Sessiya eskirgan: ilovani yopib, qayta oching' }
  await tab(page, /Bo'sh/).click()
  await expect(page.getByRole('heading', { name: 'Ilovani yopib, qayta oching' })).toBeVisible()
  await page.getByRole('button', { name: 'Yopish' }).click()
  expect(await tg(page, 'close')).toBe(1)
  await expect(page).toHaveURL(/\/tg-staff/) // never the ERP login

  w.deny = { status: 403, message: "Siz botga ulanmagansiz: menejerdan kod so'rab, botga yuboring" }
  await page.reload()
  await expect(page.getByRole('heading', { name: /botga ulanmagansiz/ })).toBeVisible()
  w.deny = undefined
  await page.getByRole('button', { name: 'Qayta tekshirish' }).click()
  await expect(page.getByRole('link', { name: /WJ-3/ })).toBeVisible()
})

test("mavzu Telegram'dan olinadi; barmoq uchun joy yetarli, yonga surilmaydi", async ({ page }) => {
  await open(page, { scheme: 'dark' })
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme)
  await expect(page.getByRole('link', { name: /WJ-1/ })).toBeVisible()
  expect(await theme()).toBe('dark')
  await page.evaluate("window.__tg.theme('light')")
  expect(await theme()).toBe('light')
  expect(await page.evaluate(() => localStorage.getItem('optika-theme'))).toBeNull()

  await page.setViewportSize({ width: 320, height: 640 })
  const check = async () => {
    const small = await page.evaluate(() =>
      Array.from(document.querySelectorAll('a,button'))
        .map((e) => ({ t: e.textContent || e.getAttribute('aria-label'), h: e.getBoundingClientRect().height }))
        .filter((e) => e.h < 44),
    )
    expect(small).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  }
  await check()
  await page.getByRole('link', { name: /WJ-1/ }).click()
  await expect(page.getByRole('row', { name: /^OD/ })).toBeVisible()
  await check()
})

test("mavzu tugmasi: tanlangani saqlanadi, Telegram'niki uni almashtirmaydi", async ({ page }) => {
  await open(page, { scheme: 'dark' })
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme)
  const header = () => page.evaluate('window.__tg.header')
  const light = page.getByRole('button', { name: "Yorug' mavzuga o'tish" })
  await expect(light).toBeVisible()
  const night = await header()
  await light.click()
  await expect.poll(theme).toBe('light')
  await expect.poll(header).not.toBe(night) // Telegram's own bar changes with it
  await page.evaluate("window.__tg.theme('dark')")
  expect(await theme()).toBe('light')
  await page.reload()
  await expect(page.getByRole('button', { name: "Qorong'i mavzuga o'tish" })).toBeVisible()
  expect(await theme()).toBe('light')
})

test('Telegram skripti yuklanmasa: tushunarli xabar', async ({ page }) => {
  await page.route('https://telegram.org/**', (r) => r.abort())
  await page.goto('/tg-staff')
  await expect(page.getByRole('heading', { name: 'Ilova yuklanmadi' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Qayta urinish' })).toBeVisible()
})
