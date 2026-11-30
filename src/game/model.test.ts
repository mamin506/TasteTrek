import { describe, expect, test } from 'vitest'
import { boardFrom, cell, drop, generator, item, lookOf, startingBoard, type Board } from './model.ts'

const a = cell(0, 0)
const b = cell(3, 4)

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
