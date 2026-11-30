import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { cellOf, centre, dragTo } from './helpers.ts'

const HINT = '棋盘满啦，把不用的拖到回收篮吧'
const empty = '[data-cell]:not([data-chain]):not([data-generator])'
const items = '[data-cell][data-chain]'

const firstEmpty = async (page: Page) =>
  Math.min(...(await page.locator(empty).evaluateAll((cells) => cells.map((cell) => Number(cell.getAttribute('data-cell'))))))

test('dragging an item onto 回收篮 takes it off the board and the zone holds it', async ({ page }) => {
  await page.goto('/')
  const zone = page.locator('[data-recycle]')
  await expect(zone).toContainText('回收篮')
  await expect(zone).not.toHaveAttribute('data-chain')
  const source = await cellOf(page, '[data-chain="rice"][data-level="2"]')

  await dragTo(page, source, await centre(zone))

  await expect(source).not.toHaveAttribute('data-chain')
  await expect(page.locator(items)).toHaveCount(5)
  await expect(zone).toHaveAttribute('data-chain', 'rice')
  await expect(zone).toHaveAttribute('data-level', '2')
  await expect(zone).toContainText('🍚')
  await expect(zone).toContainText('点我放回')
})

test('tapping the zone puts the item back in the first empty cell', async ({ page }) => {
  await page.goto('/')
  const zone = page.locator('[data-recycle]')
  await dragTo(page, await cellOf(page, '[data-chain="fish"][data-level="2"]'), await centre(zone))
  await expect(zone).toHaveAttribute('data-chain', 'fish')
  const target = page.locator(`[data-cell="${await firstEmpty(page)}"]`)

  await zone.tap()

  await expect(target).toHaveAttribute('data-chain', 'fish')
  await expect(target).toHaveAttribute('data-level', '2')
  await expect(target).toHaveText('🍥')
  await expect(page.locator(items)).toHaveCount(6)
  await expect(zone).not.toHaveAttribute('data-chain')
  await expect(zone).not.toContainText('点我放回')
})

test('recycling another item replaces the one in the zone', async ({ page }) => {
  await page.goto('/')
  const zone = page.locator('[data-recycle]')

  await dragTo(page, await cellOf(page, '[data-chain="rice"][data-level="2"]'), await centre(zone))
  await dragTo(page, await cellOf(page, '[data-chain="fish"][data-level="2"]'), await centre(zone))

  await expect(zone).toHaveAttribute('data-chain', 'fish')
  await expect(page.locator(items)).toHaveCount(4)
  await zone.tap()
  await expect(page.locator(items)).toHaveCount(5)
  await expect(page.locator('[data-cell][data-chain="rice"][data-level="2"]')).toHaveCount(0)
})

test('a generator dropped on the zone slides back to its cell', async ({ page }) => {
  await page.goto('/')
  const zone = page.locator('[data-recycle]')
  const rod = await cellOf(page, '[data-generator="fishingRod"]')

  await dragTo(page, rod, await centre(zone))

  await expect(rod).toHaveAttribute('data-generator', 'fishingRod')
  await expect(page.locator('[data-generator]')).toHaveCount(2)
  await expect(zone).not.toHaveAttribute('data-chain')
})

test('tapping the zone on a full board shows the calm hint and keeps the item', async ({ page }) => {
  await page.goto('/')
  const zone = page.locator('[data-recycle]')
  await dragTo(page, await cellOf(page, '[data-chain="rice"][data-level="2"]'), await centre(zone))
  const { x, y } = await centre(page.locator('[data-generator="riceBasket"]'))
  const free = await page.locator(empty).count()
  for (let i = 0; i < free; i++) await page.mouse.click(x, y)
  await expect(page.locator(empty)).toHaveCount(0)

  await zone.tap()

  await expect(page.getByText(HINT)).toBeVisible()
  await expect(zone).toHaveAttribute('data-chain', 'rice')
})
