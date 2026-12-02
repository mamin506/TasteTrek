import { describe, expect, test } from 'vitest'
import { seeded } from '../random.ts'
import {
  COLS,
  ORDER_COUNT,
  ROWS,
  boardFrom,
  buyBack,
  capOf,
  cell,
  deliver,
  drawOrder,
  drop,
  gainXp,
  generator,
  isReady,
  item,
  lookOf,
  mergeOf,
  orderOf,
  rewardOf,
  sell,
  sellPrice,
  spawn,
  here,
  routeState,
  startingCity,
  startingGame,
  travel,
  withBoard,
  upgrade,
  valueOf,
  withOrders,
  xpOf,
  type Board,
  type Cell,
  type CityState,
  type Game,
  type Levels,
  type Order,
  type Piece,
} from './model.ts'
import {
  COIN_VALUES,
  GENERATOR_LEVELS,
  ORDER_SLOTS,
  chains,
  chainsOf,
  cities,
  generators,
  generatorsOf,
  isOpen,
  levelGift,
  levelRow,
  orderLevels,
  playerLevelAt,
  spanOf,
  unlockLevel,
  xpToNext,
  type ChainId,
  type CityId,
  type GeneratorId,
  type GeneratorLevel,
  type OrderSize,
} from './content.ts'
import { MAX_ENERGY, REGEN_MS, pointsAt } from './energy.ts'

const NOW = 1_800_000_000_000
// Both generators at level 1, as in a new game, and both at the top.
const start: Levels = { riceBasket: 1, fishingRod: 1 }
const top: Levels = { riceBasket: 7, fishingRod: 7 }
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

    const { board: next, result } = drop(board, start, a, b)

    expect(result).toBe('merged')
    expect(next[b]).toEqual({ kind: 'item', chain: 'rice', level: 2 })
    expect(lookOf(next[b]!, start)).toMatchObject({ emoji: '🍘', name: '米粒', icon: '/art/tokyo/rice-2.svg' })
    expect(next[a]).toBeNull()
  })

  test('an item dropped on an empty cell moves there', () => {
    const board = boardFrom([[0, 0, item('fish', 2)]])

    const { board: next, result } = drop(board, start, a, b)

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

    const { board: next, result } = drop(board, start, a, b)

    expect(result).toBe('swapped')
    expect(next[a]).toEqual({ kind: 'item', chain: toChain, level: toLevel })
    expect(next[b]).toEqual({ kind: 'item', chain: fromChain, level: fromLevel })
  })

  test('two identical items at the top of their chain swap instead of merging', () => {
    const board = boardFrom([
      [0, 0, item('fish', 15)],
      [3, 4, item('fish', 15)],
    ])

    const { board: next, result } = drop(board, top, a, b)

    expect(result).toBe('swapped')
    expect(next[a]).toEqual({ kind: 'item', chain: 'fish', level: 15 })
    expect(next[b]).toEqual({ kind: 'item', chain: 'fish', level: 15 })
  })

  test('a generator dropped on an empty cell moves there', () => {
    const board = boardFrom([[0, 0, generator('riceBasket')]])

    const { board: next, result } = drop(board, start, a, b)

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

    const { board: next, result } = drop(board, start, a, b)

    expect(result).toBe('swapped')
    expect(next[a]).toEqual(other)
    expect(next[b]).toEqual({ kind: 'generator', id: 'riceBasket' })
  })

  test('an item dropped on a generator swaps places with it', () => {
    const board = boardFrom([
      [0, 0, item('rice', 1)],
      [3, 4, generator('riceBasket')],
    ])

    const { board: next, result } = drop(board, start, a, b)

    expect(result).toBe('swapped')
    expect(next[a]).toEqual({ kind: 'generator', id: 'riceBasket' })
    expect(next[b]).toEqual({ kind: 'item', chain: 'rice', level: 1 })
  })

  test('dropping a piece on its own cell changes nothing', () => {
    const board = boardFrom([[0, 0, item('rice', 1)]])

    const { board: next, result } = drop(board, start, a, a)

    expect(result).toBe('none')
    expect(next).toEqual(board)
  })

  test('dropping from an empty cell changes nothing', () => {
    const board = boardFrom([[3, 4, item('rice', 1)]])

    const { board: next, result } = drop(board, start, a, b)

    expect(result).toBe('none')
    expect(next).toEqual(board)
  })

  test('the input board is left as it was', () => {
    const board = boardFrom([
      [0, 0, item('rice', 1)],
      [3, 4, item('rice', 1)],
    ])
    const before = structuredClone(board)

    drop(board, start, a, b)

    expect(board).toEqual(before)
  })
})

