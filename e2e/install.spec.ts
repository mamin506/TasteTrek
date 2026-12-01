import { test, expect } from './fixtures.ts'

test('the page links a manifest and icons for adding it to the Home Screen', { tag: '@live' }, async ({ page }) => {
  await page.goto('/')

  const manifestUrl = await page.locator('link[rel="manifest"]').getAttribute('href')
  const response = await page.request.get(manifestUrl!)
  expect(response.status()).toBe(200)
  const manifest = await response.json()
  expect(manifest).toMatchObject({
    name: '味觉环游',
    short_name: '味觉环游',
    lang: 'zh-CN',
    display: 'standalone',
    orientation: 'portrait',
    start_url: '/',
    scope: '/',
    background_color: '#fbe3c8',
    theme_color: '#fbe3c8',
  })
  const icons: { src: string; sizes: string; purpose?: string }[] = manifest.icons
  expect(icons.map((icon) => `${icon.sizes} ${icon.purpose ?? 'any'}`)).toEqual([
    '192x192 any',
    '512x512 any',
    '512x512 maskable',
  ])

  const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
  for (const src of [...icons.map((icon) => icon.src), appleIcon!]) {
    const icon = await page.request.get(src)
    expect(icon.status(), src).toBe(200)
    expect(icon.headers()['content-type'], src).toMatch(/^image\//)
  }

  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes')
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', '味觉环游')
})
