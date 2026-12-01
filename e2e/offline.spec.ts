import { test, expect } from './fixtures.ts'

test('the service worker takes control and the game opens offline', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toMatch(/\/sw\.js$/)

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: '味觉环游' })).toBeVisible()
  await expect(page.locator('.board [data-cell]')).toHaveCount(63)
})
