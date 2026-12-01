import { nextSeed, pick, seeded, step, type Rng } from '../random.ts'
import { chains, generatorLevels, generators, levelGift, xpToNext, type ChainId, type GeneratorId, type GeneratorLevel, type Gift, type Look } from './content.ts'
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

export const ORDER_COUNT = 3

// The player's level ⭐, from 1, and the XP earned toward the next one, from 0 up to
// xpToNext(level) - 1. Keeping the XP within the level means retuning the curve never takes a
// level away.
export type PlayerLevel = { readonly level: number; readonly xp: number }

// Everything the merge game keeps between visits.
export type Game = {
  readonly board: Board
  // The last item sold, which buyBack returns for the price it sold for.
  readonly sold: Item | null
  // A whole number, never below 0.
  readonly coins: number
  // ORDER_COUNT orders, no two the same.
  readonly orders: readonly Order[]
  // The seed the next order is drawn from, a whole number in [0, 2^32).
  readonly orderSeed: number
  // Each generator's level, which sets the odds in generatorLevels for what a tap makes.
  readonly levels: Readonly<Record<GeneratorId, GeneratorLevel>>
  // The random state the next tap on a generator rolls from, a whole number in [0, 2^32).
  readonly spawnSeed: number
  // 体力, which each generator tap that makes an item spends.
  readonly energy: Energy
  readonly player: PlayerLevel
}

export type DropResult = 'merged' | 'moved' | 'swapped' | 'none'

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

export function lookOf(piece: Piece): Look {
  return piece.kind === 'item' ? chains[piece.chain][piece.level - 1] : generators[piece.id]
}

// What `a` and `b` merge into: only two identical items below the top of their chain merge.
export function merged(a: Piece | null, b: Piece | null): Item | null {
  if (a?.kind !== 'item' || b?.kind !== 'item') return null
  if (a.chain !== b.chain || a.level !== b.level || a.level >= chains[a.chain].length) return null
  return item(a.chain, a.level + 1)
}

// Drops the piece at `from` onto `to`. The rules, in order:
//   same cell or nothing to drop -> none
//   `to` is empty                -> moved
//   the two pieces merge         -> merged into one item a level up at `to`
//   anything else                -> swapped
export function drop(board: Board, from: Cell, to: Cell): { board: Board; result: DropResult } {
  const moving = board[from]
  const target = board[to]
  if (from === to || moving === null) return { board, result: 'none' }
  if (target === null) return { board: put(board, [from, null], [to, moving]), result: 'moved' }
  const merge = merged(moving, target)
  if (merge) return { board: put(board, [from, null], [to, merge]), result: 'merged' }
  return { board: put(board, [from, target], [to, moving]), result: 'swapped' }
}

export type SpawnOutcome = { result: 'spawned'; game: Game; at: Cell; item: Item } | { result: 'full' | 'noEnergy'; game: Game }

// Puts an item of the generator's chain into the empty cell nearest the generator, by steps
// along rows and columns, for one 体力 as of `now`. Ties go to the cell that comes first in
// reading order. The item's level is rolled from spawnSeed with the odds of the generator's
// level. A full board, or no 体力, rolls and spends nothing.
export function spawn(game: Game, from: Cell, now: number): SpawnOutcome {
  const source = game.board[from]
  if (source?.kind !== 'generator') throw new Error(`no generator at cell ${from}`)
  let nearest: Cell | null = null
  for (let at = 0 as Cell; at < game.board.length; at++) {
    if (game.board[at] === null && (nearest === null || steps(from, at) < steps(from, nearest))) nearest = at
  }
  if (nearest === null) return { result: 'full', game }
  const energy = spend(game.energy, now)
  if (energy === null) return { result: 'noEnergy', game }
  const { value, next } = step(game.spawnSeed)
  const made = item(generators[source.id].makes, levelFor(generatorLevels[game.levels[source.id]].odds, value))
  return { result: 'spawned', at: nearest, item: made, game: { ...game, board: put(game.board, [nearest, made]), spawnSeed: next, energy } }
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
  | { result: 'notEnoughCoins'; game: Game; short: number }
  | { result: 'maxLevel'; game: Game }

// Raises a generator one level for the price in generatorLevels. `short` is how many more coins it needs.
export function upgrade(game: Game, id: GeneratorId): UpgradeOutcome {
  const level = game.levels[id]
  const price = generatorLevels[level].upgrade
  const next = nextLevel(level)
  if (price === null || next === null) return { result: 'maxLevel', game }
  if (game.coins < price) return { result: 'notEnoughCoins', game, short: price - game.coins }
  const levels = { ...game.levels }
  levels[id] = next
  return { result: 'upgraded', price, game: { ...game, coins: game.coins - price, levels } }
}

// The level after `level`, or null at the top, where generatorLevels has no upgrade price.
export function nextLevel(level: GeneratorLevel): GeneratorLevel | null {
  return generatorLevels[level].upgrade === null ? null : ((level + 1) as GeneratorLevel)
}

export function valueOf(item: Item): number {
  return chains[item.chain][item.level - 1].value
}

// An order pays its items' value and a fifth more.
export function rewardOf(order: Order): number {
  return Math.round(order.wants.reduce((sum, want) => sum + valueOf(want), 0) * 1.2)
}

// An order's XP is the number of merges its items took from level 1: 1 for a 🍚, 3 for a 🍙,
// 7 for a 🍣. So it counts the work an order asks for, while merging itself pays nothing.
export function xpOf(order: Order): number {
  return order.wants.reduce((sum, want) => sum + 2 ** (want.level - 1) - 1, 0)
}

// Selling pays half an item's value, rounded up, so even a 🌾 pays 1.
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

// Wanted levels: mostly 2 and 3, sometimes 4. Never 1, which is a single tap.
const WANTED_LEVELS = [2, 2, 2, 3, 3, 3, 4] as const
const TWO_ITEMS = 0.3

// Draws an order unlike any in `avoid`, so two cards on screen never ask for the same thing.
export function drawOrder(rng: Rng, avoid: readonly Order[] = []): Order {
  for (;;) {
    const order = orderOf(rng() < TWO_ITEMS ? [drawWant(rng), drawWant(rng)] : [drawWant(rng)])
    if (!avoid.some((other) => sameOrder(other, order))) return order
  }
}

function drawWant(rng: Rng): Item {
  const chain = pick(Object.keys(chains) as ChainId[], rng)
  return item(chain, pick(WANTED_LEVELS.filter((level) => level <= chains[chain].length), rng))
}

// Lists the wants by chain then level, so equal orders compare equal.
export function orderOf(wants: readonly [Item] | readonly [Item, Item]): Order {
  const key = (want: Item) => `${want.chain}:${want.level}`
  return { wants: wants.length === 2 && key(wants[1]) < key(wants[0]) ? [wants[1], wants[0]] : wants }
}

export function sameOrder(a: Order, b: Order): boolean {
  return a.wants.length === b.wants.length && a.wants.every((want, i) => want.chain === b.wants[i].chain && want.level === b.wants[i].level)
}

// Fills each empty slot with an order drawn from `seed`, unlike every other order on the
// list and in `avoid`. With no empty slot the seed is left as it is.
export function withOrders(slots: readonly (Order | null)[], seed: number, avoid: readonly Order[] = []): { orders: readonly Order[]; orderSeed: number } {
  const kept = slots.filter((slot) => slot !== null)
  if (kept.length === slots.length) return { orders: kept, orderSeed: seed }
  const rng = seeded(seed)
  const orders: Order[] = []
  for (const slot of slots) orders.push(slot ?? drawOrder(rng, [...avoid, ...kept, ...orders]))
  return { orders, orderSeed: nextSeed(rng) }
}

// The level reached and the gifts of every level passed on the way, added up.
export type LevelUp = { readonly level: number; readonly gift: Gift }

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
  return {
    game: { ...game, player, coins: game.coins + coins, energy: gain(game.energy, energy, now) },
    levelUp: { level, gift: { energy, coins } },
  }
}

