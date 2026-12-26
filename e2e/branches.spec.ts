import { expect, type Page, test } from '@playwright/test'

import { login } from './helpers'

interface Branch {
  id: string
  code: string
  name: string
}

const picker = (page: Page) => page.getByRole('button', { name: /^Filial: / })
const panel = (page: Page) => page.getByRole('dialog', { name: 'Filiallar' })
const tick = (page: Page, b: Branch) => panel(page).getByRole('checkbox', { name: `${b.name}: ro'yxatlarda ko'rsatish` })
const nameOf = (page: Page, b: Branch) => panel(page).getByRole('button', { name: `${b.code} · ${b.name}` })
const branchesOf = async (page: Page) => (await (await page.request.get('/api/v1/branches?active=true')).json()) as Branch[]
const asked = (url: string) => new URL(url).searchParams.getAll('branch_id').sort()

/** One branch more in the list (the test database has two): two ticked ones are then not all of them. */
const addThird = (page: Page) =>
  page.route(/\/api\/v1\/branches\?/, async (route) => {
    const rows = (await (await route.fetch()).json()) as Branch[]
    await route.fulfill({ json: [...rows, { ...rows[0], id: '00000000-0000-4000-8000-000000000003', code: 'UCH', name: 'Uchinchi' }] })
  })

/** The first two branches of the user; only the first one is on. */
async function two(page: Page): Promise<[Branch, Branch]> {
  const [a, b] = await branchesOf(page)
  if (!a || !b) throw new Error('two branches needed')
  await picker(page).click()
  await nameOf(page, a).click()
  await expect(picker(page)).toHaveAccessibleName(`Filial: ${a.code} · ${a.name}`)
  return [a, b]
}

test('a ticked branch joins lists and reports, new documents stay in the main one', async ({ page }) => {
  await addThird(page)
  await login(page, 'admin')
  const [a, b] = await two(page)
  const ids = [a.id, b.id].sort()
  await page.goto('/stock')
  await expect(page.getByText(`Filial: ${a.name}`, { exact: true })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'Filial' })).toHaveCount(0)

  await picker(page).click()
  await expect(tick(page, a)).toBeDisabled() // the main one is always shown
  await expect(tick(page, a)).toBeChecked()
  const quants = page.waitForRequest((r) => r.url().includes('/stock/quants') && asked(r.url()).length === 2)
  await tick(page, b).check()
  const url = (await quants).url()
  expect(asked(url)).toEqual(ids)
  expect(url).not.toMatch(/branch_id(\[|%5B)/)
  await expect(page.getByRole('columnheader', { name: 'Filial' })).toBeVisible()
  await expect(panel(page)).toBeVisible() // stays open: several can be ticked in a row
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/branches.png` })
  await page.keyboard.press('Escape')
  await expect(panel(page)).toHaveCount(0)
  await expect(picker(page)).toBeFocused()

  await page.reload() // remembered
  await expect(page.getByText(`(asosiy: ${a.name})`)).toBeVisible()
  await page.goto('/stock/transfers')
  await expect(page.getByText(`Yangi o'tkazma: ${a.name}dan`)).toBeVisible()

  // a report: both branches in the request and in the Excel link, and the figures are those of the two together
  const sales = page.waitForResponse((r) => r.url().includes('/reports/sales'))
  await page.goto('/reports?by=branch&from=2026-01-01')
  const both = (await (await sales).json()) as { net_sales: string }[]
  expect(asked((await sales).url())).toEqual(ids)
  const href = (await page.getByRole('link', { name: /Excel/ }).getAttribute('href')) ?? ''
  expect(asked(`http://x${href}`)).toEqual(ids)
  const total = (rows: { net_sales: string }[]) => rows.reduce((t, r) => t + Number(r.net_sales), 0)
  const query = new URL((await sales).url()).searchParams
  let apart = 0
  for (const x of [a, b]) {
    query.delete('branch_id')
    query.set('branch_id', x.id)
    apart += total((await (await page.request.get(`/api/v1/reports/sales?${query}`)).json()) as { net_sales: string }[])
  }
  expect(total(both)).toBeCloseTo(apart, 2)

  // the page's own filter narrows to one
  await page.locator('#report-branch').click()
  await expect(page.getByRole('option').first()).toHaveText('Belgilangan 2 ta filial')
  const one = page.waitForRequest((r) => r.url().includes('/reports/sales') && asked(r.url()).length === 1)
  await page.getByRole('option', { name: b.name, exact: true }).click()
  expect(asked((await one).url())).toEqual([b.id])

  // with several on, a name only changes the main one
  await picker(page).click()
  await nameOf(page, b).click()
  await expect(picker(page)).toHaveAccessibleName(`Filial: ${b.code} · ${b.name}, yana 1 ta belgilangan`)

  // all of them: nothing is sent, so what belongs to no branch counts too
  await picker(page).click()
  const every = panel(page).getByRole('button', { name: 'Hammasini belgilash' })
  await every.click()
  await expect(every).toHaveCount(0)
  const whole = page.waitForRequest((r) => r.url().includes('/reports/sales'))
  await page.goto('/reports')
  expect(asked((await whole).url())).toEqual([])
})

