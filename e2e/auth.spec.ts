import { expect, type Page, test } from '@playwright/test'

import { adminApi, login, logout, menu, USERS } from './helpers'

test('noto\'g\'ri parol: xabar chiqadi, sahifa login\'da qoladi', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Login').fill('kassir')
  await page.getByLabel('Parol').fill('xato-parol')
  await page.getByRole('button', { name: 'Kirish' }).click()
  await expect(page.getByRole('alert')).toHaveText("Login yoki parol noto'g'ri")
  await expect(page).toHaveURL(/\/login$/)
})

test('bo\'sh forma: maydon xatolari', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Kirish' }).click()
  await expect(page.getByText('Loginni kiriting')).toBeVisible()
  await expect(page.getByText('Parolni kiriting')).toBeVisible()
})

test('himoyalangan sahifa login\'ga yo\'naltiradi va keyin qaytaradi', async ({ page }) => {
  await page.goto('/pos')
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Login').fill(USERS.cashier[0])
  await page.getByLabel('Parol').fill(USERS.cashier[1])
  await page.getByRole('button', { name: 'Kirish' }).click()
  await expect(page).toHaveURL(/\/pos$/)
})

test('token sahifa skriptlariga ko\'rinmaydi (httpOnly cookie)', async ({ page, context }) => {
  await login(page, 'cashier')
  expect(await page.evaluate(() => document.cookie)).not.toContain('optika_token')
  const cookie = (await context.cookies()).find((c) => c.name === 'optika_token')
  expect(cookie?.httpOnly).toBe(true)
  expect(cookie?.sameSite).toBe('Strict')
  expect(cookie?.path).toBe('/api')
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }))
  expect(stored).not.toMatch(/eyJ/) // no JWT anywhere in storage
})

test('CSRF: X-Requested-With sarlavhasisiz yozish so\'rovi 403', async ({ page }) => {
  await login(page, 'admin')
  const status = await page.evaluate(async () => {
    const r = await fetch('/api/v1/branches', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'XX', name: 'csrf' }),
    })
    return r.status
  })
  expect(status).toBe(403)
})

/** A cashier of the test's own: changing a demo login's password would break the other tests. */
async function ownCashier(baseURL: string, password: string) {
  const api = await adminApi(baseURL)
  const name = 'parol.sinov'
  const get = async (url: string, params = {}): Promise<unknown> => (await api.get(url, { params })).json()
  const found = (await get('/api/v1/users', { q: name })) as { items: { id: string; login: string }[] }
  const old = found.items.find((u) => u.login === name)
  if (old) {
    const r = await api.patch(`/api/v1/users/${old.id}`, { data: { password } })
    expect(r.ok(), await r.text()).toBeTruthy()
  } else {
    const role = ((await get('/api/v1/roles')) as { id: string; code: string }[]).find((r) => r.code === 'cashier')
    const branch = ((await get('/api/v1/branches')) as { id: string; code: string }[]).find((b) => b.code === 'CHL')
    const r = await api.post('/api/v1/users', {
      data: { login: name, password, full_name: 'Parol Sinov', role_ids: [role?.id], branch_ids: [branch?.id], default_branch_id: branch?.id },
    })
    expect(r.ok(), await r.text()).toBeTruthy()
  }
  await api.dispose()
  return name
}

async function signIn(page: Page, name: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('Login').fill(name)
  await page.getByLabel('Parol').fill(password)
  await page.getByRole('button', { name: 'Kirish' }).click()
}

const userMenu = (page: Page) => page.getByRole('button', { name: /^Foydalanuvchi menyusi/ })

test("parolni almashtirish: 4 raqam yetadi, xato joriy parol chiqarib yubormaydi, boshqa qurilma chiqadi", async ({ page, browser, baseURL }) => {
  const name = await ownCashier(baseURL ?? '', 'eski-parol')
  const other = await browser.newPage({ baseURL })
  for (const p of [page, other]) {
    await signIn(p, name, 'eski-parol')
    await expect(userMenu(p)).toBeVisible({ timeout: 20_000 })
  }

  await userMenu(page).click()
  await page.getByRole('menuitem', { name: 'Parolni almashtirish' }).click()
  const box = page.getByRole('dialog', { name: 'Parolni almashtirish' })
  await expect(box).toContainText(`Sizning loginingiz${name}`)
  await expect(box.locator('input[type="password"], [autocomplete="new-password"]')).toHaveCount(0) // or the browser offers and saves its own
  const save = box.getByRole('button', { name: 'Almashtirish' })
  const [now, next, again] = [box.getByLabel('Joriy parol'), box.getByLabel('Yangi parol', { exact: true }), box.getByLabel('Yangi parol yana bir marta')]

  await now.fill('xato-parol')
  await next.fill('123')
  await save.click()
  await expect(box.getByText('Kamida 4 ta belgi kiriting')).toBeVisible()
  await next.fill('ў'.repeat(40)) // 80 bytes: more than the server can hash
  await save.click()
  await expect(box.getByText('Parol juda uzun: qisqaroq parol tanlang')).toBeVisible()
  await next.fill('7391')
  await again.fill('7392')
  await save.click()
  await expect(box.getByText('Parollar bir xil emas')).toBeVisible()
  await expect(next).toHaveCSS('-webkit-text-security', 'disc')
  await box.getByLabel("Parolni ko'rsatish").check()
  await expect(next).toHaveCSS('-webkit-text-security', 'none')

  await again.fill('7391')
  await save.click()
  await expect(box.getByRole('alert')).toHaveText("Joriy parol noto'g'ri")
  await expect(next).toHaveValue('7391') // nothing typed is lost
  await now.fill('eski-parol')
  await save.click()
  await expect(box).toHaveCount(0)
  await expect(page.getByText('Parol almashtirildi')).toBeVisible()
  await page.reload()
  await expect(userMenu(page)).toBeVisible() // this browser stays signed in

  await other.reload()
  await expect(other).toHaveURL(/\/login$/) // the other device does not
  await signIn(other, name, 'eski-parol')
  await expect(other.getByRole('alert')).toHaveText("Login yoki parol noto'g'ri")
  await signIn(other, name, '7391')
  await expect(userMenu(other)).toBeVisible({ timeout: 20_000 })
  await other.close()
})

