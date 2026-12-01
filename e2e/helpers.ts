import { expect, type Locator, type Page } from '@playwright/test'

// `el` shows the drawn icon at `path`, loaded rather than broken.
export async function expectIcon(el: Locator, path: string) {
  const img = el.locator('img.icon').first()
  await expect(img).toHaveAttribute('src', path)
  await expect.poll(() => img.evaluate((icon: HTMLImageElement) => icon.complete && icon.naturalWidth > 0)).toBe(true)
}

export async function dragTo(page: Page, from: Locator, to: { x: number; y: number }) {
  const box = (await from.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 10 })
  await page.mouse.up()
}

export async function centre(cell: Locator) {
  const box = (await cell.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

// The board cell matching `selector`. Order cards also carry data-chain, so look only on the board.
export async function cellOf(page: Page, selector: string, nth = 0) {
  const index = await page.locator('.board').locator(selector).nth(nth).getAttribute('data-cell')
  return page.locator(`[data-cell="${index}"]`)
}

// Plays an open 小游戏 along its hidden order, which a `?seed=` in the URL marks on each tile, to the win screen.
export async function winByHiddenOrder(page: Page) {
  const tiles = await page.locator('[data-tile]').count()
  for (let step = 0; step < tiles; step++) {
    const tile = page.locator(`[data-tile][data-order="${step}"]`)
    await tile.tap()
    await expect(tile).toHaveCount(0)
  }
  await expect(page.locator('[data-minigame]')).toHaveAttribute('data-status', 'won')
}
