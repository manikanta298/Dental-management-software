import { test, expect } from '@playwright/test'

test.describe('Public registration is disabled', () => {
  test('signup page redirects to login', async ({ page }) => {
    await page.goto('/signup')
    await expect(page).toHaveURL(/.*login/)
  })

  test('public signup API rejects registration', async ({ request }) => {
    const response = await request.post('/api/public/signup', { data: {} })
    expect(response.status()).toBe(403)
  })
})
