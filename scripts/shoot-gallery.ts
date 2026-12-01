// Checks every 东京 icon in public/art/tokyo against the list in docs/content-tokyo.md and the file rules and
// palette in docs/art-style.md, then screenshots public/gallery.html in WebKit, on an iPad in portrait and on an iPhone,
// into the given folder: the whole page, and each generator's section on its own.
//
//   node scripts/shoot-gallery.ts <out-dir>
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { devices, webkit } from '@playwright/test'
import { boundsProblems, sourceProblems, type Icon } from './svg-checks.ts'

const outDir = process.argv[2]
if (!outDir) throw new Error('usage: node scripts/shoot-gallery.ts <out-dir>')

const root = new URL('../', import.meta.url).pathname
const publicDir = join(root, 'public')
const artDir = join(publicDir, 'art/tokyo')
// A level 13 to 15 showpiece carries more detail than the 3 KB a plain icon needs.
const MAX_BYTES = 5 * 1024

// Each generator section of the content doc holds two tables: the generator's levels, then its chain's items.
const expected: { file: string; name: string }[] = []
const doc = await readFile(join(root, 'docs/content-tokyo.md'), 'utf8')
for (const [, generator, chain, body] of doc.matchAll(/^## .*?\(`(\w+)`\) makes the `(\w+)` chain\n([\s\S]*?)(?=^## )/gm)) {
  const tables = body.split(/\n\s*\n/).filter((block) => block.trimStart().startsWith('|'))
  const rows = (table: string) => [...table.matchAll(/^\| (\d+) \| ([^|]+?) \|/gm)].map(([, level, name]) => ({ level, name }))
  for (const { level, name } of rows(tables[0])) expected.push({ file: `${generator}-${level}`, name })
  for (const { level, name } of rows(tables[1])) expected.push({ file: `${chain}-${level}`, name })
}
if (expected.length !== 44) throw new Error(`docs/content-tokyo.md lists ${expected.length} icons, not 44`)

// Icons use only the colours the style guide names, so a new colour gets added there first.
const palette = new Set((await readFile(join(root, 'docs/art-style.md'), 'utf8')).toLowerCase().match(/#[0-9a-f]{6}\b/g))

const problems: string[] = []
const icons: Icon[] = []
const drawn = (await readdir(artDir).catch(() => [])).filter((file) => file.endsWith('.svg'))
for (const file of drawn) {
  const base = file.replace(/\.svg$/, '')
  if (!expected.some((icon) => icon.file === base)) problems.push(`tokyo/${file}: not in docs/content-tokyo.md`)
  const svg = await readFile(join(artDir, file), 'utf8')
  for (const colour of new Set(svg.toLowerCase().match(/#[0-9a-f]{3,6}\b/g))) {
    if (!palette.has(colour)) problems.push(`tokyo/${file}: colour ${colour} is not in the docs/art-style.md palette`)
  }
  if (svg.length > MAX_BYTES) problems.push(`tokyo/${file}: ${svg.length} bytes, over ${MAX_BYTES}`)
  icons.push({ name: `tokyo/${file}`, idPrefix: `tokyo-${base}-`, svg })
}
const missing = expected.filter((icon) => !drawn.includes(`${icon.file}.svg`))
console.log(`${drawn.length} of ${expected.length} icons drawn${missing.length ? `; not yet: ${missing.map((icon) => icon.file).join(', ')}` : ''}`)

const browser = await webkit.launch()
try {
  problems.push(...icons.flatMap(sourceProblems), ...(await boundsProblems(browser, icons)))
  if (problems.length) throw new Error(problems.join('\n'))

  const shots = { ipad: devices['iPad (gen 11)'], iphone: devices['iPhone 16'] }
  for (const [device, settings] of Object.entries(shots)) {
    const page = await browser.newPage({ ...settings })
    await page.goto(`file://${join(publicDir, 'gallery.html')}`)
    await page.waitForFunction(() => [...document.images].every((image) => image.complete))
    // The page shows each icon twice, big with its name and in the 44px strip; the named ones must match the doc.
    const shown = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLImageElement>('.cell:has(.name) img')].map((image) => ({
        file: image.getAttribute('src')!.replace(/^art\/tokyo\/|\.svg$/g, ''),
        name: image.alt,
      })),
    )
    const broken = await page.evaluate(() => [...document.images].filter((image) => !image.naturalWidth).map((image) => image.getAttribute('src')!))
    const unexpected = broken.filter((src) => !missing.some((icon) => src === `art/tokyo/${icon.file}.svg`))
    if (unexpected.length) throw new Error(`${device}: gallery.html cannot show ${[...new Set(unexpected)].join(', ')}`)
    const sameOrder = shown.length === expected.length && shown.every((icon, i) => icon.file === expected[i].file && icon.name === expected[i].name)
    if (!sameOrder) throw new Error(`${device}: gallery.html does not list the icons in docs/content-tokyo.md`)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (overflow > 0) throw new Error(`${device}: the page scrolls sideways by ${overflow}px`)
    const path = join(outDir, `gallery-${device}.png`)
    await page.screenshot({ path, fullPage: true })
    console.log(path)
    for (const section of await page.locator('section[data-generator]').all()) {
      const sectionPath = join(outDir, `gallery-${device}-${await section.getAttribute('data-generator')}.png`)
      await section.screenshot({ path: sectionPath })
      console.log(sectionPath)
    }
    await page.close()
  }
} finally {
  await browser.close()
}
