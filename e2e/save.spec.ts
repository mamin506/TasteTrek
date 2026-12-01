import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { cellOf, centre, dragTo, expectIcon } from './helpers.ts'

// Every cell's piece in order, and the item held in the sell zone.
const snapshot = (page: Page) =>
  page.evaluate(() => {
    const read = (el: HTMLElement) => `${el.dataset.chain ?? ''}:${el.dataset.level ?? ''}:${el.dataset.generator ?? ''}`
    return {
      board: [...document.querySelectorAll<HTMLElement>('[data-cell]')].map(read),
      zone: read(document.querySelector<HTMLElement>('[data-sell]')!),
    }
  })

// Merges the two 🌾 into 🍘 and sells the 🐠.
async function play(page: Page) {
  const zone = page.locator('[data-sell]')
  const target = await cellOf(page, '[data-chain="rice"][data-level="1"]', 1)
  await dragTo(page, await cellOf(page, '[data-chain="rice"][data-level="1"]', 0), await centre(target))
  await expect(target).toHaveAttribute('data-level', '2')
  await dragTo(page, await cellOf(page, '[data-chain="fish"][data-level="2"]'), await centre(zone))
  await expect(zone).toHaveAttribute('data-chain', 'fish')
}

test('a merge and a sold item survive a reload', { tag: '@live' }, async ({ page }) => {
  await page.goto('/')
  const start = await snapshot(page)
  await play(page)
  const played = await snapshot(page)
  expect(played).not.toEqual(start)

  await page.reload()

  await expect(page.locator('[data-sell]')).toHaveAttribute('data-chain', 'fish')
  expect(await snapshot(page)).toEqual(played)
  await expectIcon(page.locator('[data-sell]'), '/art/tokyo/fish-2.svg')
})

test('?reset=1 starts again from the starting board, and a refresh keeps it', async ({ page }) => {
  await page.goto('/')
  const start = await snapshot(page)
  await play(page)

  await page.goto('/?reset=1')

  await expect(page.locator('[data-cell][data-chain]')).toHaveCount(6)
  expect(await snapshot(page)).toEqual(start)
  expect(new URL(page.url()).search).toBe('')

  await page.reload()
  expect(await snapshot(page)).toEqual(start)
})

for (const [name, value] of [
  ['text that is not JSON', '{"version":1,"board":['],
  ['a save from a newer version', JSON.stringify({ version: 99, board: [], recycled: null })],
  ['a board of the wrong size', JSON.stringify({ version: 1, board: [null, null], recycled: null })],
]) {
  test(`a stored save with ${name} starts the game fresh`, async ({ page }) => {
    await page.goto('/')
    const start = await snapshot(page)
    await page.evaluate((save) => localStorage.setItem('tastetrek.save', save), value)

    await page.reload()

    await expect(page.locator('[data-cell]')).toHaveCount(63)
    expect(await snapshot(page)).toEqual(start)
  })
}
