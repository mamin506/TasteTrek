import { nextSeed, pick, seeded, step, type Rng } from '../random.ts'
import {
  CITY_IDS,
  GENERATOR_LEVELS,
  ORDER_SLOTS,
  TWO_ITEMS,
  chains,
  chainsOf,
  cities,
  cityOf,
  generators,
  generatorsOf,
  isOpen,
  levelGift,
  levelRow,
  makerOf,
  nextLevel,
  orderLevels,
  spanOf,
  unlockLevel,
  xpToNext,
  type ChainId,
  type CityId,
  type GeneratorId,
  type GeneratorLevel,
  type Gift,
  type Look,
  type OrderSize,
} from './content.ts'
import { cityOfEntry, keyOf, record, totalOf, type Entry, type EntryKey, type Find } from './codex.ts'
import { fullEnergy, gain, spend, type Energy } from './energy.ts'

export const COLS = 7
export const ROWS = 9

// Levels count from 1, the first entry of the item's chain.
export type Item = { readonly kind: 'item'; readonly chain: ChainId; readonly level: number }
export type Generator = { readonly kind: 'generator'; readonly id: GeneratorId }
export type Piece = Item | Generator

// A cell is its index in row-major order: row * COLS + col.
export type Cell = number & { readonly __brand: 'Cell' }

export type Board = readonly (Piece | null)[]

// An order asks for one or two items, listed by chain then level, and pays rewardOf(order).
export type Order = { readonly wants: readonly [Item] | readonly [Item, Item] }

// One card per slot in ORDER_SLOTS, each card the size of its slot.
export const ORDER_COUNT = ORDER_SLOTS.length

// The levels of a city's generators. A city lists each of its own generators and no other.
// One not listed is at level 1, where every generator starts.
export type Levels = Readonly<Partial<Record<GeneratorId, GeneratorLevel>>>

export function levelOf(levels: Levels, id: GeneratorId): GeneratorLevel {
  return levels[id] ?? 1
}

// The player's level ⭐, from 1, and the XP earned toward the next one, from 0 up to
// xpToNext(level) - 1. Keeping the XP within the level means retuning the curve never takes a
// level away.
export type PlayerLevel = { readonly level: number; readonly xp: number }

// What each city keeps for itself. She leaves a city's board as it is and finds it so when she
// comes back. Only the city's own pieces stand on its board, and only its chains are on its orders.
export type CityState = {
  readonly board: Board
  // The last item sold, which buyBack returns for the price it sold for.
  readonly sold: Item | null
  // ORDER_COUNT orders, no two the same.
  readonly orders: readonly Order[]
  // The seed the next order is drawn from, a whole number in [0, 2^32).
  readonly orderSeed: number
  // Each of the city's generators' level, which sets what a tap makes and how far its chain merges.
  readonly levels: Levels
  // The random state the next tap on a generator rolls from, a whole number in [0, 2^32).
  readonly spawnSeed: number
}

// Everything the merge game keeps between visits: each city's own state, the city she is in,
// and what she carries from city to city.
export type Game = {
  readonly currentCity: CityId
  readonly cities: Readonly<Record<CityId, CityState>>
  // A whole number, never below 0.
  readonly coins: number
  // 体力, which each generator tap that makes an item spends.
  readonly energy: Energy
  readonly player: PlayerLevel
  // Every 美食图鉴 entry she has found: each item that has been on one of her boards and each
  // generator level she has reached. It only grows.
  readonly found: ReadonlySet<EntryKey>
}

// The state of the city she is in.
export function here(game: Game): CityState {
  return game.cities[game.currentCity]
}

// `game` with `change` made to the state of `city`, by default the one she is in.
function withCity(game: Game, change: Partial<CityState>, city: CityId = game.currentCity): Game {
  return { ...game, cities: { ...game.cities, [city]: { ...game.cities[city], ...change } } }
}

// The generator level that lifts a chain's cap above a locked item.
export type Lock = { readonly generator: GeneratorId; readonly level: GeneratorLevel }

export type DropOutcome =
  | { readonly result: 'merged' | 'moved' | 'swapped' | 'none'; readonly board: Board }
  | { readonly result: 'locked'; readonly board: Board; readonly lock: Lock }

export function cell(col: number, row: number): Cell {
  if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || col >= COLS || row < 0 || row >= ROWS) {
    throw new RangeError(`no cell at column ${col}, row ${row}`)
  }
  return (row * COLS + col) as Cell
}

export function item(chain: ChainId, level: number): Item {
  return { kind: 'item', chain, level }
}

