import { expect, type Locator, type Page, test } from '@playwright/test'

import { login } from './helpers'

/** Where the form and its button stand: the server's refusal must not move either by a pixel. */
const place = (...parts: Locator[]) => Promise.all(parts.map((p) => p.boundingBox()))

/** Every write is answered here with a refusal: nothing reaches the server. */
async function refuseWrites(page: Page, message: string) {
  await page.route('**/api/v1/**', (route) =>
    route.request().method() === 'GET' || route.request().url().includes('/auth/')
      ? route.continue()
      : route.fulfill({ status: 409, json: { error: { code: 'conflict', message } } }),
  )
}

/** Is it the topmost thing at its own middle (not under an open window)? */
const onTop = (l: Locator) =>
  l.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
  })

test("kirish: bo'sh maydon xatosi maydon tagida, noto'g'ri parol toast'da va forma qimirlamaydi", async ({ page }) => {
  await page.goto('/login')
  const form = page.locator('form')
  const button = page.getByRole('button', { name: 'Kirish' })
  const before = await place(form, button)
  await button.click()
  await expect(form.getByText('Loginni kiriting')).toBeVisible()
  await expect(page.getByLabel('Login')).toBeFocused()
  await expect(page.getByRole('alert')).toHaveCount(0) // a field's error is not a toast

  await page.getByLabel('Login').fill('kassir')
  await page.getByLabel('Parol').fill('xato-parol')
  await expect(form.getByText(/^(Loginni|Parolni) kiriting$/)).toHaveCount(0)
  await button.click()
  await expect(page.getByRole('alert')).toHaveText("Login yoki parol noto'g'ri")
  await expect(form.getByText("Login yoki parol noto'g'ri")).toHaveCount(0)
  expect(await place(form, button)).toEqual(before)
})

test("oynadagi forma: maydon xatosi tagida, server rad etishi ochiq oyna ustidagi toast'da", async ({ page }) => {
  await login(page, 'admin')
  await refuseWrites(page, "Bunday yozuv allaqachon bor: boshqa nom bilan qayta urinib ko'ring")
  await page.goto('/catalog/categories')
  await page.getByRole('main').getByRole('button', { name: /qo'shish|Yangi/i }).first().click()
  const box = page.locator('dialog[open]')
  const save = box.getByRole('button', { name: /^(Saqlash|Yaratish|Qo'shish)$/ })
  const name = box.getByRole('textbox', { name: 'Nom', exact: true })

  await save.click()
  await expect(box.getByText('Nomni kiriting')).toBeVisible()
  await expect(name).toBeFocused()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await name.fill('sinov') // corrected: no longer red
  await expect(box.getByText('Nomni kiriting')).toHaveCount(0)

  await page.waitForLoadState('networkidle')
  const before = await place(box, save)
  await save.click()
  const toast = box.getByRole('alert')
  await expect(toast).toHaveText(/Bunday yozuv allaqachon bor/)
  expect(await onTop(toast)).toBe(true)
  expect(await place(box, save)).toEqual(before)
  await save.click() // the same words again do not pile up
  await expect(toast).toHaveCount(1)
  await toast.getByRole('button', { name: 'Xabarni yashirish' }).click()
  await expect(toast).toHaveCount(0)
})
