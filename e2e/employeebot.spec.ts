import { expect, type Page, test } from '@playwright/test'

import { adminApi, answerConfirm, login } from './helpers'

// A test cannot send the code to the bot, and a dev server has no bot name (link: null): the states that need them are
// mocked. The last test runs against the real backend.
test.describe.configure({ mode: 'parallel' })

const LINK = 'https://t.me/koznuri_test_bot?start=ABCD2EFG'
const card = (id: string, full_name: string, position: string, extra: object = {}) => ({
  id: `00000000-0000-4000-8000-00000000000${id}`,
  branch_id: '00000000-0000-4000-8000-0000000000ff',
  user_id: null,
  full_name,
  phone: null,
  position,
  seller_commission_pct: '0',
  kpi_monthly_target: '0',
  is_active: true,
  has_pin: false,
  ...extra,
})

interface Mock {
  linked: boolean
  link: string | null
  codeError?: string
  codes: number
  unlinks: number
}

async function open(page: Page, init: Partial<Mock> = {}): Promise<Mock> {
  const m: Mock = { linked: false, link: LINK, codes: 0, unlinks: 0, ...init }
  await page.route(/\/api\/v1\/employees(\?|\/|$)/, async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (req.method() === 'POST' && path.endsWith('/telegram-code')) {
      m.codes++
      if (m.codeError) return route.fulfill({ status: 422, json: { error: { code: 'validation', message: m.codeError } } })
      const code = m.codes === 1 ? 'ABCD-2EFG' : 'WXYZ-7KLM'
      return route.fulfill({ json: { code, expires_at: '2030-01-02T09:30:00Z', link: m.link } })
    }
    if (req.method() === 'DELETE' && path.endsWith('/telegram')) {
      m.unlinks++
      m.linked = false
      return route.fulfill({ status: 204, body: '' })
    }
    const bot = { telegram_linked: m.linked }
    const items = [
      card('1', 'Usta Aliyev', 'master', bot),
      card('2', 'Usta Nofaol', 'master', { ...bot, is_active: false }),
      card('3', 'Sotuvchi Karimova', 'seller', { telegram_linked: false, phone: '+998901112233' }),
    ]
    return route.fulfill({ json: { items, total: items.length, limit: 50, offset: 0 } })
  })
  await login(page, 'admin')
  await page.goto('/settings/employees')
  await expect(page.getByRole('row', { name: /Usta Aliyev/ })).toBeVisible()
  return m
}

const openBot = async (page: Page, name = 'Usta Aliyev') => {
  await page.getByRole('button', { name: `${name}: Telegram bot` }).click()
  const dialog = page.getByRole('dialog', { name: `Telegram bot: ${name}` })
  await expect(dialog).toBeVisible()
  return dialog
}

