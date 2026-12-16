import { expect, test } from '@playwright/test'

import { login, logout, menu, pick, selectOptions, USERS } from './helpers'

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
  const select = page.getByRole('combobox', { name: 'Filial' })
  await expect(select).toBeDisabled()
  await expect(select).toHaveText('CHL · Chilonzor')
  await logout(page)

  await login(page, 'stock')
  await expect(page.getByRole('combobox', { name: 'Filial' })).toBeEnabled()
  expect(await selectOptions(page, 'Filial')).toEqual(['CHL · Chilonzor', 'SAM · Samarqand'])
  await pick(page, 'Filial', 'SAM · Samarqand')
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
  await expect(employees.getByRole('button')).toHaveCount(4) // CHL staff with a PIN only (incl. the master, 5555)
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
