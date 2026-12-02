// How fast each city goes at a pace of play, for tuning prices and values with `npm run economy`.
// What the orders ask for and pay, the XP, the gifts, the unlocks, and the prices all come from
// the real rules. How much 体力 a minute she spends is a guess the caller passes in.
import { seeded, type Rng } from '../random.ts'
import { keyOf, record, totalOf, type EntryKey } from './codex.ts'
import { CITY_IDS, generatorsOf, levelRow, makerOf, spanOf, type CityId, type GeneratorId, type GeneratorLevel } from './content.ts'
import { gainXp, here, levelOf, present, rewardOf, startingGame, travel, upgrade, withOrders, xpOf, type Game, type Levels, type Order } from './model.ts'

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
    return sum + 2 ** (want.level - 1) / tapYield(id, levelOf(levels, id))
  }, 0)
}

export type CityRun = {
  // The minute each player level was reached, counted from her arrival in the city, by level,
  // from the city's second level to its end.
  readonly playerLevels: ReadonlyMap<number, number>
  // The minute each generator bought each level, by generator, then by level from 2.
  readonly upgrades: Readonly<Record<GeneratorId, ReadonlyMap<GeneratorLevel, number>>>
  // The minute the next city's first level was reached.
  readonly end: number
  readonly orders: number
  // The coins she arrived with, and the coins the 美食图鉴 paid over the city.
  readonly arrivalCoins: number
  readonly codexCoins: number
}

// Plays every city from a fresh game up to `city` at `pace`, and returns how `city` went. She
// flies on as soon as she reaches the next city's first level, taking her coins with her.
export function playCity(city: CityId, pace: Pace, seed: number): CityRun {
  const rng = seeded(seed)
  let game = startingGame
  for (const id of CITY_IDS.slice(0, CITY_IDS.indexOf(city))) game = playOne(game, id, pace, rng).game
  return playOne(game, city, pace, rng).run
}

// Plays one city from her arrival. She hands over a random card each time, spending the 体力
// its items take, and buys each generator level as soon as it is unlocked and she has the
// coins, the cheaper one first. The items on a city's starting board, and in the first city the
// full bar of a new game, are 体力 she spends at the opening pace. Spawns that orders don't use
// are not counted, so this is the fastest the city can go at that pace. Each order's items count
// as found in the 美食图鉴, with every level below them that merging them took, and each
// generator level as found when it is bought; their coins are paid like real finds.
function playOne(arrival: Game, city: CityId, pace: Pace, rng: Rng): { game: Game; run: CityRun } {
  const span = spanOf(city)
  const end = span.start + span.levels
  const ids = generatorsOf(city)
  const playerLevels = new Map<number, number>()
  const upgrades = Object.fromEntries(ids.map((id) => [id, new Map<GeneratorLevel, number>()])) as Record<GeneratorId, Map<GeneratorLevel, number>>
  let game = travel(arrival, city).game
  let opening = (arrival === startingGame ? game.energy.points : 0) + here(game).board.reduce((sum, piece) => sum + (piece?.kind === 'item' ? 2 ** (piece.level - 1) : 0), 0)
  let minutes = 0
  let orders = 0
  let codexCoins = 0
  const find = (seen: readonly EntryKey[]) => {
    const { found, finds } = record(game.found, seen)
    const { coins } = totalOf(finds)
    codexCoins += coins
    game = { ...game, found, coins: game.coins + coins }
  }
  const arrivalCoins = game.coins
  const buy = () => {
    for (;;) {
      const affordable = ids.flatMap((id) => {
        const outcome = upgrade(game, id)
        return outcome.result === 'upgraded' ? [{ id, ...outcome }] : []
      })
      const cheapest = affordable.toSorted((a, b) => a.price - b.price)[0]
      if (!cheapest) return
      game = cheapest.game
      const level = levelOf(here(game).levels, cheapest.id)
      upgrades[cheapest.id].set(level, minutes)
      find([keyOf({ kind: 'generator', id: cheapest.id, level })])
    }
  }
  // The last order of the city before can carry her past this one's first levels.
  for (let level = span.start + 1; level <= game.player.level; level++) playerLevels.set(level, 0)
  find(present(city, here(game)))
  buy()
  while (game.player.level < end) {
    const { orders: cards, orderSeed, levels } = here(game)
    const index = Math.floor(rng() * cards.length)
    const order = cards[index]
    const energy = energyOf(order, levels)
    const fast = Math.min(opening, energy)
    opening -= fast
    minutes += fast / pace.opening + (energy - fast) / pace.steady
    orders++
    const next = withOrders(city, cards.map((other, i) => (i === index ? null : other)), orderSeed, levels, [order])
    const before = game.player.level
    game = gainXp({ ...game, coins: game.coins + rewardOf(order), cities: { ...game.cities, [city]: { ...here(game), ...next } } }, xpOf(order), 0).game
    for (let level = before + 1; level <= game.player.level; level++) playerLevels.set(level, minutes)
    find(order.wants.flatMap((want) => Array.from({ length: want.level }, (_, i) => keyOf({ kind: 'item', chain: want.chain, level: i + 1 }))))
    buy()
  }
  return { game, run: { playerLevels, upgrades, end: minutes, orders, arrivalCoins, codexCoins } }
}

// The minutes each player level of `city` took her in `run`, in order: the first entry is from
// her arrival to the city's second level, and the last ends at the next city's first.
export function levelMinutes(city: CityId, run: CityRun): readonly number[] {
  const { start, levels } = spanOf(city)
  const at = (level: number) => (level === start ? 0 : run.playerLevels.get(level)!)
  return Array.from({ length: levels }, (_, i) => at(start + i + 1) - at(start + i))
}

// The value at fraction `p` of the way through `values`, sorted: 0.5 is the median.
export function quantile(values: readonly number[], p: number): number {
  const sorted = values.toSorted((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]
}
