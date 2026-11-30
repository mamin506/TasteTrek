import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { cellOf, centre, dragTo, winByHiddenOrder } from './helpers.ts'

// Greedy play with ties to the first free tile loses this deal; the hidden order wins this one.
const LOSING_SEED = 2
const WINNING_SEED = 7

const freeTiles = '[data-tile][data-free="true"]'
const trayTiles = '[data-tray][data-kind]'

async function open(page: Page, seed?: number, level: 'normal' | 'hard' = 'normal') {
  await page.goto(seed === undefined ? '/' : `/?seed=${seed}`)
  await page.getByRole('button', { name: '小游戏 🎮' }).tap()
  await page.locator(`[data-pick-level="${level}"]`).tap()
  const minigame = page.locator('[data-minigame]')
  await expect(minigame).toBeVisible()
  return minigame
}

// Taps the tile with this id and waits for it to leave the stack or the holding row.
async function take(page: Page, id: string) {
  await page.locator(`[data-tile][data-id="${id}"]`).tap()
  await expect(page.locator(`[data-tile][data-id="${id}"]`)).toHaveCount(0)
}

// The greedy rule: a free tile whose kind has 2 in the tray, else 1, else the first free tile.
async function takeGreedily(page: Page) {
  const { free, tray } = await page.evaluate(
    ([freeSelector, traySelector]) => ({
      free: [...document.querySelectorAll(freeSelector)].map((el) => ({ id: el.getAttribute('data-id')!, kind: el.getAttribute('data-kind')! })),
      tray: [...document.querySelectorAll(traySelector)].map((el) => el.getAttribute('data-kind')!),
    }),
    [freeTiles, trayTiles],
  )
  const inTray = (kind: string) => tray.filter((k) => k === kind).length
  const best = Math.max(...free.map((tile) => inTray(tile.kind)))
  await take(page, free.find((tile) => inTray(tile.kind) === best)!.id)
}

async function overflow(page: Page) {
  return page.evaluate(() => ({
    x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    y: document.documentElement.scrollHeight - document.documentElement.clientHeight,
  }))
}

test('小游戏 opens a full-screen overlay with a stack of tiles that fits without scrolling', { tag: '@live' }, async ({ page }) => {
  const minigame = await open(page)

  await expect(minigame).toHaveAttribute('data-status', 'playing')
  const tiles = await page.locator('[data-tile]').count()
  expect(tiles % 3).toBe(0)
  expect(tiles).toBeGreaterThanOrEqual(75)
  expect(await page.locator(freeTiles).count()).toBeGreaterThan(0)
  expect(await page.locator('[data-tile][data-free="false"]').count()).toBeGreaterThan(0)
  await expect(page.locator('[data-tray]')).toHaveCount(5)
  await expect(page.locator('[data-tray-locked]')).toHaveCount(2)
  await expect(page.locator(trayTiles)).toHaveCount(0)
  await expect(page.locator('[data-tool="undo"]')).toBeDisabled()
  await expect(page.locator('[data-tool="remove"]')).toBeDisabled()
  await expect(page.locator('[data-tool="shuffle"]')).toBeEnabled()
  await expect(page.locator('[data-tile][data-order]')).toHaveCount(0)

  const fit = await page.evaluate(() => {
    const box = (el: Element) => el.getBoundingClientRect()
    const overlay = box(document.querySelector('[data-minigame]')!)
    const tray = box(document.querySelector('.mini-tray')!)
    const tile = box(document.querySelector('[data-tile]')!)
    return { overlay, tray, tile, viewport: { width: innerWidth, height: innerHeight } }
  })
  expect(fit.overlay.width).toBeCloseTo(fit.viewport.width, 0)
  expect(fit.overlay.height).toBeCloseTo(fit.viewport.height, 0)
  expect(fit.tray.bottom).toBeLessThanOrEqual(fit.viewport.height)
  expect(fit.tray.right).toBeLessThanOrEqual(fit.viewport.width)
  expect(fit.tile.width).toBeGreaterThanOrEqual(44)
  expect(await overflow(page)).toEqual({ x: 0, y: 0 })
})

test('tapping a free tile moves it into the tray', async ({ page }) => {
  await open(page)
  const tile = page.locator(freeTiles).first()
  const id = (await tile.getAttribute('data-id'))!
  const kind = (await tile.getAttribute('data-kind'))!

  await take(page, id)

  await expect(page.locator(trayTiles)).toHaveCount(1)
  await expect(page.locator('[data-tray="0"]')).toHaveAttribute('data-kind', kind)
  await expect(page.locator('[data-tool="undo"]')).toBeEnabled()
})

test('each tool works once: 撤回, 移出 to the holding row, and 洗牌', async ({ page }) => {
  await open(page, LOSING_SEED)
  const kinds = () => page.locator('.mini-stack [data-tile]').evaluateAll((els) => els.map((el) => el.getAttribute('data-kind')).sort())

  const first = (await page.locator(freeTiles).first().getAttribute('data-id'))!
  await take(page, first)
  await page.locator('[data-tool="undo"]').tap()
  await expect(page.locator(`[data-tile][data-id="${first}"]`)).toHaveCount(1)
  await expect(page.locator(trayTiles)).toHaveCount(0)
  await expect(page.locator('[data-tool="undo"]')).toBeDisabled()

  for (let i = 0; i < 2; i++) await take(page, (await page.locator(freeTiles).first().getAttribute('data-id'))!)
  await expect(page.locator(trayTiles)).toHaveCount(2)
  await page.locator('[data-tool="remove"]').tap()
  await expect(page.locator('[data-held]')).toHaveCount(2)
  await expect(page.locator(trayTiles)).toHaveCount(0)
  await expect(page.locator('[data-tool="remove"]')).toBeDisabled()
  await take(page, (await page.locator('[data-held]').first().getAttribute('data-id'))!)
  await expect(page.locator('[data-held]')).toHaveCount(1)
  await expect(page.locator(trayTiles)).toHaveCount(1)

  const before = await kinds()
  await page.locator('[data-tool="shuffle"]').tap()
  await expect(page.locator('[data-tool="shuffle"]')).toBeDisabled()
  expect(await kinds()).toEqual(before)
})

