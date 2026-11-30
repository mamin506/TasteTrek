import { test, expect } from './fixtures.ts'

test('title page shows the game name without horizontal scroll', { tag: '@live' }, async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { name: '味觉环游' })).toBeVisible()
  await expect(page.getByText('环球美食合成游戏')).toBeVisible()

  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
})