describe('item lock', () => {
  const pair = (chain: ChainId, level: number) =>
    boardFrom([
      [0, 0, item(chain, level)],
      [3, 4, item(chain, level)],
    ])

  test('below the cap, two identical items merge', () => {
    // A level-1 rice basket lets rice merge up to level 5.
    const { board, result } = drop(pair('rice', 4), start, a, b)

    expect(result).toBe('merged')
    expect(board[b]).toEqual(item('rice', 5))
  })

  test('at the cap, two identical items stay where they are and name the generator level that unlocks them', () => {
    const board = pair('rice', 5)

    const outcome = drop(board, start, a, b)

    expect(outcome).toEqual({ result: 'locked', board, lock: { generator: 'riceBasket', level: 2 } })
  })

  test.each([
    [1, 5, 2],
    [2, 7, 3],
    [3, 9, 4],
    [4, 11, 5],
    [5, 13, 6],
    [6, 14, 7],
  ] as const)('a level-%i rod stops fish at level %i, and level %i lifts it', (level, cap, next) => {
    const levels: Levels = { riceBasket: 1, fishingRod: level }

    expect(capOf('fish', levels)).toBe(cap)
    expect(mergeOf(item('fish', cap - 1), item('fish', cap - 1), levels)).toEqual({ result: 'merged', item: item('fish', cap) })
    expect(mergeOf(item('fish', cap), item('fish', cap), levels)).toEqual({ result: 'locked', lock: { generator: 'fishingRod', level: next } })
  })

  test('a level-7 generator lets its chain merge all the way to the top', () => {
    expect(mergeOf(item('rice', 14), item('rice', 14), top)).toEqual({ result: 'merged', item: item('rice', 15) })
  })

  test('an item above the cap, which an old save can hold, is locked until the level whose cap is above it', () => {
    // Level 4 is the first whose cap, 11, is above 10.
    expect(mergeOf(item('rice', 10), item('rice', 10), start)).toEqual({ result: 'locked', lock: { generator: 'riceBasket', level: 4 } })
  })

  test("each chain follows its own generator's level", () => {
    const levels: Levels = { riceBasket: 3, fishingRod: 1 }

    expect(drop(pair('rice', 5), levels, a, b).result).toBe('merged')
    expect(drop(pair('fish', 5), levels, a, b).result).toBe('locked')
  })

  test('items that would not merge anyway swap at the cap as below it', () => {
    const board = boardFrom([
      [0, 0, item('rice', 5)],
      [3, 4, item('fish', 5)],
    ])

    expect(drop(board, start, a, b).result).toBe('swapped')
  })
})

// The moment of every tap, so 体力 has a clock to count from.
const T = 1_800_000_000_000

// A new game in 东京 with `change` made to 东京's state and `rest` to the rest of the game.
const inTokyo = (change: Partial<CityState>, rest: Partial<Game> = {}): Game => ({
  ...startingGame,
  ...rest,
  cities: { ...startingGame.cities, tokyo: { ...startingGame.cities.tokyo, ...change } },
})

// A game on `board` with the starting orders, `coins`, and nothing sold.
const gameOn = (board: Board, coins = 0): Game => inTokyo({ board }, { coins })

const startingBoard = startingCity('tokyo').board

describe('spawn', () => {
  test('a level-1 generator makes a level-1 item of its chain in an empty neighbouring cell', () => {
    const board = boardFrom([[3, 4, generator('fishingRod')]])

    const outcome = spawn(gameOn(board), b, T)

    expect(outcome).toMatchObject({ result: 'spawned', at: cell(3, 3), item: item('fish', 1) })
    expect(here(outcome.game).board[cell(3, 3)]).toEqual({ kind: 'item', chain: 'fish', level: 1 })
    expect(here(outcome.game).board[b]).toEqual({ kind: 'generator', id: 'fishingRod' })
  })

  test('ties between equally near cells go to the one first in reading order', () => {
    // The cells above and to the left are taken, so the nearest free ones are right (4,4)
    // and below (3,5). (4,4) comes first reading left to right, top to bottom.
    const board = boardFrom([
      [3, 4, generator('riceBasket')],
      [3, 3, item('fish', 1)],
      [2, 4, item('fish', 1)],
    ])

    expect(spawn(gameOn(board), b, T)).toMatchObject({ result: 'spawned', at: cell(4, 4) })
  })

  test('a cell one step along a row or column beats a diagonal one', () => {
    // Every neighbour but (3,5) is taken: the diagonals are two steps away, (3,5) is one.
    const board = boardFrom([
      [3, 4, generator('riceBasket')],
      [3, 3, item('fish', 1)],
      [2, 4, item('fish', 1)],
      [4, 4, item('fish', 1)],
    ])

    expect(spawn(gameOn(board), b, T)).toMatchObject({ result: 'spawned', at: cell(3, 5) })
  })

  test('when the neighbours are full it reaches further out', () => {
    // The generator sits in the top-left corner and its two neighbours are taken.
    // The three cells two steps away are (2,0), (1,1), (0,2); (2,0) is first in reading order.
    const board = boardFrom([
      [0, 0, generator('riceBasket')],
      [1, 0, item('fish', 1)],
      [0, 1, item('fish', 1)],
    ])

    expect(spawn(gameOn(board), a, T)).toMatchObject({ result: 'spawned', at: cell(2, 0) })
  })

  test('a full board reports full and changes nothing, not even the random state', () => {
    const game = gameOn(fullBoard({ col: 3, row: 4 }, generator('riceBasket')))

    const outcome = spawn(game, b, T)

    expect(outcome.result).toBe('full')
    expect(outcome.game).toEqual(game)
  })

  test('a tap that makes an item spends one 体力', () => {
    const game = gameOn(boardFrom([[3, 4, generator('riceBasket')]]))

    const outcome = spawn(game, b, T)

    expect(outcome.result).toBe('spawned')
    expect(pointsAt(outcome.game.energy, T)).toBe(MAX_ENERGY - 1)
  })

  test('a tap on a full board spends no 体力', () => {
    const game: Game = { ...gameOn(fullBoard({ col: 3, row: 4 }, generator('riceBasket'))), energy: { points: 5, at: T } }

    const outcome = spawn(game, b, T)

    expect(outcome.result).toBe('full')
    expect(outcome.game).toEqual(game)
  })

  test('with no 体力 a tap makes nothing and changes nothing', () => {
    const game: Game = { ...gameOn(boardFrom([[3, 4, generator('riceBasket')]])), energy: { points: 0, at: T } }

    const outcome = spawn(game, b, T + REGEN_MS - 1)

    expect(outcome.result).toBe('noEnergy')
    expect(outcome.game).toEqual(game)
  })

  test('with no 体力, a point that came back makes an item', () => {
    const game: Game = { ...gameOn(boardFrom([[3, 4, generator('riceBasket')]])), energy: { points: 0, at: T } }

    const outcome = spawn(game, b, T + REGEN_MS)

    expect(outcome.result).toBe('spawned')
    expect(pointsAt(outcome.game.energy, T + REGEN_MS)).toBe(0)
  })

  test('spawning leaves the input game as it was', () => {
    const game = gameOn(boardFrom([[3, 4, generator('riceBasket')]]))
    const before = structuredClone(game)

    spawn(game, b, T)

    expect(game).toEqual(before)
  })

  // Taps the generator at `b` `count` times on an otherwise empty board, clearing each item
  // away so the board never fills, and returns the share of each item level made.
  function rates(level: GeneratorLevel, count: number, spawnSeed = 12345) {
    const board = boardFrom([[3, 4, generator('riceBasket')]])
    // 体力 well past the max, which never regenerates, so it lasts every tap.
    let game = inTokyo({ board, levels: { riceBasket: level, fishingRod: 1 }, spawnSeed }, { energy: { points: 2 * count, at: 0 } })
    const made = Array.from({ length: chains.rice.length }, () => 0)
    for (let i = 0; i < count; i++) {
      const outcome = spawn(game, b, T)
      if (outcome.result !== 'spawned') throw new Error('the board filled up')
      expect(here(outcome.game).board[outcome.at]).toEqual(outcome.item)
      made[outcome.item.level - 1]++
      game = withBoard(outcome.game, board)
    }
    return made.map((n) => n / count)
  }

  test.each(GENERATOR_LEVELS)('over 10,000 taps a level-%i generator makes each item level at the odds in its table', (level) => {
    const expected = chains.rice.map((_, i) => (levelRow('riceBasket', level).odds[i] ?? 0) / 100)

    const observed = rates(level, 10_000)

    // One standard deviation is at most 0.5%, so 2% is four of them.
    for (const [i, rate] of observed.entries()) expect(Math.abs(rate - expected[i])).toBeLessThan(0.02)
  })

  test('a level-7 generator makes levels 1 to 4 about 35, 35, 20, and 10 percent of the time', () => {
    const observed = rates(7, 10_000, 31)

    for (const [i, rate] of [0.35, 0.35, 0.2, 0.1].entries()) expect(Math.abs(observed[i] - rate)).toBeLessThan(0.02)
    expect(observed.slice(4).every((rate) => rate === 0)).toBe(true)
  })

  test.each(GENERATOR_LEVELS)('a level-%i generator never makes an item above its cap or above level 4', (level) => {
    const observed = rates(level, 10_000, 4242)
    const highest = observed.findLastIndex((rate) => rate > 0) + 1

    expect(highest).toBeLessThanOrEqual(Math.min(4, levelRow('riceBasket', level).itemCap))
  })

  test('a level-1 generator never makes anything above level 1', () => {
    expect(rates(1, 10_000, 777)).toEqual([1, ...Array.from({ length: 14 }, () => 0)])
  })

  test('the same random state makes the same item, and each tap moves the state on', () => {
    const game = inTokyo({ board: boardFrom([[3, 4, generator('riceBasket')]]), levels: { riceBasket: 3, fishingRod: 1 }, spawnSeed: 99 })

    const first = spawn(game, b, T)
    const again = spawn(game, b, T)

    expect(again).toEqual(first)
    expect(here(first.game).spawnSeed).not.toBe(here(game).spawnSeed)
  })

  test("a tap rolls with the tapped generator's level, not another's", () => {
    const board = boardFrom([[3, 4, generator('fishingRod')]])
    let game = inTokyo({ board, levels: { riceBasket: 3, fishingRod: 1 } }, { energy: { points: 1000, at: 0 } })

    for (let i = 0; i < 200; i++) {
      const outcome = spawn(game, b, T)
      expect(outcome).toMatchObject({ result: 'spawned', item: item('fish', 1) })
      game = withBoard(outcome.game, board)
    }
  })
})

