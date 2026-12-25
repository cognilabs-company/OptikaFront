import { expect, test } from '@playwright/test'

import { catchPrints, login, logout, menu, pick, selectOptions } from './helpers'

test("optometrist: yangi mijoz, ko'rik qiymatlari tekshiriladi, saqlab tasdiqlanadi", async ({ page }) => {
  const run = Date.now().toString().slice(-7)
  const name = `E2E Mijoz ${run}`
  const sheets = await catchPrints(page)
  await login(page, 'optometrist')
  await menu(page).getByRole('link', { name: "Ko'riklar" }).click()
  await expect(page.getByRole('heading', { name: "Ko'riklar" })).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: "Yangi ko'rik" }).click()

  // a new customer typed in on the spot
  await page.getByLabel('Mijoz: ism yoki telefon').fill(name)
  await page.getByRole('button', { name: 'Yangi mijoz' }).click()
  const add = page.getByRole('form', { name: 'Yangi mijoz' })
  await expect(add.getByLabel('F.I.Sh.')).toHaveValue(name)
  await add.getByLabel('Telefon').fill(`+99893${run}`)
  await add.getByRole('button', { name: "Mijozni qo'shish" }).click()
  await expect(page.getByText(name)).toBeVisible()

  // the server's rules are checked as the values are typed
  await page.getByLabel('OD SPH').fill('-1,5')
  await page.getByLabel('OD CYL').fill('-0,5')
  await expect(page.getByText('CYL bor: AX kerak')).toBeVisible()
  await page.getByLabel('OD AX').fill('90')
  await page.getByLabel('OS SPH').fill('-1.3')
  await expect(page.getByText('0,25 qadam')).toBeVisible()
  await page.getByLabel('OS SPH').fill('-1.25')
  await page.getByLabel('OD PD uzoq').fill('31')
  await page.getByLabel('OS PD uzoq').fill('31,5')
  await page.getByLabel('Tavsiya').fill("Uzoq masofa uchun ko'zoynak")
  await expect(page.getByText("Saqlanmagan o'zgarishlar bor")).toBeVisible()

  await page.getByRole('button', { name: 'Saqlash va tasdiqlash' }).click()
  await expect(page).toHaveURL(/\/exams\/[\w-]+$/)
  await expect(page.getByText('Tasdiqlangan', { exact: true })).toBeVisible()
  const number = (await page.getByRole('heading', { level: 1 }).textContent()) ?? ''
  expect(number).toMatch(/^EX-/)
  const od = page.getByRole('row', { name: /^OD/ })
  await expect(od).toContainText('-1,50')
  await expect(od).toContainText('90°')
  await expect(page.getByRole('row', { name: /^OS/ })).toContainText('31,5')
  await expect(page.getByRole('button', { name: 'Qoralamaga qaytarish' })).toBeVisible()

  // printed from here: the customer, the values and the advice, no other window
  await page.getByRole('button', { name: 'Chop etish' }).click()
  await expect.poll(() => sheets.length).toBe(1)
  for (const text of [name, number, '-1,50', '31,5', "Uzoq masofa uchun ko'zoynak"]) expect(sheets[0]).toContain(text)
  expect(page.context().pages()).toHaveLength(1)

  // found in the list by the customer's name
  await page.getByRole('navigation', { name: "Sahifa yo'li" }).getByRole('link', { name: "Ko'riklar" }).click()
  await page.getByLabel('Qidirish: raqam, mijoz yoki telefon').fill(name)
  await expect(page.getByRole('link', { name: number })).toBeVisible()
  await expect(page.getByRole('row', { name: new RegExp(number) })).toContainText('Tasdiqlangan')
})

