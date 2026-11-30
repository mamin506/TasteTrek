import { describe, expect, test } from 'vitest'
import { seeded } from '../random.ts'
import {
  COLS,
  ROWS,
  boardFrom,
  buyBack,
  cell,
  deliver,
  drawOrder,
  drop,
  generator,
  isReady,
  item,
  lookOf,
  orderOf,
  rewardOf,
  sell,
  sellPrice,
  spawn,
  startingBoard,
  startingGame,
  type Board,
  type Game,
  type Piece,
} from './model.ts'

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
    expect(lookOf(next[b]!)).toMatchObject({ emoji: '🍚', name: '米饭' })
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

// A game on `board` with the starting orders, `coins`, and nothing sold.
const gameOn = (board: Board, coins = 0): Game => ({ ...startingGame, board, coins })

describe('sell', () => {
  test('takes an item off the board, pays its sell price, and keeps it for buying back', () => {
    const board = boardFrom([
      [3, 4, item('rice', 3)],
      [0, 0, item('fish', 1)],
    ])

    const outcome = sell(gameOn(board, 5), b)

    expect(outcome).toMatchObject({ result: 'sold', price: 4 })
    expect(outcome.game.coins).toBe(9)
    expect(outcome.game.sold).toEqual(item('rice', 3))
    expect(outcome.game.board[b]).toBeNull()
    expect(outcome.game.board[a]).toEqual(item('fish', 1))
  })

  test('a 🌾 sells for 1', () => {
    expect(sell(gameOn(boardFrom([[3, 4, item('rice', 1)]])), b)).toMatchObject({ result: 'sold', price: 1, game: { coins: 1 } })
  })

  test('selling another item replaces the one kept for buying back', () => {
    const board = boardFrom([
      [3, 4, item('rice', 2)],
      [0, 0, item('fish', 2)],
    ])
    const first = sell(gameOn(board), b)

    const second = sell(first.game, a)

    expect(second.game.sold).toEqual(item('fish', 2))
    expect(second.game.coins).toBe(4)
  })

  test.each([
    ['a generator', generator('fishingRod')],
    ['an empty cell', null],
  ] as const)('refuses %s and changes nothing', (_, piece) => {
    const game = gameOn(boardFrom(piece ? [[3, 4, piece]] : []), 3)

    const outcome = sell(game, b)

    expect(outcome.result).toBe('refused')
    expect(outcome.game).toEqual(game)
  })

  test('leaves the input game as it was', () => {
    const game = gameOn(boardFrom([[3, 4, item('rice', 1)]]))
    const before = structuredClone(game)

    sell(game, b)

    expect(game).toEqual(before)
  })
})

describe('buyBack', () => {
  test('selling then buying back leaves the coins as they were and the item in the first empty cell', () => {
    // The top row's first two cells are taken, so the first empty cell is (2,0).
    const board = boardFrom([
      [0, 0, generator('riceBasket')],
      [1, 0, item('fish', 1)],
      [3, 4, item('rice', 4)],
    ])
    const sold = sell(gameOn(board, 7), b)

    const outcome = buyBack(sold.game)

    expect(outcome).toMatchObject({ result: 'boughtBack', at: cell(2, 0) })
    expect(outcome.game.coins).toBe(7)
    expect(outcome.game.sold).toBeNull()
    expect(outcome.game.board[cell(2, 0)]).toEqual(item('rice', 4))
    expect(outcome.game.board.filter((piece) => piece !== null)).toHaveLength(3)
  })

  test('with nothing sold, changes nothing', () => {
    const game = gameOn(startingBoard, 3)

    expect(buyBack(game)).toEqual({ result: 'nothingSold', game })
  })

  test('on a full board reports full and keeps the item and the coins', () => {
    const game = { ...gameOn(fullBoard({ col: 0, row: 0 }, generator('riceBasket')), 10), sold: item('rice', 3) }

    expect(buyBack(game)).toEqual({ result: 'full', game })
  })

  test('never leaves the coins below 0', () => {
    // 🍣 sold for 10; with only 9 coins left it can't be bought back.
    const game = { ...gameOn(boardFrom([]), 9), sold: item('rice', 4) }

    expect(buyBack(game)).toEqual({ result: 'short', game })
  })
})

