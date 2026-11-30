import { describe, expect, test } from 'vitest'
import { COLS, ROWS, boardFrom, cell, drop, generator, item, lookOf, recycle, restore, spawn, startingBoard, type Board, type Piece } from './model.ts'

const a = cell(0, 0)
const b = cell(3, 4)

// Every cell taken: `at` holds the given piece and the rest hold 🐟.
function fullBoard(at: { col: number; row: number }, piece: Piece): Board {
  return boardFrom(
    Array.from({ length: COLS * ROWS }, (_, i) => {
      const col = i % COLS
      const row = Math.floor(i / COLS)
      return [col, row, col === at.col && row === at.row ? piece : item('fish', 1)] as const
    }),
  )
}

describe('drop', () => {
  test('two identical items merge into one item a level up at the target', () => {
    const board = boardFrom([
      [0, 0, item('rice', 1)],
      [3, 4, item('rice', 1)],
    ])

    const { board: next, result } = drop(board, a, b)

    expect(result).toBe('merged')
    expect(next[b]).toEqual({ kind: 'item', chain: 'rice', level: 2 })
    expect(lookOf(next[b]!)).toEqual({ emoji: '🍚', name: '米饭' })
    expect(next[a]).toBeNull()
  })

  test('an item dropped on an empty cell moves there', () => {
    const board = boardFrom([[0, 0, item('fish', 2)]])

    const { board: next, result } = drop(board, a, b)

    expect(result).toBe('moved')
    expect(next[b]).toEqual({ kind: 'item', chain: 'fish', level: 2 })
    expect(next[a]).toBeNull()
  })

  test.each([
    ['different chains', 'rice', 1, 'fish', 1],
    ['same chain, different levels', 'rice', 1, 'rice', 2],
  ] as const)('items from %s swap places', (_, fromChain, fromLevel, toChain, toLevel) => {
    const board = boardFrom([
      [0, 0, item(fromChain, fromLevel)],
      [3, 4, item(toChain, toLevel)],
    ])

    const { board: next, result } = drop(board, a, b)

    expect(result).toBe('swapped')
    expect(next[a]).toEqual({ kind: 'item', chain: toChain, level: toLevel })
    expect(next[b]).toEqual({ kind: 'item', chain: fromChain, level: fromLevel })
  })

  test('two identical items at the top of their chain swap instead of merging', () => {
    const board = boardFrom([
      [0, 0, item('fish', 3)],
      [3, 4, item('fish', 3)],
    ])

    const { board: next, result } = drop(board, a, b)

    expect(result).toBe('swapped')
    expect(next[a]).toEqual({ kind: 'item', chain: 'fish', level: 3 })
    expect(next[b]).toEqual({ kind: 'item', chain: 'fish', level: 3 })
  })

  test('a generator dropped on an empty cell moves there', () => {
    const board = boardFrom([[0, 0, generator('riceBasket')]])

    const { board: next, result } = drop(board, a, b)

    expect(result).toBe('moved')
    expect(next[b]).toEqual({ kind: 'generator', id: 'riceBasket' })
    expect(next[a]).toBeNull()
  })

  test.each([
    ['an identical generator', generator('riceBasket')],
    ['another generator', generator('fishingRod')],
    ['an item', item('rice', 1)],
  ] as const)('a generator dropped on %s swaps places and never merges', (_, other) => {
    const board = boardFrom([
      [0, 0, generator('riceBasket')],
      [3, 4, other],
    ])

    const { board: next, result } = drop(board, a, b)

    expect(result).toBe('swapped')
    expect(next[a]).toEqual(other)
    expect(next[b]).toEqual({ kind: 'generator', id: 'riceBasket' })
  })

  test('an item dropped on a generator swaps places with it', () => {
    const board = boardFrom([
      [0, 0, item('rice', 1)],
      [3, 4, generator('riceBasket')],
    ])

    const { board: next, result } = drop(board, a, b)

    expect(result).toBe('swapped')
    expect(next[a]).toEqual({ kind: 'generator', id: 'riceBasket' })
    expect(next[b]).toEqual({ kind: 'item', chain: 'rice', level: 1 })
  })

  test('dropping a piece on its own cell changes nothing', () => {
    const board = boardFrom([[0, 0, item('rice', 1)]])

    const { board: next, result } = drop(board, a, a)

    expect(result).toBe('none')
    expect(next).toEqual(board)
  })

  test('dropping from an empty cell changes nothing', () => {
    const board = boardFrom([[3, 4, item('rice', 1)]])

    const { board: next, result } = drop(board, a, b)

    expect(result).toBe('none')
    expect(next).toEqual(board)
  })

  test('the input board is left as it was', () => {
    const board = boardFrom([
      [0, 0, item('rice', 1)],
      [3, 4, item('rice', 1)],
    ])
    const before = structuredClone(board)

    drop(board, a, b)

    expect(board).toEqual(before)
  })
})

