import { describe, expect, test } from 'vitest'
import { COLS, ROWS, boardFrom, capOf, cell, generator, item, orderOf, startingBoard, startingGame, type Game } from './model.ts'
import { MAX_ENERGY } from './energy.ts'
import { DISCARDED_KEY, SAVE_KEY, clearSave, loadGame, migrate, parse, saveGame, serialize } from './save.ts'

// The moment each save is loaded, a few minutes after `game` last changed its 体力.
const NOW = 1_800_000_300_000
const read = (text: unknown) => parse(text, NOW)

// A game some way into play: generators moved and upgraded, items merged up both chains,
// a 米饭 sold, coins earned, and four orders on the cards.
const game: Game = {
  board: boardFrom([
    [0, 0, generator('fishingRod')],
    [6, 8, generator('riceBasket')],
    [1, 0, item('rice', 1)],
    [2, 0, item('rice', 2)],
    [3, 3, item('rice', 5)],
    [4, 4, item('fish', 3)],
    [5, 7, item('fish', 1)],
  ]),
  sold: item('rice', 3),
  coins: 137,
  orders: [orderOf([item('fish', 3)]), orderOf([item('rice', 2), item('rice', 4)]), orderOf([item('rice', 2), item('rice', 2)]), orderOf([item('fish', 5)])],
  orderSeed: 2024,
  levels: { riceBasket: 3, fishingRod: 2 },
  spawnSeed: 31337,
  energy: { points: 37, at: NOW - 250_000 },
  player: { level: 4, xp: 57 },
}

// The stored JSON of `game`, as a plain object to break on purpose.
type Stored = {
  version: unknown
  board: unknown[]
  sold: unknown
  coins: unknown
  orders: unknown[]
  orderSeed: unknown
  levels: unknown
  spawnSeed: unknown
  energy: unknown
  energyAt: unknown
  level: unknown
  xp: unknown
}
const stored = () => JSON.parse(serialize(game)) as Stored
const text = (value: unknown) => JSON.stringify(value)

describe('serialize and parse', () => {
  test('a game round-trips exactly', () => {
    expect(read(serialize(game))).toEqual(game)
    expect(read(serialize(startingGame))).toEqual(startingGame)
  })

  test('the same game always stores the same text', () => {
    expect(serialize(read(serialize(game))!)).toBe(serialize(game))
  })

  test('the stored form is version 5 with pieces and generators named by their content ids', () => {
    const save = stored()

    expect(save.version).toBe(5)
    expect(save.board).toHaveLength(COLS * ROWS)
    expect(save.board[cell(3, 3)]).toEqual({ kind: 'item', chain: 'rice', level: 5 })
    expect(save.board[cell(0, 0)]).toEqual({ kind: 'generator', id: 'fishingRod' })
    expect(save.board[cell(6, 0)]).toBeNull()
    expect(save.sold).toEqual({ kind: 'item', chain: 'rice', level: 3 })
    expect(save.coins).toBe(137)
    expect(save.orders[1]).toEqual({ wants: [{ kind: 'item', chain: 'rice', level: 2 }, { kind: 'item', chain: 'rice', level: 4 }] })
    expect(save.orderSeed).toBe(2024)
    expect(save.levels).toEqual({ riceBasket: 3, fishingRod: 2 })
    expect(save.spawnSeed).toBe(31337)
    expect(save.energy).toBe(37)
    expect(save.energyAt).toBe(NOW - 250_000)
    expect(save.level).toBe(4)
    expect(save.xp).toBe(57)
  })
})

describe('parse starts fresh on a save it cannot recognise', () => {
  test.each([
    ['nothing stored', null],
    ['a number', 42],
    ['text that is not JSON', '{"version":1,'],
    ['JSON null', 'null'],
    ['a JSON array', text([1, 2, 3])],
    ['a JSON string', text('save')],
    ['no version', text({ ...stored(), version: undefined })],
    ['version as text', text({ ...stored(), version: '1' })],
    ['version 0, older than any save', text({ ...stored(), version: 0 })],
    ['version 6, from a newer build', text({ ...stored(), version: 6 })],
    ['a fractional version', text({ ...stored(), version: 1.5 })],
    ['no board', text({ ...stored(), board: undefined })],
    ['a board that is not a list', text({ ...stored(), board: { 0: null } })],
    ['a board one cell short', text({ ...stored(), board: stored().board.slice(1) })],
    ['a board one cell long', text({ ...stored(), board: [...stored().board, null] })],
  ])('%s', (_, input) => {
    expect(read(input)).toBeNull()
  })
})