describe('deliver', () => {
  const ready = orderOf([item('rice', 2), item('rice', 2)])
  const other = orderOf([item('fish', 3)])
  const third = orderOf([item('rice', 4)])
  const board = boardFrom([
    [6, 8, item('rice', 2)],
    [0, 0, generator('riceBasket')],
    [2, 3, item('rice', 2)],
    [4, 3, item('rice', 2)],
    [1, 1, item('fish', 3)],
  ])
  const game: Game = { board, sold: null, coins: 5, orders: [other, ready, third], orderSeed: 99 }

  test('takes the first wanted items in reading order and pays the reward', () => {
    const outcome = deliver(game, 1)

    expect(outcome).toMatchObject({ result: 'delivered', earned: rewardOf(ready) })
    expect(rewardOf(ready)).toBe(7)
    expect(outcome.game.coins).toBe(12)
    // The two 🍚 on row 3 go, the one on the last row stays, and nothing else moves.
    expect(outcome.game.board).toEqual(
      boardFrom([
        [6, 8, item('rice', 2)],
        [0, 0, generator('riceBasket')],
        [1, 1, item('fish', 3)],
      ]),
    )
  })

  test('a new order takes the delivered one\'s place, unlike every order before it', () => {
    const { game: next } = deliver(game, 1)

    expect(next.orders).toHaveLength(3)
    expect(next.orders[0]).toEqual(other)
    expect(next.orders[2]).toEqual(third)
    expect([other, ready, third]).not.toContainEqual(next.orders[1])
    expect(next.orderSeed).not.toBe(game.orderSeed)
  })

  test('delivering is reproducible from the same game', () => {
    expect(deliver(game, 1)).toEqual(deliver(game, 1))
  })

  test('an order the board cannot fill is not ready and changes nothing', () => {
    expect(deliver(game, 2)).toEqual({ result: 'notReady', game })
  })

  test('an order wanting two of an item the board holds once is not ready', () => {
    const one = { ...game, board: boardFrom([[0, 0, item('rice', 2)]]) }

    expect(deliver(one, 1)).toEqual({ result: 'notReady', game: one })
  })

  test('generators are never handed over', () => {
    const { game: next } = deliver(game, 0)

    expect(next.board[cell(0, 0)]).toEqual(generator('riceBasket'))
    expect(next.board[cell(1, 1)]).toBeNull()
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

describe('coin values', () => {
  test('an order pays its items plus a fifth, rounded', () => {
    // 🍙 is worth 8, 🍥 3, 🍣 20.
    expect(rewardOf(orderOf([item('rice', 3)]))).toBe(10)
    expect(rewardOf(orderOf([item('fish', 2)]))).toBe(4)
    expect(rewardOf(orderOf([item('rice', 3), item('fish', 2)]))).toBe(13)
    expect(rewardOf(orderOf([item('rice', 4), item('rice', 4)]))).toBe(48)
  })

  test('selling pays half the value rounded up, so every item pays at least 1', () => {
    expect([1, 2, 3, 4, 5].map((level) => sellPrice(item('rice', level)))).toEqual([1, 2, 4, 10, 25])
  })
})

describe('isReady', () => {
  test('an order is ready when the board holds every item it wants', () => {
    const board = boardFrom([
      [0, 0, item('rice', 3)],
      [5, 5, item('fish', 2)],
    ])

    expect(isReady(orderOf([item('rice', 3)]), board)).toBe(true)
    expect(isReady(orderOf([item('rice', 3), item('fish', 2)]), board)).toBe(true)
    expect(isReady(orderOf([item('rice', 3), item('fish', 3)]), board)).toBe(false)
    expect(isReady(orderOf([item('rice', 2)]), board)).toBe(false)
  })

  test('two of the same item need two on the board', () => {
    const order = orderOf([item('rice', 2), item('rice', 2)])
    const one = boardFrom([[0, 0, item('rice', 2)]])
    const two = boardFrom([
      [0, 0, item('rice', 2)],
      [6, 8, item('rice', 2)],
    ])

    expect(isReady(order, one)).toBe(false)
    expect(isReady(order, two)).toBe(true)
  })

  test('generators never count toward an order', () => {
    expect(isReady(orderOf([item('rice', 2)]), boardFrom([[0, 0, generator('riceBasket')]]))).toBe(false)
  })
})

describe('drawOrder', () => {
  const orders = (seed: number, count: number) => {
    const rng = seeded(seed)
    return Array.from({ length: count }, () => drawOrder(rng))
  }

  test('the same seed draws the same orders', () => {
    expect(orders(42, 50)).toEqual(orders(42, 50))
    expect(orders(42, 50)).not.toEqual(orders(43, 50))
  })

  test('asks for one or two items, never level 1 and never past the top of the chain', () => {
    const wants = orders(1, 2000).flatMap((order) => {
      expect([1, 2]).toContain(order.wants.length)
      return order.wants
    })

    for (const want of wants) {
      expect(want.level).toBeGreaterThanOrEqual(2)
      expect(want.level).toBeLessThanOrEqual(want.chain === 'fish' ? 3 : 5)
    }
    // Mostly 2 and 3, sometimes 4.
    const share = (level: number) => wants.filter((want) => want.level === level).length / wants.length
    expect(share(2) + share(3)).toBeGreaterThan(0.8)
    expect(share(4)).toBeGreaterThan(0.03)
    expect(new Set(wants.map((want) => want.chain))).toEqual(new Set(['rice', 'fish']))
  })

  test('never draws an order equal to one it must avoid, whatever order the wants come in', () => {
    const avoid = [orderOf([item('rice', 2)]), orderOf([item('fish', 2)]), orderOf([item('fish', 2), item('rice', 3)])]
    const rng = seeded(7)

    for (let i = 0; i < 500; i++) {
      const order = drawOrder(rng, avoid)
      expect(avoid).not.toContainEqual(order)
      expect(order).toEqual(orderOf(order.wants))
    }
  })
})

describe('starting game', () => {
  test('has no coins and three different orders, none wanting a level-1 item', () => {
    expect(startingGame.coins).toBe(0)
    expect(startingGame.orders).toHaveLength(3)
    expect(new Set(startingGame.orders.map((order) => JSON.stringify(order))).size).toBe(3)
    expect(startingGame.orders.flatMap((order) => order.wants).every((want) => want.level >= 2)).toBe(true)
  })
})
