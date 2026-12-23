import { expect, type Page, test } from '@playwright/test'

import { login, pick, selectOptions } from './helpers'

/**
 * Money and books roles may not open the full supplier, doctor, customer and user cards: their screens must work from
 * the names-only lists and the names in the answers, without a single refused request.
 */
function refusals(page: Page): string[] {
  const urls: string[] = []
  page.on('response', (r) => {
    if (r.status() === 403) urls.push(new URL(r.url()).pathname)
  })
  return urls
}

test("g'aznachi: yetkazib beruvchi va shifokorni qisqa ro'yxatdan tanlaydi", async ({ page }) => {
  const refused = refusals(page)
  await login(page, 'treasurer')
  await page.goto('/treasury/transactions')
  await page.getByRole('button', { name: 'Yangi hujjat' }).click()
  await page.getByRole('dialog').getByRole('combobox', { name: /^Turi$/ }).click() // the page's filter has the same label
  await page.getByRole('option', { name: 'Xarajat' }).click()
  await pick(page, '1-qator: toifa', "Yetkazib beruvchiga to'lov")
  await expect(page.getByText('Bu toifada hamkor majburiy.')).toBeVisible()
  await expect(page.getByLabel('Yetkazib beruvchini qidirish')).toHaveCount(0) // the short list is complete
  await expect.poll(async () => (await selectOptions(page, /^Hamkor$/)).filter((o) => o !== "Variant yo'q").length).toBeGreaterThan(0)

  await page.goto('/commission/payouts')
  await page.getByRole('button', { name: "Yangi to'lov" }).click()
  await expect.poll(async () => (await selectOptions(page, /^Kimga$/)).filter((o) => o !== "Variant yo'q").length).toBeGreaterThan(0)
  expect(refused).toEqual([])
})

test('buxgalter: hamkorlar, komissiya va auditda ismlar chiqadi', async ({ page }) => {
  const refused = refusals(page)
  await login(page, 'accountant')
  await page.goto('/accounting/partners')
  const first = page.getByRole('row').nth(1).getByRole('cell').first()
  await expect(first).toBeVisible()
  await expect(page.getByRole('cell', { name: /ruxsat yo'q|topilmadi|^…$|^—$/ }).filter({ hasNotText: 'Hamkor' })).toHaveCount(0)
  await expect(first).toHaveText(/\p{L}{2,}/u)

  await page.goto('/commission/accruals?view=list')
  await expect(page.getByRole('row').nth(1).getByRole('cell').nth(1)).toHaveText(/\p{L}{2,}/u)

  await page.goto('/settings/audit')
  await expect(page.getByRole('row').nth(1)).toBeVisible()
  await expect(page.getByText('Noma’lum foydalanuvchi')).toHaveCount(0)
  await expect.poll(async () => (await selectOptions(page, 'Foydalanuvchi')).length).toBeGreaterThan(2)
  const user = (await selectOptions(page, 'Foydalanuvchi')).find((n) => n.includes('Dilnoza')) ?? ''
  await pick(page, 'Foydalanuvchi', user)
  await expect(page).toHaveURL(/user=/)
  await expect(page.getByRole('row').nth(1).getByRole('cell').nth(1)).toContainText(user)

  // customers: by name only, no phone in the options
  await page.goto('/accounting/manual')
  await pick(page, '1-qator hamkori: turi', 'Mijoz')
  await expect(page.getByLabel('Mijozni qidirish')).toHaveAttribute('placeholder', 'Ismi')
  await page.getByLabel('Mijozni qidirish').fill('Timur')
  await expect.poll(() => selectOptions(page, /^1-qator hamkori$/)).toContain('Timur Rasulov')
  expect(refused).toEqual([])
})

test("shifokorlar ro'yxati 50 taga to'lsa, qidiruv chiqadi va tanlangan ism yo'qolmaydi", async ({ page }) => {
  await login(page, 'accountant')
  await page.route(/\/doctors\/lookup/, (r) => {
    const q = new URL(r.request().url()).searchParams.get('q')
    const all = Array.from({ length: 60 }, (_, i) => ({ id: `00000000-0000-4000-8000-0000000000${10 + i}`, name: `Shifokor ${10 + i}` }))
    return r.fulfill({ json: all.filter((d) => !q || d.name.includes(q)).slice(0, 50) })
  })
  await page.goto('/commission/history')
  const search = page.getByLabel('Shifokorni qidirish')
  await expect(search).toBeVisible()
  await search.fill('Shifokor 69') // past the first fifty
  await expect.poll(() => selectOptions(page, /^Kim$/)).toEqual(['Shifokor 69'])
  await pick(page, /^Kim$/, 'Shifokor 69')
  await search.fill('Shifokor 12')
  await expect.poll(() => selectOptions(page, /^Kim$/)).toEqual(['Shifokor 69', 'Shifokor 12'])
  await expect(page.getByRole('combobox', { name: 'Kim', exact: true })).toContainText('Shifokor 69')
  await search.fill('')
  await expect.poll(async () => (await selectOptions(page, /^Kim$/)).length).toBe(51)
})
