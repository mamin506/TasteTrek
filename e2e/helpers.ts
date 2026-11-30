import type { Locator, Page } from '@playwright/test'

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
