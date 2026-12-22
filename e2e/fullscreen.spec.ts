import { expect, test, type Page } from '@playwright/test'

import { login } from './helpers'

// Under Playwright Chrome grants fullscreen even without a gesture, which would hide the bug. Restore the real rule:
// only within 5 s of a genuine mouse or key press.
test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    let last = -Infinity
    for (const type of ['mousedown', 'keydown']) {
      window.addEventListener(type, (e) => { if (e.isTrusted) last = performance.now() }, true)
    }
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called with .call(this) below
    const native = Element.prototype.requestFullscreen
    Element.prototype.requestFullscreen = function (options) {
      if (performance.now() - last > 5000) return Promise.reject(new TypeError('no user gesture'))
      return native.call(this, options)
    }
  })
})

const isFull = (page: Page) => page.evaluate(() => Boolean(document.fullscreenElement))
const badge = (page: Page) => page.getByText('POS rejim', { exact: true })

/** The app opened again: POS mode is remembered, fullscreen is not and the browser refuses it without a gesture. */
async function reopen(old: Page): Promise<Page> {
  const page = await old.context().newPage()
  await old.close()
  await page.goto('/pos')
  await expect(badge(page)).toBeVisible()
  await page.waitForTimeout(500)
  expect(await isFull(page)).toBe(false)
  return page
}

// the terminal remembers POS mode; the browser forgets fullscreen, so the first touch must bring it back
test('POS rejimda qayta ochilganda birinchi bosishda to\'liq ekran tiklanadi', async ({ page }) => {
  await login(page, 'cashier')
  await page.getByRole('button', { name: "POS rejimiga o'tish" }).click()
  await expect.poll(() => isFull(page)).toBe(true)

  page = await reopen(page)
  await badge(page).click()
  await expect.poll(() => isFull(page)).toBe(true)

  // leaving fullscreen on purpose is respected: only the button brings it back
  await page.evaluate(() => document.exitFullscreen())
  const button = page.getByRole('button', { name: "To'liq ekran" })
  await expect(button).toBeVisible()
  await badge(page).click()
  await page.waitForTimeout(500)
  expect(await isFull(page)).toBe(false)
  await button.click()
  await expect.poll(() => isFull(page)).toBe(true)
  await expect(button).toHaveCount(0)
})

test('Qayta ochilgandagi birinchi bosish "ERP ga qaytish" bo\'lsa, to\'liq ekran ochilmaydi', async ({ page }) => {
  await login(page, 'cashier')
  await page.getByRole('button', { name: "POS rejimiga o'tish" }).click()
  await expect.poll(() => isFull(page)).toBe(true)
  page = await reopen(page)
  await page.getByRole('button', { name: 'ERP ga qaytish' }).click()
  await expect(page.getByRole('button', { name: "POS rejimiga o'tish" })).toBeVisible()
  await page.waitForTimeout(500)
  expect(await isFull(page)).toBe(false)
})

test('Sessiya tugagan bo\'lsa, "Kirish" bosilishi to\'liq ekranni ochadi', async ({ page, context }) => {
  await login(page, 'cashier')
  await page.getByRole('button', { name: "POS rejimiga o'tish" }).click()
  await expect.poll(() => isFull(page)).toBe(true)
  await page.goto('about:blank')
  await context.clearCookies()
  await login(page, 'cashier')
  await expect.poll(() => isFull(page)).toBe(true)
})
