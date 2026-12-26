import { expect, type Page, test } from '@playwright/test'

import { login } from './helpers'

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` })
}
const opt = (page: Page, name: string) => page.getByRole('option', { name, exact: true })

test('the calendar goes to another year by clicks: year, month, day', async ({ page }) => {
  await login(page, 'admin')
  await page.goto('/reports?from=2026-12-01&to=2026-12-26')
  const open = page.getByRole('button', { name: 'Kalendarni ochish' }).first()
  await open.click()
  const before = await page.getByRole('grid').boundingBox()

  await page.getByRole('button', { name: '2026: yilni tanlash' }).click()
  await expect(page.getByRole('option')).toHaveCount(20)
  await expect(page.getByRole('option', { selected: true })).toHaveText('2026')
  const years = await page.getByRole('listbox').boundingBox()
  expect(Math.abs((years?.height ?? 0) - (before?.height ?? 0))).toBeLessThan(6) // the panel does not jump
  await shot(page, 'cal-years')
  await expect(opt(page, '2027')).toHaveAttribute('aria-disabled', 'true') // after the end of the period
  await opt(page, '2027').click({ force: true })
  await expect(page.getByRole('option')).toHaveCount(20)
  await opt(page, '2024').click()
  await expect(page.getByRole('option', { selected: true })).toHaveText('Dekabr')
  await shot(page, 'cal-months')
  await opt(page, 'Mart').click()
  await shot(page, 'cal-days')
  await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'))
  await page.getByRole('button', { name: '2024: yilni tanlash' }).click()
  await page.waitForTimeout(300)
  await shot(page, 'cal-dark')
  await page.keyboard.press('Escape')
  await page.getByRole('gridcell', { name: '15 Mart 2024', exact: true }).click()
  await expect(page).toHaveURL(/from=2024-03-15/)

  // the month alone, and the arrows of the month list turn the year
  await open.click()
  await page.getByRole('button', { name: 'Mart: oyni tanlash' }).click()
  await page.getByRole('button', { name: 'Keyingi yil' }).click()
  await opt(page, 'Iyul').click()
  await expect(page.getByRole('gridcell', { name: '1 Iyul 2025', exact: true })).toBeVisible()

  // far away: a page of twenty years, then back to the days without choosing
  await page.getByRole('button', { name: '2025: yilni tanlash' }).click()
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Oldingi yillar' }).click()
  await opt(page, '1985').click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('gridcell', { name: '15 Iyul 1985', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('grid')).toHaveCount(0)
  await expect(page).toHaveURL(/from=2024-03-15/) // nothing was chosen
})

test('the keyboard walks years and months too', async ({ page }) => {
  await login(page, 'admin')
  await page.goto('/reports?from=2024-02-29&to=2026-12-26')
  await page.getByRole('button', { name: 'Kalendarni ochish' }).first().click()
  await expect(page.getByRole('grid')).toBeFocused()
  await page.keyboard.press('Shift+PageUp')
  await expect(page.getByRole('button', { name: '2023: yilni tanlash' })).toBeVisible()
  await page.getByRole('button', { name: '2023: yilni tanlash' }).click()
  await expect(page.getByRole('listbox')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown') // 2031: past the page, which follows
  await expect(page.getByRole('option', { selected: true })).toHaveText('2031')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/from=2024-03-28/)
})
