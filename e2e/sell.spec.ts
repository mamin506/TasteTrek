import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { cellOf, centre, dragTo, expectIcon } from './helpers.ts'

const HINT = '棋盘满啦，把不用的拖去出售吧'
const empty = '[data-cell]:not([data-chain]):not([data-generator])'
const items = '[data-cell][data-chain]'
const coins = (page: Page) => page.locator('[data-coins]')

const firstEmpty = async (page: Page) =>
  Math.min(...(await page.locator(empty).evaluateAll((cells) => cells.map((cell) => Number(cell.getAttribute('data-cell'))))))

test('dragging an item onto 出售 sells it: it leaves the board, the coins go up, and the zone holds it', async ({ page }) => {
  await page.goto('/')
  const zone = page.locator('[data-sell]')
  await expect(zone).toContainText('出售')
  await expect(zone).not.toHaveAttribute('data-chain')
  const source = await cellOf(page, '[data-chain="rice"][data-level="2"]')

  await dragTo(page, source, await centre(zone))

  await expect(source).not.toHaveAttribute('data-chain')
  await expect(page.locator(items)).toHaveCount(5)
  // A 🍘 is worth 3 and sells for half, rounded up.
  await expect(coins(page)).toHaveAttribute('data-coins', '2')
  await expect(coins(page)).toContainText('2')
  await expect(zone).toHaveAttribute('data-chain', 'rice')
  await expect(zone).toHaveAttribute('data-level', '2')
  await expectIcon(zone, '/art/tokyo/rice-2.svg')
  await expect(zone).toContainText('点我买回 2')
})

test('tapping the zone buys the item back into the first empty cell for what it sold for', async ({ page }) => {
  await page.goto('/')
  const zone = page.locator('[data-sell]')
  await dragTo(page, await cellOf(page, '[data-chain="fish"][data-level="2"]'), await centre(zone))
  await expect(zone).toHaveAttribute('data-chain', 'fish')
  await expect(coins(page)).toHaveAttribute('data-coins', '2')
  const target = page.locator(`[data-cell="${await firstEmpty(page)}"]`)

  await zone.tap()

  await expect(target).toHaveAttribute('data-chain', 'fish')
  await expect(target).toHaveAttribute('data-level', '2')
  await expectIcon(target, '/art/tokyo/fish-2.svg')
  await expect(page.locator(items)).toHaveCount(6)
  await expect(coins(page)).toHaveAttribute('data-coins', '0')
  await expect(coins(page)).toContainText('0')
  await expect(zone).not.toHaveAttribute('data-chain')
  await expect(zone).not.toContainText('点我买回')
})

test('selling another item replaces the one in the zone, and both sales are paid', async ({ page }) => {
  await page.goto('/')
  const zone = page.locator('[data-sell]')

  await dragTo(page, await cellOf(page, '[data-chain="rice"][data-level="2"]'), await centre(zone))
  await dragTo(page, await cellOf(page, '[data-chain="fish"][data-level="2"]'), await centre(zone))

  await expect(zone).toHaveAttribute('data-chain', 'fish')
  await expect(page.locator(items)).toHaveCount(4)
  await expect(coins(page)).toHaveAttribute('data-coins', '4')
  await zone.tap()
  await expect(page.locator(items)).toHaveCount(5)
  await expect(coins(page)).toHaveAttribute('data-coins', '2')
  await expect(page.locator('[data-cell][data-chain="rice"][data-level="2"]')).toHaveCount(0)
})

test('a generator dropped on the zone slides back to its cell and sells for nothing', async ({ page }) => {
  await page.goto('/')
  const zone = page.locator('[data-sell]')
  const rod = await cellOf(page, '[data-generator="fishingRod"]')

  await dragTo(page, rod, await centre(zone))

  await expect(rod).toHaveAttribute('data-generator', 'fishingRod')
  await expect(page.locator('[data-generator]')).toHaveCount(2)
  await expect(zone).not.toHaveAttribute('data-chain')
  await expect(coins(page)).toHaveAttribute('data-coins', '0')
})

test('tapping the zone on a full board shows the calm hint and keeps the item and the coins', async ({ page }) => {
  await page.goto('/')
  const zone = page.locator('[data-sell]')
  await dragTo(page, await cellOf(page, '[data-chain="rice"][data-level="2"]'), await centre(zone))
  const { x, y } = await centre(page.locator('[data-generator="riceBasket"]'))
  const free = await page.locator(empty).count()
  for (let i = 0; i < free; i++) await page.mouse.click(x, y)
  await expect(page.locator(empty)).toHaveCount(0)

  await zone.tap()

  await expect(page.getByText(HINT)).toBeVisible()
  await expect(zone).toHaveAttribute('data-chain', 'rice')
  await expect(coins(page)).toHaveAttribute('data-coins', '2')
})

test('coins from a sale survive a reload, and so does the item to buy back', async ({ page }) => {
  await page.goto('/')
  const zone = page.locator('[data-sell]')
  await dragTo(page, await cellOf(page, '[data-chain="rice"][data-level="2"]'), await centre(zone))
  await expect(coins(page)).toHaveAttribute('data-coins', '2')

  await page.reload()

  await expect(coins(page)).toHaveAttribute('data-coins', '2')
  await expect(zone).toHaveAttribute('data-chain', 'rice')
  await zone.tap()
  await expect(coins(page)).toHaveAttribute('data-coins', '0')
})