describe('content', () => {
  const ids = Object.keys(generators) as GeneratorId[]

  test('every chain has 15 items, each worth more than the one below', () => {
    for (const chain of Object.values(chains)) {
      expect(chain).toHaveLength(15)
      for (let i = 1; i < chain.length; i++) expect(chain[i].coinValue / chain[i - 1].coinValue).toBeGreaterThanOrEqual(2)
    }
    expect(COIN_VALUES.slice(0, 5)).toEqual([1, 3, 8, 20, 50])
  })

  test('every chain is made by exactly one generator', () => {
    for (const chain of Object.keys(chains)) expect(ids.filter((id) => generators[id].makes === chain)).toHaveLength(1)
  })

  test.each(ids)('%s has seven levels with the caps in docs/content-tokyo.md', (id) => {
    expect(generators[id].levels.map((row) => row.itemCap)).toEqual([5, 7, 9, 11, 13, 14, 15])
  })

  test.each(ids)('%s: each level has its own name, odds adding up to 100 within the cap, and a higher price and later unlock than the one below', (id) => {
    const rows = generators[id].levels
    expect(new Set(rows.map((row) => row.name)).size).toBe(7)
    expect(rows[0]).toMatchObject({ upgradePrice: 0, unlockAt: 0 })
    for (const [i, row] of rows.entries()) {
      expect(row.odds.reduce((sum, percent) => sum + percent, 0)).toBe(100)
      expect(row.odds.length).toBeLessThanOrEqual(row.itemCap)
      expect(row.icon).toBe(`/art/${generators[id].city}/${id}-${i + 1}.svg`)
      if (i === 0) continue
      expect(row.upgradePrice).toBeGreaterThan(rows[i - 1].upgradePrice)
      expect(row.unlockAt).toBeGreaterThan(rows[i - 1].unlockAt)
      expect(row.unlockAt).toBeLessThan(1)
    }
  })
})