test('a full tray asks to rescue with a tool, giving up ends the run, and 再来一局 deals a new one', async ({ page }) => {
  const minigame = await open(page, LOSING_SEED)
  const tiles = await page.locator('[data-tile]').count()

  while ((await minigame.getAttribute('data-status')) === 'playing') await takeGreedily(page)

  // A full tray with tools left asks first. 移出 rescues it, so play on until it fills again.
  await expect(minigame).toHaveAttribute('data-status', 'stuck')
  await expect(page.getByText('要用道具救一下吗？')).toBeVisible()
  await expect(page.locator('[data-rescue="undo"]')).toBeVisible()
  await page.locator('[data-rescue="remove"]').tap()
  await expect(minigame).toHaveAttribute('data-status', 'playing')
  await expect(page.locator(trayTiles)).toHaveCount(2)

  while ((await minigame.getAttribute('data-status')) === 'playing') await takeGreedily(page)

  if ((await minigame.getAttribute('data-status')) === 'stuck') {
    await expect(page.locator('[data-rescue="remove"]')).toHaveCount(0)
    await page.getByRole('button', { name: '认输' }).tap()
  }
  await expect(minigame).toHaveAttribute('data-status', 'lost')
  await expect(page.locator(trayTiles)).toHaveCount(5)
  await expect(minigame.locator('[data-reward]')).toHaveCount(0)
  await expect(page.locator('.masthead [data-energy]')).toHaveAttribute('data-energy', '100')
  await expect(page.getByRole('button', { name: '再来一局' })).toBeVisible()
  expect(await overflow(page)).toEqual({ x: 0, y: 0 })

  await page.getByRole('button', { name: '再来一局' }).tap()

  await expect(minigame).toHaveAttribute('data-status', 'playing')
  await expect(page.locator(trayTiles)).toHaveCount(0)
  await expect(page.locator('[data-tile]')).toHaveCount(tiles)
})

test('playing the hidden order clears every tile and shows the win screen', async ({ page }) => {
  const minigame = await open(page, WINNING_SEED)

  await winByHiddenOrder(page)

  await expect(page.locator('[data-tile]')).toHaveCount(0)
  await expect(page.locator('[data-result="won"] [data-reward]')).toHaveText('获得 ⚡+10')
  await page.locator('[data-result="won"]').getByRole('button', { name: '返回' }).tap()
  await expect(minigame).toHaveCount(0)
  await expect(page.locator('[data-cell]')).toHaveCount(63)
})

test('返回 goes back to the merge board exactly as it was', async ({ page }) => {
  await page.goto('/')
  await dragTo(page, await cellOf(page, '[data-chain="rice"][data-level="1"]', 0), await centre(await cellOf(page, '[data-chain="rice"][data-level="1"]', 1)))
  await expect(page.locator('[data-cell][data-chain="rice"][data-level="2"]')).toHaveCount(2)
  const board = () =>
    page.locator('[data-cell]').evaluateAll((cells) => cells.map((cell) => [cell.getAttribute('data-chain'), cell.getAttribute('data-level'), cell.getAttribute('data-generator')]))
  const before = await board()

  await page.getByRole('button', { name: '小游戏 🎮' }).tap()
  await page.locator('[data-pick-level="normal"]').tap()
  await take(page, (await page.locator(freeTiles).first().getAttribute('data-id'))!)
  await page.locator('.mini-head').getByRole('button', { name: '返回' }).tap()

  await expect(page.locator('[data-minigame]')).toHaveCount(0)
  expect(await board()).toEqual(before)
  expect(await overflow(page)).toEqual({ x: 0, y: 0 })
})

test('the level picker opens 困难 with 120 tiles that fit the screen, and 返回 closes it', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '小游戏 🎮' }).tap()
  await expect(page.getByText('选择难度')).toBeVisible()
  await page.getByRole('button', { name: '返回' }).tap()
  await expect(page.getByText('选择难度')).toHaveCount(0)
  await expect(page.locator('[data-minigame]')).toHaveCount(0)

  const minigame = await open(page, undefined, 'hard')
  await expect(minigame).toHaveAttribute('data-status', 'playing')
  await expect(page.locator('[data-tile]')).toHaveCount(120)
  expect(await overflow(page)).toEqual({ x: 0, y: 0 })
  const stack = await page.locator('[data-tile]').evaluateAll((els) => {
    const rects = els.map((el) => el.getBoundingClientRect())
    return { top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)), left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)) }
  })
  const view = page.viewportSize()!
  expect(stack.top).toBeGreaterThanOrEqual(0)
  expect(stack.left).toBeGreaterThanOrEqual(0)
  expect(stack.right).toBeLessThanOrEqual(view.width)
  expect(stack.bottom).toBeLessThanOrEqual(view.height)
})
