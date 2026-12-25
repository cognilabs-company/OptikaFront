import { expect, test } from '@playwright/test'

import { adminApi, catchPrints, login } from './helpers'

/** Every "Chop etish" outside the till: one press prints, from the page the user is on. */
test('statements, a purchase order and price labels print at once, without another window', async ({ page, baseURL }) => {
  const sheets = await catchPrints(page)
  await login(page, 'admin')
  await page.getByRole('radio', { name: 'Demo' }).check() // the shop's own view hides the partner statement
  const printed = async (n: number, text: string | RegExp) => {
    await page.getByRole('button', { name: 'Chop etish' }).click()
    await expect.poll(() => sheets.length).toBe(n)
    expect(sheets[n - 1]).toMatch(text)
    expect(page.context().pages()).toHaveLength(1)
  }
  const api = await adminApi(baseURL ?? '')
  const first = async (url: string, params = {}) => {
    const data = (await (await api.get(`/api/v1${url}`, { params })).json()) as { id: string }[] | { items: { id: string }[] }
    return (Array.isArray(data) ? data : data.items)[0]?.id ?? ''
  }

  await page.goto(`/commission/history?type=employee&who=${await first('/employees')}`)
  await printed(1, 'Komissiya tarixi')
  await page.goto(`/accounting/statement?account=4010&type=customer&partner=${await first('/customers', { q: 'Gulnora' })}`)
  await printed(2, 'Gulnora Saidova')
  await page.goto(`/purchase/${await first('/purchase-orders')}`)
  await printed(3, /<h2>/)
  await api.dispose()

  await page.goto('/catalog/labels')
  await page.getByLabel('Variant qidirish: nom, SKU yoki shtrix-kod').fill('Biotrue')
  await page.getByRole('main').getByRole('button', { name: /Biotrue/ }).first().click()
  await page.getByRole('textbox', { name: /yorliq soni/ }).fill('2')
  await printed(4, /40mm 30mm[\s\S]*Biotrue/)
  expect(sheets[3]?.match(/class="l"/g)).toHaveLength(2)
})