describe('parse empties what is wrong inside a readable save', () => {
  test.each([
    ['an unknown chain', { kind: 'item', chain: 'cake', level: 1 }],
    ['a chain inherited from Object', { kind: 'item', chain: 'toString', level: 1 }],
    ['level 0', { kind: 'item', chain: 'rice', level: 0 }],
    ['a level past the top of the chain', { kind: 'item', chain: 'fish', level: 16 }],
    ['a fractional level', { kind: 'item', chain: 'rice', level: 1.5 }],
    ['a level as text', { kind: 'item', chain: 'rice', level: '2' }],
    ['no kind', { chain: 'rice', level: 1 }],
    ['an unknown kind', { kind: 'treasure', chain: 'rice', level: 1 }],
    ['an unknown generator', { kind: 'generator', id: 'oven' }],
    ['a number', 7],
    ['text', 'rice'],
    ['a list', ['item', 'rice', 1]],
  ])('a cell holding %s becomes empty and the rest stays', (_, bad) => {
    const save = stored()
    save.board[cell(6, 0)] = bad

    const parsed = read(text(save))!

    expect(parsed.board[cell(6, 0)]).toBeNull()
    expect(parsed).toEqual(game)
  })

  test.each([
    ['an unknown chain', { kind: 'item', chain: 'cake', level: 1 }],
    ['an out-of-range level', { kind: 'item', chain: 'rice', level: 16 }],
    ['a generator', { kind: 'generator', id: 'riceBasket' }],
    ['text', 'rice'],
    ['nothing at all', undefined],
  ])('a sold %s leaves the zone empty and keeps the board', (_, bad) => {
    const parsed = read(text({ ...stored(), sold: bad }))!

    expect(parsed.sold).toBeNull()
    expect(parsed.board).toEqual(game.board)
  })

  test.each([
    ['below 0', -5],
    ['a fraction', 2.5],
    ['text', '137'],
    ['too large to count exactly', 2 ** 53],
    ['missing', undefined],
  ])('coins %s become 0 and the rest stays', (_, bad) => {
    expect(read(text({ ...stored(), coins: bad }))).toEqual({ ...game, coins: 0 })
  })

  test.each([
    ['an unknown chain', { wants: [{ kind: 'item', chain: 'cake', level: 2 }] }],
    ['a level-1 item', { wants: [{ kind: 'item', chain: 'rice', level: 1 }] }],
    ['a level past the top of the chain', { wants: [{ kind: 'item', chain: 'fish', level: 16 }] }],
    ["an item above its chain's cap", { wants: [{ kind: 'item', chain: 'fish', level: 8 }] }],
    ['a generator', { wants: [{ kind: 'generator', id: 'riceBasket' }] }],
    ['no items', { wants: [] }],
    ['three items', { wants: Array(3).fill({ kind: 'item', chain: 'rice', level: 2 }) }],
    ['no wants', {}],
    ['text', 'rice'],
    ['a copy of the first order', { wants: [{ kind: 'item', chain: 'fish', level: 3 }] }],
  ])('an order with %s is drawn again and the other orders stay', (_, bad) => {
    const save = stored()
    save.orders[1] = bad

    const parsed = read(text(save))!

    expect(parsed.orders[0]).toEqual(game.orders[0])
    expect(parsed.orders[2]).toEqual(game.orders[2])
    expect(parsed.orders[3]).toEqual(game.orders[3])
    expect(parsed.orders[1].wants.every((want) => want.level >= 2 && want.level <= capOf(want.chain, game.levels))).toBe(true)
    expect([game.orders[0], game.orders[2], game.orders[3]]).not.toContainEqual(parsed.orders[1])
    expect(parsed.orderSeed).not.toBe(game.orderSeed)
    expect(read(text(save))).toEqual(parsed)
  })

  test('missing orders are all drawn, four different ones', () => {
    const parsed = read(text({ ...stored(), orders: undefined }))!

    expect(parsed.orders).toHaveLength(4)
    expect(new Set(parsed.orders.map((order) => JSON.stringify(order))).size).toBe(4)
  })

  test('an order missing from the end is drawn and the others stay', () => {
    const parsed = read(text({ ...stored(), orders: stored().orders.slice(0, 3) }))!

    expect(parsed.orders.slice(0, 3)).toEqual(game.orders.slice(0, 3))
    expect(parsed.orders).toHaveLength(4)
  })

  test('the wants of an order are read in any order', () => {
    const save = stored()
    save.orders[1] = { wants: [{ kind: 'item', chain: 'rice', level: 4 }, { kind: 'item', chain: 'rice', level: 2 }] }

    expect(read(text(save))).toEqual(game)
  })

  test.each([
    ['below 0', -1],
    ['a fraction', 0.5],
    ['2^32 or more', 2 ** 32],
    ['text', '2024'],
  ])('an order seed %s is replaced and the orders stay', (_, bad) => {
    const parsed = read(text({ ...stored(), orderSeed: bad }))!

    expect(parsed.orders).toEqual(game.orders)
    expect(parsed.orderSeed).toBe(startingGame.orderSeed)
  })

  test.each([
    ['level 0', 0],
    ['level 8, past the top', 8],
    ['a fractional level', 2.5],
    ['a level below 0', -1],
    ['a level as text', '2'],
    ['no level', undefined],
    ['null', null],
  ])('a generator at %s is at level 1 and the rest stays', (_, bad) => {
    const parsed = read(text({ ...stored(), levels: { riceBasket: bad, fishingRod: 2 } }))

    expect(parsed).toEqual({ ...game, levels: { riceBasket: 1, fishingRod: 2 } })
  })

  test('a level for a generator content.ts does not know is dropped', () => {
    expect(read(text({ ...stored(), levels: { riceBasket: 3, fishingRod: 2, oven: 3 } }))).toEqual(game)
  })

  test.each([
    ['missing', undefined],
    ['a list', [3, 2]],
    ['text', 'max'],
  ])('levels that are %s put every generator at level 1', (_, bad) => {
    expect(read(text({ ...stored(), levels: bad }))).toEqual({ ...game, levels: { riceBasket: 1, fishingRod: 1 } })
  })

  test.each([
    ['below 0', -1],
    ['a fraction', 0.5],
    ['2^32 or more', 2 ** 32],
    ['text', '31337'],
    ['missing', undefined],
  ])('a spawn seed %s is replaced and the rest stays', (_, bad) => {
    expect(read(text({ ...stored(), spawnSeed: bad }))).toEqual({ ...game, spawnSeed: startingGame.spawnSeed })
  })

  test.each([
    ['below 0', -1],
    ['a fraction', 2.5],
    ['text', '37'],
    ['too large to count exactly', 2 ** 53],
    ['null', null],
    ['missing', undefined],
  ])('体力 %s is full and the rest stays', (_, bad) => {
    expect(read(text({ ...stored(), energy: bad }))).toEqual({ ...game, energy: { points: MAX_ENERGY, at: game.energy.at } })
  })

  test('体力 above the max, from a 小游戏 reward, is kept', () => {
    expect(read(text({ ...stored(), energy: 130 }))).toEqual({ ...game, energy: { points: 130, at: game.energy.at } })
  })

  test('a 体力 time after the load, from a clock set back, is the load time', () => {
    expect(read(text({ ...stored(), energyAt: NOW + 3_600_000 }))).toEqual({ ...game, energy: { points: 37, at: NOW } })
  })

  test.each([
    ['text', '1800000000000'],
    ['not a number', null],
    ['missing', undefined],
  ])('a 体力 time that is %s is the load time and the points stay', (_, bad) => {
    expect(read(text({ ...stored(), energyAt: bad }))).toEqual({ ...game, energy: { points: 37, at: NOW } })
  })

  test.each([
    ['0', 0],
    ['below 0', -2],
    ['a fraction', 2.5],
    ['text', '4'],
    ['too large to count exactly', 2 ** 53],
    ['null', null],
    ['missing', undefined],
  ])('a player level %s is level 1, and XP past level 1 stops one short of level 2', (_, bad) => {
    expect(read(text({ ...stored(), level: bad }))).toEqual({ ...game, player: { level: 1, xp: 19 } })
  })

  test.each([
    ['below 0', -1],
    ['a fraction', 0.5],
    ['text', '57'],
    ['null', null],
    ['missing', undefined],
  ])('XP %s is 0 and the level stays', (_, bad) => {
    expect(read(text({ ...stored(), xp: bad }))).toEqual({ ...game, player: { level: 4, xp: 0 } })
  })

  test('XP of a whole level or more stops one short of the next level', () => {
    // Level 4 to 5 takes 200 XP.
    expect(read(text({ ...stored(), xp: 200 }))).toEqual({ ...game, player: { level: 4, xp: 199 } })
    expect(read(text({ ...stored(), xp: 5000 }))).toEqual({ ...game, player: { level: 4, xp: 199 } })
  })

  test('a second copy of a generator is dropped', () => {
    const save = stored()
    save.board[cell(6, 0)] = { kind: 'generator', id: 'fishingRod' }

    const parsed = read(text(save))!

    expect(parsed.board[cell(6, 0)]).toBeNull()
    expect(parsed.board.filter((piece) => piece?.kind === 'generator')).toHaveLength(2)
  })

  test('a missing generator goes back to its starting cell', () => {
    const save = stored()
    save.board[cell(0, 0)] = { kind: 'generator', id: 'oven' }

    const parsed = read(text(save))!

    expect(parsed.board[cell(0, 0)]).toBeNull()
    expect(parsed.board[cell(5, 4)]).toEqual(generator('fishingRod'))
  })

  test('a missing generator whose starting cell is taken goes to the first empty cell', () => {
    const save = stored()
    save.board[cell(0, 0)] = null
    save.board[cell(5, 4)] = { kind: 'item', chain: 'fish', level: 2 }

    const parsed = read(text(save))!

    expect(parsed.board[cell(5, 4)]).toEqual(item('fish', 2))
    expect(parsed.board[cell(0, 0)]).toEqual(generator('fishingRod'))
  })
})

