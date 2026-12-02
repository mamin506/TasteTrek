import type { Page } from '@playwright/test'
import { xpToNext } from '../src/game/content.ts'
import { test, expect } from './fixtures.ts'

// A fresh game's cards: 🐠 (⭐1, on the starting board already), 🍚 (3 merges, so ⭐3), 🍥 (⭐3), and 🍙 (⭐7).
const badge = (page: Page) => page.locator('.masthead [data-player-level]')
const card = (page: Page, index: number) => page.locator(`[data-order="${index}"]`)
const coins = (page: Page) => page.locator('.masthead [data-coins]')
const energy = (page: Page) => page.locator('.masthead [data-energy]')
const levelUp = (page: Page) => page.locator('[data-level-up]')

// Loads the game, then sets its stored player level and XP and reloads.
async function atLevel(page: Page, level: number, xp: number) {
  await page.goto('/')
  await page.evaluate(([level, xp]) => {
    const save = JSON.parse(localStorage.getItem('tastetrek.save')!)
    localStorage.setItem('tastetrek.save', JSON.stringify({ ...save, level, xp }))
  }, [level, xp])
  await page.reload()
}

test('a fresh game shows Lv1 with no XP toward level 2', { tag: '@live' }, async ({ page }) => {
  await page.goto('/')

  await expect(badge(page)).toHaveAttribute('data-player-level', '1')
  await expect(badge(page)).toHaveAttribute('data-xp', '0')
  await expect(badge(page)).toContainText('Lv1')
  await expect(badge(page)).toContainText('⭐0/20')
  await expect(badge(page)).toBeInViewport({ ratio: 1 })
})

test('each order card shows its XP next to its coins', async ({ page }) => {
  await page.goto('/')

  for (const [index, xp] of [[0, 1], [1, 3], [2, 3], [3, 7]]) {
    await expect(card(page, index)).toHaveAttribute('data-order-xp', String(xp))
    await expect(card(page, index).locator('.order-reward')).toContainText(`⭐${xp}`)
  }
})

test('delivering an order raises the XP by its card\'s ⭐ and fills the bar', async ({ page }) => {
  await page.goto('/')
  const xp = Number(await card(page, 0).getAttribute('data-order-xp'))
  const fill = page.locator('.player-bar-fill')
  const before = (await fill.boundingBox())!.width

  await card(page, 0).tap()

  await expect(badge(page)).toHaveAttribute('data-xp', String(xp))
  await expect(badge(page)).toContainText(`⭐${xp}/20`)
  await expect.poll(async () => (await fill.boundingBox())!.width).toBeGreaterThan(before)
  await expect(levelUp(page)).toHaveCount(0)
})

test('an order that finishes level 1 shows 升级啦 with the Lv2 gifts, pays them, and the new level survives a reload', async ({ page }) => {
  // One short of level 2. The ready 🐠 pays 4 coins and ⭐1.
  await atLevel(page, 1, 19)
  await expect(badge(page)).toHaveAttribute('data-xp', '19')

  await card(page, 0).tap()

  // Level 2 pays ⚡20 and 40 coins.
  await expect(levelUp(page)).toBeVisible()
  await expect(levelUp(page)).toHaveAttribute('data-level-up', '2')
  await expect(levelUp(page)).toContainText('升级啦！')
  await expect(levelUp(page)).toContainText('Lv 2')
  await expect(levelUp(page).locator('[data-gift-energy]')).toHaveText('⚡+20')
  await expect(levelUp(page).locator('[data-gift-coins]')).toHaveText('+40')
  await expect(levelUp(page).locator('[data-gift-coins] svg.coin')).toBeVisible()
  await expect(levelUp(page).locator('.level-card')).toBeInViewport({ ratio: 1 })
  await expect(coins(page)).toHaveAttribute('data-coins', String(4 + 40))
  await expect(energy(page)).toHaveAttribute('data-energy', String(150 + 20))
  await expect(badge(page)).toHaveAttribute('data-player-level', '2')
  await expect(badge(page)).toHaveAttribute('data-xp', '0')

  await levelUp(page).getByRole('button', { name: '好的' }).tap()
  await expect(levelUp(page)).toHaveCount(0)
  await expect(badge(page)).toContainText('Lv2')
  await expect(badge(page)).toContainText('⭐0/60')

  await page.reload()

  await expect(badge(page)).toHaveAttribute('data-player-level', '2')
  await expect(badge(page)).toHaveAttribute('data-xp', '0')
  await expect(coins(page)).toHaveAttribute('data-coins', '44')
  await expect(energy(page)).toHaveAttribute('data-energy', '170')
  await expect(levelUp(page)).toHaveCount(0)
})

test('the level row fits under the header row and above the orders, even at a high level', async ({ page }) => {
  // Level 23, 巴黎's curve carried past its end, needs the most XP the first cities will show.
  const next = xpToNext(23)
  await atLevel(page, 23, next - 1)
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('tastetrek.save')!)
    localStorage.setItem('tastetrek.save', JSON.stringify({ ...save, coins: 12345, energy: 88, energyAt: Date.now() }))
  })
  await page.reload()
  await expect(badge(page)).toContainText(`⭐${next - 1}/${next}`)

  const fit = await page.evaluate(() => {
    const box = (el: Element) => {
      const { left, right, top, bottom } = el.getBoundingClientRect()
      return { left, right, top, bottom }
    }
    return {
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      overflowY: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      width: innerWidth,
      badge: box(document.querySelector('[data-player-level]')!),
      row: [document.querySelector('.masthead-stats')!, document.querySelector('.title')!, ...document.querySelectorAll('.masthead-actions button')].map(box),
      cards: [...document.querySelectorAll('[data-order]')].map(box),
    }
  })

  expect(fit.overflowX).toBeLessThanOrEqual(0)
  expect(fit.overflowY).toBeLessThanOrEqual(0)
  expect(fit.badge.left).toBeGreaterThanOrEqual(0)
  expect(fit.badge.right).toBeLessThanOrEqual(fit.width)
  for (const box of fit.row) expect(fit.badge.top).toBeGreaterThanOrEqual(box.bottom)
  for (const box of fit.cards) expect(box.top).toBeGreaterThanOrEqual(fit.badge.bottom)
  await expect(badge(page)).toBeInViewport({ ratio: 1 })
})
