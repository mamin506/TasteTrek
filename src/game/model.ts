import { pick, type Rng } from '../random.ts'
import { chains, generators, type ChainId, type GeneratorId, type Look } from './content.ts'

export const COLS = 7
export const ROWS = 9

// Levels count from 1, the first entry of the item's chain.
export type Item = { readonly kind: 'item'; readonly chain: ChainId; readonly level: number }
export type Generator = { readonly kind: 'generator'; readonly id: GeneratorId }
export type Piece = Item | Generator

// A cell is its index in row-major order: row * COLS + col.
export type Cell = number & { readonly __brand: 'Cell' }

export type Board = readonly (Piece | null)[]

// Everything the merge game keeps between visits: the board and the item in the recycle zone.
export type Game = { readonly board: Board; readonly recycled: Item | null }

// An order asks for one or two items, listed by chain then level, and pays rewardOf(order).
export type Order = { readonly wants: readonly [Item] | readonly [Item, Item] }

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

export type SpawnOutcome = { result: 'spawned'; board: Board; at: Cell } | { result: 'full'; board: Board }

// Puts a level-1 item of the generator's chain into the empty cell nearest the generator,
// by steps along rows and columns. Ties go to the cell that comes first in reading order.
export function spawn(board: Board, from: Cell): SpawnOutcome {
  const source = board[from]
  if (source?.kind !== 'generator') throw new Error(`no generator at cell ${from}`)
  let nearest: Cell | null = null
  for (let at = 0 as Cell; at < board.length; at++) {
    if (board[at] === null && (nearest === null || steps(from, at) < steps(from, nearest))) nearest = at
  }
  if (nearest === null) return { result: 'full', board }
  return { result: 'spawned', board: put(board, [nearest, item(generators[source.id].makes, 1)]), at: nearest }
}

export type RecycleOutcome = { result: 'recycled'; board: Board; item: Item } | { result: 'refused'; board: Board }

// Takes an item off the board. Generators and empty cells stay as they are.
export function recycle(board: Board, at: Cell): RecycleOutcome {
  const piece = board[at]
  if (piece?.kind !== 'item') return { result: 'refused', board }
  return { result: 'recycled', board: put(board, [at, null]), item: piece }
}

export type RestoreOutcome = { result: 'restored'; board: Board; at: Cell } | { result: 'full'; board: Board }

// Puts a recycled item back into the first empty cell in reading order.
export function restore(board: Board, recycled: Item): RestoreOutcome {
  const at = board.indexOf(null)
  if (at === -1) return { result: 'full', board }
  return { result: 'restored', board: put(board, [at as Cell, recycled]), at: at as Cell }
}

export function valueOf(item: Item): number {
  return chains[item.chain][item.level - 1].value
}

// An order pays its items' value and a fifth more.
export function rewardOf(order: Order): number {
  return Math.round(order.wants.reduce((sum, want) => sum + valueOf(want), 0) * 1.2)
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

function sameOrder(a: Order, b: Order): boolean {
  return a.wants.length === b.wants.length && a.wants.every((want, i) => want.chain === b.wants[i].chain && want.level === b.wants[i].level)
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

export const startingGame: Game = { board: startingBoard, recycled: null }