export function generator(id: GeneratorId): Generator {
  return { kind: 'generator', id }
}

// A generator looks like its current level.
export function lookOf(piece: Piece, levels: Levels): Look {
  return piece.kind === 'item' ? chains[piece.chain][piece.level - 1] : levelRow(piece.id, levelOf(levels, piece.id))
}

// The highest item of `chain` that merging can reach with the generators at `levels`.
export function capOf(chain: ChainId, levels: Levels): number {
  const id = makerOf(chain)
  return levelRow(id, levelOf(levels, id)).itemCap
}

export type Merge = { readonly result: 'merged'; readonly item: Item } | { readonly result: 'locked'; readonly lock: Lock }

// What two identical items below the top of their chain make: the item a level up, or, at the
// cap of their generator's level, the lowest generator level that lets them merge. Any other
// pair does not merge. An item above the cap, which an old save can hold, is locked the same way.
export function mergeOf(a: Piece | null, b: Piece | null, levels: Levels): Merge | null {
  if (a?.kind !== 'item' || b?.kind !== 'item') return null
  if (a.chain !== b.chain || a.level !== b.level || a.level >= chains[a.chain].length) return null
  if (a.level < capOf(a.chain, levels)) return { result: 'merged', item: item(a.chain, a.level + 1) }
  const id = makerOf(a.chain)
  let level = levelOf(levels, id)
  // The top level's cap is the top of the chain, which a.level is below, so this stops there.
  while (levelRow(id, level).itemCap <= a.level) level = nextLevel(level)!
  return { result: 'locked', lock: { generator: id, level } }
}

// Drops the piece at `from` onto `to`. The rules, in order:
//   same cell or nothing to drop        -> none
//   `to` is empty                       -> moved
//   the two pieces merge                -> merged into one item a level up at `to`
//   they would merge but for the cap    -> locked, and both stay where they are
//   anything else                       -> swapped
export function drop(board: Board, levels: Levels, from: Cell, to: Cell): DropOutcome {
  const moving = board[from]
  const target = board[to]
  if (from === to || moving === null) return { board, result: 'none' }
  if (target === null) return { board: put(board, [from, null], [to, moving]), result: 'moved' }
  const merge = mergeOf(moving, target, levels)
  if (merge?.result === 'merged') return { board: put(board, [from, null], [to, merge.item]), result: 'merged' }
  if (merge?.result === 'locked') return { board, result: 'locked', lock: merge.lock }
  return { board: put(board, [from, target], [to, moving]), result: 'swapped' }
}

// The board of the city she is in after a drop.
export function withBoard(game: Game, board: Board): Game {
  return withCity(game, { board })
}

export type SpawnOutcome = { result: 'spawned'; game: Game; at: Cell; item: Item } | { result: 'full' | 'noEnergy'; game: Game }

// Puts an item of the generator's chain into the empty cell nearest the generator, by steps
// along rows and columns, for one 体力 as of `now`. Ties go to the cell that comes first in
// reading order. The item's level is rolled from the city's spawnSeed with the odds of the
// generator's level. A full board, or no 体力, rolls and spends nothing.
export function spawn(game: Game, from: Cell, now: number): SpawnOutcome {
  const { board, levels, spawnSeed } = here(game)
  const source = board[from]
  if (source?.kind !== 'generator') throw new Error(`no generator at cell ${from}`)
  let nearest: Cell | null = null
  for (let at = 0 as Cell; at < board.length; at++) {
    if (board[at] === null && (nearest === null || steps(from, at) < steps(from, nearest))) nearest = at
  }
  if (nearest === null) return { result: 'full', game }
  const energy = spend(game.energy, now)
  if (energy === null) return { result: 'noEnergy', game }
  const { value, next } = step(spawnSeed)
  const made = item(generators[source.id].makes, levelFor(levelRow(source.id, levelOf(levels, source.id)).odds, value))
  return { result: 'spawned', at: nearest, item: made, game: { ...withCity(game, { board: put(board, [nearest, made]), spawnSeed: next }), energy } }
}

// The item level that `roll`, in [0, 1), lands on along the cumulative odds.
function levelFor(odds: readonly number[], roll: number): number {
  let below = 0
  for (const [i, percent] of odds.entries()) {
    below += percent
    if (roll * 100 < below) return i + 1
  }
  return odds.length
}

export type UpgradeOutcome =
  | { result: 'upgraded'; game: Game; price: number }
  | { result: 'maxLevel'; game: Game }
  | { result: 'locked'; game: Game; playerLevel: number }
  | { result: 'notEnoughCoins'; game: Game; short: number }

