import { expect, test, type Locator, type Page } from '@playwright/test'

import { login } from './helpers'

const icons = (page: Page) =>
  page.getByRole('navigation', { name: 'Asosiy menyu' }).locator('button[aria-haspopup]')

/** Like a person: the pointer travels to the icon, rests there (hover opens the panel), then clicks. */
async function restAndClick(page: Page, icon: Locator) {
  await icon.scrollIntoViewIfNeeded()
  const box = await icon.boundingBox()
  if (!box) throw new Error("the icon is not on screen")
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 10 })
  await page.waitForTimeout(300)
  await page.mouse.down()
  await page.mouse.up()
}

/** Every icon of the narrow menu opens a panel that stays, fits the screen and leads to its pages. */
async function checkRail(page: Page, press: (icon: Locator) => Promise<void>, touch = false) {
  const height = page.viewportSize()?.height ?? 0
  const count = await icons(page).count()
  expect(count).toBeGreaterThan(3)
  for (let i = 0; i < count; i++) {
    const icon = icons(page).nth(i)
    await press(icon)
    await page.waitForTimeout(300) // longer than the hover timers: it must still be open
    await expect(icon).toHaveAttribute('aria-expanded', 'true')
    const last = page.locator(`[id="${await icon.getAttribute('aria-controls')}"]`).getByRole('link').last()
    const box = await last.boundingBox()
    expect(box ? box.y + box.height : Infinity).toBeLessThanOrEqual(height)
    const href = (await last.getAttribute('href')) ?? ''
    if (touch) await last.tap()
    else await last.click()
    await expect(page).toHaveURL((u) => u.pathname === href)
    await expect(icon).toHaveAttribute('aria-expanded', 'false')
  }
}

for (const who of ['cashier', 'admin'] as const) {
  test(`yig'ilgan menyu, sichqoncha: ikonka bosilganda panel ochiq qoladi (${who})`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 640 })
    await login(page, who)
    await page.getByRole('button', { name: "Menyuni yig'ish" }).click()
    await checkRail(page, (icon) => restAndClick(page, icon))
  })
}

test("yig'ilgan menyu, klaviatura: Enter ochadi va yopadi, Escape yopadi", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 768 })
  await login(page, 'cashier')
  const icon = icons(page).first()
  await icon.focus()
  for (const [key, open] of [['Enter', 'true'], ['Enter', 'false'], ['Enter', 'true'], ['Escape', 'false']] as const) {
    await page.keyboard.press(key)
    await expect(icon).toHaveAttribute('aria-expanded', open)
  }
})

test.describe('sensorli monitor', () => {
  test.use({ hasTouch: true, viewport: { width: 1000, height: 640 } })

  test("yig'ilgan menyu: birinchi bosish ochadi, ikkinchisi yopadi", async ({ page }) => {
    await login(page, 'cashier')
    await checkRail(page, (icon) => icon.tap(), true)
    const icon = icons(page).first()
    await icon.tap()
    await expect(icon).toHaveAttribute('aria-expanded', 'true')
    await icon.tap()
    await expect(icon).toHaveAttribute('aria-expanded', 'false')
  })
})
