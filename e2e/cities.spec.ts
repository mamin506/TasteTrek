import type { Page } from '@playwright/test'
import { cities, xpToNext } from '../src/game/content.ts'
import { test, expect } from './fixtures.ts'

const app = (page: Page) => page.locator('main.game')
const chip = (page: Page) => page.locator('[data-city-chip]')
const map = (page: Page) => page.locator('[data-map]')
const stop = (page: Page, city: string) => page.locator(`[data-map-city="${city}"]`)
const travelCard = (page: Page) => page.locator('[data-travel]')
const levelUp = (page: Page) => page.locator('[data-level-up]')
const badge = (page: Page) => page.locator('.masthead [data-player-level]')

// Loads the game, then sets its stored player level and XP and reloads.
async function atLevel(page: Page, level: number, xp = 0) {
  await page.goto('/')
  await page.evaluate(([level, xp]) => {
    const save = JSON.parse(localStorage.getItem('tastetrek.save')!)
    localStorage.setItem('tastetrek.save', JSON.stringify({ ...save, level, xp }))
  }, [level, xp])
  await page.reload()
}

// Every board cell's piece, as the page shows it.
async function boardOf(page: Page) {
  return page.locator('.board [data-cell]').evaluateAll((cells) =>
    cells.map((cell) => [cell.getAttribute('data-chain'), cell.getAttribute('data-level'), cell.getAttribute('data-generator'), cell.getAttribute('data-gen-level')].join(':')),
  )
}

// One XP short of level 11, then the ready 🐠 card (⭐1) finishes 东京 and opens 巴黎.
async function reachParis(page: Page) {
  await atLevel(page, 10, xpToNext(10) - 1)
  await page.locator('[data-order="0"]').tap()
  await expect(levelUp(page)).toHaveAttribute('data-level-up', '11')
  await levelUp(page).getByRole('button', { name: '好的' }).tap()
  await expect(travelCard(page)).toBeVisible()
}

async function openMap(page: Page) {
  await chip(page).tap()
  await expect(map(page)).toBeVisible()
}

test('a fresh game is in 东京, and the map shows 东京 as here and 巴黎 locked', { tag: '@live' }, async ({ page }) => {
  await page.goto('/')

  await expect(app(page)).toHaveAttribute('data-city', 'tokyo')
  await expect(chip(page)).toHaveText('🗼 东京 ▾')
  await expect(chip(page)).toBeInViewport({ ratio: 1 })

  await openMap(page)

  await expect(stop(page, 'tokyo')).toHaveAttribute('data-state', 'current')
  await expect(stop(page, 'paris')).toHaveAttribute('data-state', 'locked')
  await expect(stop(page, 'paris')).toContainText('Lv 11 解锁')
  for (const city of ['tokyo', 'paris', 'mexicoCity', 'bangkok', 'beijing']) await expect(stop(page, city)).toBeInViewport({ ratio: 1 })
})

test('finishing 东京 offers the flight to 巴黎, and 出发 lands on its own board with 面粉袋 and 奶桶', async ({ page }) => {
  await reachParis(page)

  await expect(travelCard(page)).toContainText('飞往巴黎！')
  await expect(travelCard(page)).toContainText('环球食谱')
  await expect(travelCard(page).locator('.level-card')).toBeInViewport({ ratio: 1 })
  await travelCard(page).getByRole('button', { name: '出发' }).tap()

  await expect(travelCard(page)).toHaveCount(0)
  await expect(app(page)).toHaveAttribute('data-city', 'paris')
  await expect(chip(page)).toHaveText('🥐 巴黎 ▾')
  // The level curve starts over in 巴黎: level 11 takes 东京's first 20 ⭐ times its scale.
  await expect(badge(page)).toHaveAttribute('data-player-level', '11')
  await expect(badge(page)).toContainText(`⭐0/${20 * cities.paris.scale}`)
  await expect(page.locator('.board [data-generator="flourSack"]')).toHaveAttribute('data-gen-level', '1')
  await expect(page.locator('.board [data-generator="milkPail"]')).toHaveAttribute('data-gen-level', '1')
  await expect(page.locator('.board [data-generator="riceBasket"]')).toHaveCount(0)
  await expect(page.locator('[data-order]')).toHaveCount(4)
  for (const chain of await page.locator('[data-order] [data-chain]').evaluateAll((els) => els.map((el) => el.getAttribute('data-chain')))) {
    expect(['bread', 'dairy']).toContain(chain)
  }
  // Arriving finds 巴黎's starting items and generators.
  await expect(page.locator('[data-discovery="bread-1"]')).toBeVisible()
})

test('稍后 stays in 东京, and the map then flies her to 巴黎', async ({ page }) => {
  await reachParis(page)
  await travelCard(page).getByRole('button', { name: '稍后' }).tap()

  await expect(travelCard(page)).toHaveCount(0)
  await expect(app(page)).toHaveAttribute('data-city', 'tokyo')
  await openMap(page)
  await expect(stop(page, 'paris')).toHaveAttribute('data-state', 'open')
  await stop(page, 'paris').tap()

  await expect(map(page)).toHaveCount(0)
  await expect(app(page)).toHaveAttribute('data-city', 'paris')
})

