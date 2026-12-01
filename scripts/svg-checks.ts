// The file rules in docs/art-style.md that a script can check. shoot-styles.ts and shoot-gallery.ts both use them.
import type { Browser } from '@playwright/test'

export type Icon = { name: string; idPrefix: string; svg: string }

export function sourceProblems({ name, idPrefix, svg }: Icon): string[] {
  const problems: string[] = []
  if (!svg.includes('viewBox="0 0 100 100"')) problems.push(`${name}: viewBox is not 0 0 100 100`)
  if (/<(text|image|foreignObject)\b/.test(svg)) problems.push(`${name}: draws text or an image`)
  if (/\p{Extended_Pictographic}/u.test(svg)) problems.push(`${name}: contains an emoji`)
  // Many icons share one page, so every id starts with the file's own prefix, as in "q1-rice-3-leaf".
  for (const [, id] of svg.matchAll(/\bid="([^"]+)"/g)) {
    if (!id.startsWith(idPrefix)) problems.push(`${name}: id "${id}" does not start with "${idPrefix}"`)
  }
  return problems
}

// An icon fills about 80% of its box and sits in the middle, so every icon looks the same size on the board.
export async function boundsProblems(browser: Browser, icons: Icon[]): Promise<string[]> {
  const problems: string[] = []
  const ids = new Map<string, string>()
  const page = await browser.newPage()
  for (const { name, svg } of icons) {
    for (const [, id] of svg.matchAll(/\bid="([^"]+)"/g)) {
      const other = ids.get(id)
      if (other && other !== name) problems.push(`${name}: id "${id}" is also used by ${other}`)
      ids.set(id, name)
    }
    // An img tag parses the file as XML, which is stricter than the HTML parser setContent uses.
    const xmlError = await page.evaluate((source) => new DOMParser().parseFromString(source, 'image/svg+xml').querySelector('parsererror')?.textContent, svg)
    if (xmlError) problems.push(`${name}: not well-formed XML: ${xmlError.split('\n')[0]}`)
    await page.setContent(svg)
    const box = await page.evaluate(() => {
      const { x, y, width, height } = document.querySelector('svg')!.getBBox()
      return { x, y, width, height }
    })
    const fill = Math.round(Math.max(box.width, box.height))
    const off = Math.round(Math.max(Math.abs(box.x + box.width / 2 - 50), Math.abs(box.y + box.height / 2 - 50)))
    console.log(`${name} ${svg.length} bytes, fills ${fill}%, ${off} off centre`)
    if (box.x < 0 || box.y < 0 || box.x + box.width > 100 || box.y + box.height > 100) problems.push(`${name}: drawn outside the box`)
    if (fill < 72) problems.push(`${name}: fills only ${fill}%`)
    if (off > 10) problems.push(`${name}: ${off} off centre`)
  }
  await page.close()
  return problems
}