describe('spawn', () => {
  test('a generator makes a level-1 item of its chain in an empty neighbouring cell', () => {
    const board = boardFrom([[3, 4, generator('fishingRod')]])

    const outcome = spawn(board, b)

    expect(outcome).toMatchObject({ result: 'spawned', at: cell(3, 3) })
    expect(outcome.board[cell(3, 3)]).toEqual({ kind: 'item', chain: 'fish', level: 1 })
    expect(outcome.board[b]).toEqual({ kind: 'generator', id: 'fishingRod' })
  })

  test('ties between equally near cells go to the one first in reading order', () => {
    // The cells above and to the left are taken, so the nearest free ones are right (4,4)
    // and below (3,5). (4,4) comes first reading left to right, top to bottom.
    const board = boardFrom([
      [3, 4, generator('riceBasket')],
      [3, 3, item('fish', 1)],
      [2, 4, item('fish', 1)],
    ])

    expect(spawn(board, b)).toMatchObject({ result: 'spawned', at: cell(4, 4) })
  })

  test('a cell one step along a row or column beats a diagonal one', () => {
    // Every neighbour but (3,5) is taken: the diagonals are two steps away, (3,5) is one.
    const board = boardFrom([
      [3, 4, generator('riceBasket')],
      [3, 3, item('fish', 1)],
      [2, 4, item('fish', 1)],
      [4, 4, item('fish', 1)],
    ])

    expect(spawn(board, b)).toMatchObject({ result: 'spawned', at: cell(3, 5) })
  })

  test('when the neighbours are full it reaches further out', () => {
    // The generator sits in the top-left corner and its two neighbours are taken.
    // The three cells two steps away are (2,0), (1,1), (0,2); (2,0) is first in reading order.
    const board = boardFrom([
      [0, 0, generator('riceBasket')],
      [1, 0, item('fish', 1)],
      [0, 1, item('fish', 1)],
    ])

    expect(spawn(board, a)).toMatchObject({ result: 'spawned', at: cell(2, 0) })
  })

  test('a full board reports full and changes nothing', () => {
    const board = fullBoard({ col: 3, row: 4 }, generator('riceBasket'))

    const outcome = spawn(board, b)

    expect(outcome.result).toBe('full')
    expect(outcome.board).toEqual(board)
  })

  test('spawning leaves the input board as it was', () => {
    const board = boardFrom([[3, 4, generator('riceBasket')]])
    const before = structuredClone(board)

    spawn(board, b)

    expect(board).toEqual(before)
  })
})

describe('recycle', () => {
  test('takes an item off the board and hands it back', () => {
    const board = boardFrom([
      [3, 4, item('rice', 2)],
      [0, 0, item('fish', 1)],
    ])

    const outcome = recycle(board, b)

    expect(outcome).toMatchObject({ result: 'recycled', item: { kind: 'item', chain: 'rice', level: 2 } })
    expect(outcome.board[b]).toBeNull()
    expect(outcome.board[a]).toEqual({ kind: 'item', chain: 'fish', level: 1 })
  })

  test('refuses a generator and leaves it on the board', () => {
    const board = boardFrom([[3, 4, generator('fishingRod')]])

    const outcome = recycle(board, b)

    expect(outcome.result).toBe('refused')
    expect(outcome.board).toEqual(board)
  })

  test('refuses an empty cell', () => {
    const board = boardFrom([[0, 0, item('rice', 1)]])

    const outcome = recycle(board, b)

    expect(outcome.result).toBe('refused')
    expect(outcome.board).toEqual(board)
  })

  test('leaves the input board as it was', () => {
    const board = boardFrom([[3, 4, item('rice', 1)]])
    const before = structuredClone(board)

    recycle(board, b)

    expect(board).toEqual(before)
  })
})

describe('restore', () => {
  test('puts the item into the first empty cell in reading order', () => {
    // The top row's first two cells are taken, so the first empty cell is (2,0).
    const board = boardFrom([
      [0, 0, generator('riceBasket')],
      [1, 0, item('fish', 1)],
      [3, 4, item('rice', 1)],
    ])

    const outcome = restore(board, item('rice', 3))

    expect(outcome).toMatchObject({ result: 'restored', at: cell(2, 0) })
    expect(outcome.board[cell(2, 0)]).toEqual({ kind: 'item', chain: 'rice', level: 3 })
    expect(outcome.board.filter((piece) => piece !== null)).toHaveLength(4)
  })

  test('a recycled item comes back after a round trip', () => {
    const board = boardFrom([[3, 4, item('fish', 2)]])

    const recycled = recycle(board, b)
    if (recycled.result !== 'recycled') throw new Error('expected the item to be recycled')
    const restored = restore(recycled.board, recycled.item)

    expect(restored.board.filter((piece) => piece !== null)).toEqual([{ kind: 'item', chain: 'fish', level: 2 }])
  })

  test('reports full on a full board and changes nothing', () => {
    const board = fullBoard({ col: 0, row: 0 }, generator('riceBasket'))

    const outcome = restore(board, item('rice', 1))

    expect(outcome.result).toBe('full')
    expect(outcome.board).toEqual(board)
  })

  test('leaves the input board as it was', () => {
    const board = boardFrom([[0, 0, item('fish', 1)]])
    const before = structuredClone(board)

    restore(board, item('rice', 1))

    expect(board).toEqual(before)
  })
})

describe('starting board', () => {
  const items = (board: Board) => board.filter((piece) => piece?.kind === 'item')

  test('holds one of each generator', () => {
    const ids = startingBoard.flatMap((piece) => (piece?.kind === 'generator' ? [piece.id] : []))
    expect(ids.toSorted()).toEqual(['fishingRod', 'riceBasket'])
  })

  test('starts with a handful of items so the generators are the main source', () => {
    expect(items(startingBoard).length).toBeLessThanOrEqual(6)
  })

  test.each(['rice', 'fish'] as const)('has a level-1 %s pair to merge right away', (chain) => {
    expect(items(startingBoard).filter((piece) => piece.chain === chain && piece.level === 1).length).toBeGreaterThanOrEqual(2)
  })
})