test("qoralama ko'rik: saqlanadi, keyin tahrirlanadi; kassir faqat ko'radi", async ({ page }) => {
  await login(page, 'optometrist')
  await page.goto('/exams/new')
  await page.getByLabel('Mijoz: ism yoki telefon').fill('Timur')
  await page
    .getByRole('list', { name: 'Topilgan mijozlar' })
    .getByRole('button', { name: /Timur Rasulov/ })
    .click()
  await page.getByLabel('OD SPH').fill('+0,75')
  await page.getByRole('button', { name: "Ko'rikni saqlash" }).click()
  await expect(page.getByText('Qoralama', { exact: true })).toBeVisible()
  await expect(page.getByLabel('OD SPH')).toHaveValue('0.75') // back from the server
  await page.getByLabel('OS SPH').fill('1')
  await page.getByRole('button', { name: 'Saqlash', exact: true }).click()
  await expect(page.getByText("Saqlanmagan o'zgarishlar bor")).toHaveCount(0)
  const url = page.url()

  await logout(page)
  await login(page, 'cashier')
  await page.goto(url)
  await expect(page.getByText('Qoralama', { exact: true })).toBeVisible()
  await expect(page.getByLabel('OD SPH')).toHaveCount(0) // read-only for a cashier
  await expect(page.getByRole('row', { name: /^OS/ })).toContainText('+1,00')
  await expect(page.getByRole('link', { name: "Yangi ko'rik" })).toHaveCount(0)
})

test("optometrist tanlanadi: bog'lanmagan loginda ro'yxatdan, bog'langanida o'zi turadi", async ({ page }) => {
  const field = page.getByRole('combobox', { name: 'Optometrist' })
  const customer = async () => {
    await page.getByLabel('Mijoz: ism yoki telefon').fill('Timur')
    await page.getByRole('list', { name: 'Topilgan mijozlar' }).getByRole('button', { name: /Timur Rasulov/ }).click()
  }
  // this login has no employee card (as some of the shop's logins): somebody must be named
  await login(page, 'optometrist')
  await page.goto('/exams/new')
  await expect(field).toHaveText('Tanlanmagan')
  await expect(page.getByText("Ko'rikni kim o'tkazganini tanlang")).toBeVisible()
  await customer()
  await pick(page, 'Optometrist', /Ulug'bek Saidov/)
  await expect(page.getByText("Ko'rikni kim o'tkazganini tanlang")).toHaveCount(0)
  await page.getByLabel('OD SPH').fill('1')
  await page.getByRole('button', { name: "Ko'rikni saqlash" }).click()
  await expect(page).toHaveURL(/\/exams\/[\w-]{36}$/)
  await expect(field).toHaveText("Ulug'bek Saidov")

  // a draft: another person, and back to the saved one is no change
  await pick(page, 'Optometrist', /Bekzod Aliyev/)
  await expect(page.getByText("Saqlanmagan o'zgarishlar bor")).toBeVisible()
  await pick(page, 'Optometrist', /Ulug'bek Saidov/)
  await expect(page.getByText("Saqlanmagan o'zgarishlar bor")).toHaveCount(0)
  await pick(page, 'Optometrist', /Bekzod Aliyev/)
  await page.getByRole('button', { name: 'Saqlash', exact: true }).click()
  await expect(page.getByText("Saqlanmagan o'zgarishlar bor")).toHaveCount(0)
  await page.reload()
  await expect(field).toHaveText('Bekzod Aliyev')
  await page.goto('/exams')
  await expect(page.getByRole('row').nth(1)).toContainText('Bekzod Aliyev')

  // the manager's login is linked: offered at once, nothing unsaved, and it can't be left empty
  await logout(page)
  await login(page, 'manager')
  await page.goto('/exams/new')
  await expect(field).toHaveText('Dilnoza Karimova')
  expect((await selectOptions(page, 'Optometrist')).some((o) => o.startsWith('Tanlanmagan'))).toBe(false)
  await expect(page.getByText("Saqlanmagan o'zgarishlar bor")).toHaveCount(0)
  await customer()
  await page.getByLabel('OD SPH').fill('1')
  await page.getByRole('button', { name: "Ko'rikni saqlash" }).click()
  await expect(page).toHaveURL(/\/exams\/[\w-]{36}$/)
  await expect(field).toHaveText('Dilnoza Karimova')
})
