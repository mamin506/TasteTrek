import { describe, expect, test } from 'vitest'
import { measure } from './difficulty.ts'
import { TRAY_SLOTS } from './model.ts'

// The same 300 deals that `npm run difficulty` reports on. Retune with that script, then
// move this band only on purpose.
describe('standard deal difficulty', () => {
  const report = measure(300, 1)

  test('every deal is won along its hidden solution, three tiles at a time', () => {
    expect(report.solutionWins).toBe(300)
    expect(report.solutionFullestTray).toBeLessThanOrEqual(3)
  })

  test('a greedy player with no tools wins 0.5% to 6% of deals', () => {
    const rate = report.greedyWins / report.games

    expect(rate).toBeGreaterThanOrEqual(0.005)
    expect(rate).toBeLessThanOrEqual(0.06)
  })

  test('a greedy run wins exactly when it never needs a seventh slot', () => {
    for (const run of report.runs) expect(run.result === 'won').toBe(run.slotsNeeded < TRAY_SLOTS)
  })
})
