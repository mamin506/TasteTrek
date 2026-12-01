import type { Page } from '@playwright/test'
import { levelRow, unlockLevel } from '../src/game/content.ts'
import { test, expect } from './fixtures.ts'
import { expectIcon } from './helpers.ts'

const kitchen = (page: Page) => page.locator('[data-kitchen]')
const card = (page: Page, id: string) => page.locator(`[data-kitchen-generator="${id}"]`)
const button = (page: Page, id: string) => card(page, id).locator('[data-upgrade]')
const step = (page: Page, id: string, which: 'now' | 'next') => card(page, id).locator(`[data-step="${which}"]`)
const coins = (page: Page) => kitchen(page).locator('[data-coins]')
const price = (level: 2 | 3 | 4 | 5 | 6 | 7) => levelRow('riceBasket', level).upgradePrice

// Loads the game, then changes fields of its stored save, and of 东京's state in it, and reloads,
// as if they had been earned.
async function withSave(page: Page, change: Record<string, unknown>, tokyo: Record<string, unknown> = {}) {
  await page.goto('/')
  await page.evaluate(([change, tokyo]) => {
    const save = JSON.parse(localStorage.getItem('tastetrek.save')!)
    const cities = { ...save.cities, tokyo: { ...save.cities.tokyo, ...tokyo } }
    localStorage.setItem('tastetrek.save', JSON.stringify({ ...save, ...change, cities }))
  }, [change, tokyo])
  await page.reload()
}

async function openKitchen(page: Page) {
  await page.getByRole('button', { name: '厨房' }).tap()
  await expect(kitchen(page)).toBeVisible()
}

test('a new game\'s 厨房 shows both generators at Lv1 with their names, caps, and odds, and Lv2 locked until player level 2', { tag: '@live' }, async ({ page }) => {
  await page.goto('/')

  await openKitchen(page)

  for (const [id, now, next, first] of [
    ['riceBasket', '草编小篮', '竹篮', '稻穗'],
    ['fishingRod', '竹竿', '木钓竿', '小鱼'],
  ]) {
    await expect(card(page, id)).toHaveAttribute('data-gen-level', '1')
    await expect(card(page, id)).toContainText('Lv1')
    await expect(card(page, id)).toContainText(now)
    await expect(step(page, id, 'now')).toContainText('可合成到第 5 级')
    await expect(step(page, id, 'now').getByLabel(`${first} 100%`)).toBeVisible()
    await expect(step(page, id, 'next')).toContainText(`Lv2 ${next}`)
    await expect(step(page, id, 'next')).toContainText('可合成到第 7 级')
    await expect(step(page, id, 'next').getByLabel(`${first} 85%`)).toBeVisible()
    await expect(card(page, id)).toHaveAttribute('data-upgrade-state', 'locked')
    await expect(button(page, id)).toBeDisabled()
    await expect(button(page, id)).toHaveText('🔒 玩家 Lv 2 解锁')
    await expect(card(page, id)).toContainText(`升级要 ${price(2)}`)
    await expectIcon(card(page, id).locator('.kitchen-gen'), `/art/tokyo/${id}-1.svg`)
  }
  await expect(card(page, 'riceBasket')).toBeInViewport({ ratio: 1 })
  await expect(card(page, 'fishingRod')).toBeInViewport({ ratio: 1 })

  await kitchen(page).getByRole('button', { name: '返回' }).tap()
  await expect(kitchen(page)).toHaveCount(0)
})

test('at player level 2 the upgrade asks for coins, and with too few says how many more', async ({ page }) => {
  await withSave(page, { level: 2, coins: price(2) - 1 })
  await openKitchen(page)

  await expect(card(page, 'riceBasket')).toHaveAttribute('data-upgrade-state', 'notEnoughCoins')
  await expect(button(page, 'riceBasket')).toBeDisabled()
  await expect(button(page, 'riceBasket')).toHaveText('还差 1')
})

