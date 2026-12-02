import { describe, expect, test } from 'vitest'
import { GENERATOR_LEVELS, cities, generatorsOf, levelRow, type GeneratorLevel } from './content.ts'
import { PACE, levelMinutes, playCity, quantile } from './pace.ts'

// 东京's targets at the guessed pace in pace.ts: the first player levels within minutes, the
// first upgrade a few minutes in, the last one a long goal near the end, and the whole city
// in about five hours. A retune that misses them fails here. `npm run economy` prints the table.
describe('东京 pace', () => {
  const runs = Array.from({ length: 50 }, (_, i) => playCity('tokyo', PACE, i + 1))
  const median = (minutes: (run: (typeof runs)[number]) => number) => quantile(runs.map(minutes), 0.5)
  const ids = generatorsOf('tokyo')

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

// 巴黎's targets, played after 东京 with the coins left from it. The one level curve goes on
// from 东京's, and 巴黎's orders keep its start quick: her first level up within minutes of
// landing, sooner than 东京's last level took, each level after a little longer than the one
// before but never much longer, and the city in five to five and a half hours. Every generator
// level is bought, the last level 7 is again a long goal, and each upgrade costs more than the
// one before.
describe('巴黎 pace', () => {
  const tokyo = Array.from({ length: 200 }, (_, i) => levelMinutes('tokyo', playCity('tokyo', PACE, i + 1)))
  const runs = Array.from({ length: 200 }, (_, i) => playCity('paris', PACE, i + 1))
  const median = (minutes: (run: (typeof runs)[number]) => number) => quantile(runs.map(minutes), 0.5)
  const took = Array.from({ length: cities.paris.levels }, (_, i) => median((run) => levelMinutes('paris', run)[i]))
  const ids = generatorsOf('paris')

  test("level 12 comes within 8 minutes of arriving, sooner than 东京's last level took", () => {
    expect(took[0]).toBeLessThanOrEqual(8)
    expect(took[0]).toBeLessThan(quantile(tokyo.map((minutes) => minutes.at(-1)!), 0.5))
  })

  test('each level takes no less than the one before and at most 1.7 times as long', () => {
    for (let i = 1; i < took.length; i++) {
      expect(took[i] / took[i - 1]).toBeGreaterThanOrEqual(0.95)
      expect(took[i] / took[i - 1]).toBeLessThanOrEqual(1.7)
    }
  })

  test('the city ends after 5 to 5.5 hours', () => {
    expect(median((run) => run.end)).toBeGreaterThanOrEqual(5 * 60)
    expect(median((run) => run.end)).toBeLessThanOrEqual(5.5 * 60)
  })

  test('every run buys every generator level before the city ends', () => {
    for (const run of runs) for (const id of ids) for (const level of GENERATOR_LEVELS.slice(1)) expect(run.upgrades[id].has(level)).toBe(true)
  })

  test('the last level-7 upgrade is a long goal, in the last quarter of the city', () => {
    expect(median((run) => Math.max(...ids.map((id) => run.upgrades[id].get(7)!)) / run.end)).toBeGreaterThanOrEqual(0.75)
  })

  test('each upgrade costs more than the one before', () => {
    for (const id of ids) for (const level of GENERATOR_LEVELS.slice(2)) expect(levelRow(id, level).upgradePrice).toBeGreaterThan(levelRow(id, (level - 1) as GeneratorLevel).upgradePrice)
  })
})
