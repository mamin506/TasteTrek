import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'

const kitchen = (page: Page) => page.locator('[data-kitchen]')
const card = (page: Page, id: string) => page.locator(`[data-kitchen-generator="${id}"]`)
const button = (page: Page, id: string) => card(page, id).locator('[data-upgrade]')
const coins = (page: Page) => kitchen(page).locator('[data-coins]')

// Loads the game, then changes fields of its stored save and reloads, as if they had been earned.
async function withSave(page: Page, change: Record<string, unknown>) {
  await page.goto('/')
  await page.evaluate((change) => {
    const save = JSON.parse(localStorage.getItem('tastetrek.save')!)
    localStorage.setItem('tastetrek.save', JSON.stringify({ ...save, ...change }))
  }, change)
  await page.reload()
}

async function openKitchen(page: Page) {
  await page.getByRole('button', { name: '厨房' }).tap()
  await expect(kitchen(page)).toBeVisible()
}

test('厨房 lists both generators at Lv1, each 500 coins away from Lv2', { tag: '@live' }, async ({ page }) => {
  await page.goto('/')

  await openKitchen(page)

  for (const [id, now] of [
    ['riceBasket', '🌾'],
    ['fishingRod', '🐟'],
  ]) {
    await expect(card(page, id)).toHaveAttribute('data-gen-level', '1')
    await expect(card(page, id)).toContainText('Lv1')
    await expect(card(page, id)).toContainText(`${now}100%`)
    await expect(card(page, id)).toContainText('75%')
    await expect(card(page, id)).toContainText('升级要 500')
    await expect(button(page, id)).toBeDisabled()
    await expect(button(page, id)).toHaveText('还差 500')
  }
  await expect(card(page, 'riceBasket')).toBeInViewport({ ratio: 1 })
  await expect(card(page, 'fishingRod')).toBeInViewport({ ratio: 1 })

  await kitchen(page).getByRole('button', { name: '返回' }).tap()
  await expect(kitchen(page)).toHaveCount(0)
})

test('upgrading 🧺 spends 500 coins, shows Lv2 and its new odds on the card and the board, and survives a reload', async ({ page }) => {
  await withSave(page, { coins: 620 })
  const basket = page.locator('[data-generator="riceBasket"]')
  await expect(basket).toHaveAttribute('data-gen-level', '1')
  await openKitchen(page)
  await expect(button(page, 'riceBasket')).toBeEnabled()
  await expect(button(page, 'riceBasket')).toHaveText('升级 500')

  await button(page, 'riceBasket').tap()

  await expect(coins(page)).toHaveAttribute('data-coins', '120')
  await expect(coins(page)).toContainText('120')
  await expect(card(page, 'riceBasket')).toHaveAttribute('data-gen-level', '2')
  await expect(card(page, 'riceBasket')).toContainText('Lv2')
  await expect(card(page, 'riceBasket').locator('.kitchen-row').first()).toHaveText(/🌾75%.*🍚25%/)
  await expect(button(page, 'riceBasket')).toHaveText('还差 1380')
  await expect(card(page, 'fishingRod')).toHaveAttribute('data-gen-level', '1')
  await kitchen(page).getByRole('button', { name: '返回' }).tap()
  await expect(basket).toHaveAttribute('data-gen-level', '2')
  await expect(basket).toContainText('Lv2')

  await page.reload()

  await expect(basket).toHaveAttribute('data-gen-level', '2')
  await expect(page.locator('[data-generator="fishingRod"]')).toHaveAttribute('data-gen-level', '1')
  await expect(page.locator('[data-coins]')).toHaveAttribute('data-coins', '120')
})

test('a second upgrade for 1500 coins reaches the top level, which shows 已满级 ✨', async ({ page }) => {
  await withSave(page, { coins: 2000 })
  await openKitchen(page)

  await button(page, 'riceBasket').tap()
  await expect(button(page, 'riceBasket')).toHaveText('升级 1500')
  await button(page, 'riceBasket').tap()

  await expect(coins(page)).toHaveAttribute('data-coins', '0')
  await expect(card(page, 'riceBasket')).toHaveAttribute('data-gen-level', '3')
  await expect(card(page, 'riceBasket')).toContainText(/🌾40%.*🍚50%.*🍙10%/)
  await expect(button(page, 'riceBasket')).toHaveText('已满级 ✨')
  await expect(button(page, 'riceBasket')).toBeDisabled()
  await expect(button(page, 'fishingRod')).toHaveText('还差 500')
})

test('the header fits the coins, 体力 with its countdown, the title, 小游戏, and 厨房 in one row', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('tastetrek.save')!)
    localStorage.setItem('tastetrek.save', JSON.stringify({ ...save, coins: 12345, energy: 88, energyAt: Date.now() }))
  })
  await page.reload()
  await expect(page.locator('.energy-timer')).toBeVisible()

  const fit = await page.evaluate(() => {
    const box = (el: Element) => {
      const { left, right, top, bottom } = el.getBoundingClientRect()
      return { left, right, top, bottom }
    }
    const buttons = [...document.querySelectorAll('.masthead button')]
    return {
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      width: innerWidth,
      stats: [document.querySelector('.coins')!, document.querySelector('.energy')!].map(box),
      row: [document.querySelector('.masthead-stats')!, document.querySelector('.title')!, ...buttons].map(box),
    }
  })

  expect(fit.overflowX).toBeLessThanOrEqual(0)
  expect(fit.row).toHaveLength(4)
  expect(fit.row[0].left).toBeGreaterThanOrEqual(0)
  expect(fit.row[3].right).toBeLessThanOrEqual(fit.width)
  for (let i = 1; i < fit.row.length; i++) {
    expect(fit.row[i].left).toBeGreaterThanOrEqual(fit.row[i - 1].right)
    // One row: each overlaps the height of the coins and 体力.
    expect(fit.row[i].top).toBeLessThan(fit.row[0].bottom)
    expect(fit.row[i].bottom).toBeGreaterThan(fit.row[0].top)
  }
  // The coins and 体力 sit side by side or one above the other, inside their column.
  const [coins, energy] = fit.stats
  expect(energy.left >= coins.right || energy.top >= coins.bottom).toBe(true)
  for (const stat of fit.stats) expect(stat.right).toBeLessThanOrEqual(fit.row[0].right)
  await expect(page.locator('.masthead [data-energy]')).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: '小游戏' })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: '厨房' })).toBeInViewport({ ratio: 1 })
})