describe('a version 1 save', () => {
  const v1 = { version: 1, board: stored().board, recycled: { kind: 'item', chain: 'fish', level: 2 } }

  test('keeps its board, its recycled item as the sold one, and starts with no coins and four drawn orders', () => {
    const parsed = read(text(v1))!

    expect(parsed.board).toEqual(game.board)
    expect(parsed.sold).toEqual(item('fish', 2))
    expect(parsed.coins).toBe(0)
    expect(parsed.player).toEqual({ level: 1, xp: 0 })
    expect(parsed.orders).toHaveLength(4)
    expect(new Set(parsed.orders.map((order) => JSON.stringify(order))).size).toBe(4)
  })

  test('draws the same orders every time, and then saves as version 5', () => {
    const parsed = read(text(v1))!

    expect(read(text(v1))).toEqual(parsed)
    expect(JSON.parse(serialize(parsed)).version).toBe(5)
    expect(read(serialize(parsed))).toEqual(parsed)
  })

  test('the starting board saved by version 1 loads with no coins', () => {
    const parsed = read(text({ version: 1, board: JSON.parse(serialize(startingGame)).board, recycled: null }))!

    expect(parsed.board).toEqual(startingBoard)
    expect(parsed.sold).toBeNull()
    expect(parsed.coins).toBe(0)
  })
})