describe('unlocks', () => {
  test.each([
    ['10 levels from level 1', { start: 1, levels: 10 }, [1, 2, 3, 5, 6, 8, 9]],
    ['20 levels from level 1', { start: 1, levels: 20 }, [1, 3, 5, 9, 11, 15, 17]],
    ['5 levels from level 1', { start: 1, levels: 5 }, [1, 2, 2, 3, 4, 5, 5]],
    ['10 levels from level 11', { start: 11, levels: 10 }, [11, 12, 13, 15, 16, 18, 19]],
  ] as const)('the unlock fractions 0, 0.1, 0.2, 0.4, 0.5, 0.7, 0.8 of a city of %s fall on player levels %j', (_, span, expected) => {
    expect([0, 0.1, 0.2, 0.4, 0.5, 0.7, 0.8].map((fraction) => playerLevelAt(span, fraction))).toEqual(expected)
  })

  test('the whole of a city ends at the first level of the next', () => {
    expect(playerLevelAt({ start: 1, levels: 10 }, 1)).toBe(11)
  })

  test('东京 is the first city and lasts its table length', () => {
    expect(spanOf('tokyo')).toEqual({ start: 1, levels: cities.tokyo.levels })
  })

  test("each generator level unlocks at its fraction of 东京's length", () => {
    for (const level of GENERATOR_LEVELS) {
      expect(unlockLevel('riceBasket', level)).toBe(playerLevelAt(spanOf('tokyo'), levelRow('riceBasket', level).unlockAt))
    }
    expect(unlockLevel('fishingRod', 2)).toBe(2)
  })

  test('巴黎 runs from level 11 to 20, the levels after 东京', () => {
    expect(spanOf('paris')).toEqual({ start: 11, levels: 10 })
    expect(playerLevelAt(spanOf('paris'), 1)).toBe(21)
  })

  test("巴黎's generator levels unlock at the same fractions of its own range", () => {
    for (const id of ['flourSack', 'milkPail'] as const) {
      expect(GENERATOR_LEVELS.map((level) => unlockLevel(id, level))).toEqual([11, 12, 13, 15, 16, 18, 19])
    }
  })
})

describe('cities', () => {
  // A game at player `level`, in `city`, with plenty of coins and 体力.
  const at = (level: number, city: CityId = 'tokyo'): Game => ({
    ...startingGame,
    currentCity: city,
    coins: 1_000_000,
    energy: { points: 1000, at: 0 },
    player: { level, xp: 0 },
  })

  test('each city has two generators, and each generator makes one of its own chains', () => {
    expect(generatorsOf('tokyo')).toEqual(['riceBasket', 'fishingRod'])
    expect(generatorsOf('paris')).toEqual(['flourSack', 'milkPail'])
    expect(chainsOf('paris')).toEqual(['bread', 'dairy'])
  })

  test('巴黎 opens at level 11 and not before', () => {
    expect(isOpen('paris', 10)).toBe(false)
    expect(isOpen('paris', 11)).toBe(true)
    expect(isOpen('tokyo', 1)).toBe(true)
  })

  test('she cannot fly to 巴黎 before level 11', () => {
    const game = at(10)

    expect(travel(game, 'paris')).toEqual({ result: 'locked', game })
  })

  test('at level 11 she flies to 巴黎 and finds its fresh board with its two generators at level 1 and four orders', () => {
    const { result, game } = travel(at(11), 'paris')

    expect(result).toBe('travelled')
    expect(game.currentCity).toBe('paris')
    expect(here(game)).toEqual(startingCity('paris'))
    const pieces = here(game).board.filter((piece) => piece !== null)
    expect(pieces.filter((piece) => piece.kind === 'generator').map((piece) => piece.kind === 'generator' && piece.id).toSorted()).toEqual(['flourSack', 'milkPail'])
    expect(pieces.every((piece) => piece.kind === 'generator' || ['bread', 'dairy'].includes(piece.chain))).toBe(true)
    expect(here(game).levels).toEqual({ flourSack: 1, milkPail: 1 })
    expect(here(game).orders).toHaveLength(ORDER_COUNT)
    for (const order of here(game).orders) for (const want of order.wants) expect(['bread', 'dairy']).toContain(want.chain)
  })

  test('a spawn, a merge, a sale, a delivery, and an upgrade in 巴黎 leave 东京 exactly as it was', () => {
    const tokyo = startingGame.cities.tokyo
    let game = travel(at(12), 'paris').game
    const flourSack = here(game).board.findIndex((piece) => piece?.kind === 'generator' && piece.id === 'flourSack') as Cell

    const spawned = spawn(game, flourSack, T)
    if (spawned.result !== 'spawned') throw new Error('no spawn')
    game = spawned.game
    // The starting board holds two 麦穗 at (2,1) and (4,7).
    game = withBoard(game, drop(here(game).board, here(game).levels, cell(2, 1), cell(4, 7)).board)
    game = sell(game, cell(4, 7)).game
    game = deliver(game, 0, T).game
    game = upgrade(game, 'flourSack').game

    expect(here(game).levels).toEqual({ flourSack: 2, milkPail: 1 })
    expect(here(game).board).not.toEqual(startingCity('paris').board)
    expect(here(game).sold).toEqual(item('bread', 2))
    expect(game.cities.tokyo).toBe(tokyo)
  })

  test('a move in 东京 leaves 巴黎 as it was', () => {
    const paris = startingGame.cities.paris
    const game = deliver(upgrade(at(12), 'riceBasket').game, 0, T).game

    expect(here(game).levels).toEqual({ riceBasket: 2, fishingRod: 1 })
    expect(game.cities.paris).toBe(paris)
  })

  test('coins, 体力, and XP earned in one city are there in the other', () => {
    const arrived = travel(at(11), 'paris').game
    // The 巴黎 starting board holds the 奶油 its first order wants.
    const delivered = deliver(arrived, 0, T)
    if (delivered.result !== 'delivered') throw new Error('not delivered')
    const back = travel(delivered.game, 'tokyo').game

    expect(back.coins).toBe(arrived.coins + delivered.earned)
    expect(back.player.xp).toBe(delivered.xp)
    expect(back.energy).toBe(delivered.game.energy)
    expect(here(back)).toBe(startingGame.cities.tokyo)
  })

  test('flying away and back finds the board as she left it', () => {
    const tokyo = inTokyo({ board: boardFrom([[0, 0, generator('riceBasket')], [3, 3, item('rice', 6)]]), sold: item('fish', 4) }, { player: { level: 11, xp: 0 } })

    const back = travel(travel(tokyo, 'paris').game, 'tokyo').game

    expect(back).toEqual(tokyo)
  })

  test('orders in 巴黎 ask only for its own chains, at every generator level', () => {
    for (const level of GENERATOR_LEVELS) {
      for (let seed = 1; seed <= 50; seed++) {
        const { orders } = withOrders('paris', [null, null, null, null], seed, { flourSack: level, milkPail: level })
        for (const order of orders) for (const want of order.wants) expect(['bread', 'dairy']).toContain(want.chain)
      }
    }
  })

  test("a 巴黎 generator's upgrade is locked until its own range's level, and a 东京 level doesn't count", () => {
    expect(upgrade(at(11), 'flourSack')).toMatchObject({ result: 'locked', playerLevel: 12 })
    expect(upgrade(at(12), 'flourSack')).toMatchObject({ result: 'upgraded', price: levelRow('flourSack', 2).upgradePrice })
  })

  test("a 巴黎 order pays its scale times the coins of the same 东京 order", () => {
    const { scale } = cities.paris
    expect(scale).toBeGreaterThan(1)
    expect(valueOf(item('bread', 3))).toBe(scale * 8)
    expect(rewardOf(orderOf([item('dairy', 4)]))).toBe(scale * rewardOf(orderOf([item('fish', 4)])))
  })

  test('a 巴黎 order pays 100 XP and 3.5 a merge, rounded', () => {
    // Level 3 took 3 merges, and levels 2 and 4 took 1 and 7.
    expect(xpOf(orderOf([item('bread', 3)]))).toBe(111)
    expect(xpOf(orderOf([item('bread', 2), item('dairy', 4)]))).toBe(128)
  })

  test("every order 巴黎 can ask for pays more XP than the 东京 order of the same items' levels", () => {
    for (const cap of [5, 7, 9, 11, 13, 14, 15]) {
      for (const size of ['easy', 'medium', 'big'] as const) {
        const { from, to } = orderLevels(size, cap)
        for (let level = from; level <= to; level++) {
          expect(xpOf(orderOf([item('bread', level)]))).toBeGreaterThan(xpOf(orderOf([item('rice', level)])))
        }
      }
    }
  })

  test('reaching level 11 opens 巴黎, and no other level up opens anything', () => {
    expect(gainXp(at(10), xpToNext(10), T).levelUp).toMatchObject({ level: 11, opened: ['paris'] })
    expect(gainXp(at(9), xpToNext(9), T).levelUp).toMatchObject({ level: 10, opened: [] })
    expect(gainXp(at(11), xpToNext(11), T).levelUp).toMatchObject({ level: 12, opened: [] })
  })

  test('the route: 东京 current and 巴黎 locked, then open, then 东京 done once she flies', () => {
    expect([routeState(at(1), 'tokyo'), routeState(at(1), 'paris')]).toEqual(['current', 'locked'])
    expect([routeState(at(11), 'tokyo'), routeState(at(11), 'paris')]).toEqual(['current', 'open'])
    expect([routeState(at(11, 'paris'), 'tokyo'), routeState(at(11, 'paris'), 'paris')]).toEqual(['done', 'current'])
    expect(routeState(at(21), 'paris')).toBe('done')
  })
})

