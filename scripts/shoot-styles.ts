// Checks the icon style samples in public/art/styles, then screenshots public/styles.html in WebKit,
// on an iPad in portrait and on an iPhone, into the given folder: the whole page, and each style's
// section on its own so the 44px row can be read at full size.
//
//   node scripts/shoot-styles.ts <out-dir>
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { devices, webkit } from '@playwright/test'

const outDir = process.argv[2]
if (!outDir) throw new Error('usage: node scripts/shoot-styles.ts <out-dir>')

const publicDir = new URL('../public/', import.meta.url).pathname
const artDir = join(publicDir, 'art/styles')

// Many icons will share one page, so every id starts with its style and file name, as in "q1-rice-3-leaf".
const problems: string[] = []
const icons: { name: string; svg: string }[] = []
for (const style of await readdir(artDir)) {
  for (const file of await readdir(join(artDir, style))) {
    const name = `${style}/${file}`
    const svg = await readFile(join(artDir, style, file), 'utf8')
    if (!svg.includes('viewBox="0 0 100 100"')) problems.push(`${name}: viewBox is not 0 0 100 100`)
    if (/<(text|image|foreignObject)\b/.test(svg)) problems.push(`${name}: draws text or an image`)
    if (/\p{Extended_Pictographic}/u.test(svg)) problems.push(`${name}: contains an emoji`)
    const prefix = `${style}-${file.replace(/\.svg$/, '')}-`
    for (const [, id] of svg.matchAll(/\bid="([^"]+)"/g)) {
      if (!id.startsWith(prefix)) problems.push(`${name}: id "${id}" does not start with "${prefix}"`)
    }
    icons.push({ name, svg })
  }
}

const browser = await webkit.launch()
try {
  // An icon fills about 80% of its box and sits in the middle, so every icon looks the same size on the board.
  const page = await browser.newPage()
  for (const { name, svg } of icons) {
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
  if (problems.length) throw new Error(problems.join('\n'))

  const shots = { ipad: devices['iPad (gen 11)'], iphone: devices['iPhone 16'] }
  for (const [device, settings] of Object.entries(shots)) {
    const page = await browser.newPage({ ...settings })
    await page.goto(`file://${join(publicDir, 'styles.html')}`)
    await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth > 0))
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (overflow > 0) throw new Error(`${device}: the page scrolls sideways by ${overflow}px`)
    const path = join(outDir, `q-styles-${device}.png`)
    await page.screenshot({ path, fullPage: true })
    console.log(path)
    for (const section of await page.locator('section[data-style]').all()) {
      const sectionPath = join(outDir, `q-styles-${device}-${await section.getAttribute('data-style')}.png`)
      await section.screenshot({ path: sectionPath })
      console.log(sectionPath)
    }
    await page.close()
  }
} finally {
  await browser.close()
}
