import { expect, type Page, test } from '@playwright/test'

import { login, sum } from './helpers'

interface Row {
  beneficiary_id: string
  role: string
  branch_id: string
  period: string
  base_amount: string
  amount: string
  orders: number
}

const line = (page: Page, name: string | RegExp) => page.getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) })
const open = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).click()
const cells = (page: Page, name: string) => line(page, name).getByRole('cell').allTextContents()

/** Months far enough back that the server's own default for days (the last 31) does not reach them. */
const SALES = [
  { day: '2026-03-02', base: 1_000_000, pct: 10, orders: 2 },
  { day: '2026-03-15', base: 500_000, pct: 20, orders: 1 },
  { day: '2026-03-31', base: 300_000, pct: 10, orders: 3 },
  { day: '2026-02-28', base: 200_000, pct: 10, orders: 1 },
]

/** The summary endpoint over SALES, with the server's rules for dates. */
async function fakeSummary(page: Page) {
  const asked: URLSearchParams[] = []
  let refuse = true
  await page.route(/\/api\/v1\/commission\/accruals\/summary/, (route) => {
    const p = new URL(route.request().url()).searchParams
    asked.push(p)
    const day = p.get('period') === 'day'
    if (day && refuse) {
      refuse = false
      return route.fulfill({ status: 422, json: { error: { code: 'validation', message: 'Rad etildi' } } })
    }
    const from = p.get('date_from') ?? (day ? '2026-11-25' : '')
    const rows = new Map<string, { base: number; amount: number; orders: number }>()
    for (const s of SALES) {
      if (s.day < from || s.day > (p.get('date_to') ?? '9')) continue
      const key = day ? s.day : s.day.slice(0, 7)
      const r = rows.get(key) ?? { base: 0, amount: 0, orders: 0 }
      rows.set(key, { base: r.base + s.base, amount: r.amount + (s.base * s.pct) / 100, orders: r.orders + s.orders })
    }
    const who = { beneficiary_type: 'employee', beneficiary_id: 'p1', name: 'Sinov Usta', role: 'master', branch_id: 'b1', branch: 'Chilonzor' }
    return route.fulfill({
      json: [...rows]
        .reverse()
        .map(([period, r]) => ({ ...who, period, base_amount: `${r.base}.00`, amount: `${r.amount}.00`, orders: r.orders })),
    })
  })
  return asked
}

test('a month opens into its days, also an old one and one cut by the dates of the page', async ({ page }) => {
  await login(page, 'admin')
  const asked = await fakeSummary(page)
  const days = () => asked.filter((p) => p.get('period') === 'day')
  await page.goto('/commission/accruals')
  await open(page, /^Sinov Usta/)
  await open(page, 'Chilonzor')
  expect(days()).toHaveLength(0) // nothing is asked until a month is opened
  await open(page, 'Mart 2026')
  await expect(page.getByText('Rad etildi')).toBeVisible()
  await page.getByRole('button', { name: 'Qayta urinish' }).click()
  const heads = page.getByRole('rowheader', { name: /^\d+ (Mar|Fev)$/ })
  await expect(heads).toHaveText(['2 Mar', '15 Mar', '31 Mar'])
  expect((await cells(page, '15 Mar')).map((c) => c.replace(/\s/g, ' '))).toEqual(['1', "500 000 so'm", '20%', "100 000 so'm"])
  const total = async (name: string) => sum((await cells(page, name))[3] ?? '')
  expect((await total('2 Mar')) + (await total('15 Mar')) + (await total('31 Mar'))).toBe(await total('Mart 2026'))
  expect(Object.fromEntries(days()[1] ?? [])).toEqual({
    period: 'day', role: 'master', beneficiary_id: 'p1', branch_id: 'b1', date_from: '2026-03-01', date_to: '2026-03-31',
  })

  await open(page, 'Fevral 2026')
  await expect(heads).toHaveText(['2 Mar', '15 Mar', '31 Mar', '28 Fev'])
  expect(days().at(-1)?.get('date_to')).toBe('2026-02-28')
  await open(page, 'Mart 2026')
  await expect(heads).toHaveText(['28 Fev'])

  await page.goto('/commission/accruals?from=2026-03-10&to=2026-03-20')
  await open(page, /^Sinov Usta/)
  await open(page, 'Chilonzor')
  await open(page, 'Mart 2026')
  await expect(heads).toHaveText(['15 Mar'])
  expect(await total('15 Mar')).toBe(await total('Mart 2026'))
})

test('on the real server the days of a month add up to the month', async ({ page }) => {
  await login(page, 'admin')
  const months = (await (await page.request.get('/api/v1/commission/accruals/summary')).json()) as Row[]
  const m = months[0]
  if (!m) throw new Error('no accruals')
  await page.goto(`/commission/accruals?who=${m.beneficiary_id}&role=${m.role}&branch=${m.branch_id}&from=${m.period}-01`)
  const table = page.getByRole('table')
  await table.getByRole('button').nth(0).click()
  await table.getByRole('button').nth(1).click()
  const answer = page.waitForResponse((r) => r.url().includes('period=day'))
  await table.getByRole('button').nth(2).click()
  const days = (await (await answer).json()) as Row[]
  expect(days.length).toBeGreaterThan(0)
  await expect(page.getByRole('rowheader', { name: /^\d+ \p{L}{3}$/u })).toHaveCount(days.length)
  const add = (key: 'amount' | 'base_amount' | 'orders') => days.reduce((t, d) => t + Number(d[key]), 0)
  expect(add('amount')).toBeCloseTo(Number(m.amount), 2)
  expect(add('base_amount')).toBeCloseTo(Number(m.base_amount), 2)
  expect(add('orders')).toBe(m.orders)
})
