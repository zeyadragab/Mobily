import { test, expect, type Page } from '@playwright/test'

// Read-only smoke tests: sign in per role and open pages. Nothing is created or changed.
const ALL_PAGES = [
  '/', '/sales', '/cash', '/expenses', '/transactions', '/products', '/inventory', '/online-orders', '/suppliers',
  '/supplier-accounts', '/purchase-orders', '/approvals', '/audit', '/security', '/customers', '/accounts', '/supply',
  '/offers', '/returns', '/wallet-ops', '/bills', '/installments', '/inout', '/trade-in', '/employee-accounts',
  '/attendance', '/team', '/mobile-tax', '/reports', '/settings', '/campaigns', '/notifications', '/devices', '/repairs',
]
const OWNER_ONLY = ['/employee-accounts', '/team', '/audit', '/settings']

async function login(page: Page, email: string, password: string) {
  await page.goto('/')
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill(password)
  await page.getByRole('button', { name: 'دخول' }).click()
  await expect(page.locator('input[type=password]')).toHaveCount(0, { timeout: 20_000 })
}

function watch(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  return errors
}

async function crashed(page: Page) {
  return (await page.getByText('حدث خطأ غير متوقع').count()) > 0
}

const roles = [
  { name: 'owner', email: process.env.TEST_OWNER_EMAIL, pw: process.env.TEST_OWNER_PASSWORD },
  { name: 'manager', email: process.env.TEST_MANAGER_EMAIL, pw: process.env.TEST_MANAGER_PASSWORD },
  { name: 'cashier', email: process.env.TEST_CASHIER_EMAIL, pw: process.env.TEST_CASHIER_PASSWORD },
]

for (const r of roles) {
  test.describe(r.name, () => {
    test.skip(!r.email || !r.pw, 'test credentials missing (.env.test-account)')

    test('every page opens without a crash', async ({ page }) => {
      const errors = watch(page)
      await login(page, r.email!, r.pw!)
      for (const p of ALL_PAGES) {
        await page.goto(p)
        await page.waitForLoadState('domcontentloaded'); await page.waitForTimeout(1500)
        expect(await crashed(page), `${r.name} crashed on ${p}`).toBe(false)
      }
      expect(errors, errors.join('\n')).toEqual([])
    })

    if (r.name === 'cashier') {
      test('owner-only pages are refused', async ({ page }) => {
        await login(page, r.email!, r.pw!)
        for (const p of OWNER_ONLY) {
          await page.goto(p)
          await expect(page.getByText('غير مصرح').first(), `cashier reached ${p}`).toBeVisible()
        }
      })
    }
  })
}

test('wrong password is refused', async ({ page }) => {
  await page.goto('/')
  await page.locator('input[type=email]').fill('nobody@test.invalid')
  await page.locator('input[type=password]').fill('wrong-password-123')
  await page.getByRole('button', { name: 'دخول' }).click()
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 15_000 })
})
