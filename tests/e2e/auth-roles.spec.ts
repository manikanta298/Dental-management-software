import { test, expect, TEST_DOCTOR } from './fixtures/auth'

test.describe('Single-administrator JWT access', () => {
  test('configured administrator can access the dashboard', async ({ adminPage: page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/.*dashboard/)
  })

  test('non-allowlisted staff cannot create a session', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel(/email/i).fill(TEST_DOCTOR.email)
    await page.getByLabel(/password/i).fill(TEST_DOCTOR.password)
    await page.getByRole('button', { name: /sign in|login/i }).click()
    await expect(page).toHaveURL(/.*login/)
  })
})