describe('upgrade', () => {
  // A player far enough through 东京 that every level is unlocked, unless `player` says otherwise.
  const at = (coins: number, riceBasket: GeneratorLevel, player = 50): Game =>
    inTokyo({ levels: { riceBasket, fishingRod: 1 } }, { coins, player: { level: player, xp: 0 } })
  const price = (level: GeneratorLevel) => levelRow('riceBasket', level).upgradePrice

  test.each([1, 2, 3, 4, 5, 6] as const)('a level-%i generator goes up one level for exactly the next level\'s price', (level) => {
    const next = (level + 1) as GeneratorLevel
    const outcome = upgrade(at(price(next) + 37, level), 'riceBasket')

    expect(outcome).toMatchObject({ result: 'upgraded', price: price(next) })
    expect(outcome.game.coins).toBe(37)
    expect(here(outcome.game).levels).toEqual({ riceBasket: next, fishingRod: 1 })
    expect(here(outcome.game).board).toBe(here(startingGame).board)
  })

  test('spending every last coin is allowed', () => {
    expect(upgrade(at(price(2), 1), 'riceBasket')).toMatchObject({ result: 'upgraded', game: { coins: 0 } })
  })

  test('one coin short refuses, says how many more it needs, and changes nothing', () => {
    const game = at(price(2) - 1, 1)

    expect(upgrade(game, 'riceBasket')).toEqual({ result: 'notEnoughCoins', short: 1, game })
  })

  test('a level-2 generator with enough for level 2 but not level 3 is refused', () => {
    expect(upgrade(at(price(2), 2), 'riceBasket')).toMatchObject({ result: 'notEnoughCoins', short: price(3) - price(2) })
  })

  test('a player below the unlock level is refused however many coins there are, and told the level it needs', () => {
    const needs = unlockLevel('riceBasket', 4)
    const game = at(1_000_000, 3, needs - 1)

    expect(upgrade(game, 'riceBasket')).toEqual({ result: 'locked', playerLevel: needs, game })
  })

  test('the unlock level itself is enough', () => {
    expect(upgrade(at(1_000_000, 3, unlockLevel('riceBasket', 4)), 'riceBasket')).toMatchObject({ result: 'upgraded' })
  })

  test('a locked level with too few coins reports the lock first', () => {
    expect(upgrade(at(0, 1, 1), 'riceBasket')).toMatchObject({ result: 'locked', playerLevel: unlockLevel('riceBasket', 2) })
  })

  test('a generator at the top level is refused however many coins there are', () => {
    const game = at(1_000_000, 7)

    expect(upgrade(game, 'riceBasket')).toEqual({ result: 'maxLevel', game })
  })

  test('upgrading one generator leaves the other as it was', () => {
    const outcome = upgrade({ ...startingGame, coins: price(2), player: { level: 2, xp: 0 } }, 'fishingRod')

    expect(here(outcome.game).levels).toEqual({ riceBasket: 1, fishingRod: 2 })
  })
})

