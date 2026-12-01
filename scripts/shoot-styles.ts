// Checks the icon style samples in public/art/styles, then screenshots public/styles.html in WebKit,
// on an iPad in portrait and on an iPhone, into the given folder: the whole page, and each style's
// section on its own so the 44px row can be read at full size.
//
//   node scripts/shoot-styles.ts <out-dir>
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { devices, webkit } from '@playwright/test'
import { boundsProblems, sourceProblems, type Icon } from './svg-checks.ts'

const outDir = process.argv[2]
if (!outDir) throw new Error('usage: node scripts/shoot-styles.ts <out-dir>')

const publicDir = new URL('../public/', import.meta.url).pathname
const artDir = join(publicDir, 'art/styles')

const icons: Icon[] = []
for (const style of await readdir(artDir)) {
  for (const file of await readdir(join(artDir, style))) {
    const svg = await readFile(join(artDir, style, file), 'utf8')
    icons.push({ name: `${style}/${file}`, idPrefix: `${style}-${file.replace(/\.svg$/, '')}-`, svg })
  }
}

const browser = await webkit.launch()
try {
  const problems = [...icons.flatMap(sourceProblems), ...(await boundsProblems(browser, icons))]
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
