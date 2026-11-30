import { describe, expect, test } from 'vitest'
import { boardFrom, cell, drop, levelOf, startingBoard, type Board } from './model.ts'

const a = cell(0, 0)
const b = cell(3, 4)

describe('drop', () => {
  test('two identical items merge into one item a level up at the target', () => {
    const board = boardFrom([
      [0, 0, 'rice', 1],
      [3, 4, 'rice', 1],
    ])

    const { board: next, result } = drop(board, a, b)

    expect(result).toBe('merged')
    expect(next[b]).toEqual({ chain: 'rice', level: 2 })
    expect(levelOf(next[b]!)).toEqual({ emoji: '🍚', name: '米饭' })
    expect(next[a]).toBeNull()
  })

  test('an item dropped on an empty cell moves there', () => {
    const board = boardFrom([[0, 0, 'fish', 2]])

    const { board: next, result } = drop(board, a, b)

    expect(result).toBe('moved')
    expect(next[b]).toEqual({ chain: 'fish', level: 2 })
    expect(next[a]).toBeNull()
  })

  test.each([
    ['different chains', 'rice', 1, 'fish', 1],
    ['same chain, different levels', 'rice', 1, 'rice', 2],
  ] as const)('items from %s swap places', (_, fromChain, fromLevel, toChain, toLevel) => {
    const board = boardFrom([
      [0, 0, fromChain, fromLevel],
      [3, 4, toChain, toLevel],
    ])

    const { board: next, result } = drop(board, a, b)

    expect(result).toBe('swapped')
    expect(next[a]).toEqual({ chain: toChain, level: toLevel })
    expect(next[b]).toEqual({ chain: fromChain, level: fromLevel })
  })

  test('two identical items at the top of their chain swap instead of merging', () => {
    const board = boardFrom([
      [0, 0, 'fish', 3],
      [3, 4, 'fish', 3],
    ])

    const { board: next, result } = drop(board, a, b)

    expect(result).toBe('swapped')
    expect(next[a]).toEqual({ chain: 'fish', level: 3 })
    expect(next[b]).toEqual({ chain: 'fish', level: 3 })
  })

  test('dropping an item on its own cell changes nothing', () => {
    const board = boardFrom([[0, 0, 'rice', 1]])

    const { board: next, result } = drop(board, a, a)

    expect(result).toBe('none')
    expect(next).toEqual(board)
  })

  test('dropping from an empty cell changes nothing', () => {
    const board = boardFrom([[3, 4, 'rice', 1]])

    const { board: next, result } = drop(board, a, b)

    expect(result).toBe('none')
    expect(next).toEqual(board)
  })

  test('the input board is left as it was', () => {
    const board = boardFrom([
      [0, 0, 'rice', 1],
      [3, 4, 'rice', 1],
    ])
    const before = structuredClone(board)

    drop(board, a, b)

    expect(board).toEqual(before)
  })
})

describe('starting board', () => {
  const count = (board: Board, chain: string, level: number) =>
    board.filter((item) => item?.chain === chain && item.level === level).length

  test.each([
    ['rice', 1],
    ['rice', 2],
    ['fish', 1],
    ['fish', 2],
  ] as const)('has a %s level %i pair to merge right away', (chain, level) => {
    expect(count(startingBoard, chain, level)).toBeGreaterThanOrEqual(2)
  })
})