// Raises a generator one level in its own city for that level's upgradePrice, once the player
// has reached the level that unlocks it. `playerLevel` is the level it needs, and `short` how
// many more coins.
export function upgrade(game: Game, id: GeneratorId): UpgradeOutcome {
  const city = generators[id].city
  const { levels } = game.cities[city]
  const next = nextLevel(levelOf(levels, id))
  if (next === null) return { result: 'maxLevel', game }
  const playerLevel = unlockLevel(id, next)
  if (game.player.level < playerLevel) return { result: 'locked', game, playerLevel }
  const price = levelRow(id, next).upgradePrice
  if (game.coins < price) return { result: 'notEnoughCoins', game, short: price - game.coins }
  return { result: 'upgraded', price, game: { ...withCity(game, { levels: { ...levels, [id]: next } }, city), coins: game.coins - price } }
}

export function valueOf(item: Item): number {
  return chains[item.chain][item.level - 1].coinValue
}

// An order pays its items' value and a fifth more.
export function rewardOf(order: Order): number {
  return Math.round(order.wants.reduce((sum, want) => sum + valueOf(want), 0) * 1.2)
}

// An order's XP, by its city's `xp`: the merges its items took from level 1 (1 for a level-2
// item, 3 for a level 3, 7 for a level 4) times `merge`, and `order` more, rounded to a whole ⭐.
// So it counts the work an order asks for, while merging itself pays nothing. An order's items
// all come from one city.
export function xpOf(order: Order): number {
  const { merge, order: base } = cities[cityOf(order.wants[0].chain)].xp
  return Math.round(order.wants.reduce((sum, want) => sum + (2 ** (want.level - 1) - 1) * merge, 0) + base)
}

// Selling pays half an item's value, rounded up, so even a level-1 item pays 1.
export function sellPrice(item: Item): number {
  return Math.ceil(valueOf(item) / 2)
}

// Takes each wanted item off the board, the first match in reading order, one board item per
// want. `held[i]` says whether want i was found; the board has every found item removed.
export function collect(board: Board, wants: readonly Item[]): { board: Board; held: readonly boolean[] } {
  const next = board.slice()
  const held = wants.map((want) => {
    const at = next.findIndex((piece) => piece?.kind === 'item' && piece.chain === want.chain && piece.level === want.level)
    if (at !== -1) next[at] = null
    return at !== -1
  })
  return { board: next, held }
}

export function isReady(order: Order, board: Board): boolean {
  return collect(board, order.wants).held.every(Boolean)
}

// Draws an order of `size` from `city`'s chains, unlike any in `avoid`, so two cards on screen
// never ask for the same thing. Each want picks one of the city's chains, then a level that
// orderLevels gives for that chain's cap, so an order never asks for an item its generator
// can't merge to yet. An easy or medium order asks for two items TWO_ITEMS of the time.
export function drawOrder(rng: Rng, city: CityId, size: OrderSize, levels: Levels, avoid: readonly Order[] = []): Order {
  const want = () => {
    const chain = pick(chainsOf(city), rng)
    const { from, to } = orderLevels(size, capOf(chain, levels))
    return item(chain, from + Math.floor(rng() * (to - from + 1)))
  }
  // Each size has more orders to draw from than a draw ever avoids, so this ends. The bound
  // only keeps a retuned table from hanging the game.
  for (let tries = 0; ; tries++) {
    const order = orderOf(size !== 'big' && rng() < TWO_ITEMS ? [want(), want()] : [want()])
    if (tries >= 1000 || !avoid.some((other) => sameOrder(other, order))) return order
  }
}

// Lists the wants by chain then level, so equal orders compare equal.
export function orderOf(wants: readonly [Item] | readonly [Item, Item]): Order {
  const key = (want: Item) => `${want.chain}:${String(want.level).padStart(2, '0')}`
  return { wants: wants.length === 2 && key(wants[1]) < key(wants[0]) ? [wants[1], wants[0]] : wants }
}

export function sameOrder(a: Order, b: Order): boolean {
  return a.wants.length === b.wants.length && a.wants.every((want, i) => want.chain === b.wants[i].chain && want.level === b.wants[i].level)
}

// Fills each empty slot with an order of its slot's size, drawn from `seed` for `city`'s
// generators at `levels`, unlike every other order on the list and in `avoid`. With no empty
// slot the seed is left as it is.
export function withOrders(
  city: CityId,
  slots: readonly (Order | null)[],
  seed: number,
  levels: Levels,
  avoid: readonly Order[] = [],
): { orders: readonly Order[]; orderSeed: number } {
  const kept = slots.filter((slot) => slot !== null)
  if (kept.length === slots.length) return { orders: kept, orderSeed: seed }
  const rng = seeded(seed)
  const orders: Order[] = []
  for (const [i, slot] of slots.entries()) orders.push(slot ?? drawOrder(rng, city, ORDER_SLOTS[i], levels, [...avoid, ...kept, ...orders]))
  return { orders, orderSeed: nextSeed(rng) }
}

