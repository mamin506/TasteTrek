import type { Page } from '@playwright/test'
import { GENERATOR_LEVELS, chains } from '../src/game/content.ts'
import { test, expect } from './fixtures.ts'
import { centre, dragTo, expectIcon } from './helpers.ts'

const at = (page: Page, index: number) => page.locator(`.board [data-cell="${index}"]`)
const hint = (page: Page) => page.locator('[data-hint]')

// Loads the game, runs `edit` in the page to rewrite its stored save, and reloads.
async function withSave(page: Page, edit: () => void) {
  await page.goto('/')
  await page.evaluate(edit)
  await page.reload()
}

test('two items at the cap bounce apart with a 🔒 hint naming the upgrade, and stay as they were', async ({ page }) => {
  // A level-1 basket merges rice up to level 5. Row 0 is empty on the starting board.
  await withSave(page, () => {
    const save = JSON.parse(localStorage.getItem('tastetrek.save')!)
    const { board } = save.cities.tokyo
    board[0] = board[1] = { kind: 'item', chain: 'rice', level: 5 }
    board[2] = board[3] = { kind: 'item', chain: 'rice', level: 4 }
    localStorage.setItem('tastetrek.save', JSON.stringify(save))
  })

  await dragTo(page, at(page, 0), await centre(at(page, 1)))

  await expect(hint(page)).toBeVisible()
  await expect(hint(page)).toHaveText('🔒 升级米篮到 Lv 2 解锁')
  for (const index of [0, 1]) {
    await expect(at(page, index)).toHaveAttribute('data-chain', 'rice')
    await expect(at(page, index)).toHaveAttribute('data-level', '5')
  }
  await expect(hint(page)).toBeHidden({ timeout: 4000 })

  // Below the cap they merge as always.
  await dragTo(page, at(page, 2), await centre(at(page, 3)))
  await expect(at(page, 3)).toHaveAttribute('data-level', '5')
  await expect(at(page, 2)).not.toHaveAttribute('data-chain')
})

test('a version 5 save keeps its items as the same dishes at their new levels, its coins and level, and gets four new orders', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const item = (chain: string, level: number) => ({ kind: 'item', chain, level })
    const board: unknown[] = Array.from({ length: 63 }, () => null)
    // 🍱🍱 🍜 🍚 🍙, and the generators where the starting board has them.
    board[0] = board[1] = item('rice', 5)
    board[2] = item('fish', 3)
    board[3] = item('rice', 2)
    board[4] = item('rice', 3)
    board[29] = { kind: 'generator', id: 'riceBasket' }
    board[33] = { kind: 'generator', id: 'fishingRod' }
    const save = {
      version: 5,
      board,
      sold: item('fish', 2),
      coins: 1234,
      orders: [{ wants: [item('rice', 5)] }, { wants: [item('fish', 3)] }, { wants: [item('rice', 2), item('rice', 2)] }],
      orderSeed: 77,
      levels: { riceBasket: 3, fishingRod: 1 },
      spawnSeed: 5,
      energy: 42,
      energyAt: Date.now(),
      level: 4,
      xp: 50,
    }
    localStorage.setItem('tastetrek.save', JSON.stringify(save))
  })

  await page.reload()

  for (const [index, chain, level, name] of [
    [0, 'rice', 10, '便当'],
    [1, 'rice', 10, '便当'],
    [2, 'fish', 9, '拉面'],
    [3, 'rice', 3, '米饭'],
    [4, 'rice', 4, '饭团'],
  ] as const) {
    await expect(at(page, index)).toHaveAttribute('data-chain', chain)
    await expect(at(page, index)).toHaveAttribute('data-level', String(level))
    await expect(at(page, index)).toHaveAttribute('aria-label', name)
    await expectIcon(at(page, index), `/art/tokyo/${chain}-${level}.svg`)
  }
  await expect(page.locator('[data-sell]')).toHaveAttribute('data-level', '3')
  await expect(page.locator('[data-generator="riceBasket"]')).toHaveAttribute('data-gen-level', '3')
  await expect(page.locator('.masthead [data-coins]')).toHaveAttribute('data-coins', '1234')
  await expect(page.locator('.masthead [data-player-level]')).toHaveAttribute('data-player-level', '4')
  await expect(page.locator('.masthead [data-player-level]')).toHaveAttribute('data-xp', '50')
  await expect(page.locator('[data-order]')).toHaveCount(4)
  // A level-3 basket merges rice to 9 and a level-1 rod fish to 5, so no order asks for more.
  const wants = await page.locator('[data-order] [data-chain]').evaluateAll((els) => els.map((el) => [el.getAttribute('data-chain'), Number(el.getAttribute('data-level'))] as const))
  for (const [chain, level] of wants) expect(level).toBeLessThanOrEqual(chain === 'rice' ? 9 : 5)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tastetrek.save')!).version)).toBe(8)

  // The two 便当 are above the level-3 basket's cap: they wait for Lv4.
  await dragTo(page, at(page, 0), await centre(at(page, 1)))
  await expect(hint(page)).toHaveText('🔒 升级米篮到 Lv 4 解锁')
  await expect(at(page, 0)).toHaveAttribute('data-level', '10')
})