const MENUS: [keyof typeof USERS, string[]][] = [
  ['admin', ['Kassa', 'Ombor', 'Hisobotlar']],
  ['manager', ['Kassa', 'Ombor', 'Hisobotlar']],
  ['cashier', ['Kassa', 'Ombor']],
  ['optometrist', []],
  ['master', ['Ombor']],
  ['stock', ['Ombor']],
  ['accountant', ['Ombor', 'Hisobotlar']],
  ['treasurer', ['Hisobotlar']],
  ['callcenter', ['Ombor']],
]

for (const [who, visible] of MENUS) {
  test(`menyu ruxsatlar bo'yicha: ${who}`, async ({ page }) => {
    await login(page, who)
    const nav = menu(page)
    await expect(nav.getByRole('link', { name: 'Bosh sahifa' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Xodim (PIN)' })).toBeVisible()
    for (const item of ['Kassa', 'Ombor', 'Hisobotlar']) {
      await expect(nav.getByRole('link', { name: item, exact: true })).toHaveCount(visible.includes(item) ? 1 : 0)
    }
    await logout(page)
  })
}

test('ruxsatsiz sahifani to\'g\'ridan-to\'g\'ri ochib bo\'lmaydi', async ({ page }) => {
  await login(page, 'optometrist')
  await page.goto('/pos')
  await expect(page.getByText("Bu bo'limga ruxsatingiz yo'q")).toBeVisible()
  await page.goto('/reports')
  await expect(page.getByText("Bu bo'limga ruxsatingiz yo'q")).toBeVisible()
})

test('filial tanlash: kassir bitta filial, omborchi ikkita', async ({ page }) => {
  await login(page, 'cashier')
  const select = page.getByRole('button', { name: /^Filial: / })
  await expect(select).toBeDisabled()
  await expect(select).toHaveText('CHL · Chilonzor')
  await logout(page)

  await login(page, 'stock')
  await select.click()
  const list = page.getByRole('dialog', { name: 'Filiallar' })
  await expect(list.getByRole('button', { name: / · / })).toHaveText([/^CHL · Chilonzor\s*Asosiy$/, 'SAM · Samarqand'])
  await list.getByRole('button', { name: 'SAM · Samarqand' }).click()
  await expect(page.getByText('Samarqand filiali')).toBeVisible()
  await page.reload() // the choice is remembered
  await expect(page.getByText('Samarqand filiali')).toBeVisible()
  await logout(page)

  // the next person at this terminal starts with their own default branch
  await login(page, 'stock')
  await expect(page.getByText('Chilonzor filiali')).toBeVisible()
})

test('xodim PIN: noto\'g\'ri PIN chiqarib yubormaydi, to\'g\'risi xodimni almashtiradi', async ({ page }) => {
  await login(page, 'cashier')
  await menu(page).getByRole('link', { name: 'Xodim (PIN)' }).click()
  const employees = page.getByRole('list', { name: 'Xodimlar' })
  // the demo CHL staff with a PIN, the master too; people added by hand to this database do not matter
  await expect(employees.getByRole('button', { name: /Aziza Rahimova|Bekzod Aliyev|Dilnoza Karimova|Ulug'bek Saidov/ })).toHaveCount(4)
  await employees.getByRole('button', { name: /Ulug'bek Saidov/ }).click()
  await page.getByLabel("Ulug'bek Saidov: PIN").fill('0000')
  await page.getByRole('button', { name: 'Kirish' }).click()
  await expect(page.getByRole('alert')).toHaveText("PIN noto'g'ri")
  await expect(page).toHaveURL(/\/pin$/) // still logged in

  await page.getByLabel("Ulug'bek Saidov: PIN").fill('2222')
  await page.getByRole('button', { name: 'Kirish' }).click()
  await expect(page).toHaveURL(/\/$/)
  await page.goto('/pin')
  await expect(page.getByText("hozir: Ulug'bek Saidov")).toBeVisible()
})

test('sessiya tugasa (cookie o\'chsa) login\'ga qaytaradi', async ({ page, context }) => {
  await login(page, 'cashier')
  await context.clearCookies()
  // the dashboard's own background requests may hit the 401 first and redirect before the click: both are correct
  await menu(page)
    .getByRole('link', { name: 'Kassa' })
    .click({ timeout: 5_000 })
    .catch(() => undefined)
  await expect(page).toHaveURL(/\/login/)
})

test('chiqishdan keyin himoyalangan sahifalar ochilmaydi', async ({ page }) => {
  await login(page, 'cashier')
  await logout(page)
  for (const path of ['/', '/pos', '/pin']) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/login$/)
  }
})

test("chiqqandan keyin keyingi odam oldingi foydalanuvchi sahifasiga emas, bosh sahifaga kiradi", async ({ page }) => {
  await login(page, 'stock')
  await menu(page).getByRole('link', { name: 'Ombor' }).click()
  await expect(page).toHaveURL(/\/stock$/)
  await logout(page)
  await login(page, 'cashier') // login() waits for the home page greeting
  await expect(page).toHaveURL(/\/$/)
})
