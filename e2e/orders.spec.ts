import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { cellOf, centre, dragTo, expectIcon } from './helpers.ts'

// A fresh game always starts with these orders, one easy, two medium, and one big:
// 🐠 (on the starting board already), 🍚, 🍥, and 🍙.
const coins = (page: Page) => page.locator('[data-coins]')
const card = (page: Page, index: number) => page.locator(`[data-order="${index}"]`)
const board = '[data-cell][data-chain]'

// What each card asks for, as chain:level lists.
const wants = (page: Page) =>
  page.locator('[data-order]').evaluateAll((cards) =>
    cards.map((card) => [...card.querySelectorAll('[data-chain]')].map((want) => `${want.getAttribute('data-chain')}:${want.getAttribute('data-level')}`)),
  )

// Merges the two 🌾 on the starting board into a 🍘 and returns that cell.
async function mergeRice(page: Page) {
  const target = await cellOf(page, '[data-chain="rice"][data-level="1"]', 1)
  await dragTo(page, await cellOf(page, '[data-chain="rice"][data-level="1"]', 0), await centre(target))
  await expect(target).toHaveAttribute('data-level', '2')
  return target
}

test('a fresh game shows four orders, easy to big, and no coins', async ({ page }) => {
  await page.goto('/')

  await expect(page.locator('[data-order]')).toHaveCount(4)
  await expect(coins(page)).toHaveAttribute('data-coins', '0')
  await expect(coins(page).locator('svg.coin')).toBeVisible()
  await expect(coins(page)).toContainText('0')
  expect(await wants(page)).toEqual([['fish:2'], ['rice:3'], ['fish:3'], ['rice:4']])
  expect(await page.locator('[data-order]').evaluateAll((cards) => cards.map((card) => card.getAttribute('data-size')))).toEqual(['easy', 'medium', 'medium', 'big'])
  await expect(card(page, 1)).toHaveAttribute('data-reward', '10')
  await expectIcon(card(page, 1), '/art/tokyo/rice-3.svg')
  // The 🐠 is already on the board, so its card is ready from the start.
  await expect(card(page, 0)).toHaveAttribute('data-ready', 'true')
  for (const index of [1, 2, 3]) await expect(card(page, index)).toHaveAttribute('data-ready', 'false')
})

test('the order cards, board, and zone fit the screen without scrolling', async ({ page }) => {
  await page.goto('/')

  const fit = await page.evaluate(() => {
    const rect = (el: Element) => el.getBoundingClientRect()
    const cards = [...document.querySelectorAll('[data-order]')].map(rect)
    return {
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      overflowY: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      width: innerWidth,
      coins: rect(document.querySelector('[data-coins]')!),
      cards: cards.map(({ left, right, top, bottom, height }) => ({ left, right, top, bottom, height })),
      board: rect(document.querySelector('.board')!).top,
    }
  })

  expect(fit.overflowX).toBeLessThanOrEqual(0)
  expect(fit.overflowY).toBeLessThanOrEqual(0)
  expect(fit.coins.left).toBeGreaterThanOrEqual(0)
  for (const box of fit.cards) {
    expect(box.left).toBeGreaterThanOrEqual(0)
    expect(box.right).toBeLessThanOrEqual(fit.width)
    expect(box.top).toBeGreaterThanOrEqual(fit.coins.bottom)
    expect(box.bottom).toBeLessThan(fit.board)
    expect(box.height).toBeGreaterThanOrEqual(56)
  }
})

test('merging up a 🍚 makes its order ready, and delivering it pays the reward and brings a new order', { tag: '@live' }, async ({ page }) => {
  await page.goto('/')
  const grains = await mergeRice(page)
  const cooked = await cellOf(page, '[data-chain="rice"][data-level="2"]', 0)
  await dragTo(page, grains, await centre(cooked))
  await expect(cooked).toHaveAttribute('data-level', '3')
  await expect(card(page, 1)).toHaveAttribute('data-ready', 'true')
  await expect(card(page, 1)).toContainText('✓')
  // The first 米饭 is a new 美食图鉴 find, which pays 18 before the order.
  await expect(coins(page)).toHaveAttribute('data-coins', '18')
  const reward = Number(await card(page, 1).getAttribute('data-reward'))
  const before = await wants(page)

  // The find's toast may still hang over the cards; the tap goes through it.
  await card(page, 1).tap()

  await expect(coins(page)).toHaveAttribute('data-coins', String(18 + reward))
  await expect(coins(page)).toContainText(String(18 + reward))
  await expect(cooked).not.toHaveAttribute('data-chain')
  await expect(page.locator(board)).toHaveCount(3)
  await expect(page.locator('[data-order]')).toHaveCount(4)
  const after = await wants(page)
  expect(after[1]).not.toEqual(before[1])
  expect([after[0], ...after.slice(2)]).toEqual([before[0], ...before.slice(2)])
})

test('an order for two 🍘 waits for both, then takes both', async ({ page }) => {
  // The second card asks for two 🍘, and the starting board holds one.
  await page.goto('/')
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('tastetrek.save')!)
    const rice2 = { kind: 'item', chain: 'rice', level: 2 }
    const { orders } = save.cities.tokyo
    save.cities.tokyo.orders = [orders[0], { wants: [rice2, rice2] }, ...orders.slice(2)]
    localStorage.setItem('tastetrek.save', JSON.stringify(save))
  })
  await page.reload()
  await expect(card(page, 1)).toHaveAttribute('data-ready', 'false')

  await mergeRice(page)
  await expect(card(page, 1)).toHaveAttribute('data-ready', 'true')
  await card(page, 1).tap()

  await expect(coins(page)).toHaveAttribute('data-coins', '7')
  await expect(page.locator('[data-cell][data-chain="rice"][data-level="2"]')).toHaveCount(0)
  await expect(page.locator(board)).toHaveCount(3)
})

test('tapping an order that is not ready changes nothing', async ({ page }) => {
  await page.goto('/')
  const before = await wants(page)

  await card(page, 1).tap()

  await expect(coins(page)).toHaveAttribute('data-coins', '0')
  await expect(page.locator(board)).toHaveCount(6)
  expect(await wants(page)).toEqual(before)
})

test('coins and orders survive a reload', async ({ page }) => {
  await page.goto('/')
  await card(page, 0).tap()
  await expect(coins(page)).toHaveAttribute('data-coins', '4')
  const orders = await wants(page)

  await page.reload()

  await expect(coins(page)).toHaveAttribute('data-coins', '4')
  await expect(coins(page)).toContainText('4')
  expect(await wants(page)).toEqual(orders)
})
