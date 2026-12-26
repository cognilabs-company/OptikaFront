import { expect, test } from '@playwright/test'

import { login, menu, pick } from './helpers'

// Savdo nuqtasi: the back office over every till (orders, shifts, payments, overview). Read-only: writes nothing.
test("Savdo nuqtasi: umumiy ko'rinish, buyurtmalar (filtr va tafsilot), smenalar (Z), to'lovlar", async ({ page }) => {
  await login(page, 'manager')
  // shown in To'liq mode too (the default)
  await menu(page).getByRole('link', { name: 'Savdo nuqtasi' }).click()
  await expect(page.getByRole('heading', { name: 'Savdo nuqtasi' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Bugun' }).getByText('Sof savdo')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Shu oy' }).getByText('Qarzga')).toBeVisible()

  const tabs = page.getByRole('navigation', { name: "Savdo nuqtasi bo'limlari" })
  await tabs.getByRole('link', { name: 'Buyurtmalar' }).click()
  const rows = page.locator('main tbody tr')
  await expect(rows.first()).toBeVisible()
  // sold on credit only: every row has a debt
  await pick(page, 'Holat', 'Qarzga yozilgan')
  await expect(page).toHaveURL(/kind=debt/)
  await expect(rows.first()).toBeVisible()
  // waits: the previous rows stay on screen until the filtered ones arrive
  await expect(rows.locator('td:last-child').filter({ hasNotText: "so'm" })).toHaveCount(0)
  // the order detail: lines, payments
  await rows.first().getByRole('button').first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: /Buyurtma S-/ })).toBeVisible()
  await expect(dialog.getByRole('region', { name: "To'lovlar" })).toBeVisible()
  await expect(dialog.getByText('Qarzga yozilgan:').first()).toBeVisible()
  await page.keyboard.press('Escape')

  await tabs.getByRole('link', { name: 'Sessiyalar' }).click()
  await page.getByRole('button', { name: /: Z-hisobot$/ }).first().click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: /(X|Z)-hisobot: SES-/ })).toBeVisible()
  await expect(page.getByRole('dialog').getByText('Kutilgan naqd')).toBeVisible()
  await page.keyboard.press('Escape')

  await tabs.getByRole('link', { name: "To'lovlar" }).click()
  await expect(page.getByText('Kassaga tushgan pul')).toBeVisible()
  await pick(page, 'Turi', "Qarz to'lovi")
  await expect(page).toHaveURL(/kind=debt_payment/)
  await expect(rows.first()).toContainText("Qarz to'lovi")
  expect(await rows.count()).toBeGreaterThan(0)
})

test("kassir Savdo nuqtasini o'z filiali bilan ko'radi", async ({ page }) => {
  await login(page, 'cashier')
  await menu(page).getByRole('link', { name: 'Savdo nuqtasi' }).click()
  await expect(page.getByRole('region', { name: 'Bugun' })).toBeVisible()
  // one branch: no branch filter, and the table lists only it
  await expect(page.locator('main').getByLabel('Filial')).toHaveCount(0) // (the sidebar's branch picker is not a filter)
  await page.getByRole('navigation', { name: "Savdo nuqtasi bo'limlari" }).getByRole('link', { name: 'Sessiyalar' }).click()
  await expect(page.getByRole('button', { name: /: Z-hisobot$/ }).first()).toBeVisible()
  const branches = await page.locator('main tbody tr td:nth-child(2)').allTextContents()
  expect(branches.length).toBeGreaterThan(0)
  for (const b of branches) expect(b).toContain('Chilonzor')
})
