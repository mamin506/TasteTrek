// Checks the icon style samples in public/art/styles, then screenshots public/styles.html in WebKit,
// on an iPad in portrait and on an iPhone, into the given folder.
//
//   node scripts/shoot-styles.ts <out-dir>
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { devices, webkit } from '@playwright/test'

const outDir = process.argv[2]
if (!outDir) throw new Error('usage: node scripts/shoot-styles.ts <out-dir>')

const publicDir = new URL('../public/', import.meta.url).pathname
const artDir = join(publicDir, 'art/styles')

// Many icons will share one page, so a gradient or clip id may appear in one file only.
const problems: string[] = []
const idOwner = new Map<string, string>()
for (const style of await readdir(artDir)) {
  for (const file of await readdir(join(artDir, style))) {
    const name = `${style}/${file}`
    const svg = await readFile(join(artDir, style, file), 'utf8')
    if (!svg.includes('viewBox="0 0 100 100"')) problems.push(`${name}: viewBox is not 0 0 100 100`)
    if (/<(text|image|foreignObject)\b/.test(svg)) problems.push(`${name}: draws text or an image`)
    if (/\p{Extended_Pictographic}/u.test(svg)) problems.push(`${name}: contains an emoji`)
    for (const [, id] of svg.matchAll(/\bid="([^"]+)"/g)) {
      const owner = idOwner.get(id)
      if (owner && owner !== name) problems.push(`${name}: id "${id}" is also used in ${owner}`)
      idOwner.set(id, name)
    }
    console.log(`${name} ${svg.length} bytes`)
  }
}
if (problems.length) throw new Error(problems.join('\n'))

const shots = { ipad: devices['iPad (gen 11)'], iphone: devices['iPhone 16'] }
const browser = await webkit.launch()
try {
  for (const [name, device] of Object.entries(shots)) {
    const page = await browser.newPage({ ...device })
    await page.goto(`file://${join(publicDir, 'styles.html')}`)
    await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth > 0))
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (overflow > 0) throw new Error(`${name}: the page scrolls sideways by ${overflow}px`)
    const path = join(outDir, `styles-${name}.png`)
    await page.screenshot({ path, fullPage: true })
    console.log(path)
    await page.close()
  }
} finally {
  await browser.close()
}
