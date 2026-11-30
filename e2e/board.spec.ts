import type { Locator, Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'

test('board shows 7×9 cells, both generators, and the starting items', async ({ page }) => {
  await page.goto('/')

  await expect(page.locator('[data-cell]')).toHaveCount(63)
  await expect(page.locator('[data-generator="riceBasket"]')).toHaveText('🧺')
  await expect(page.locator('[data-generator="riceBasket"]')).toHaveAttribute('aria-label', '米篮')
  await expect(page.locator('[data-generator="fishingRod"]')).toHaveText('🎣')
  await expect(page.locator('[data-cell][data-chain]')).toHaveCount(6)
  await expect(page.locator('[data-chain="rice"][data-level="1"]').first()).toHaveAttribute('aria-label', '稻穗')
  await expect(page.locator('[data-chain="rice"][data-level="1"]').first()).toHaveText('🌾')
})

test('board fits the viewport with square cells and no page scroll', async ({ page }) => {
  await page.goto('/')

  const fit = await page.evaluate(() => {
    const root = document.documentElement
    const board = document.querySelector('.board')!.getBoundingClientRect()
    const cell = document.querySelector('[data-cell]')!.getBoundingClientRect()
    return {
      overflowX: root.scrollWidth - root.clientWidth,
      overflowY: root.scrollHeight - root.clientHeight,
      viewport: { width: innerWidth, height: innerHeight },
      board: { left: board.left, right: board.right, top: board.top, bottom: board.bottom, height: board.height },
      cell: { width: cell.width, height: cell.height },
    }
  })

  expect(fit.overflowX).toBeLessThanOrEqual(0)
  expect(fit.overflowY).toBeLessThanOrEqual(0)
  expect(fit.board.left).toBeGreaterThanOrEqual(0)
  expect(fit.board.right).toBeLessThanOrEqual(fit.viewport.width)
  expect(fit.board.top).toBeGreaterThanOrEqual(0)
  expect(fit.board.bottom).toBeLessThanOrEqual(fit.viewport.height)
  expect(fit.board.height).toBeLessThanOrEqual(fit.viewport.height * 0.7 + 1)
  expect(fit.cell.width).toBeCloseTo(fit.cell.height, 0)
})

async function dragTo(page: Page, from: Locator, to: { x: number; y: number }) {
  const box = (await from.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 10 })
  await page.mouse.up()
}

async function centre(cell: Locator) {
  const box = (await cell.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function cellOf(page: Page, selector: string, nth = 0) {
  const index = await page.locator(selector).nth(nth).getAttribute('data-cell')
  return page.locator(`[data-cell="${index}"]`)
}

test('dragging a level-1 rice onto another merges them into 米饭', async ({ page }) => {
  await page.goto('/')
  const source = await cellOf(page, '[data-chain="rice"][data-level="1"]', 0)
  const target = await cellOf(page, '[data-chain="rice"][data-level="1"]', 1)

  await dragTo(page, source, await centre(target))

  await expect(target).toHaveAttribute('data-chain', 'rice')
  await expect(target).toHaveAttribute('data-level', '2')
  await expect(target).toHaveAttribute('aria-label', '米饭')
  await expect(target).toHaveText('🍚')
  await expect(source).not.toHaveAttribute('data-chain')
  await expect(source).toHaveText('')
})

test('dragging an item onto an empty cell moves it there', async ({ page }) => {
  await page.goto('/')
  const source = await cellOf(page, '[data-chain="rice"][data-level="1"]')
  const target = await cellOf(page, '[data-cell]:not([data-chain]):not([data-generator])')

  await dragTo(page, source, await centre(target))

  await expect(target).toHaveAttribute('data-chain', 'rice')
  await expect(target).toHaveAttribute('data-level', '1')
  await expect(target).toHaveText('🌾')
  await expect(source).not.toHaveAttribute('data-chain')
})

test('dropping an item outside the board leaves it where it was', async ({ page }) => {
  await page.goto('/')
  const source = await cellOf(page, '[data-chain="fish"][data-level="1"]')
  const board = (await page.locator('.board').boundingBox())!

  await dragTo(page, source, { x: board.x + board.width / 2, y: board.y + board.height + 20 })

  await expect(source).toHaveAttribute('data-chain', 'fish')
  await expect(source).toHaveAttribute('data-level', '1')
  await expect(page.locator('[data-cell][data-chain]')).toHaveCount(6)
})

test('dragging a generator onto an empty cell moves it there', async ({ page }) => {
  await page.goto('/')
  const source = await cellOf(page, '[data-generator="riceBasket"]')
  const target = await cellOf(page, '[data-cell]:not([data-chain]):not([data-generator])')

  await dragTo(page, source, await centre(target))

  await expect(target).toHaveAttribute('data-generator', 'riceBasket')
  await expect(target).toHaveText('🧺')
  await expect(source).not.toHaveAttribute('data-generator')
  await expect(page.locator('[data-generator]')).toHaveCount(2)
})
