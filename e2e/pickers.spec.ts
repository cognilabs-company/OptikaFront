import { expect, type Locator, type Page, test } from '@playwright/test'

import { login, manyProducts } from './helpers'

/** Scrolls a list of 47 to its end: 20 at a time, nothing before the scroll, and one refused page is asked for again. */
async function scrollThrough(page: Page, asked: number[], rows: Locator) {
  await expect(rows).toHaveCount(20)
  await page.waitForTimeout(500)
  expect(asked).toEqual([0])
  await rows.last().scrollIntoViewIfNeeded()
  await expect(rows).toHaveCount(40)
  await rows.last().scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'Qayta urinish' }).click()
  await expect(rows).toHaveCount(47)
  await expect(page.getByText('Yuklanmoqda…')).toHaveCount(0)
  expect(asked).toEqual([0, 20, 40, 40])
}

test('the product pickers of the stock and of the price labels find more than the first 20', async ({ page }) => {
  await login(page, 'admin')
  let asked = await manyProducts(page, { count: 47, stock: () => '3', failOnce: 40 })
  await page.goto('/stock/adjust')
  const list = page.getByRole('list', { name: 'Topilgan mahsulotlar' })
  await page.getByLabel(/Mahsulot qo'shish/).fill('Sinov')
  await scrollThrough(page, asked, list.getByRole('button'))
  await list.getByRole('button', { name: /Sinov linza 47/ }).click()
  await expect(list).toHaveCount(0)
  await expect(page.getByText("Qo'shildi: Sinov linza 47")).toBeVisible()

  await page.unrouteAll({ behavior: 'wait' })
  asked = await manyProducts(page, { count: 47, stock: () => '3', failOnce: 40 })
  await page.goto('/catalog/labels')
  await page.getByLabel('Variant qidirish: nom, SKU yoki shtrix-kod').fill('Sinov')
  const found = page.getByRole('main').getByRole('button', { name: /Sinov linza/ })
  await scrollThrough(page, asked, found)
  await found.last().click()
  await expect(page.getByRole('textbox', { name: /Sinov linza 47.*yorliq soni/ })).toBeVisible()
})

test('a manager can save an employee card: the login and the commission are shown, kept, and not theirs to change', async ({ page }) => {
  await login(page, 'manager')
  const refused: string[] = []
  page.on('response', (r) => r.status() === 403 && refused.push(r.url()))
  await page.goto('/settings/employees')
  type Person = { id: string; full_name: string; user_id: string | null }
  const people = async () => ((await (await page.request.get('/api/v1/employees', { params: { limit: 200 } })).json()) as { items: Person[] }).items
  const linked = (await people()).find((e) => e.user_id)
  if (!linked) throw new Error('no employee with a login')
  await page.getByRole('row', { name: new RegExp(linked.full_name) }).first().getByRole('button', { name: /ahrirlash/ }).click()
  const form = page.getByRole('dialog')
  const field = form.getByLabel("Bog'langan foydalanuvchi")
  await expect(field).toHaveValue("Bog'langan")
  await expect(field).toBeDisabled()
  await expect(form.getByLabel('Sotuvchi komissiyasi, %')).toBeDisabled()
  await form.getByRole('button', { name: 'Saqlash' }).click()
  await expect(form).toHaveCount(0)
  expect((await people()).find((e) => e.id === linked.id)?.user_id).toBe(linked.user_id)
  expect(refused.filter((u) => u.includes('/users'))).toEqual([])
})