test('upgrading 🧺 spends its price, shows Lv2 竹篮 with its odds and cap on the card and the board, and survives a reload', async ({ page }) => {
  await withSave(page, { level: 2, coins: price(2) + 37 })
  const basket = page.locator('[data-generator="riceBasket"]')
  await expect(basket).toHaveAttribute('data-gen-level', '1')
  await openKitchen(page)
  await expect(button(page, 'riceBasket')).toBeEnabled()
  await expect(button(page, 'riceBasket')).toHaveText(`升级 ${price(2)}`)

  await button(page, 'riceBasket').tap()

  // The price is spent, and finding 竹篮 for the 美食图鉴 pays 20.
  await expect(coins(page)).toHaveAttribute('data-coins', '57')
  await expect(card(page, 'riceBasket')).toHaveAttribute('data-gen-level', '2')
  await expect(card(page, 'riceBasket')).toContainText('竹篮')
  await expect(step(page, 'riceBasket', 'now').getByLabel('稻穗 85%')).toBeVisible()
  await expect(step(page, 'riceBasket', 'now').getByLabel('米粒 15%')).toBeVisible()
  await expect(step(page, 'riceBasket', 'now')).toContainText('可合成到第 7 级')
  await expect(step(page, 'riceBasket', 'next')).toContainText('Lv3 木米桶')
  await expect(step(page, 'riceBasket', 'next')).toContainText('可合成到第 9 级')
  // Level 3 waits for player level 3.
  await expect(button(page, 'riceBasket')).toHaveText(`🔒 玩家 Lv ${unlockLevel('riceBasket', 3)} 解锁`)
  await expect(card(page, 'fishingRod')).toHaveAttribute('data-gen-level', '1')
  await kitchen(page).getByRole('button', { name: '返回' }).tap()
  await expect(basket).toHaveAttribute('data-gen-level', '2')
  await expect(basket).toContainText('Lv2')
  await expectIcon(basket, '/art/tokyo/riceBasket-2.svg')

  await page.reload()

  await expect(basket).toHaveAttribute('data-gen-level', '2')
  await expect(page.locator('[data-generator="fishingRod"]')).toHaveAttribute('data-gen-level', '1')
  await expect(page.locator('[data-coins]')).toHaveAttribute('data-coins', '57')
})

test('the top level shows 已满级 ✨ and merges to the top of the chain', async ({ page }) => {
  await withSave(page, { level: 30, coins: 0 }, { levels: { riceBasket: 7, fishingRod: 6 } })
  await openKitchen(page)

  await expect(card(page, 'riceBasket')).toContainText('Lv7')
  await expect(card(page, 'riceBasket')).toContainText('智能料理机')
  await expect(step(page, 'riceBasket', 'now')).toContainText('可合成到第 15 级')
  await expect(step(page, 'riceBasket', 'next')).toHaveCount(0)
  await expect(button(page, 'riceBasket')).toHaveText('已满级 ✨')
  await expect(button(page, 'riceBasket')).toBeDisabled()
  await expect(button(page, 'fishingRod')).toHaveText(`还差 ${price(7)}`)
})

test('the header fits the coins, 体力 with its countdown, the title, 小游戏, 图鉴, and 厨房 in one row', async ({ page }) => {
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
    const buttons = [...document.querySelectorAll('.masthead-actions button')]
    return {
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      width: innerWidth,
      stats: [document.querySelector('.coins')!, document.querySelector('.energy')!].map(box),
      row: [document.querySelector('.masthead-stats')!, document.querySelector('.title')!, ...buttons].map(box),
    }
  })

  expect(fit.overflowX).toBeLessThanOrEqual(0)
  expect(fit.row).toHaveLength(5)
  expect(fit.row[0].left).toBeGreaterThanOrEqual(0)
  expect(fit.row[4].right).toBeLessThanOrEqual(fit.width)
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
  await expect(page.getByRole('button', { name: '图鉴' })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: '厨房' })).toBeInViewport({ ratio: 1 })
})