describe('a version 2 save', () => {
  const { levels, spawnSeed, energy, energyAt, level, xp, ...v2 } = { ...stored(), version: 2 }

  test('keeps its board, sold item, coins, and orders, has every generator at level 1, full 体力, and player level 1', () => {
    expect(read(text(v2))).toEqual({
      ...game,
      levels: { riceBasket: 1, fishingRod: 1 },
      spawnSeed: startingGame.spawnSeed,
      energy: { points: MAX_ENERGY, at: NOW },
      player: { level: 1, xp: 0 },
    })
  })

  test('then saves as version 5 and loads back the same', () => {
    const parsed = read(text(v2))!

    expect(JSON.parse(serialize(parsed)).version).toBe(5)
    expect(read(serialize(parsed))).toEqual(parsed)
  })
})

describe('a version 3 save', () => {
  const { energy, energyAt, level, xp, ...v3 } = { ...stored(), version: 3 }

  test('keeps everything and starts with full 体力, dated to the load, and player level 1', () => {
    expect(read(text(v3))).toEqual({ ...game, energy: { points: MAX_ENERGY, at: NOW }, player: { level: 1, xp: 0 } })
  })

  test('then saves as version 5 and loads back the same', () => {
    const parsed = read(text(v3))!

    expect(JSON.parse(serialize(parsed))).toMatchObject({ version: 5, energy: MAX_ENERGY, energyAt: NOW })
    expect(read(serialize(parsed))).toEqual(parsed)
  })
})

