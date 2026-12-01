// Checks every city's icons in public/art/<city> against its list in docs/content-<city>.md and the file rules and
// palette in docs/art-style.md, then screenshots public/gallery.html in WebKit, on an iPad in portrait and on an iPhone,
// into the given folder: the whole page, and each generator's section on its own as gallery-<city>-<device>-<generator>.png.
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
// A level 13 to 15 showpiece carries more detail than the 3 KB a plain icon needs.
const MAX_BYTES = 5 * 1024

// Each city's icons live in public/art/<city>/ and its content doc names them, in the order the gallery shows them.
const cities = [
  { id: 'tokyo', doc: 'docs/content-tokyo.md' },
  { id: 'paris', doc: 'docs/content-paris.md' },
]

// Icons use only the colours the style guide names, so a new colour gets added there first.
const palette = new Set((await readFile(join(root, 'docs/art-style.md'), 'utf8')).toLowerCase().match(/#[0-9a-f]{6}\b/g))

const expected: { src: string; name: string }[] = []
const missing: string[] = []
const problems: string[] = []
const icons: Icon[] = []
for (const city of cities) {
  // Each generator section of the content doc holds two tables: the generator's levels, then its chain's items.
  const listed: { file: string; name: string }[] = []
  const doc = await readFile(join(root, city.doc), 'utf8')
  for (const [, generator, chain, body] of doc.matchAll(/^## .*?\(`(\w+)`\) makes the `(\w+)` chain\n([\s\S]*?)(?=^## |(?![\s\S]))/gm)) {
    const tables = body.split(/\n\s*\n/).filter((block) => block.trimStart().startsWith('|'))
    const rows = (table: string) => [...table.matchAll(/^\| (\d+) \| ([^|]+?) \|/gm)].map(([, level, name]) => ({ level, name }))
    for (const { level, name } of rows(tables[0])) listed.push({ file: `${generator}-${level}`, name })
    for (const { level, name } of rows(tables[1])) listed.push({ file: `${chain}-${level}`, name })
  }
  if (listed.length !== 44) throw new Error(`${city.doc} lists ${listed.length} icons, not 44`)
  expected.push(...listed.map(({ file, name }) => ({ src: `art/${city.id}/${file}.svg`, name })))

  const artDir = join(publicDir, 'art', city.id)
  const drawn = (await readdir(artDir).catch(() => [])).filter((file) => file.endsWith('.svg'))
  for (const file of drawn) {
    const base = file.replace(/\.svg$/, '')
    if (!listed.some((icon) => icon.file === base)) problems.push(`${city.id}/${file}: not in ${city.doc}`)
    const svg = await readFile(join(artDir, file), 'utf8')
    for (const colour of new Set(svg.toLowerCase().match(/#[0-9a-f]{3,6}\b/g))) {
      if (!palette.has(colour)) problems.push(`${city.id}/${file}: colour ${colour} is not in the docs/art-style.md palette`)
    }
    if (svg.length > MAX_BYTES) problems.push(`${city.id}/${file}: ${svg.length} bytes, over ${MAX_BYTES}`)
    icons.push({ name: `${city.id}/${file}`, idPrefix: `${city.id}-${base}-`, svg })
  }
  const notYet = listed.filter((icon) => !drawn.includes(`${icon.file}.svg`))
  missing.push(...notYet.map((icon) => `art/${city.id}/${icon.file}.svg`))
  console.log(`${city.id}: ${drawn.length} of ${listed.length} icons drawn${notYet.length ? `; not yet: ${notYet.map((icon) => icon.file).join(', ')}` : ''}`)
}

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
      [...document.querySelectorAll<HTMLImageElement>('.cell:has(.name) img')].map((image) => ({ src: image.getAttribute('src')!, name: image.alt })),
    )
    const broken = await page.evaluate(() => [...document.images].filter((image) => !image.naturalWidth).map((image) => image.getAttribute('src')!))
    const unexpected = broken.filter((src) => !missing.includes(src))
    if (unexpected.length) throw new Error(`${device}: gallery.html cannot show ${[...new Set(unexpected)].join(', ')}`)
    const sameOrder = shown.length === expected.length && shown.every((icon, i) => icon.src === expected[i].src && icon.name === expected[i].name)
    if (!sameOrder) throw new Error(`${device}: gallery.html does not list the icons in the content docs, in order`)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (overflow > 0) throw new Error(`${device}: the page scrolls sideways by ${overflow}px`)
    const path = join(outDir, `gallery-${device}.png`)
    await page.screenshot({ path, fullPage: true })
    console.log(path)
    for (const section of await page.locator('section[data-generator]').all()) {
      const [city, generator] = await Promise.all([section.getAttribute('data-city'), section.getAttribute('data-generator')])
      const sectionPath = join(outDir, `gallery-${city}-${device}-${generator}.png`)
      await section.screenshot({ path: sectionPath })
      console.log(sectionPath)
    }
    await page.close()
  }
} finally {
  await browser.close()
}
