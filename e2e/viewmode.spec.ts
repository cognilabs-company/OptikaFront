import { expect, test } from '@playwright/test'

import { login } from './helpers'

// "To'liq | Demo": full (the default) hides the sections the shop does not use; the choice survives a reload
test("To'liq rejim keraksiz bo'limlarni yashiradi, Demo hammasini ko'rsatadi", async ({ page }) => {
  await login(page, 'accountant')
  const tabs = page.getByRole('navigation', { name: "Buxgalteriya bo'limlari" })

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
