import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { centre, dragTo, expectIcon } from './helpers.ts'

const COLS = 7
const HINT = '棋盘满啦，把不用的拖去出售吧'

const indexes = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((cells) => cells.map((cell) => Number(cell.getAttribute('data-cell'))))

const empty = '[data-cell]:not([data-chain]):not([data-generator])'
const rice1 = '[data-chain="rice"][data-level="1"]'

test('tapping the rice basket puts a 🌾 in the nearest empty cell', async ({ page }) => {
  await page.goto('/')
  const basket = page.locator('[data-generator="riceBasket"]')
  const at = Number(await basket.getAttribute('data-cell'))
  // On the starting board all four neighbours of the basket are empty, so the nearest
  // empty cell is the one of them that comes first in reading order: the one above.
  const above = page.locator(`[data-cell="${at - COLS}"]`)
  await expect(above).not.toHaveAttribute('data-chain')
  const before = await indexes(page, rice1)

  await basket.tap()

  await expect(page.locator(rice1)).toHaveCount(before.length + 1)
  await expect(above).toHaveAttribute('data-chain', 'rice')
  await expect(above).toHaveAttribute('data-level', '1')
  await expectIcon(above, '/art/tokyo/rice-1.svg')
  await expect(basket).toHaveAttribute('data-generator', 'riceBasket')
})

test('two 🌾 from the basket merge into 🍘', async ({ page }) => {
  await page.goto('/')
  const basket = page.locator('[data-generator="riceBasket"]')
  const before = await indexes(page, rice1)

  await basket.tap()
  await basket.tap()
  await expect(page.locator(rice1)).toHaveCount(before.length + 2)
  const fresh = (await indexes(page, rice1)).filter((index) => !before.includes(index))
  const [source, target] = fresh.map((index) => page.locator(`[data-cell="${index}"]`))

  await dragTo(page, source, await centre(target))

  await expect(target).toHaveAttribute('data-chain', 'rice')
  await expect(target).toHaveAttribute('data-level', '2')
  await expectIcon(target, '/art/tokyo/rice-2.svg')
  await expect(source).not.toHaveAttribute('data-chain')
})

test('tapping a generator on a full board shows a calm hint and changes nothing', async ({ page }) => {
  await page.goto('/')
  const basket = page.locator('[data-generator="riceBasket"]')
  const hint = page.getByText(HINT)
  const { x, y } = await centre(basket)
  const free = (await indexes(page, empty)).length

  for (let i = 0; i < free; i++) await page.mouse.click(x, y)
  await expect(page.locator(empty)).toHaveCount(0)
  await expect(hint).toBeHidden()

  await page.mouse.click(x, y)

  await expect(hint).toBeVisible()
  await expect(page.locator('[data-cell][data-chain]')).toHaveCount(63 - 2)
  await expect(hint).toBeHidden({ timeout: 4000 })
})
