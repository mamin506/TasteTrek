import { defineConfig, devices } from '@playwright/test'

// With BASE_URL set, check that URL (for example a live deploy) with only the @live smoke tests:
// the full suite opens the site 100+ times in a few minutes, and Vercel's bot protection then
// challenges this machine. Set FULL=1 to run everything against BASE_URL anyway.
// Without BASE_URL, build the app and serve it with `vite preview`, and run every test.
const baseURL = process.env.BASE_URL ?? 'http://localhost:4173'
const liveOnly = !!process.env.BASE_URL && !process.env.FULL

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  grep: liveOnly ? /@live/ : undefined,
  use: { baseURL },
  projects: [
    { name: 'iPad portrait', use: { ...devices['iPad (gen 11)'] } },
    { name: 'iPhone', use: { ...devices['iPhone 16'] } },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: 'npm run build && npm run preview -- --port 4173 --strictPort',
        url: baseURL,
        reuseExistingServer: false,
      },
})