// The level reached, the gifts of every level passed on the way, added up, and the cities
// those levels opened.
export type LevelUp = { readonly level: number; readonly gift: Gift; readonly opened: readonly CityId[] }

// Adds XP toward the next level. Each level passed pays its levelGift, as of `now` for the 体力.
// `levelUp` is null when no level was passed.
export function gainXp(game: Game, amount: number, now: number): { game: Game; levelUp: LevelUp | null } {
  let { level, xp } = game.player
  xp += amount
  let energy = 0
  let coins = 0
  while (xp >= xpToNext(level)) {
    xp -= xpToNext(level)
    level++
    energy += levelGift(level).energy
    coins += levelGift(level).coins
  }
  const player = { level, xp }
  if (level === game.player.level) return { game: { ...game, player }, levelUp: null }
  const opened = CITY_IDS.filter((city) => !isOpen(city, game.player.level) && isOpen(city, level))
  return {
    game: { ...game, player, coins: game.coins + coins, energy: gain(game.energy, energy, now) },
    levelUp: { level, gift: { energy, coins }, opened },
  }
}

export type DeliverOutcome =
  | { result: 'delivered'; game: Game; earned: number; xp: number; levelUp: LevelUp | null }
  | { result: 'notReady'; game: Game }

// Hands over a ready order of the city she is in: its items leave the board, its reward joins
// the coins, its XP goes toward the next level, and a new order of the same size, unlike the
// other cards and unlike the one just delivered, takes its place.
export function deliver(game: Game, index: number, now: number): DeliverOutcome {
  const city = here(game)
  const order = city.orders[index]
  const { board, held } = collect(city.board, order.wants)
  if (!held.every(Boolean)) return { result: 'notReady', game }
  const earned = rewardOf(order)
  const xp = xpOf(order)
  const next = withOrders(game.currentCity, city.orders.map((other, i) => (i === index ? null : other)), city.orderSeed, city.levels, [order])
  const { game: leveled, levelUp } = gainXp({ ...withCity(game, { board, ...next }), coins: game.coins + earned }, xp, now)
  return { result: 'delivered', earned, xp, levelUp, game: leveled }
}

export type SellOutcome = { result: 'sold'; game: Game; price: number } | { result: 'refused'; game: Game }

// Sells an item off the board for sellPrice and keeps it as the one buyBack can return.
// Generators and empty cells can't be sold.
export function sell(game: Game, at: Cell): SellOutcome {
  const { board } = here(game)
  const piece = board[at]
  if (piece?.kind !== 'item') return { result: 'refused', game }
  const price = sellPrice(piece)
  return { result: 'sold', price, game: { ...withCity(game, { board: put(board, [at, null]), sold: piece }), coins: game.coins + price } }
}

export type BuyBackOutcome = { result: 'boughtBack'; game: Game; at: Cell } | { result: 'nothingSold' | 'short' | 'full'; game: Game }

// Buys the last sold item back for what it sold for, into the first empty cell in reading order.
export function buyBack(game: Game): BuyBackOutcome {
  const { board, sold } = here(game)
  if (!sold) return { result: 'nothingSold', game }
  const price = sellPrice(sold)
  if (game.coins < price) return { result: 'short', game }
  const at = board.indexOf(null)
  if (at === -1) return { result: 'full', game }
  return { result: 'boughtBack', at: at as Cell, game: { ...withCity(game, { board: put(board, [at as Cell, sold]), sold: null }), coins: game.coins - price } }
}

export type TravelOutcome = { result: 'travelled'; game: Game } | { result: 'locked'; game: Game }

// Takes her to `city` once she has reached its first level. Every city keeps its own state, so
// she finds a board as she left it.
export function travel(game: Game, city: CityId): TravelOutcome {
  if (!isOpen(city, game.player.level)) return { result: 'locked', game }
  return { result: 'travelled', game: { ...game, currentCity: city } }
}

// Where a city stands on her route: the one she is in, one whose levels she has passed, one
// open to her, or one she hasn't reached.
export type RouteState = 'current' | 'done' | 'open' | 'locked'

