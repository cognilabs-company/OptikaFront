import { expect, type Page, test } from '@playwright/test'

import { login, menu, pick, sum } from './helpers'

const tabs = (page: Page) => page.getByRole('navigation', { name: 'Hisobot turlari' })
const stat = (page: Page, label: RegExp) =>
  page.locator('dl > div').filter({ has: page.locator('dt', { hasText: label }) }).locator('dd').first()

async function openReports(page: Page) {
  await menu(page).getByRole('link', { name: 'Hisobotlar' }).click()
  await expect(page.getByRole('heading', { name: 'Hisobotlar', level: 1 })).toBeVisible()
}

test('menejer: savdo hisoboti, guruhlash, marja va Excel', async ({ page }) => {
  await login(page, 'manager')
  await openReports(page)
  await expect(tabs(page).getByRole('link')).toHaveText(['Savdo', 'ABC tahlil', 'Sotilmayotgan tovarlar', 'Ombor qiymati'])
  await expect(page.getByLabel('Filial', { exact: true }).and(page.locator('#report-branch'))).toHaveCount(0) // one branch

  // the period total equals the server's report for the same period
  const net = stat(page, /Sof savdo/)
  await expect(net).toBeVisible()
  const total = sum(await net.textContent())
  expect(total).toBeGreaterThan(0) // the POS suite sold today
  await expect(page.getByRole('columnheader', { name: 'Marja %' })).toBeVisible()

  await pick(page, 'Guruhlash', 'Filial')
  const rows = page.getByRole('table').getByRole('row')
  await expect(rows).toHaveCount(2) // header + Chilonzor only
  await expect(rows.nth(1)).toContainText('Chilonzor')
  expect(sum(await rows.nth(1).getByRole('cell').nth(3).textContent())).toBe(total)

  await pick(page, 'Guruhlash', 'Sotuvchi')
  await expect(page.getByRole('table')).toContainText('Aziza Rahimova')
  await expect(page.getByRole('table')).toContainText("Ulug'bek Saidov") // the PIN sale

  const href = await page.getByRole('link', { name: "Excel'ga yuklab olish" }).getAttribute('href')
  expect(href).toContain('by=seller')
  const xlsx = await page.request.get(href ?? '')
  expect(xlsx.status()).toBe(200)
  expect(xlsx.headers()['content-type']).toContain('spreadsheetml')
})

test("davr URL'da: tez tanlash, bo'limlar orasida saqlanadi, noto'g'ri sana yiqitmaydi", async ({ page }) => {
  await login(page, 'manager')
  await openReports(page)
  await page.getByRole('button', { name: "O'tgan oy" }).click()
  await expect(page).toHaveURL(/from=\d{4}-\d{2}-01&to=\d{4}-\d{2}-\d{2}/)
  await expect(page.getByRole('button', { name: "O'tgan oy" })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText("Bu davrda sotuv yo'q")).toBeVisible() // the demo started this month
  const search = new URL(page.url()).search
  await tabs(page).getByRole('link', { name: 'ABC tahlil' }).click()
  await expect(page).toHaveURL((u) => u.pathname === '/reports/abc' && u.search === search)
  await expect(page.getByRole('button', { name: "O'tgan oy" })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Bugun' }).click()
  await expect(page.locator('dl')).toContainText('A guruh')
  await expect(page.getByRole('row').nth(1).getByRole('cell').first()).toHaveText('A') // the top seller

  await page.goto('/reports?from=abc&to=2026-99-99&branch=not-mine')
  await expect(stat(page, /Sof savdo/)).toBeVisible() // falls back to this month, all branches
  await page.goto('/reports?from=2026-02-30&to=2026-02-31') // impossible dates: not sent to the server
  await expect(stat(page, /Sof savdo/)).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)

  await page.goto('/reports?from=2026-12-20&to=2026-12-01&by=brand')
  await expect(page.getByRole('alert')).toContainText("Davr noto'g'ri")
  await expect(page.getByRole('link', { name: "Excel'ga yuklab olish" })).toHaveCount(0)
  await expect(page.getByRole('combobox', { name: 'Guruhlash' })).toHaveText('Brend') // the grouping is in the URL too
})

test("g'aznachi: tannarxsiz, ikki filial filtri; ombor qiymati yopiq", async ({ page }) => {
  await login(page, 'treasurer')
  await openReports(page)
  await expect(tabs(page).getByRole('link')).toHaveText(['Savdo', 'ABC tahlil', 'Sotilmayotgan tovarlar'])
  await expect(stat(page, /Sof savdo/)).toBeVisible()
  await expect(page.getByRole('columnheader', { name: /Marja/ })).toHaveCount(0)
  await expect(stat(page, /Yalpi foyda/)).toHaveCount(0)

  await pick(page, 'Guruhlash', 'Filial')
  await page.locator('#report-branch').click() // the top bar has its own branch switcher
  await page.getByRole('listbox').getByRole('option', { name: 'Samarqand', exact: true }).click()
  await expect(page).toHaveURL(/branch=/)
  await expect(page.getByRole('table').getByText('Chilonzor')).toHaveCount(0)

  await page.goto('/reports/valuation')
  await expect(page.getByText("Bu bo'limga ruxsatingiz yo'q")).toBeVisible()
})

test('ombor qiymati (menejer) va sotilmayotgan tovarlar', async ({ page }) => {
  await login(page, 'manager')
  await openReports(page)
  await tabs(page).getByRole('link', { name: 'Ombor qiymati' }).click()
  const total = stat(page, /Jami qiymat/)
  await expect(total).toBeVisible()
  const rows = page.getByRole('table').getByRole('row')
  await expect(rows.nth(1)).toContainText('Chilonzor')
  expect(sum(await rows.nth(1).getByRole('cell').nth(3).textContent())).toBe(sum(await total.textContent()))
  await pick(page, 'Guruhlash', 'Mahsulot')
  await expect(page.getByRole('table')).toContainText('Ramka Ray-Ban RB5154')

  await tabs(page).getByRole('link', { name: 'Sotilmayotgan tovarlar' }).click()
  await pick(page, 'Sotilmagan muddat', '30+ kun')
  await expect(page).toHaveURL(/days=30/)
  await expect(page.getByText(/30 kundan beri sotilmagan/)).toBeVisible()
  await expect(stat(page, /Mahsulot qatorlari/)).toBeVisible()
})

test("oy bo'yicha guruhda oy nomi yoziladi: savdo va g'aznachilik hisoboti", async ({ page }) => {
  await login(page, 'admin')
  for (const url of ['/reports?by=month', '/treasury/reports?by=month']) {
    await page.goto(url)
    await expect(page.getByRole('cell', { name: /^(Yanvar|Fevral|Mart|Aprel|May|Iyun|Iyul|Avgust|Sentabr|Oktabr|Noyabr|Dekabr) \d{4}$/ }).first()).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(/^\d{4}-\d{2}$/)).toHaveCount(0)
  }
})
