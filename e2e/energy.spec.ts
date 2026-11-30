import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'

const energy = (page: Page) => page.locator('.masthead [data-energy]')
const basket = (page: Page) => page.locator('[data-generator="riceBasket"]')
const items = (page: Page) => page.locator('.board [data-chain]')
const emptyCard = (page: Page) => page.locator('[data-energy-empty]')

// Loads the game, then sets its stored 体力 as of the page's clock and reloads.
async function withEnergy(page: Page, points: number) {
  await page.goto('/')
  await page.evaluate((points) => {
    const save = JSON.parse(localStorage.getItem('tastetrek.save')!)
    localStorage.setItem('tastetrek.save', JSON.stringify({ ...save, energy: points, energyAt: Date.now() }))
  }, points)
  await page.reload()
}

test('a fresh game shows ⚡100 in the header', { tag: '@live' }, async ({ page }) => {
  await page.goto('/')

  await expect(energy(page)).toHaveAttribute('data-energy', '100')
  await expect(energy(page)).toContainText('⚡')
  await expect(energy(page)).toContainText('100')
  await expect(energy(page).locator('.energy-timer')).toHaveCount(0)
  await expect(energy(page)).toBeInViewport({ ratio: 1 })
})

test('a generator tap spends one 体力, which counts down to the next point and survives a reload', async ({ page }) => {
  await page.goto('/')
  const before = await items(page).count()

  await basket(page).tap()

  await expect(items(page)).toHaveCount(before + 1)
  await expect(energy(page)).toHaveAttribute('data-energy', '99')
  await expect(energy(page).locator('.energy-timer')).toHaveText(/^[01]:\d\d$/)

  await page.reload()

  await expect(energy(page)).toHaveAttribute('data-energy', '99')
})

test('a minute after a tap the point comes back, and the countdown goes away at 100', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await basket(page).tap()
  await expect(energy(page)).toHaveAttribute('data-energy', '99')

  await page.clock.fastForward(30_000)
  await expect(energy(page)).toHaveAttribute('data-energy', '99')
  await expect(energy(page).locator('.energy-timer')).toHaveText(/^0:[23]\d$/)

  await page.clock.fastForward(31_000)
  await expect(energy(page)).toHaveAttribute('data-energy', '100')
  await expect(energy(page).locator('.energy-timer')).toHaveCount(0)
})

test('with no 体力 a tap makes nothing and opens a card with a countdown, a way to the 小游戏, and a way out', async ({ page }) => {
  await withEnergy(page, 0)
  const before = await items(page).count()
  await expect(energy(page)).toHaveAttribute('data-energy', '0')

  await basket(page).tap()

  await expect(emptyCard(page)).toBeVisible()
  await expect(emptyCard(page)).toContainText('体力用完啦')
  await expect(emptyCard(page).locator('[data-energy-wait]')).toHaveText(/^[01]:\d\d 后 \+1 ⚡$/)
  await expect(items(page)).toHaveCount(before)
  await expect(emptyCard(page).locator('.level-card')).toBeInViewport({ ratio: 1 })

  await emptyCard(page).getByRole('button', { name: '等一会儿' }).tap()
  await expect(emptyCard(page)).toHaveCount(0)

  await basket(page).tap()
  await emptyCard(page).getByRole('button', { name: '玩小游戏赚体力' }).tap()

  await expect(emptyCard(page)).toHaveCount(0)
  await expect(page.getByText('选择难度')).toBeVisible()
  await expect(page.locator('[data-pick-level="normal"]')).toBeVisible()
})

test('with no 体力, a tap on a full board still shows the full-board hint and no card', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('tastetrek.save')!)
    const board = save.board.map((piece: unknown) => piece ?? { kind: 'item', chain: 'fish', level: 1 })
    localStorage.setItem('tastetrek.save', JSON.stringify({ ...save, board, energy: 0, energyAt: Date.now() }))
  })
  await page.reload()

  await basket(page).tap()

  await expect(page.getByText('棋盘满啦，把不用的拖去出售吧')).toBeVisible()
  await expect(emptyCard(page)).toHaveCount(0)
})
