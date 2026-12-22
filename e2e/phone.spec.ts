import { expect, test } from '@playwright/test'

import { login } from './helpers'

// One phone input everywhere: +998 is fixed, digits are grouped while typing, the API gets "+998901234567"
test('telefon maydoni: +998 doim turadi, raqam yozilganda guruhlanadi', async ({ page }) => {
  await login(page, 'admin')
  await page.goto('/customers')
  await page.getByRole('button', { name: /Yangi mijoz/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Yangi mijoz' })
  const phone = dialog.getByLabel('Telefon', { exact: true })
  const caret = () => phone.evaluate((e: HTMLInputElement) => e.selectionStart)
  await expect(phone).toHaveAccessibleDescription(/^\+998/)

  await phone.click()
  await page.keyboard.type('991234567')
  await expect(phone).toHaveValue('99 123 45 67')
  await page.keyboard.type('8') // a tenth digit is refused
  await expect(phone).toHaveValue('99 123 45 67')

  // an operator code that looks like the country code is not swallowed
  await phone.fill('')
  await phone.click()
  await page.keyboard.type('998123456')
  await expect(phone).toHaveValue('99 812 34 56')

  // editing in the middle keeps the caret; Backspace right after a space removes the digit before it
  await phone.evaluate((e: HTMLInputElement) => e.setSelectionRange(3, 3))
  await page.keyboard.press('Backspace')
  await expect(phone).toHaveValue('98 123 45 6')
  expect(await caret()).toBe(1)
  await page.keyboard.type('0')
  await expect(phone).toHaveValue('90 812 34 56')
  expect(await caret()).toBe(2)

  // any usual shape can be pasted
  for (const text of ['+998 (99) 123-45-67', '998991234567', '991234567', '+998991234567']) {
    await phone.fill(text)
    await expect(phone).toHaveValue('99 123 45 67')
  }

  // typed with the code by hand
  await phone.fill('')
  await phone.click()
  await page.keyboard.type('+998991234567')
  await expect(phone).toHaveValue('99 123 45 67')

  // another country
  await phone.fill('+79001234567')
  await expect(phone).toHaveValue('+79001234567')

  // an unfinished number is reported and not sent
  await phone.fill('99123')
  await dialog.getByLabel('F.I.Sh.').fill('E2E Telefon')
  await expect(dialog.getByText("Raqamni to'liq kiriting")).toBeVisible()
  await dialog.getByRole('button', { name: 'Saqlash' }).click()
  await expect(dialog.getByRole('alert')).toContainText("Raqamni to'liq kiriting")

  const digits = `99${String(Date.now()).slice(-7)}`
  await phone.fill(digits)
  const [request] = await Promise.all([
    page.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/customers')),
    dialog.getByRole('button', { name: 'Saqlash' }).click(),
  ])
  expect((request.postDataJSON() as { phone: string }).phone).toBe(`+998${digits}`)
  await expect(dialog).toBeHidden()
})

// Shown numbers are grouped everywhere, and a number copied from the screen still finds its rows
const PAGES = ['/', '/customers', '/doctors', '/exams', '/workshop', '/crm', '/sales/orders', '/purchase/suppliers', '/settings/branches', '/settings/employees']

test("raqamlar hamma ro'yxatda guruhlangan, nusxalangan raqam bilan qidiruv topadi", async ({ page }) => {
  await login(page, 'admin')
  for (const path of PAGES) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await expect(page.locator('main'), path).not.toContainText(/\+998\d/)
  }

  for (const path of ['/customers', '/exams', '/sales/orders']) {
    await page.goto(path)
    const shown = page.locator('main').getByText(/\+998\s\d\d\s\d{3}\s\d\d\s\d\d/).first()
    const number = /\+998[\d\s]+/.exec(await shown.innerText())?.[0].trim() ?? ''
    expect(number, path).toHaveLength(17)
    const search = page.locator('main').getByLabel(/^Qidir/).first()
    const [request] = await Promise.all([
      page.waitForRequest((r) => new URL(r.url()).searchParams.has('q')),
      search.fill(number),
    ])
    await (await request.response())?.finished()
    await page.waitForLoadState('networkidle')
    await expect(page.locator('main').getByText(number).first(), path).toBeVisible()
  }
})