describe('a version 4 save', () => {
  const { level, xp, ...v4 } = { ...stored(), version: 4 }

  test('keeps everything and starts at player level 1 with no XP', () => {
    expect(read(text(v4))).toEqual({ ...game, player: { level: 1, xp: 0 } })
  })

  test('then saves as version 5 and loads back the same', () => {
    const parsed = read(text(v4))!

    expect(JSON.parse(serialize(parsed))).toMatchObject({ version: 5, level: 1, xp: 0 })
    expect(read(serialize(parsed))).toEqual(parsed)
  })
})

describe('migrate', () => {
  const steps = {
    1: (save: Record<string, unknown>) => ({ ...save, coins: 0 }),
    2: (save: Record<string, unknown>) => ({ ...save, energy: 100 }),
  }

  test('runs each step from the save version up to the current one', () => {
    expect(migrate({ version: 1, board: [] }, 3, steps)).toEqual({ version: 3, board: [], coins: 0, energy: 100 })
    expect(migrate({ version: 2, board: [] }, 3, steps)).toEqual({ version: 3, board: [], energy: 100 })
  })

  test('leaves a current save as it is', () => {
    expect(migrate({ version: 3, board: [] }, 3, steps)).toEqual({ version: 3, board: [] })
  })

  test('cannot read a save from a newer build, or one with a step missing', () => {
    expect(migrate({ version: 4 }, 3, steps)).toBeNull()
    expect(migrate({ version: 1 }, 3, { 2: steps[2] })).toBeNull()
  })
})

// A Map behind the Storage methods the save uses.
function memory(entries: Record<string, string> = {}) {
  const map = new Map(Object.entries(entries))
  return {
    map,
    storage: () => ({
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => void map.set(key, value),
      removeItem: (key: string) => void map.delete(key),
    }),
  }
}

describe('storage', () => {
  test('a saved game loads back, and clearing it leaves nothing to load', () => {
    const { storage } = memory()

    expect(loadGame(NOW, storage)).toBeNull()
    saveGame(game, storage)
    expect(loadGame(NOW, storage)).toEqual(game)
    clearSave(storage)
    expect(loadGame(NOW, storage)).toBeNull()
  })

  test('saving twice stores the same text', () => {
    const { storage, map } = memory()

    saveGame(game, storage)
    const first = map.get(SAVE_KEY)
    saveGame(game, storage)

    expect(map.get(SAVE_KEY)).toBe(first)
  })

  test('an unreadable save is set aside before the game starts fresh', () => {
    const newer = text({ ...stored(), version: 6 })
    const { storage, map } = memory({ [SAVE_KEY]: newer })

    expect(loadGame(NOW, storage)).toBeNull()
    expect(map.get(DISCARDED_KEY)).toBe(newer)
  })

  test('storage that throws neither crashes nor loads anything', () => {
    const fail = () => {
      throw new DOMException('denied', 'SecurityError')
    }
    const broken = () => ({ getItem: fail, setItem: fail, removeItem: fail })

    for (const storage of [fail, broken]) {
      expect(loadGame(NOW, storage)).toBeNull()
      expect(() => saveGame(game, storage)).not.toThrow()
      expect(() => clearSave(storage)).not.toThrow()
    }
  })
})