export type DeliverOutcome =
  | { result: 'delivered'; game: Game; earned: number; xp: number; levelUp: LevelUp | null }
  | { result: 'notReady'; game: Game }

// Hands over a ready order: its items leave the board, its reward joins the coins, its XP goes
// toward the next level, and a new order unlike the other cards, and unlike the one just
// delivered, takes its place.
export function deliver(game: Game, index: number, now: number): DeliverOutcome {
  const order = game.orders[index]
  const { board, held } = collect(game.board, order.wants)
  if (!held.every(Boolean)) return { result: 'notReady', game }
  const earned = rewardOf(order)
  const xp = xpOf(order)
  const next = withOrders(game.orders.map((other, i) => (i === index ? null : other)), game.orderSeed, [order])
  const { game: leveled, levelUp } = gainXp({ ...game, board, coins: game.coins + earned, ...next }, xp, now)
  return { result: 'delivered', earned, xp, levelUp, game: leveled }
}

export type SellOutcome = { result: 'sold'; game: Game; price: number } | { result: 'refused'; game: Game }

// Sells an item off the board for sellPrice and keeps it as the one buyBack can return.
// Generators and empty cells can't be sold.
export function sell(game: Game, at: Cell): SellOutcome {
  const piece = game.board[at]
  if (piece?.kind !== 'item') return { result: 'refused', game }
  const price = sellPrice(piece)
  return { result: 'sold', price, game: { ...game, board: put(game.board, [at, null]), sold: piece, coins: game.coins + price } }
}

export type BuyBackOutcome = { result: 'boughtBack'; game: Game; at: Cell } | { result: 'nothingSold' | 'short' | 'full'; game: Game }

// Buys the last sold item back for what it sold for, into the first empty cell in reading order.
export function buyBack(game: Game): BuyBackOutcome {
  const { sold } = game
  if (!sold) return { result: 'nothingSold', game }
  const price = sellPrice(sold)
  if (game.coins < price) return { result: 'short', game }
  const at = game.board.indexOf(null)
  if (at === -1) return { result: 'full', game }
  return { result: 'boughtBack', at: at as Cell, game: { ...game, board: put(game.board, [at as Cell, sold]), sold: null, coins: game.coins - price } }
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

// Both generators with room around them, and a few items to merge right away:
// each chain has a level-1 pair, and the item that pair makes has a partner waiting.
export const startingBoard: Board = boardFrom([
  [1, 4, generator('riceBasket')],
  [5, 4, generator('fishingRod')],
  [2, 1, item('rice', 1)],
  [4, 7, item('rice', 1)],
  [0, 7, item('rice', 2)],
  [4, 1, item('fish', 1)],
  [2, 7, item('fish', 1)],
  [6, 1, item('fish', 2)],
])

// The first orders teach the loop: 🍥 is ready at once, and the starting board holds just
// what 🍙 and 🍚🍚 need, so the first coins come from a merge or two.
export const startingGame: Game = {
  board: startingBoard,
  sold: null,
  coins: 0,
  orders: [orderOf([item('rice', 3)]), orderOf([item('fish', 2)]), orderOf([item('rice', 2), item('rice', 2)])],
  orderSeed: 1,
  levels: { riceBasket: 1, fishingRod: 1 },
  spawnSeed: 1,
  energy: fullEnergy,
  player: { level: 1, xp: 0 },
}
