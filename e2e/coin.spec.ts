import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { cellOf, centre, dragTo } from './helpers.ts'

// Apple draws 🪙 as a grey silver coin, so the page draws its own gold one everywhere instead.
const emojiCoins = (page: Page) => page.evaluate(() => (document.body.textContent ?? '').split('🪙').length - 1)

test('every coin on the page is the drawn gold coin, never 🪙', async ({ page }) => {
  // At player level 2, so 厨房's buttons show prices rather than locks.
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('tastetrek.save', JSON.stringify({ ...JSON.parse(localStorage.getItem('tastetrek.save')!), level: 2 })))
  await page.reload()
  await expect(page.locator('[data-coins] svg.coin')).toBeVisible()
  await expect(page.locator('[data-order] svg.coin')).toHaveCount(4)
  await expect(page.locator('[data-sell] svg.coin')).toHaveCount(1)
  expect(await emojiCoins(page)).toBe(0)

  // The 🐠 card is ready from the start. Its coins fly to the counter as drawn coins.
  await page.locator('[data-order="0"]').tap()
  await expect(page.locator('.flying-coin svg.coin').first()).toBeAttached()
  expect(await emojiCoins(page)).toBe(0)

  // A sold 🐟 waits in the zone with its buy-back price.
  const zone = page.locator('[data-sell]')
  await dragTo(page, await cellOf(page, '[data-chain="fish"][data-level="1"]'), await centre(zone))
  await expect(zone.locator('.held-hint svg.coin')).toBeVisible()
  expect(await emojiCoins(page)).toBe(0)

  await page.getByRole('button', { name: '厨房' }).tap()
  const kitchen = page.locator('[data-kitchen]')
  await expect(kitchen.locator('[data-coins] svg.coin')).toBeVisible()
  await expect(kitchen.locator('[data-upgrade] svg.coin')).toHaveCount(2)
  await expect(kitchen.locator('.kitchen-price svg.coin')).toHaveCount(2)
  expect(await emojiCoins(page)).toBe(0)
})
