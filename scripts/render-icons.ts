// Draws public/icon.svg into the PNG app icons next to it, in WebKit.
//
//   npm run icons
import { readFile } from 'node:fs/promises'
import { webkit } from '@playwright/test'

const sizes = {
  'apple-touch-icon.png': 180,
  'icon-192.png': 192,
  'icon-512.png': 512,
}

const publicDir = new URL('../public/', import.meta.url)
const svg = await readFile(new URL('icon.svg', publicDir), 'utf8')
const browser = await webkit.launch()
try {
  for (const [file, size] of Object.entries(sizes)) {
    const page = await browser.newPage({ viewport: { width: size, height: size } })
    await page.setContent(`<body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body>`)
    await page.screenshot({ path: new URL(file, publicDir).pathname })
    await page.close()
    console.log(`public/${file} ${size}×${size}`)
  }
} finally {
  await browser.close()
}