describe('sell', () => {
  test('takes an item off the board, pays its sell price, and keeps it for buying back', () => {
    const board = boardFrom([
      [3, 4, item('rice', 3)],
      [0, 0, item('fish', 1)],
    ])

    const outcome = sell(gameOn(board, 5), b)

    expect(outcome).toMatchObject({ result: 'sold', price: 4 })
    expect(outcome.game.coins).toBe(9)
    expect(here(outcome.game).sold).toEqual(item('rice', 3))
    expect(here(outcome.game).board[b]).toBeNull()
    expect(here(outcome.game).board[a]).toEqual(item('fish', 1))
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

    expect(here(second.game).sold).toEqual(item('fish', 2))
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
    expect(here(outcome.game).sold).toBeNull()
    expect(here(outcome.game).board[cell(2, 0)]).toEqual(item('rice', 4))
    expect(here(outcome.game).board.filter((piece) => piece !== null)).toHaveLength(3)
  })

  test('with nothing sold, changes nothing', () => {
    const game = gameOn(startingBoard, 3)

    expect(buyBack(game)).toEqual({ result: 'nothingSold', game })
  })

  test('on a full board reports full and keeps the item and the coins', () => {
    const game = inTokyo({ board: fullBoard({ col: 0, row: 0 }, generator('riceBasket')), sold: item('rice', 3) }, { coins: 10 })

    expect(buyBack(game)).toEqual({ result: 'full', game })
  })

  test('never leaves the coins below 0', () => {
    // 🍣 sold for 10; with only 9 coins left it can't be bought back.
    const game = inTokyo({ board: boardFrom([]), sold: item('rice', 4) }, { coins: 9 })

    expect(buyBack(game)).toEqual({ result: 'short', game })
  })
})

