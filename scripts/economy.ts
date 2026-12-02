// How long does a city take? Plays the route many times from a fresh game with the real order,
// XP, gift, unlock, and price rules, and prints when each player level and generator level of
// the city comes, counted from her arrival.
//
//   npm run economy                       200 runs of 东京 at the guessed pace in src/game/pace.ts
//   npm run economy -- --city paris       巴黎, after playing 东京 to its end each run
//   npm run economy -- --steady 6         a slower player once the opening bar is spent
//   npm run economy -- --runs 1000 --seed 5
import { parseArgs } from 'node:util'
import { CODEX_REWARDS, COIN_VALUES, GENERATOR_LEVELS, cities, generatorsOf, levelRow, orderLevels, playerLevelAt, spanOf, unlockLevel, xpToNext, type CityId } from '../src/game/content.ts'
import { PACE, levelMinutes, playCity, quantile, tapYield, type CityRun } from '../src/game/pace.ts'

const { values } = parseArgs({
  options: {
    city: { type: 'string', default: 'tokyo' },
    opening: { type: 'string', default: String(PACE.opening) },
    steady: { type: 'string', default: String(PACE.steady) },
    runs: { type: 'string', default: '200' },
    seed: { type: 'string', default: '1' },
  },
})
if (!Object.hasOwn(cities, values.city)) throw new Error(`--city must be one of ${Object.keys(cities).join(', ')}`)
const city = values.city as CityId
const pace = { opening: positive(values.opening, '--opening'), steady: positive(values.steady, '--steady') }
const runs = positive(values.runs, '--runs')
const seed = positive(values.seed, '--seed')
const span = spanOf(city)
const ids = generatorsOf(city)
const { scale, xp } = cities[city]

const played: CityRun[] = Array.from({ length: runs }, (_, i) => playCity(city, pace, seed + i))
const spread = (minutes: readonly number[]) => `${time(quantile(minutes, 0.5))}  (${time(quantile(minutes, 0.1))} to ${time(quantile(minutes, 0.9))})`

console.log(`${cities[city].name}: player levels ${span.start} to ${span.start + span.levels - 1}, ${runs} runs from seed ${seed} spending ${pace.opening} 体力 a minute while the opening bar lasts and ${pace.steady} after (guesses).`)
console.log('Times are the median, with the 10th and 90th percentile runs in brackets.\n')

console.log('Generator levels (the same steps for every generator in the city):')
const first = ids[0]
table(
  ['Lv', 'odds %', 'per tap', 'cap', 'easy', 'medium', 'big', 'unlock', 'price', '图鉴'],
  GENERATOR_LEVELS.map((level) => {
    const row = levelRow(first, level)
    const size = (kind: 'easy' | 'medium' | 'big') => {
      const { from, to } = orderLevels(kind, row.itemCap)
      return from === to ? `${from}` : `${from}-${to}`
    }
    return [level, row.odds.join('/'), tapYield(first, level).toFixed(2), row.itemCap, size('easy'), size('medium'), size('big'), `⭐${unlockLevel(first, level)}`, row.upgradePrice, CODEX_REWARDS.generator[level - 1] * scale]
  }),
)

console.log(`\nItems (both chains, ${scale} times 东京's coins; XP ${xp.merge} a merge and ${xp.order} an order):`)
table(
  ['item', 'coins', 'order pays', '图鉴', 'order XP', '体力 at Lv1'],
  COIN_VALUES.map((coins, i) => [i + 1, coins * scale, Math.round(coins * scale * 1.2), CODEX_REWARDS.item[i] * scale, Math.round((2 ** i - 1) * xp.merge + xp.order), 2 ** i]),
)

console.log('\nPlayer levels:')
const took = played.map((run) => levelMinutes(city, run))
table(
  ['level', 'XP', 'reached', 'took'],
  Array.from({ length: span.levels }, (_, i) => {
    const level = span.start + i + 1
    return [
      level === span.start + span.levels ? `${level} (next city)` : level,
      xpToNext(level - 1),
      spread(played.map((run) => run.playerLevels.get(level)!)),
      spread(took.map((minutes) => minutes[i])),
    ]
  }),
)

console.log('\nGenerator upgrades:')
table(
  ['generator', 'Lv', 'unlock', 'unlocked at', 'bought at'],
  ids.flatMap((id) =>
    GENERATOR_LEVELS.slice(1).map((level) => {
      const unlock = unlockLevel(id, level)
      const unlockedAt = unlock <= span.start ? played.map(() => 0) : played.map((run) => run.playerLevels.get(unlock)!)
      const bought = played.map((run) => run.upgrades[id].get(level) ?? Infinity)
      return [id, level, `⭐${unlock}`, spread(unlockedAt), spread(bought)]
    }),
  ),
)

const missed = ids.flatMap((id) => GENERATOR_LEVELS.slice(1).filter((level) => played.some((run) => !run.upgrades[id].has(level))).map((level) => `${id} Lv${level}`))
console.log(`\nArrived with ${Math.round(quantile(played.map((run) => run.arrivalCoins), 0.5))} coins (median).`)
console.log(`City end (⭐${playerLevelAt(span, 1)}): ${spread(played.map((run) => run.end))}, ${Math.round(quantile(played.map((run) => run.orders), 0.5))} orders.`)
console.log(`美食图鉴 coins over the city: ${Math.round(quantile(played.map((run) => run.codexCoins), 0.5))} (the 图鉴 columns above; items 11 to 15 and the chain and city bonuses come after orders stop asking).`)
console.log(missed.length === 0 ? 'Every run bought every generator level before the city ended.' : `Not bought by the city's end in some runs: ${missed.join(', ')}.`)

function table(header: readonly string[], rows: readonly (readonly (string | number)[])[]) {
  const cells = [header, ...rows.map((row) => row.map(String))]
  const widths = header.map((_, i) => Math.max(...cells.map((row) => [...row[i]].length)))
  for (const row of cells) console.log(row.map((cell, i) => cell.padStart(widths[i] + 2)).join(''))
}

function time(minutes: number): string {
  if (!Number.isFinite(minutes)) return 'never'
  return minutes < 90 ? `${minutes.toFixed(0)} min` : `${(minutes / 60).toFixed(1)} h`
}

function positive(text: string, flag: string): number {
  const value = Number(text)
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${flag} must be a number above 0`)
  return value
}
