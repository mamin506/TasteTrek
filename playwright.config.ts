import { defineConfig, devices } from '@playwright/test'

// With BASE_URL set, check that URL (for example a live deploy).
// Without it, build the app and serve it with `vite preview`.
const baseURL = process.env.BASE_URL ?? 'http://localhost:4173'

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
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