describe('deliver', () => {
  const other = orderOf([item('fish', 2)])
  const ready = orderOf([item('rice', 2), item('rice', 2)])
  const third = orderOf([item('rice', 3)])
  const fourth = orderOf([item('fish', 5)])
  const board = boardFrom([
    [6, 8, item('rice', 2)],
    [0, 0, generator('riceBasket')],
    [2, 3, item('rice', 2)],
    [4, 3, item('rice', 2)],
    [1, 1, item('fish', 3)],
  ])
  const game = inTokyo({ board, orders: [other, ready, third, fourth], orderSeed: 99 }, { coins: 5 })

  test('takes the first wanted items in reading order and pays the reward', () => {
    const outcome = deliver(game, 1, NOW)

    expect(outcome).toMatchObject({ result: 'delivered', earned: rewardOf(ready) })
    expect(rewardOf(ready)).toBe(7)
    expect(outcome.game.coins).toBe(12)
    // The two 🍚 on row 3 go, the one on the last row stays, and nothing else moves.
    expect(here(outcome.game).board).toEqual(
      boardFrom([
        [6, 8, item('rice', 2)],
        [0, 0, generator('riceBasket')],
        [1, 1, item('fish', 3)],
      ]),
    )
  })

  test('a new order of the same size takes the delivered one\'s place, unlike every order before it', () => {
    const next = here(deliver(game, 1, NOW).game)

    expect(next.orders).toHaveLength(4)
    expect(next.orders[0]).toEqual(other)
    expect(next.orders[2]).toEqual(third)
    expect(next.orders[3]).toEqual(fourth)
    expect([other, ready, third, fourth]).not.toContainEqual(next.orders[1])
    // Slot 1 is medium, which at the level-1 cap of 5 is level 3.
    for (const want of next.orders[1].wants) expect(want.level).toBe(3)
    expect(next.orderSeed).not.toBe(here(game).orderSeed)
  })

  test('delivering is reproducible from the same game', () => {
    expect(deliver(game, 1, NOW)).toEqual(deliver(game, 1, NOW))
  })

  test('an order the board cannot fill is not ready and changes nothing', () => {
    expect(deliver(game, 2, NOW)).toEqual({ result: 'notReady', game })
  })

  test('an order wanting two of an item the board holds once is not ready', () => {
    const one = withBoard(game, boardFrom([[0, 0, item('rice', 2)]]))

    expect(deliver(one, 1, NOW)).toEqual({ result: 'notReady', game: one })
  })

  test('pays the order\'s XP toward the next level', () => {
    const outcome = deliver({ ...game, player: { level: 2, xp: 10 } }, 1, NOW)

    // Two 🍚 took one merge each.
    expect(outcome).toMatchObject({ result: 'delivered', xp: 2, levelUp: null })
    expect(outcome.game.player).toEqual({ level: 2, xp: 12 })
  })

  test('an order that finishes a level levels up and pays the gift on top of the reward', () => {
    const outcome = deliver({ ...game, player: { level: 1, xp: 19 } }, 1, NOW)

    expect(outcome).toMatchObject({ result: 'delivered', levelUp: { level: 2, gift: { energy: 20, coins: 40 }, opened: [] } })
    expect(outcome.game.player).toEqual({ level: 2, xp: 1 })
    expect(outcome.game.coins).toBe(5 + 7 + 40)
    expect(pointsAt(outcome.game.energy, NOW)).toBe(MAX_ENERGY + 20)
  })

  test('generators are never handed over', () => {
    const more = inTokyo({ board, orders: [orderOf([item('fish', 3)]), ready, third, fourth], orderSeed: 99 })
    const next = here(deliver(more, 0, NOW).game)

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

  test("巴黎's board is laid out like 东京's, with its own generators and chains", () => {
    const swap = { riceBasket: 'flourSack', fishingRod: 'milkPail', rice: 'bread', fish: 'dairy' } as const
    const paris = startingBoard.map((piece) => piece && (piece.kind === 'item' ? item(swap[piece.chain as 'rice' | 'fish'], piece.level) : generator(swap[piece.id as 'riceBasket' | 'fishingRod'])))

    expect(startingCity('paris').board).toEqual(paris)
  })
})

describe('coin values', () => {
  test('an order pays its items plus a fifth, rounded', () => {
    // Level 2 is worth 3, level 3 8, and level 4 20.
    expect(rewardOf(orderOf([item('rice', 3)]))).toBe(10)
    expect(rewardOf(orderOf([item('fish', 2)]))).toBe(4)
    expect(rewardOf(orderOf([item('rice', 3), item('fish', 2)]))).toBe(13)
    expect(rewardOf(orderOf([item('rice', 4), item('rice', 4)]))).toBe(48)
  })

  test('selling pays half the value rounded up, so every item pays at least 1', () => {
    expect([1, 2, 3, 4, 5].map((level) => sellPrice(item('rice', level)))).toEqual([1, 2, 4, 10, 25])
  })
})

describe('order XP', () => {
  test('is the merges its items took from level 1', () => {
    // Level 2 took 1 merge, level 3 3, level 4 7, level 5 15.
    expect(xpOf(orderOf([item('rice', 2)]))).toBe(1)
    expect(xpOf(orderOf([item('fish', 2)]))).toBe(1)
    expect(xpOf(orderOf([item('rice', 3)]))).toBe(3)
    expect(xpOf(orderOf([item('fish', 3), item('rice', 4)]))).toBe(10)
    expect(xpOf(orderOf([item('rice', 5)]))).toBe(15)
  })
})

describe('level curve', () => {
  test('each level takes ten times the level times the next level in XP', () => {
    expect([1, 2, 3, 4, 5, 9, 10].map(xpToNext)).toEqual([20, 60, 120, 200, 300, 900, 1100])
  })

  test('reaching level 10 takes 3300 XP in all', () => {
    let total = 0
    for (let level = 1; level < 10; level++) total += xpToNext(level)
    expect(total).toBe(3300)
  })

  test("the curve runs on through 巴黎 and past it without starting over", () => {
    expect([11, 12, 19, 20, 23].map(xpToNext)).toEqual([1320, 1560, 3800, 4200, 5520])
  })

  test('each level gift pays 5 more 体力 and 20 more coins than the one before', () => {
    expect(levelGift(2)).toEqual({ energy: 20, coins: 40 })
    expect(levelGift(3)).toEqual({ energy: 25, coins: 60 })
    expect(levelGift(10)).toEqual({ energy: 60, coins: 200 })
  })
})

describe('gainXp', () => {
  const at = (level: number, xp: number): Game => ({ ...startingGame, coins: 100, energy: { points: 50, at: NOW }, player: { level, xp } })

  test('XP short of the next level adds up and pays nothing', () => {
    const { game, levelUp } = gainXp(at(3, 50), 69, NOW)

    expect(levelUp).toBeNull()
    expect(game.player).toEqual({ level: 3, xp: 119 })
    expect(game.coins).toBe(100)
    expect(pointsAt(game.energy, NOW)).toBe(50)
  })

  test('reaching a level exactly starts the next one at 0 XP and pays its gift', () => {
    const { game, levelUp } = gainXp(at(3, 50), 70, NOW)

    expect(levelUp).toEqual({ level: 4, gift: { energy: 30, coins: 80 }, opened: [] })
    expect(game.player).toEqual({ level: 4, xp: 0 })
    expect(game.coins).toBe(180)
    expect(pointsAt(game.energy, NOW)).toBe(80)
  })

  test('XP past the level carries over into the next', () => {
    expect(gainXp(at(1, 15), 12, NOW).game.player).toEqual({ level: 2, xp: 7 })
  })

  test('XP for several levels at once reports the last level and the gifts of every level passed', () => {
    // 20 for level 2, 60 for level 3, 120 for level 4, then 5 more.
    const { game, levelUp } = gainXp(at(1, 0), 205, NOW)

    expect(levelUp).toEqual({ level: 4, gift: { energy: 20 + 25 + 30, coins: 40 + 60 + 80 }, opened: [] })
    expect(game.player).toEqual({ level: 4, xp: 5 })
    expect(game.coins).toBe(100 + 180)
    expect(pointsAt(game.energy, NOW)).toBe(50 + 75)
  })

  test('the 体力 gift can go past the max', () => {
    const full = { ...at(1, 19), energy: { points: MAX_ENERGY, at: 0 } }

    expect(pointsAt(gainXp(full, 1, NOW).game.energy, NOW)).toBe(MAX_ENERGY + 20)
  })

  test('the 体力 gift counts in what came back since it was last counted', () => {
    const resting = { ...at(1, 19), energy: { points: 50, at: NOW - 3 * REGEN_MS } }

    expect(pointsAt(gainXp(resting, 1, NOW).game.energy, NOW)).toBe(50 + 3 + 20)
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
  const sizes = ['easy', 'medium', 'big'] as const
  const orders = (seed: number, count: number, size: OrderSize = 'medium', levels: Levels = start) => {
    const rng = seeded(seed)
    return Array.from({ length: count }, () => drawOrder(rng, 'tokyo', size, levels))
  }
  // Every pair of generator levels, the rice basket's and the fishing rod's.
  const pairs = GENERATOR_LEVELS.flatMap((riceBasket) => GENERATOR_LEVELS.map((fishingRod): Levels => ({ riceBasket, fishingRod })))

  test('the same seed draws the same orders', () => {
    expect(orders(42, 50)).toEqual(orders(42, 50))
    expect(orders(42, 50)).not.toEqual(orders(43, 50))
  })

  test('never asks for level 1 or for an item above its chain\'s cap, at any generator levels', () => {
    for (const levels of pairs) {
      for (const size of sizes) {
        for (const order of orders(3, 300, size, levels)) {
          for (const want of order.wants) {
            expect(want.level).toBeGreaterThanOrEqual(2)
            expect(want.level).toBeLessThanOrEqual(capOf(want.chain, levels))
          }
        }
      }
    }
  })

  test.each(GENERATOR_LEVELS)('with both generators at level %i, easy orders want less than medium ones, and medium less than big', (level) => {
    const levels: Levels = { riceBasket: level, fishingRod: level }
    const highest = (size: OrderSize) => Math.max(...orders(5, 2000, size, levels).flatMap((order) => order.wants.map((want) => want.level)))
    const lowest = (size: OrderSize) => Math.min(...orders(5, 2000, size, levels).flatMap((order) => order.wants.map((want) => want.level)))

    expect(highest('easy')).toBeLessThan(lowest('medium'))
    expect(highest('medium')).toBeLessThan(lowest('big'))
    expect(highest('big')).toBe(orderLevels('big', levelRow('riceBasket', level).itemCap).to)
  })

  test('the biggest order grows with the cap and stays within an evening of taps', () => {
    expect([5, 7, 9, 11, 13, 14, 15].map((cap) => orderLevels('big', cap).to)).toEqual([5, 6, 7, 8, 9, 10, 10])
  })

  test('an easy order asks for at most three levels, starting higher as the cap rises and never below level 2', () => {
    const caps = [5, 7, 9, 11, 13, 14, 15]
    const easy = caps.map((cap) => orderLevels('easy', cap))

    expect(easy.map(({ from, to }) => [from, to])).toEqual([[2, 2], [2, 2], [2, 3], [2, 4], [3, 5], [4, 6], [4, 6]])
    for (const [i, { from, to }] of easy.entries()) {
      expect(from).toBeGreaterThanOrEqual(2)
      expect(to - from).toBeLessThanOrEqual(2)
      if (i > 0) expect(from).toBeGreaterThanOrEqual(easy[i - 1].from)
    }
  })

  test('a big order asks for one item, and easy and medium ones for two about 30% of the time', () => {
    expect(orders(9, 1000, 'big', top).every((order) => order.wants.length === 1)).toBe(true)
    for (const size of ['easy', 'medium'] as const) {
      const share = orders(9, 4000, size, top).filter((order) => order.wants.length === 2).length / 4000
      expect(share).toBeGreaterThan(0.25)
      expect(share).toBeLessThan(0.35)
    }
  })

  test('draws from both chains', () => {
    expect(new Set(orders(1, 500).flatMap((order) => order.wants.map((want) => want.chain)))).toEqual(new Set(['rice', 'fish']))
  })

  test('never draws an order equal to one it must avoid, whatever order the wants come in', () => {
    const avoid = [orderOf([item('rice', 3)]), orderOf([item('fish', 3)]), orderOf([item('fish', 3), item('rice', 3)])]
    const rng = seeded(7)

    for (let i = 0; i < 500; i++) {
      const order = drawOrder(rng, 'tokyo', 'medium', start, avoid)
      expect(avoid).not.toContainEqual(order)
      expect(order).toEqual(orderOf(order.wants))
    }
  })
})

describe('withOrders', () => {
  const inRange = (order: Order, size: OrderSize, levels: Levels) =>
    order.wants.every((want) => {
      const { from, to } = orderLevels(size, capOf(want.chain, levels))
      return want.level >= from && want.level <= to
    })

  test.each([
    ['a new game', { riceBasket: 1, fishingRod: 1 }],
    ['mixed generators', { riceBasket: 6, fishingRod: 2 }],
    ['top generators', { riceBasket: 7, fishingRod: 7 }],
  ] as const)('fills the four cards with one easy, two medium, and one big order, for %s', (_, levels) => {
    for (let seed = 1; seed <= 200; seed++) {
      const { orders } = withOrders('tokyo', Array.from({ length: ORDER_COUNT }, () => null), seed, levels)
      expect(orders).toHaveLength(4)
      expect(ORDER_SLOTS).toEqual(['easy', 'medium', 'medium', 'big'])
      for (const [i, order] of orders.entries()) expect(inRange(order, ORDER_SLOTS[i], levels)).toBe(true)
      expect(new Set(orders.map((order) => JSON.stringify(order))).size).toBe(4)
    }
  })
})

describe('starting game', () => {
  test('has no coins and four different orders, each the size of its card at level-1 generators', () => {
    expect(startingGame.coins).toBe(0)
    expect(startingGame.player).toEqual({ level: 1, xp: 0 })
    const { orders, levels } = here(startingGame)
    expect(orders).toHaveLength(4)
    expect(new Set(orders.map((order) => JSON.stringify(order))).size).toBe(4)
    for (const [i, order] of orders.entries()) {
      for (const want of order.wants) {
        const { from, to } = orderLevels(ORDER_SLOTS[i], capOf(want.chain, levels))
        expect(want.level).toBeGreaterThanOrEqual(from)
        expect(want.level).toBeLessThanOrEqual(to)
      }
    }
  })
})
