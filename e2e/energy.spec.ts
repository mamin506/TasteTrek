import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { winByHiddenOrder } from './helpers.ts'

const energy = (page: Page) => page.locator('.masthead [data-energy]')
const basket = (page: Page) => page.locator('[data-generator="riceBasket"]')
const items = (page: Page) => page.locator('.board [data-chain]')
const emptyCard = (page: Page) => page.locator('[data-energy-empty]')

// Loads the game, then sets its stored 体力 as of the page's clock and reloads.
async function withEnergy(page: Page, points: number, url = '/') {
  await page.goto(url)
  await page.evaluate((points) => {
    const save = JSON.parse(localStorage.getItem('tastetrek.save')!)
    localStorage.setItem('tastetrek.save', JSON.stringify({ ...save, energy: points, energyAt: Date.now() }))
  }, points)
  await page.reload()
}

test('a fresh game shows a full ⚡150 in the header', { tag: '@live' }, async ({ page }) => {
  await page.goto('/')

  await expect(energy(page)).toHaveAttribute('data-energy', '150')
  await expect(energy(page)).toContainText('⚡')
  await expect(energy(page)).toContainText('150')
  await expect(energy(page).locator('.energy-timer')).toHaveCount(0)
  await expect(energy(page)).toBeInViewport({ ratio: 1 })
})

test('a generator tap spends one 体力, which counts down to the next point and survives a reload', async ({ page }) => {
  await page.goto('/')
  const before = await items(page).count()

  await basket(page).tap()

  await expect(items(page)).toHaveCount(before + 1)
  await expect(energy(page)).toHaveAttribute('data-energy', '149')
  await expect(energy(page).locator('.energy-timer')).toHaveText(/^0:[0-2]\d$/)

  await page.reload()

  await expect(energy(page)).toHaveAttribute('data-energy', '149')
})

test('20 seconds after a tap the point comes back, and the countdown goes away at 150', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await basket(page).tap()
  await expect(energy(page)).toHaveAttribute('data-energy', '149')

  await page.clock.fastForward(10_000)
  await expect(energy(page)).toHaveAttribute('data-energy', '149')
  await expect(energy(page).locator('.energy-timer')).toHaveText(/^0:(0\d|10)$/)

  await page.clock.fastForward(11_000)
  await expect(energy(page)).toHaveAttribute('data-energy', '150')
  await expect(energy(page).locator('.energy-timer')).toHaveCount(0)
})

test('with no 体力 a tap makes nothing and opens a card with a countdown, a way to the 小游戏, and a way out', async ({ page }) => {
  await withEnergy(page, 0)
  const before = await items(page).count()
  await expect(energy(page)).toHaveAttribute('data-energy', '0')

  await basket(page).tap()

  await expect(emptyCard(page)).toBeVisible()
  await expect(emptyCard(page)).toContainText('体力用完啦')
  await expect(emptyCard(page).locator('[data-energy-wait]')).toHaveText(/^0:[0-2]\d 后 \+1 ⚡$/)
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
    save.cities.tokyo.board = save.cities.tokyo.board.map((piece: unknown) => piece ?? { kind: 'item', chain: 'fish', level: 1 })
    localStorage.setItem('tastetrek.save', JSON.stringify({ ...save, energy: 0, energyAt: Date.now() }))
  })
  await page.reload()

  await basket(page).tap()

  await expect(page.getByText('棋盘满啦，把不用的拖去出售吧')).toBeVisible()
  await expect(emptyCard(page)).toHaveCount(0)
})

test('out of 体力, winning a 普通 小游戏 pays ⚡+10, and the generator works again after a reload', async ({ page }) => {
  // This seed's deal marks its hidden order on the tiles.
  await withEnergy(page, 0, '/?seed=7')
  await basket(page).tap()
  await emptyCard(page).getByRole('button', { name: '玩小游戏赚体力' }).tap()
  await page.locator('[data-pick-level="normal"]').tap()

  await winByHiddenOrder(page)

  await expect(page.locator('[data-result="won"] [data-reward]')).toHaveAttribute('data-reward', '10')
  await expect(page.locator('[data-result="won"]')).toContainText('获得 ⚡+10')
  await page.locator('[data-result="won"]').getByRole('button', { name: '返回' }).tap()
  await expect(energy(page)).toHaveAttribute('data-energy', '10')

  await page.reload()
  await expect(energy(page)).toHaveAttribute('data-energy', '10')
  const before = await items(page).count()
  await basket(page).tap()
  await expect(items(page)).toHaveCount(before + 1)
  await expect(energy(page)).toHaveAttribute('data-energy', '9')
})

test('winning 困难 pays ⚡+30, past 150, and nothing counts down above the max', async ({ page }) => {
  await page.goto('/?seed=7')
  await page.getByRole('button', { name: '小游戏 🎮' }).tap()
  await page.locator('[data-pick-level="hard"]').tap()

  await winByHiddenOrder(page)

  await expect(page.locator('[data-result="won"]')).toContainText('获得 ⚡+30')
  await page.locator('[data-result="won"]').getByRole('button', { name: '返回' }).tap()
  await expect(energy(page)).toHaveAttribute('data-energy', '180')
  await expect(energy(page).locator('.energy-timer')).toHaveCount(0)
})
