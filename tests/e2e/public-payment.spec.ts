import { test, expect } from './fixtures/auth'

// Seeded by prisma/seed.ts against invoice INV-E2E-0001 (₹1,180 outstanding).
// Keep the two in sync — an unknown token renders the "could not be found"
// page (see the test below), so a stale value here breaks every spec here.
const PAYMENT_TOKEN = 'e2e-payment-link-token'

test.describe('Public Payment Page', () => {
  test.describe('Payment Link Page', () => {
    test('should display payment page with token', async ({ page }) => {
      await page.goto(`/pay/${PAYMENT_TOKEN}`)
      await expect(page.getByText('Invoice')).toBeVisible({ timeout: 10000 })
      await expect(page.getByText('INV-E2E-0001')).toBeVisible()
    })

    test('should show "not found" for an unknown token', async ({ page }) => {
      // The pay page is a client-rendered SPA route (apps/web/src/app/pay/[token]):
      // the initial navigation is always 200 — the page shell — and the loader
      // at /api/loaders/pay/[token] decides client-side whether the token is
      // valid, same as every other dynamic route. What a visitor actually sees
      // for an unknown token (the "could not be found" page) is unchanged.
      const response = await page.goto('/pay/invalid-token-12345')
      expect(response?.status()).toBe(200)
      await expect(page.getByText(/could not be found/i)).toBeVisible({ timeout: 10000 })
    })

    test('should not require authentication', async ({ page }) => {
      await page.goto(`/pay/${PAYMENT_TOKEN}`)
      // Should NOT redirect to the staff login page
      expect(page.url()).not.toMatch(/\/login/)
      await expect(page.getByText('Amount Due')).toBeVisible({ timeout: 10000 })
    })

    test('should show payment amount and details', async ({ page }) => {
      await page.goto(`/pay/${PAYMENT_TOKEN}`)
      await expect(page.getByText('Total Amount')).toBeVisible({ timeout: 10000 })
      await expect(page.getByText('Amount Due')).toBeVisible()
      // Seeded balance, rendered through formatCurrency.
      await expect(page.getByText(/1,180/).first()).toBeVisible()
    })
  })

  test.describe('Payment Gateway Selection', () => {
    // There is no in-page gateway picker: the page renders a single "Pay ₹X"
    // button and /api/public/payments/checkout decides the provider, which then
    // takes over in a hosted checkout. Left here as a marker in case gateway
    // choice is ever surfaced in our own UI.
    test.fixme('should show payment method options', async ({ page }) => {
      await page.goto(`/pay/${PAYMENT_TOKEN}`)
      await expect(page.getByText(/razorpay|phonepe|paytm|upi|netbanking/i).first()).toBeVisible()
    })

    test('should have Pay Now button', async ({ page }) => {
      await page.goto(`/pay/${PAYMENT_TOKEN}`)
      // Rendered as "Pay ₹1,180.00" once the link is payable.
      await expect(page.getByRole('button', { name: /^Pay / })).toBeVisible({ timeout: 10000 })
    })
  })
})
