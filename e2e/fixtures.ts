import { test as base, expect } from '@playwright/test'

// Tests that import `test` from this file fail on any console error or uncaught page error.
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`console: ${message.text()}`)
    })
    page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
    await use(page)
    expect(errors).toEqual([])
  },
})

export { expect }
