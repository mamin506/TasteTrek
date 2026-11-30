import { chains, type ChainId, type Level } from './content.ts'

export const COLS = 7
export const ROWS = 9

// Levels count from 1, the first entry of the item's chain.
export type Item = { readonly chain: ChainId; readonly level: number }

// A cell is its index in row-major order: row * COLS + col.
export type Cell = number & { readonly __brand: 'Cell' }

export type Board = readonly (Item | null)[]

export type DropResult = 'merged' | 'moved' | 'swapped' | 'none'

export function cell(col: number, row: number): Cell {
  if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || col >= COLS || row < 0 || row >= ROWS) {
    throw new RangeError(`no cell at column ${col}, row ${row}`)
  }
  return (row * COLS + col) as Cell
}

export function levelOf(item: Item): Level {
  return chains[item.chain][item.level - 1]
}

export function canMerge(a: Item | null, b: Item | null): boolean {
  return a !== null && b !== null && a.chain === b.chain && a.level === b.level && a.level < chains[a.chain].length
}

// Drops the item at `from` onto `to`. The rules, in order:
//   same cell or nothing to drop    -> none
//   `to` is empty                   -> moved
//   identical items below max level -> merged into one item a level up at `to`
//   anything else                   -> swapped
export function drop(board: Board, from: Cell, to: Cell): { board: Board; result: DropResult } {
  const moving = board[from]
  const target = board[to]
  if (from === to || moving === null) return { board, result: 'none' }
  if (target === null) return { board: place(board, from, null, to, moving), result: 'moved' }
  if (canMerge(moving, target)) {
    return { board: place(board, from, null, to, { chain: moving.chain, level: moving.level + 1 }), result: 'merged' }
  }
  return { board: place(board, from, target, to, moving), result: 'swapped' }
}

function place(board: Board, from: Cell, atFrom: Item | null, to: Cell, atTo: Item | null): Board {
  const next = board.slice()
  next[from] = atFrom
  next[to] = atTo
  return next
}

export type Placement = readonly [col: number, row: number, chain: ChainId, level: number]

export function boardFrom(placements: readonly Placement[]): Board {
  const board: (Item | null)[] = Array.from({ length: COLS * ROWS }, () => null)
  for (const [col, row, chain, level] of placements) board[cell(col, row)] = { chain, level }
  return board
}

// Fourteen items that cascade: four of each level-1 item merge into two, which join
// the two level-2 items already on the board, and so on up the chain.
export const startingBoard: Board = boardFrom([
  [1, 1, 'rice', 1],
  [5, 3, 'rice', 1],
  [2, 6, 'rice', 1],
  [4, 7, 'rice', 1],
  [3, 2, 'rice', 2],
  [0, 5, 'rice', 2],
  [6, 6, 'rice', 3],
  [5, 1, 'fish', 1],
  [0, 3, 'fish', 1],
  [3, 4, 'fish', 1],
  [1, 7, 'fish', 1],
  [2, 3, 'fish', 2],
  [4, 5, 'fish', 2],
  [6, 4, 'fish', 3],
])
