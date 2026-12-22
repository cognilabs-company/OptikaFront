import { expect, test } from '@playwright/test'

import { login, logout } from './helpers'

// "To'liq | Demo": full (the default) hides the sections the shop does not use; the choice survives a reload.
// Only superusers get the switch, everyone else always works in full mode
test("To'liq rejim keraksiz bo'limlarni yashiradi, Demo hammasini ko'rsatadi", async ({ page }) => {
  const tabs = page.getByRole('navigation', { name: "Buxgalteriya bo'limlari" })

  await login(page, 'accountant')
  await page.goto('/accounting')
  await expect(tabs.getByRole('link', { name: 'Provodkalar' })).toBeVisible()
  await expect(tabs.getByRole('link', { name: 'Valyuta kurslari' })).toHaveCount(0)
  await expect(page.getByRole('radio', { name: 'Demo' })).toHaveCount(0)
  await page.goto('/accounting/rates')
  await expect(page.getByText("Bu bo'lim To'liq rejimda yashirilgan")).toBeVisible()
  await expect(page.getByRole('button', { name: "Demo rejimga o'tish" })).toHaveCount(0)
  await logout(page)

  await login(page, 'admin')

  await page.goto('/accounting')
  await expect(page.getByRole('radio', { name: "To'liq" })).toBeChecked()
  await expect(tabs.getByRole('link', { name: 'Provodkalar' })).toBeVisible()
  await expect(tabs.getByRole('link', { name: 'Valyuta kurslari' })).toHaveCount(0)

  // a hidden page opened by its address explains itself instead of rendering
  await page.goto('/accounting/rates')
  await expect(page.getByText("Bu bo'lim To'liq rejimda yashirilgan")).toBeVisible()

  await page.getByRole('radio', { name: 'Demo' }).check()
  await expect(page.getByRole('heading', { name: 'Buxgalteriya' })).toBeVisible()
  await expect(tabs.getByRole('link', { name: 'Valyuta kurslari' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('radio', { name: 'Demo' })).toBeChecked()
  await expect(tabs.getByRole('link', { name: 'Akt sverki' })).toBeVisible()
})
