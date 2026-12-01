import { nextSeed, pick, seeded, step, type Rng } from '../random.ts'
import {
  GENERATOR_LEVELS,
  ORDER_SLOTS,
  TWO_ITEMS,
  chains,
  generators,
  levelGift,
  levelRow,
  makerOf,
  nextLevel,
  orderLevels,
  unlockLevel,
  xpToNext,
  type ChainId,
  type GeneratorId,
  type GeneratorLevel,
  type Gift,
  type Look,
  type OrderSize,
} from './content.ts'
import { keyOf, record, totalOf, type Entry, type EntryKey, type Find } from './codex.ts'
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

// Each generator's level.
export type Levels = Readonly<Record<GeneratorId, GeneratorLevel>>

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
  // Each generator's level, which sets what a tap makes and how far its chain merges.
  readonly levels: Levels
  // The random state the next tap on a generator rolls from, a whole number in [0, 2^32).
  readonly spawnSeed: number
  // 体力, which each generator tap that makes an item spends.
  readonly energy: Energy
  readonly player: PlayerLevel
  // Every 美食图鉴 entry she has found: each item that has been on her board and each
  // generator level she has reached. It only grows.
  readonly found: ReadonlySet<EntryKey>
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
  return piece.kind === 'item' ? chains[piece.chain][piece.level - 1] : levelRow(piece.id, levels[piece.id])
}

// The highest item of `chain` that merging can reach with the generators at `levels`.
export function capOf(chain: ChainId, levels: Levels): number {
  const id = makerOf(chain)
  return levelRow(id, levels[id]).itemCap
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
  let level = levels[id]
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
  const made = item(generators[source.id].makes, levelFor(levelRow(source.id, game.levels[source.id]).odds, value))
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
  | { result: 'maxLevel'; game: Game }
  | { result: 'locked'; game: Game; playerLevel: number }
  | { result: 'notEnoughCoins'; game: Game; short: number }

// Raises a generator one level for that level's upgradePrice, once the player has reached the
// level that unlocks it. `playerLevel` is the level it needs, and `short` how many more coins.
export function upgrade(game: Game, id: GeneratorId): UpgradeOutcome {
  const next = nextLevel(game.levels[id])
  if (next === null) return { result: 'maxLevel', game }
  const playerLevel = unlockLevel(id, next)
  if (game.player.level < playerLevel) return { result: 'locked', game, playerLevel }
  const price = levelRow(id, next).upgradePrice
  if (game.coins < price) return { result: 'notEnoughCoins', game, short: price - game.coins }
  return { result: 'upgraded', price, game: { ...game, coins: game.coins - price, levels: { ...game.levels, [id]: next } } }
}

export function valueOf(item: Item): number {
  return chains[item.chain][item.level - 1].coinValue
}

// An order pays its items' value and a fifth more.
export function rewardOf(order: Order): number {
  return Math.round(order.wants.reduce((sum, want) => sum + valueOf(want), 0) * 1.2)
}

// An order's XP is the number of merges its items took from level 1: 1 for a level-2 item, 3
// for a level 3, 7 for a level 4. So it counts the work an order asks for, while merging itself pays nothing.
export function xpOf(order: Order): number {
  return order.wants.reduce((sum, want) => sum + 2 ** (want.level - 1) - 1, 0)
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

// Draws an order of `size` unlike any in `avoid`, so two cards on screen never ask for the same
// thing. Each want picks a chain, then a level that orderLevels gives for that chain's cap, so
// an order never asks for an item its generator can't merge to yet. An easy or medium order
// asks for two items TWO_ITEMS of the time.
export function drawOrder(rng: Rng, size: OrderSize, levels: Levels, avoid: readonly Order[] = []): Order {
  const want = () => {
    const chain = pick(Object.keys(chains) as ChainId[], rng)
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

// Fills each empty slot with an order of its slot's size, drawn from `seed` for the generators
// at `levels`, unlike every other order on the list and in `avoid`. With no empty slot the seed
// is left as it is.
export function withOrders(
  slots: readonly (Order | null)[],
  seed: number,
  levels: Levels,
  avoid: readonly Order[] = [],
): { orders: readonly Order[]; orderSeed: number } {
  const kept = slots.filter((slot) => slot !== null)
  if (kept.length === slots.length) return { orders: kept, orderSeed: seed }
  const rng = seeded(seed)
  const orders: Order[] = []
  for (const [i, slot] of slots.entries()) orders.push(slot ?? drawOrder(rng, ORDER_SLOTS[i], levels, [...avoid, ...kept, ...orders]))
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
// toward the next level, and a new order of the same size, unlike the other cards and unlike
// the one just delivered, takes its place.
export function deliver(game: Game, index: number, now: number): DeliverOutcome {
  const order = game.orders[index]
  const { board, held } = collect(game.board, order.wants)
  if (!held.every(Boolean)) return { result: 'notReady', game }
  const earned = rewardOf(order)
  const xp = xpOf(order)
  const next = withOrders(game.orders.map((other, i) => (i === index ? null : other)), game.orderSeed, game.levels, [order])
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

// What she has in front of her now: each item on the board and every level of each generator up to its own.
export function present(board: Board, levels: Levels): readonly EntryKey[] {
  const items = board.flatMap((piece) => (piece?.kind === 'item' ? [keyOf(piece)] : []))
  const tiers = (Object.keys(levels) as GeneratorId[]).flatMap((id) => GENERATOR_LEVELS.filter((level) => level <= levels[id]).map((level) => keyOf({ kind: 'generator', id, level })))
  return [...items, ...tiers]
}

// Finds whatever on the board or among the generator levels is new to the 美食图鉴 and pays
// for it, as of `now` for the 体力. Run after every change that can make something: a spawn, a
// merge, an upgrade. With nothing new it returns the same game.
export function discover(game: Game, now: number): { game: Game; finds: readonly Find[] } {
  const { found, finds } = record(game.found, present(game.board, game.levels))
  if (finds.length === 0) return { game, finds }
  const { coins, energy } = totalOf(finds)
  return { finds, game: { ...game, found, coins: game.coins + coins, energy: energy > 0 ? gain(game.energy, energy, now) : game.energy } }
}

// How the 美食图鉴 shows an entry: found, still to find, or out of reach for now. An item is out
// of reach above its chain's cap, and a generator level before the player level that unlocks it.
export type EntryState = 'found' | 'unknown' | 'locked'

export function entryState(game: Game, entry: Entry): EntryState {
  if (game.found.has(keyOf(entry))) return 'found'
  const locked = entry.kind === 'item' ? entry.level > capOf(entry.chain, game.levels) : game.player.level < unlockLevel(entry.id, entry.level)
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

// The first orders teach the loop, each the size of its slot: the 🐠 is on the board already,
// the board holds just what the 🍚 needs, so the next coins come from two merges, the 🍥 takes
// a merge and a couple of taps, and the 🍙 is the first big goal.
export const startingGame: Game = {
  board: startingBoard,
  sold: null,
  coins: 0,
  orders: [orderOf([item('fish', 2)]), orderOf([item('rice', 3)]), orderOf([item('fish', 3)]), orderOf([item('rice', 4)])],
  orderSeed: 1,
  levels: { riceBasket: 1, fishingRod: 1 },
  spawnSeed: 1,
  energy: fullEnergy,
  player: { level: 1, xp: 0 },
  // The starting board's items and each generator's first level.
  found: new Set(present(startingBoard, { riceBasket: 1, fishingRod: 1 })),
}