test('a saved branch the user may not see is never sent', async ({ page }) => {
  await login(page, 'stock')
  const mine = (await branchesOf(page)).map((b) => b.id)
  await page.evaluate((ids) => {
    const s = JSON.parse(localStorage.getItem('optika-ui') ?? '{"state":{},"version":0}') as { state: Record<string, unknown> }
    s.state.shownBranchIds = ids
    localStorage.setItem('optika-ui', JSON.stringify(s))
  }, ['00000000-0000-4000-8000-000000000001', ...mine])
  const answer = page.waitForResponse((r) => r.url().includes('/stock/quants'))
  await page.goto('/stock')
  expect((await answer).status()).toBe(200)
  expect(asked((await answer).url())).toEqual([...mine].sort())
})

const PAGES = [
  '/', '/stock', '/stock/moves', '/stock/counts', '/stock/transfers', '/exams', '/workshop', '/crm', '/doctors',
  '/sales', '/sales/orders', '/sales/sessions', '/sales/payments', '/purchase', '/purchase/suppliers',
  '/reports', '/reports/abc', '/reports/dead-stock', '/reports/valuation',
  '/accounting/entries', '/accounting/trial-balance', '/accounting/partners', '/accounting/profit-loss',
  '/commission/accruals', '/commission/accruals?view=list', '/commission/balances', '/treasury', '/treasury/reports',
  '/settings/employees', '/settings/registers',
]
const TWICE = [
  '/stock/quants', '/stock/moves', '/stock/counts', '/transfers', '/exams', '/workshop/jobs', '/crm/lenses', '/doctors',
  '/pos/overview', '/pos/orders', '/pos/shifts', '/pos/payments', '/pos/payments/summary', '/purchase-orders',
  '/suppliers-balances', '/reports/sales', '/reports/abc', '/reports/dead-stock', '/reports/stock-valuation',
  '/accounting/entries', '/accounting/trial-balance', '/accounting/partner-balances', '/accounting/profit-loss',
  '/commission/accruals', '/commission/accruals/summary', '/commission/balances', '/treasury/accounts',
  '/treasury/reports/cash-flow', '/treasury/reports/income-expense', '/employees', '/pos/registers',
]

test('every list and report asks for both ticked branches', async ({ page }) => {
  test.slow()
  await addThird(page)
  await login(page, 'admin')
  const [, b] = await two(page)
  await picker(page).click()
  await tick(page, b).check()
  await page.keyboard.press('Escape')
  const bad: string[] = []
  const twice = new Set<string>()
  page.on('response', (r) => {
    const u = new URL(r.url())
    if (!u.pathname.startsWith('/api/v1/')) return
    if (r.status() >= 400) bad.push(`${r.status()} ${u.pathname}`)
    if (asked(r.url()).length === 2) twice.add(u.pathname.replace('/api/v1', ''))
  })
  page.on('pageerror', (e) => bad.push(e.message))
  for (const path of PAGES) {
    await page.goto(path)
    await expect(page.locator('main').getByRole('heading').first()).toBeVisible()
    await page.waitForLoadState('networkidle')
  }
  expect(bad).toEqual([])
  expect(TWICE.filter((p) => !twice.has(p))).toEqual([])
})
