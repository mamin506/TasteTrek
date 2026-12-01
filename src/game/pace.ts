// How fast a city goes at a pace of play, for tuning prices and values with `npm run economy`.
// What the orders ask for and pay, the XP, the gifts, the unlocks, and the prices all come from
// the real rules. How much 体力 a minute she spends is a guess the caller passes in.
import { seeded } from '../random.ts'
import { keyOf, record, totalOf, type EntryKey } from './codex.ts'
import { generators, levelRow, makerOf, spanOf, type CityId, type GeneratorId, type GeneratorLevel } from './content.ts'
import { gainXp, rewardOf, startingGame, upgrade, withOrders, xpOf, type Game, type Levels, type Order } from './model.ts'

// How fast she spends 体力, in points a minute of play: both numbers are guesses.
//   opening  while the full bar a new game starts with lasts, as fast as her hands go: a tap
//            and a merge or so for each point, about four seconds
//   steady   after that, as fast as it comes back: 3 a minute of regeneration, a full bar at the
//            start of each session (two half-hour sessions a day give about 2.5 more), and the
//            小游戏 wins and level gifts on top
export type Pace = { readonly opening: number; readonly steady: number }
export const PACE: Pace = { opening: 15, steady: 8 }

// What one tap of a generator at `level` makes on average, counted in level-1 items: a level-L
// item is worth 2^(L-1) of them.
export function tapYield(id: GeneratorId, level: GeneratorLevel): number {
  return levelRow(id, level).odds.reduce((sum, percent, i) => sum + (percent / 100) * 2 ** i, 0)
}

// The 体力 an order takes from the generators at `levels`, if every tap goes toward it.
export function energyOf(order: Order, levels: Levels): number {
  return order.wants.reduce((sum, want) => {
    const id = makerOf(want.chain)
    return sum + 2 ** (want.level - 1) / tapYield(id, levels[id])
  }, 0)
}

export type CityRun = {
  // The minute each player level was reached, by level, from the city's second level to its end.
  readonly playerLevels: ReadonlyMap<number, number>
  // The minute each generator bought each level, by generator, then by level from 2.
  readonly upgrades: Readonly<Record<GeneratorId, ReadonlyMap<GeneratorLevel, number>>>
  // The minute the next city's first level was reached.
  readonly end: number
  readonly orders: number
  // The coins the 美食图鉴 paid over the city.
  readonly codexCoins: number
}

// Plays `city` from a fresh game at `pace`: she hands over a random card each time, spending
// the 体力 its items take, and buys each generator level as soon as it is unlocked and she has
// the coins, the cheaper one first. The items on the starting board count as 体力 already
// spent. Spawns that orders don't use are not counted, so this is the fastest the city can go
// at that pace. Each order's items count as found in the 美食图鉴, with every level below them
// that merging them took, and each generator level as found when it is bought; their coins are
// paid like real finds.
export function playCity(city: CityId, pace: Pace, seed: number): CityRun {
  const span = spanOf(city)
  const end = span.start + span.levels
  const ids = (Object.keys(generators) as GeneratorId[]).filter((id) => generators[id].city === city)
  const rng = seeded(seed)
  const playerLevels = new Map<number, number>()
  const upgrades = Object.fromEntries(ids.map((id) => [id, new Map<GeneratorLevel, number>()])) as Record<GeneratorId, Map<GeneratorLevel, number>>
  let game: Game = startingGame
  let opening = startingGame.energy.points + startingGame.board.reduce((sum, piece) => sum + (piece?.kind === 'item' ? 2 ** (piece.level - 1) : 0), 0)
  let minutes = 0
  let orders = 0
  let codexCoins = 0
  const find = (seen: readonly EntryKey[]) => {
    const { found, finds } = record(game.found, seen)
    const { coins } = totalOf(finds)
    codexCoins += coins
    game = { ...game, found, coins: game.coins + coins }
  }
  while (game.player.level < end) {
    const index = Math.floor(rng() * game.orders.length)
    const order = game.orders[index]
    const energy = energyOf(order, game.levels)
    const fast = Math.min(opening, energy)
    opening -= fast
    minutes += fast / pace.opening + (energy - fast) / pace.steady
    orders++
    const next = withOrders(game.orders.map((other, i) => (i === index ? null : other)), game.orderSeed, game.levels, [order])
    const before = game.player.level
    game = gainXp({ ...game, coins: game.coins + rewardOf(order), ...next }, xpOf(order), 0).game
    for (let level = before + 1; level <= game.player.level; level++) playerLevels.set(level, minutes)
    find(order.wants.flatMap((want) => Array.from({ length: want.level }, (_, i) => keyOf({ kind: 'item', chain: want.chain, level: i + 1 }))))
    for (;;) {
      const affordable = ids.flatMap((id) => {
        const outcome = upgrade(game, id)
        return outcome.result === 'upgraded' ? [{ id, ...outcome }] : []
      })
      const cheapest = affordable.toSorted((a, b) => a.price - b.price)[0]
      if (!cheapest) break
      game = cheapest.game
      upgrades[cheapest.id].set(game.levels[cheapest.id], minutes)
      find([keyOf({ kind: 'generator', id: cheapest.id, level: game.levels[cheapest.id] })])
    }
  }
  return { playerLevels, upgrades, end: minutes, orders, codexCoins }
}

// The value at fraction `p` of the way through `values`, sorted: 0.5 is the median.
export function quantile(values: readonly number[], p: number): number {
  const sorted = values.toSorted((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]
}