test("ulanmagan xodim: kod, havola va QR; xodim kodni ishlatsa oyna o'zi biladi", async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const m = await open(page)
  const row = page.getByRole('row', { name: /Usta Aliyev/ })
  await expect(row.getByText('Ulanmagan')).toBeVisible()
  // every position has the bot, not only masters
  const seller = page.getByRole('row', { name: /Sotuvchi Karimova/ })
  await expect(seller.getByText('Ulanmagan')).toBeVisible()
  await expect(seller.getByRole('button', { name: /Telegram bot/ })).toBeVisible()

  const dialog = await openBot(page)
  expect(m.codes).toBe(0) // opening the dialog must not cancel a code given earlier
  await expect(dialog.getByRole('button', { name: 'Botdan uzish' })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Botga ulash' }).click()
  await expect(dialog.getByTestId('bot-code')).toHaveText('ABCD-2EFG')
  await expect(dialog.getByText('24 soat amal qiladi: 2 Yanvar 2030, 14:30 gacha')).toBeVisible()
  await expect(dialog.getByRole('link', { name: LINK })).toHaveAttribute('href', LINK)
  await expect(dialog.getByRole('img', { name: 'Botga ulash QR kodi' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Kodni nusxalash' }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('ABCD-2EFG')

  await dialog.getByRole('button', { name: 'Yangi kod' }).click()
  await expect(dialog.getByTestId('bot-code')).toHaveText('WXYZ-7KLM')

  m.linked = true // the employee sends the code to the bot
  await expect(dialog.getByText('Xodim botga ulandi.')).toBeVisible({ timeout: 15_000 })
  await expect(dialog.getByTestId('bot-code')).toHaveCount(0)
  await expect(row.getByText('Botga ulangan')).toBeVisible()
})

test("havola null bo'lsa faqat kod ko'rinadi", async ({ page }) => {
  await open(page, { link: null })
  const dialog = await openBot(page)
  await dialog.getByRole('button', { name: 'Botga ulash' }).click()
  await expect(dialog.getByTestId('bot-code')).toHaveText('ABCD-2EFG')
  await expect(dialog.getByRole('link')).toHaveCount(0)
  await expect(dialog.getByRole('img', { name: /QR/ })).toHaveCount(0)
  await expect(dialog.getByText(/^Botga kodni yuboring/)).toBeVisible()
})

test("server rad etsa (422) sababi oynada ko'rinadi; nofaol xodimga kod berilmaydi", async ({ page }) => {
  await open(page, { codeError: "Xodim faol emas: botga ulab bo'lmaydi" })
  const dialog = await openBot(page)
  await dialog.getByRole('button', { name: 'Botga ulash' }).click()
  await expect(dialog.getByRole('alert')).toHaveText("Xodim faol emas: botga ulab bo'lmaydi")
  await expect(dialog.getByTestId('bot-code')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Yopish' }).click()

  const inactive = await openBot(page, 'Usta Nofaol')
  await expect(inactive.getByText(/Xodim faol emas: kod berish uchun/)).toBeVisible()
  await expect(inactive.getByRole('button', { name: 'Botga ulash' })).toBeDisabled()
})

test("ulanmagan xodim: raqami bo'lsa o'zi ulanishi aytiladi, bo'lmasa raqam yoki kod so'raladi", async ({ page }) => {
  await open(page)
  const seller = await openBot(page, 'Sotuvchi Karimova')
  await expect(seller.getByText(/Start bosib, .*90\s111\s22\s33 raqamini ulashsa/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(seller).toHaveCount(0)
  const master = await openBot(page)
  await expect(master.getByText(/Kartada telefon raqami yo'q/)).toBeVisible()
})

test("ulangan xodim: yangi kod va botdan uzish so'rab bajariladi", async ({ page }) => {
  const m = await open(page, { linked: true })
  const row = page.getByRole('row', { name: /Usta Aliyev/ })
  await expect(row.getByText('Botga ulangan')).toBeVisible()
  const dialog = await openBot(page)
  await dialog.getByRole('button', { name: 'Yangi kod' }).click()
  await expect(dialog.getByTestId('bot-code')).toHaveText('ABCD-2EFG') // stays although already linked

  await dialog.getByRole('button', { name: 'Botdan uzish' }).click()
  await answerConfirm(page, false)
  expect(m.unlinks).toBe(0)
  await dialog.getByRole('button', { name: 'Botdan uzish' }).click()
  await answerConfirm(page)
  await expect(dialog.getByText('Ulanmagan')).toBeVisible()
  await expect(dialog.getByTestId('bot-code')).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'Botga ulash' })).toBeVisible()
  await expect(row.getByText('Ulanmagan')).toBeVisible()
  expect(m.unlinks).toBe(1)
})

test("haqiqiy backend: kod olinadi, yangisi boshqa kod, oyna yopilsa kod qaytmaydi", async ({ page, baseURL }) => {
  const api = await adminApi(baseURL ?? '')
  const masters = (await (await api.get('/api/v1/employees', { params: { position: 'master' } })).json()) as {
    items: { id: string; full_name: string; telegram_linked: boolean }[]
  }
  const master = masters.items.find((e) => !e.telegram_linked)
  if (!master) throw new Error('no unlinked master in the demo data')
  await login(page, 'admin')
  await page.goto('/settings/employees?position=master')
  const dialog = await openBot(page, master.full_name)
  await dialog.getByRole('button', { name: 'Botga ulash' }).click()
  const code = dialog.getByTestId('bot-code')
  await expect(code).toHaveText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/)
  const first = await code.innerText()
  await dialog.getByRole('button', { name: 'Yangi kod' }).click()
  await expect(code).toHaveText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/)
  await expect(code).not.toHaveText(first)
  await dialog.getByRole('button', { name: 'Yopish' }).click()
  await openBot(page, master.full_name)
  await expect(code).toHaveCount(0)
  expect((await api.delete(`/api/v1/employees/${master.id}/telegram`)).status()).toBe(204) // the unused code dies too
  await api.dispose()
})
