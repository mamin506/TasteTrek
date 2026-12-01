// How fast the level curve goes at a pace of play, for tuning it with `npm run levels`.
// What an order pays is measured from the order draw rules. How many coins a minute of play
// earns is a guess the caller passes in.
import { pick, seeded } from '../random.ts'
import { levelGift, xpToNext } from './content.ts'
import { rewardOf, startingGame, withOrders, xpOf, type Order } from './model.ts'

// What a delivered order pays on average, and the 体力 its items take from level-1 generators.
export type OrderMeans = { readonly coins: number; readonly xp: number; readonly energy: number }

// Delivers `count` orders the way the cards come: three on screen from the starting game, a
// random one handed over each time and replaced by withOrders.
export function measureOrders(count: number, seed: number): OrderMeans {
  const rng = seeded(seed)
  let { orders, orderSeed } = startingGame
  let coins = 0
  let xp = 0
  let energy = 0
  for (let i = 0; i < count; i++) {
    const index = pick([0, 1, 2], rng)
    const order = orders[index]
    coins += rewardOf(order)
    xp += xpOf(order)
    energy += energyOf(order)
    ;({ orders, orderSeed } = withOrders(orders.map((other, j) => (j === index ? null : other)), orderSeed, [order]))
  }
  return { coins: coins / count, xp: xp / count, energy: energy / count }
}

// A level-L item takes 2^(L-1) taps of a level-1 generator, one 体力 each.
function energyOf(order: Order): number {
  return order.wants.reduce((sum, want) => sum + 2 ** (want.level - 1), 0)
}

export type LevelRow = {
  readonly level: number
  // XP from a fresh game to this level, and the orders and minutes that takes.
  readonly totalXp: number
  readonly orders: number
  readonly minutes: number
  // 体力 those orders take from level-1 generators, and what the gifts on the way paid back.
  readonly energy: number
  readonly giftEnergy: number
  readonly giftCoins: number
}

// Levels 2 to `top`, reached at `coinsPerMinute` of order play.
export function levelTable(means: OrderMeans, coinsPerMinute: number, top: number): LevelRow[] {
  const xpPerMinute = (coinsPerMinute * means.xp) / means.coins
  const rows: LevelRow[] = []
  let totalXp = 0
  let giftEnergy = 0
  let giftCoins = 0
  for (let level = 2; level <= top; level++) {
    totalXp += xpToNext(level - 1)
    giftEnergy += levelGift(level).energy
    giftCoins += levelGift(level).coins
    const orders = totalXp / means.xp
    rows.push({ level, totalXp, orders, minutes: totalXp / xpPerMinute, energy: orders * means.energy, giftEnergy, giftCoins })
  }
  return rows
}
