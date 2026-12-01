import { readdirSync } from 'node:fs'
import preact from '@preact/preset-vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig, type Plugin } from 'vitest/config'

export default defineConfig({
  plugins: [
    preact(),
    art(),
    // Builds dist/sw.js, which precaches the whole app so it opens offline. A new deploy's worker takes over
    // as soon as it installs; src/service-worker.ts registers it and decides when the page reloads into it.
    VitePWA({
      injectRegister: false,
      manifest: false,
      workbox: {
        globPatterns: ['**/*.{html,js,css,svg,png,webmanifest}'],
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
  },
})

// `virtual:art` lists the path of every SVG under public/art as the build found it, so the game
// asks only for icons that exist and shows the emoji for the rest without a failed request.
function art(): Plugin {
  const id = 'virtual:art'
  return {
    name: 'art',
    resolveId: (source) => (source === id ? `\0${id}` : undefined),
    load(source) {
      if (source !== `\0${id}`) return
      const files = readdirSync('public/art', { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.svg'))
      return `export default ${JSON.stringify(files.map((file) => `/art/${file.split('\\').join('/')}`))}`
    },
  }
}
