import { describe, expect, test } from 'vitest'
import { levelTable, measureOrders } from './pace.ts'

// The level curve's targets at the pace the generator prices assume, about 35 coins a minute
// of order play: level 2 within 3 minutes of a fresh game, level 3 within 10, and level 10
// after 4 to 6 hours. A retune that misses them fails here. `npm run levels` prints the table.
describe('level pace', () => {
  const minutes = new Map(levelTable(measureOrders(20_000, 1), 35, 10).map((row) => [row.level, row.minutes]))

  test('level 2 comes within 3 minutes', () => {
    expect(minutes.get(2)).toBeLessThanOrEqual(3)
  })

  test('level 3 comes within 10 minutes', () => {
    expect(minutes.get(3)).toBeLessThanOrEqual(10)
  })

  test('level 10 takes 4 to 6 hours', () => {
    expect(minutes.get(10)).toBeGreaterThanOrEqual(4 * 60)
    expect(minutes.get(10)).toBeLessThanOrEqual(6 * 60)
  })
})