export function routeState(game: Game, city: CityId): RouteState {
  if (city === game.currentCity) return 'current'
  if (!isOpen(city, game.player.level)) return 'locked'
  const { start, levels } = spanOf(city)
  return game.player.level >= start + levels ? 'done' : 'open'
}

// What she has in front of her in `city`: each item on its board and every level of each of
// its generators up to its own.
export function present(city: CityId, state: CityState): readonly EntryKey[] {
  const items = state.board.flatMap((piece) => (piece?.kind === 'item' ? [keyOf(piece)] : []))
  const tiers = generatorsOf(city).flatMap((id) =>
    GENERATOR_LEVELS.filter((level) => level <= levelOf(state.levels, id)).map((level) => keyOf({ kind: 'generator', id, level })),
  )
  return [...items, ...tiers]
}

// Finds whatever in the city she is in is new to the 美食图鉴 and pays for it, as of `now` for
// the 体力. Run after every change that can make something: a spawn, a merge, an upgrade, and
// arriving in a city. With nothing new it returns the same game.
export function discover(game: Game, now: number): { game: Game; finds: readonly Find[] } {
  const { found, finds } = record(game.found, present(game.currentCity, here(game)))
  if (finds.length === 0) return { game, finds }
  const { coins, energy } = totalOf(finds)
  return { finds, game: { ...game, found, coins: game.coins + coins, energy: energy > 0 ? gain(game.energy, energy, now) : game.energy } }
}

// How the 美食图鉴 shows an entry: found, still to find, or out of reach for now. Everything of
// a city she hasn't reached is out of reach. Otherwise an item is out of reach above its chain's
// cap in its city, and a generator level before the player level that unlocks it.
export type EntryState = 'found' | 'unknown' | 'locked'

export function entryState(game: Game, entry: Entry): EntryState {
  if (game.found.has(keyOf(entry))) return 'found'
  const city = cityOfEntry(entry)
  if (!isOpen(city, game.player.level)) return 'locked'
  const locked =
    entry.kind === 'item' ? entry.level > capOf(entry.chain, game.cities[city].levels) : game.player.level < unlockLevel(entry.id, entry.level)
  return locked ? 'locked' : 'unknown'
}

function steps(a: Cell, b: Cell): number {
  return Math.abs((a % COLS) - (b % COLS)) + Math.abs(Math.floor(a / COLS) - Math.floor(b / COLS))
}

function put(board: Board, ...changes: readonly (readonly [Cell, Piece | null])[]): Board {
  const next = board.slice()
  for (const [at, piece] of changes) next[at] = piece
  return next
}

export type Placement = readonly [col: number, row: number, piece: Piece]

export function boardFrom(placements: readonly Placement[]): Board {
  return put(
    Array.from({ length: COLS * ROWS }, () => null),
    ...placements.map(([col, row, piece]) => [cell(col, row), piece] as const),
  )
}

// How every city starts: its first generator left of centre and its second right, with room
// around them, and a few items to merge right away. Each chain has a level-1 pair, and the item
// that pair makes has a partner waiting. The first orders teach the loop, each the size of its
// slot: the second chain's level 2 is on the board already; the board holds just what the first
// chain's level 3 needs, so the next coins come from two merges; the second chain's level 3
// takes a merge and a couple of taps; and the first chain's level 4 is the first big goal.
export function startingCity(city: CityId): CityState {
  const [left, right] = generatorsOf(city)
  const [a, b] = [generators[left].makes, generators[right].makes]
  return {
    board: boardFrom([
      [1, 4, generator(left)],
      [5, 4, generator(right)],
      [2, 1, item(a, 1)],
      [4, 7, item(a, 1)],
      [0, 7, item(a, 2)],
      [4, 1, item(b, 1)],
      [2, 7, item(b, 1)],
      [6, 1, item(b, 2)],
    ]),
    sold: null,
    orders: [orderOf([item(b, 2)]), orderOf([item(a, 3)]), orderOf([item(b, 3)]), orderOf([item(a, 4)])],
    orderSeed: 1,
    levels: { [left]: 1, [right]: 1 },
    spawnSeed: 1,
  }
}

const firstCity = CITY_IDS[0]
const startingCities = Object.fromEntries(CITY_IDS.map((city) => [city, startingCity(city)])) as Record<CityId, CityState>

// A new game starts in the first city, with every later city's start waiting for her arrival.
export const startingGame: Game = {
  currentCity: firstCity,
  cities: startingCities,
  coins: 0,
  energy: fullEnergy,
  player: { level: 1, xp: 0 },
  // The first city's starting items and each of its generators' first level.
  found: new Set(present(firstCity, startingCities[firstCity])),
}
