import { describe, expect, test } from 'vitest'
import { GENERATOR_LEVELS, generators, type GeneratorId } from './content.ts'
import { PACE, playCity, quantile } from './pace.ts'

// 东京's targets at the guessed pace in pace.ts: the first player levels within minutes, the
// first upgrade a few minutes in, the last one a long goal near the end, and the whole city
// in about five hours. A retune that misses them fails here. `npm run economy` prints the table.
describe('东京 pace', () => {
  const runs = Array.from({ length: 50 }, (_, i) => playCity('tokyo', PACE, i + 1))
  const median = (minutes: (run: (typeof runs)[number]) => number) => quantile(runs.map(minutes), 0.5)
  const ids = Object.keys(generators) as GeneratorId[]

  test('level 2 comes within 3 minutes and level 3 within 10', () => {
    expect(median((run) => run.playerLevels.get(2)!)).toBeLessThanOrEqual(3)
    expect(median((run) => run.playerLevels.get(3)!)).toBeLessThanOrEqual(10)
  })

  test('the city ends after 4.5 to 6 hours', () => {
    expect(median((run) => run.end)).toBeGreaterThanOrEqual(4.5 * 60)
    expect(median((run) => run.end)).toBeLessThanOrEqual(6 * 60)
  })

  test('the first upgrade is bought within 10 minutes', () => {
    expect(median((run) => Math.min(...ids.map((id) => run.upgrades[id].get(2)!)))).toBeLessThanOrEqual(10)
  })

  test('every run buys every generator level before the city ends', () => {
    for (const run of runs) for (const id of ids) for (const level of GENERATOR_LEVELS.slice(1)) expect(run.upgrades[id].has(level)).toBe(true)
  })

  test('the last level-7 upgrade is a long goal, in the last quarter of the city', () => {
    expect(median((run) => Math.max(...ids.map((id) => run.upgrades[id].get(7)!)) / run.end)).toBeGreaterThanOrEqual(0.75)
  })
})
