// How long does each player level take? Measures what an order pays from the order draw rules,
// then prints the XP, orders, and minutes to each level at a guessed pace of play.
//
//   npm run levels                         levels 2 to 15 at 35 coins a minute
//   npm run levels -- --coins-per-min 20   a slower player
//   npm run levels -- --top 30 --orders 200000 --seed 5
import { MAX_ENERGY, REGEN_MS } from '../src/game/energy.ts'
import { parseArgs } from 'node:util'
import { levelTable, measureOrders } from '../src/game/pace.ts'

const { values } = parseArgs({
  options: {
    // The same guess the generator prices use: about 35 coins a minute of calm order play.
    'coins-per-min': { type: 'string', default: '35' },
    top: { type: 'string', default: '15' },
    orders: { type: 'string', default: '100000' },
    seed: { type: 'string', default: '1' },
  },
})
const coinsPerMinute = positive(values['coins-per-min'], '--coins-per-min')
const top = positive(values.top, '--top')
const count = positive(values.orders, '--orders')
const seed = positive(values.seed, '--seed')

const means = measureOrders(count, seed)
const again = measureOrders(count, seed + count)
const ordersPerMinute = coinsPerMinute / means.coins
console.log(`Measured over ${count} delivered orders from seed ${seed} (a second run from seed ${seed + count} in brackets):`)
console.log(`  coins per order  ${means.coins.toFixed(2)}  (${again.coins.toFixed(2)})`)
console.log(`  XP per order     ${means.xp.toFixed(2)}  (${again.xp.toFixed(2)})`)
console.log(`  体力 per order   ${means.energy.toFixed(2)}  (${again.energy.toFixed(2)})  with level-1 generators`)
console.log(`Guessed: ${coinsPerMinute} coins a minute of order play, so ${ordersPerMinute.toFixed(2)} orders, ${(ordersPerMinute * means.xp).toFixed(1)} XP, and ${(ordersPerMinute * means.energy).toFixed(1)} 体力 a minute.`)
console.log(`体力 comes back 1 every ${REGEN_MS / 1000}s (${60_000 / REGEN_MS} a minute), so past the first ${MAX_ENERGY} this pace needs 小游戏 wins, gifts, or upgraded generators.\n`)

// 体力 used is what the orders take from level-1 generators. The gift columns add up every level-up gift so far.
const header = ['level', 'total XP', 'orders', 'minutes', 'hours', 'energy used', 'gift energy', 'gift coins']
console.log(header.map((cell) => cell.padStart(12)).join(''))
for (const row of levelTable(means, coinsPerMinute, top)) {
  const cells = [
    row.level,
    row.totalXp,
    Math.round(row.orders),
    row.minutes.toFixed(1),
    (row.minutes / 60).toFixed(2),
    Math.round(row.energy),
    row.giftEnergy,
    row.giftCoins,
  ]
  console.log(cells.map((cell) => String(cell).padStart(12)).join(''))
}

function positive(text: string, flag: string): number {
  const value = Number(text)
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${flag} must be a number above 0`)
  return value
}
