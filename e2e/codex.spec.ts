import type { Page } from '@playwright/test'
import { levelRow } from '../src/game/content.ts'
import { test, expect } from './fixtures.ts'
import { cellOf, centre, dragTo, expectIcon } from './helpers.ts'

const book = (page: Page) => page.locator('[data-codex]')
const entry = (page: Page, key: string) => page.locator(`[data-codex-entry="${key}"]`)
const progress = (page: Page) => page.locator('[data-codex-progress]')
const toast = (page: Page, key: string) => page.locator(`[data-discovery="${key}"]`)
const coins = (page: Page) => page.locator('.masthead [data-coins]')

async function openBook(page: Page) {
  await page.getByRole('button', { name: '图鉴' }).tap()
  await expect(book(page)).toBeVisible()
}

async function closeBook(page: Page) {
  await book(page).getByRole('button', { name: '返回' }).tap()
  await expect(book(page)).toHaveCount(0)
}

// Loads the game, then changes fields of its stored save, and of 东京's state in it, and reloads.
async function withSave(page: Page, change: Record<string, unknown>, tokyo: Record<string, unknown> = {}) {
  await page.goto('/')
  await page.evaluate(([change, tokyo]) => {
    const save = JSON.parse(localStorage.getItem('tastetrek.save')!)
    const cities = { ...save.cities, tokyo: { ...save.cities.tokyo, ...tokyo } }
    localStorage.setItem('tastetrek.save', JSON.stringify({ ...save, ...change, cities }))
  }, [change, tokyo])
  await page.reload()
}

// Merges the starting board's two 稻穗 into a 米粒, then the two 米粒 into a 米饭, the first new find.
async function makeRice3(page: Page) {
  const pair = await cellOf(page, '[data-chain="rice"][data-level="1"]', 1)
  await dragTo(page, await cellOf(page, '[data-chain="rice"][data-level="1"]', 0), await centre(pair))
  await expect(pair).toHaveAttribute('data-level', '2')
  await expect(page.locator('[data-discovery]')).toHaveCount(0)
  const target = await cellOf(page, '[data-chain="rice"][data-level="2"]', 1)
  await dragTo(page, await cellOf(page, '[data-chain="rice"][data-level="2"]', 0), await centre(target))
  await expect(target).toHaveAttribute('data-level', '3')
}

test('a new game\'s 图鉴 shows 东京 with the starting items and each generator\'s Lv1 found', { tag: '@live' }, async ({ page }) => {
  await page.goto('/')

  await openBook(page)

  await expect(book(page)).toContainText('美食图鉴')
  await expect(book(page).getByRole('tab', { name: '东京' })).toBeVisible()
  await expect(progress(page)).toHaveAttribute('data-codex-progress', '6/44')
  await expect(progress(page)).toContainText('6/44')
  await expect(book(page).locator('[data-codex-entry]')).toHaveCount(44)
  for (const [key, name] of [
    ['riceBasket-1', '草编小篮'],
    ['fishingRod-1', '竹竿'],
    ['rice-1', '稻穗'],
    ['rice-2', '米粒'],
    ['fish-1', '小鱼'],
    ['fish-2', '鱼片'],
  ]) {
    await expect(entry(page, key)).toHaveAttribute('data-state', 'found')
    await expect(entry(page, key)).toContainText(name)
  }
  await expectIcon(entry(page, 'rice-1'), '/art/tokyo/rice-1.svg')
  await expect(book(page).locator('[data-state="found"]')).toHaveCount(6)
  await expect(entry(page, 'rice-3')).toHaveAttribute('data-state', 'unknown')
  await expect(entry(page, 'rice-3')).toContainText('???')
  await expect(entry(page, 'rice-3')).not.toContainText('米饭')

  await closeBook(page)
})

test('merging a new item shows its toast with its reward, raises the coins, and the 图鉴 then shows it found, after a reload too', async ({ page }) => {
  await page.goto('/')
  await expect(coins(page)).toHaveAttribute('data-coins', '0')

  await makeRice3(page)

  await expect(toast(page, 'rice-3')).toBeVisible()
  await expect(toast(page, 'rice-3')).toContainText('新发现！米饭')
  await expect(toast(page, 'rice-3')).toContainText('+18')
  await expect(coins(page)).toHaveAttribute('data-coins', '18')
  await expect(coins(page)).toContainText('18')
  await expect(toast(page, 'rice-3')).toHaveCount(0, { timeout: 4000 })

  await openBook(page)
  await expect(entry(page, 'rice-3')).toHaveAttribute('data-state', 'found')
  await expect(entry(page, 'rice-3')).toContainText('米饭')
  await expect(progress(page)).toHaveAttribute('data-codex-progress', '7/44')

  await page.reload()

  await expect(coins(page)).toHaveAttribute('data-coins', '18')
  await expect(page.locator('[data-discovery]')).toHaveCount(0)
  await openBook(page)
  await expect(entry(page, 'rice-3')).toHaveAttribute('data-state', 'found')
  await expect(progress(page)).toHaveAttribute('data-codex-progress', '7/44')
})

test('the toast stays clear of the board and lets a drag through', async ({ page }) => {
  await page.goto('/')
  await makeRice3(page)
  const shown = toast(page, 'rice-3')
  await expect(shown).toBeVisible()

  const box = (await shown.boundingBox())!
  const board = (await page.locator('.board').boundingBox())!
  expect(box.y + box.height).toBeLessThan(board.y + board.height / 2)
  expect(await shown.evaluate((el) => getComputedStyle(el.parentElement!).pointerEvents)).toBe('none')

  // A merge while it shows works as always, and an item found before pays nothing.
  const target = await cellOf(page, '[data-chain="fish"][data-level="1"]', 1)
  await dragTo(page, await cellOf(page, '[data-chain="fish"][data-level="1"]', 0), await centre(target))
  await expect(target).toHaveAttribute('data-level', '2')
  await expect(page.locator('[data-discovery]')).toHaveCount(1)
  await expect(coins(page)).toHaveAttribute('data-coins', '18')
})