test('every item of both chains and every generator level shows its drawn icon', async ({ page }) => {
  await withSave(page, () => {
    const save = JSON.parse(localStorage.getItem('tastetrek.save')!)
    const board: unknown[] = Array.from({ length: 63 }, () => null)
    board[60] = { kind: 'generator', id: 'riceBasket' }
    board[62] = { kind: 'generator', id: 'fishingRod' }
    for (let level = 1; level <= 15; level++) {
      board[level - 1] = { kind: 'item', chain: 'rice', level }
      board[level + 20] = { kind: 'item', chain: 'fish', level }
    }
    save.cities.tokyo.board = board
    localStorage.setItem('tastetrek.save', JSON.stringify(save))
  })

  for (const chain of ['rice', 'fish'] as const) {
    for (let level = 1; level <= chains[chain].length; level++) {
      await expectIcon(page.locator(`.board [data-chain="${chain}"][data-level="${level}"]`), `/art/tokyo/${chain}-${level}.svg`)
    }
  }
  for (const level of GENERATOR_LEVELS) {
    await page.evaluate((level) => {
      const save = JSON.parse(localStorage.getItem('tastetrek.save')!)
      save.cities.tokyo.levels = { riceBasket: level, fishingRod: level }
      localStorage.setItem('tastetrek.save', JSON.stringify(save))
    }, level)
    await page.reload()
    for (const id of ['riceBasket', 'fishingRod']) await expectIcon(page.locator(`[data-generator="${id}"]`), `/art/tokyo/${id}-${level}.svg`)
  }
  // No emoji stands in anywhere on the board.
  expect(await page.locator('.board .tile').evaluateAll((tiles) => tiles.filter((tile) => !tile.querySelector('img.icon')).length)).toBe(0)
})

test.describe('with the service worker kept out, so the page fetches the art itself', () => {
  test.use({ serviceWorkers: 'block' })

  test('a piece whose icon fails to load shows its emoji instead', async ({ page }) => {
    // The 🌾 icon comes back as something that is not an image.
    await page.route('**/art/tokyo/rice-1.svg', (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: 'not an svg' }))
    await page.goto('/')

    const rice = page.locator('.board [data-chain="rice"][data-level="1"]').first()
    await expect(rice).toHaveText('🌾')
    await expect(rice.locator('img')).toHaveCount(0)
    await expect(rice).toHaveAttribute('aria-label', '稻穗')
    // Every other piece still shows its drawn icon.
    await expectIcon(page.locator('.board [data-chain="rice"][data-level="2"]'), '/art/tokyo/rice-2.svg')
    await expectIcon(page.locator('[data-generator="riceBasket"]'), '/art/tokyo/riceBasket-1.svg')
  })
})