test('in 巴黎 the 厨房 shows its generators and the 图鉴 opens on its tab', async ({ page }) => {
  await reachParis(page)
  await travelCard(page).getByRole('button', { name: '出发' }).tap()

  await page.locator('[data-kitchen-open]').tap()
  const kitchen = page.locator('[data-kitchen]')
  await expect(kitchen).toHaveAttribute('data-kitchen', 'paris')
  await expect(kitchen.locator('.kitchen-title')).toHaveText('巴黎厨房 🧑‍🍳')
  await expect(kitchen.locator('[data-kitchen-generator]')).toHaveCount(2)
  await expect(kitchen.locator('[data-kitchen-generator="flourSack"]')).toContainText('面粉袋')
  await expect(kitchen.locator('[data-kitchen-generator="milkPail"]')).toContainText('奶桶')
  // 巴黎's Lv2 opens at player level 12.
  await expect(kitchen.locator('[data-kitchen-generator="flourSack"] [data-upgrade]')).toHaveText('🔒 玩家 Lv 12 解锁')
  await kitchen.getByRole('button', { name: '返回' }).tap()

  await page.locator('[data-codex-open]').tap()
  const book = page.locator('[data-codex]')
  await expect(book.getByRole('tab', { name: '巴黎' })).toHaveAttribute('aria-selected', 'true')
  await expect(book.locator('[data-codex-progress]')).toHaveAttribute('data-codex-progress', '6/44')
  await expect(book.locator('[data-codex-entry="bread-1"]')).toHaveAttribute('data-state', 'found')
  await expect(book.locator('[data-codex-entry="bread-6"]')).toHaveAttribute('data-state', 'locked')
  await book.getByRole('tab', { name: '东京' }).tap()
  await expect(book.locator('[data-codex-entry="rice-1"]')).toHaveAttribute('data-state', 'found')
})

test('before 巴黎 opens, its 图鉴 tab is locked through and through', async ({ page }) => {
  await page.goto('/')
  await page.locator('[data-codex-open]').tap()
  const book = page.locator('[data-codex]')

  await expect(book.getByRole('tab', { name: '东京' })).toHaveAttribute('aria-selected', 'true')
  await book.getByRole('tab', { name: '巴黎' }).tap()

  await expect(book.getByRole('tab', { name: '巴黎' })).toContainText('🔒')
  await expect(book.locator('[data-codex-entry]')).toHaveCount(44)
  await expect(book.locator('[data-codex-entry][data-state="locked"]')).toHaveCount(44)
})

test('flying back to 东京 from the map finds its board as she left it, and a reload keeps the city she is in', async ({ page }) => {
  await reachParis(page)
  const tokyo = await boardOf(page)
  await travelCard(page).getByRole('button', { name: '出发' }).tap()
  await expect(app(page)).toHaveAttribute('data-city', 'paris')

  await page.reload()
  await expect(app(page)).toHaveAttribute('data-city', 'paris')
  await expect(chip(page)).toHaveText('🥐 巴黎 ▾')

  await openMap(page)
  await expect(stop(page, 'paris')).toHaveAttribute('data-state', 'current')
  await expect(stop(page, 'tokyo')).toHaveAttribute('data-state', 'done')
  await expect(stop(page, 'tokyo')).toContainText('✓')
  await stop(page, 'tokyo').tap()

  await expect(app(page)).toHaveAttribute('data-city', 'tokyo')
  expect(await boardOf(page)).toEqual(tokyo)
  await expect(badge(page)).toHaveAttribute('data-player-level', '11')
})

test('the stops after 巴黎 say 即将开放 and stay where they are when tapped', async ({ page }) => {
  await page.goto('/')
  await openMap(page)

  for (const [city, name] of [['mexicoCity', '墨西哥城'], ['bangkok', '曼谷'], ['beijing', '北京']]) {
    await expect(stop(page, city)).toHaveAttribute('data-state', 'locked')
    await expect(stop(page, city)).toContainText(name)
    await expect(stop(page, city)).toContainText('即将开放')
  }
  await stop(page, 'mexicoCity').tap()
  await stop(page, 'paris').tap()

  await expect(map(page)).toBeVisible()
  await expect(app(page)).toHaveAttribute('data-city', 'tokyo')
})

test('in 巴黎 at a high level, the header and the city chip fit, and nothing scrolls', async ({ page }) => {
  await atLevel(page, 19, xpToNext(19) - 1)
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('tastetrek.save')!)
    localStorage.setItem('tastetrek.save', JSON.stringify({ ...save, currentCity: 'paris', coins: 1234567, energy: 88, energyAt: Date.now() }))
  })
  await page.reload()
  await expect(chip(page)).toHaveText('🥐 巴黎 ▾')

  const fit = await page.evaluate(() => {
    const box = (el: Element) => {
      const { left, right, top, bottom } = el.getBoundingClientRect()
      return { left, right, top, bottom }
    }
    return {
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      overflowY: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      width: innerWidth,
      chip: box(document.querySelector('[data-city-chip]')!),
      badge: box(document.querySelector('[data-player-level]')!),
      row: [document.querySelector('.masthead-stats')!, document.querySelector('.title')!, ...document.querySelectorAll('.masthead-actions button')].map(box),
    }
  })

  expect(fit.overflowX).toBeLessThanOrEqual(0)
  expect(fit.overflowY).toBeLessThanOrEqual(0)
  for (const el of [fit.chip, fit.badge]) {
    expect(el.left).toBeGreaterThanOrEqual(0)
    expect(el.right).toBeLessThanOrEqual(fit.width)
    for (const box of fit.row) expect(el.top).toBeGreaterThanOrEqual(box.bottom)
  }
  expect(fit.chip.right).toBeLessThanOrEqual(fit.badge.left)

  await openMap(page)
  const mapFit = await page.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    overflowY: document.documentElement.scrollHeight - document.documentElement.clientHeight,
  }))
  expect(mapFit.overflowX).toBeLessThanOrEqual(0)
  expect(mapFit.overflowY).toBeLessThanOrEqual(0)
})
