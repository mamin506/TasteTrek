import { test, expect } from './fixtures.ts'
import { cellOf, centre, dragTo, expectIcon } from './helpers.ts'

test('board shows 7×9 cells, both generators, and the starting items', async ({ page }) => {
  await page.goto('/')

  await expect(page.locator('[data-cell]')).toHaveCount(63)
  await expect(page.locator('[data-generator="riceBasket"]')).toHaveText('Lv1')
  await expectIcon(page.locator('[data-generator="riceBasket"]'), '/art/tokyo/riceBasket-1.svg')
  await expect(page.locator('[data-generator="riceBasket"]')).toHaveAttribute('aria-label', '米篮 Lv1 草编小篮')
  await expect(page.locator('[data-generator="fishingRod"]')).toHaveText('Lv1')
  await expectIcon(page.locator('[data-generator="fishingRod"]'), '/art/tokyo/fishingRod-1.svg')
  await expect(page.locator('[data-cell][data-chain]')).toHaveCount(6)
  await expect(page.locator('[data-chain="rice"][data-level="1"]').first()).toHaveAttribute('aria-label', '稻穗')
  await expectIcon(page.locator('[data-chain="rice"][data-level="1"]').first(), '/art/tokyo/rice-1.svg')
})

test('board and sell zone fit the viewport with square cells and no page scroll', async ({ page }) => {
  await page.goto('/')

  const fit = await page.evaluate(() => {
    const root = document.documentElement
    const board = document.querySelector('.board')!.getBoundingClientRect()
    const cell = document.querySelector('[data-cell]')!.getBoundingClientRect()
    const frame = document.querySelector('.board-frame')!.getBoundingClientRect()
    const zone = document.querySelector('[data-sell]')!.getBoundingClientRect()
    return {
      overflowX: root.scrollWidth - root.clientWidth,
      overflowY: root.scrollHeight - root.clientHeight,
      viewport: { width: innerWidth, height: innerHeight },
      board: { left: board.left, right: board.right, top: board.top, bottom: board.bottom },
      cell: { width: cell.width, height: cell.height },
      frame: { width: frame.width },
      zone: { top: zone.top, bottom: zone.bottom, width: zone.width, height: zone.height },
    }
  })

  expect(fit.overflowX).toBeLessThanOrEqual(0)
  expect(fit.overflowY).toBeLessThanOrEqual(0)
  expect(fit.board.left).toBeGreaterThanOrEqual(0)
  expect(fit.board.right).toBeLessThanOrEqual(fit.viewport.width)
  expect(fit.board.top).toBeGreaterThanOrEqual(0)
  expect(fit.board.bottom).toBeLessThanOrEqual(fit.viewport.height)
  expect(fit.cell.width).toBeCloseTo(fit.cell.height, 0)
  expect(fit.zone.top).toBeGreaterThan(fit.board.bottom)
  expect(fit.zone.bottom).toBeLessThanOrEqual(fit.viewport.height)
  expect(fit.zone.width).toBeCloseTo(fit.frame.width, 0)
  expect(fit.zone.height).toBeGreaterThanOrEqual(56)
})

test('dragging a level-1 rice onto another merges them into 米粒', { tag: '@live' }, async ({ page }) => {
  await page.goto('/')
  const source = await cellOf(page, '[data-chain="rice"][data-level="1"]', 0)
  const target = await cellOf(page, '[data-chain="rice"][data-level="1"]', 1)

  await dragTo(page, source, await centre(target))

  await expect(target).toHaveAttribute('data-chain', 'rice')
  await expect(target).toHaveAttribute('data-level', '2')
  await expect(target).toHaveAttribute('aria-label', '米粒')
  await expectIcon(target, '/art/tokyo/rice-2.svg')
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
  await expectIcon(target, '/art/tokyo/rice-1.svg')
  await expect(source).not.toHaveAttribute('data-chain')
})

test('dropping an item outside the board leaves it where it was', async ({ page }) => {
  await page.goto('/')
  const source = await cellOf(page, '[data-chain="fish"][data-level="1"]')
  const board = (await page.locator('.board').boundingBox())!

  await dragTo(page, source, { x: board.x + board.width / 2, y: board.y - 30 })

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
  await expect(target).toHaveText('Lv1')
  await expectIcon(target, '/art/tokyo/riceBasket-1.svg')
  await expect(source).not.toHaveAttribute('data-generator')
  await expect(page.locator('[data-generator]')).toHaveCount(2)
})