test('an upgrade in 厨房 finds the new generator level and pays for it', async ({ page }) => {
  const price = levelRow('riceBasket', 2).upgradePrice
  await withSave(page, { level: 2, coins: price })
  await page.getByRole('button', { name: '厨房' }).tap()

  await page.locator('[data-kitchen-generator="riceBasket"] [data-upgrade]').tap()

  await expect(toast(page, 'riceBasket-2')).toBeVisible()
  await expect(toast(page, 'riceBasket-2')).toContainText('新发现！竹篮')
  await expect(toast(page, 'riceBasket-2')).toContainText('+20')
  await expect(page.locator('[data-kitchen] [data-coins]')).toHaveAttribute('data-coins', '20')
})

test('entries above the cap or before their unlock are locked, and an upgrade opens more to find', async ({ page }) => {
  await page.goto('/')
  await openBook(page)

  // A level-1 basket merges rice up to 5, and its Lv2 waits for player level 2.
  await expect(entry(page, 'rice-5')).toHaveAttribute('data-state', 'unknown')
  for (const key of ['rice-6', 'rice-15', 'fish-6', 'riceBasket-2', 'fishingRod-7']) {
    await expect(entry(page, key)).toHaveAttribute('data-state', 'locked')
    await expect(entry(page, key)).toContainText('🔒')
  }

  await withSave(page, { level: 2 }, { levels: { riceBasket: 2, fishingRod: 1 } })
  await openBook(page)

  await expect(entry(page, 'riceBasket-2')).toHaveAttribute('data-state', 'found')
  await expect(entry(page, 'fishingRod-2')).toHaveAttribute('data-state', 'unknown')
  await expect(entry(page, 'rice-7')).toHaveAttribute('data-state', 'unknown')
  await expect(entry(page, 'rice-8')).toHaveAttribute('data-state', 'locked')
  await expect(entry(page, 'fish-6')).toHaveAttribute('data-state', 'locked')
})

test('tapping a found entry opens its card with its icon, level, value, and generator; an unknown one does nothing', async ({ page }) => {
  await page.goto('/')
  await openBook(page)

  await entry(page, 'rice-3').tap({ force: true })
  await expect(page.locator('[data-codex-detail]')).toHaveCount(0)

  await entry(page, 'rice-2').tap()

  const card = page.locator('[data-codex-detail="rice-2"]')
  await expect(card).toBeVisible()
  await expect(card).toContainText('米粒')
  await expect(card).toContainText('第 2 级')
  await expect(card).toContainText('价值 3')
  await expect(card).toContainText('来自 米篮')
  await expectIcon(card, '/art/tokyo/rice-2.svg')
  await expect(card.locator('.level-card')).toBeInViewport({ ratio: 1 })
  await card.getByRole('button', { name: '好的' }).tap()
  await expect(card).toHaveCount(0)

  await entry(page, 'fishingRod-1').tap()
  await expect(page.locator('[data-codex-detail="fishingRod-1"]')).toContainText('鱼竿 Lv1')
  await expect(page.locator('[data-codex-detail="fishingRod-1"]')).toContainText('可合成到第 5 级')
})

test('a version 6 save opens the 图鉴 with what it holds and everything below it found, and pays nothing for them', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    // Version 6 kept the one city's state at the top of the save.
    const { found, cities, currentCity, ...save } = JSON.parse(localStorage.getItem('tastetrek.save')!)
    const { board, ...tokyo } = cities.tokyo
    board[0] = { kind: 'item', chain: 'rice', level: 7 }
    localStorage.setItem('tastetrek.save', JSON.stringify({ ...save, ...tokyo, board, version: 6, coins: 500, levels: { riceBasket: 3, fishingRod: 1 }, level: 3 }))
  })

  await page.reload()

  await expect(coins(page)).toHaveAttribute('data-coins', '500')
  await openBook(page)
  for (const level of [1, 2, 3, 4, 5, 6, 7]) await expect(entry(page, `rice-${level}`)).toHaveAttribute('data-state', 'found')
  for (const level of [1, 2, 3]) await expect(entry(page, `riceBasket-${level}`)).toHaveAttribute('data-state', 'found')
  await expect(entry(page, 'rice-8')).toHaveAttribute('data-state', 'unknown')
  await expect(progress(page)).toHaveAttribute('data-codex-progress', '13/44')
  await closeBook(page)
  await expect(page.locator('[data-discovery]')).toHaveCount(0)
  await expect(coins(page)).toHaveAttribute('data-coins', '500')
})

test('the 图鉴 fits the screen across, and scrolls only inside itself', async ({ page }) => {
  await page.goto('/')
  await openBook(page)

  const fit = await page.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    overflowY: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    width: innerWidth,
    right: Math.max(...[...document.querySelectorAll('[data-codex] [data-codex-entry], [data-codex] .codex-section, [data-codex-progress]')].map((el) => el.getBoundingClientRect().right)),
  }))
  expect(fit.overflowX).toBeLessThanOrEqual(0)
  expect(fit.overflowY).toBeLessThanOrEqual(0)
  expect(fit.right).toBeLessThanOrEqual(fit.width)
  await expect(progress(page)).toBeInViewport({ ratio: 1 })

  await entry(page, 'fish-15').scrollIntoViewIfNeeded()
  await expect(entry(page, 'fish-15')).toBeInViewport({ ratio: 1 })
  await expect(book(page).getByRole('button', { name: '返回' })).toBeInViewport({ ratio: 1 })
})
