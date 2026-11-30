import { describe, expect, test } from 'vitest'
import { COLS, ROWS, boardFrom, cell, generator, item, startingGame, type Game } from './model.ts'
import { DISCARDED_KEY, SAVE_KEY, clearSave, loadGame, migrate, parse, saveGame, serialize } from './save.ts'

// A board some way into play: generators moved, items merged up both chains, and a 🍙 in the recycle zone.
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
  recycled: item('rice', 3),
}

// The stored JSON of `game`, as a plain object to break on purpose.
const stored = () => JSON.parse(serialize(game)) as { version: unknown; board: unknown[]; recycled: unknown }
const text = (value: unknown) => JSON.stringify(value)

describe('serialize and parse', () => {
  test('a game round-trips exactly', () => {
    expect(parse(serialize(game))).toEqual(game)
    expect(parse(serialize(startingGame))).toEqual(startingGame)
  })

  test('the same game always stores the same text', () => {
    expect(serialize(parse(serialize(game))!)).toBe(serialize(game))
  })

  test('the stored form is version 1 with pieces named by their content ids', () => {
    const save = stored()

    expect(save.version).toBe(1)
    expect(save.board).toHaveLength(COLS * ROWS)
    expect(save.board[cell(3, 3)]).toEqual({ kind: 'item', chain: 'rice', level: 5 })
    expect(save.board[cell(0, 0)]).toEqual({ kind: 'generator', id: 'fishingRod' })
    expect(save.board[cell(6, 0)]).toBeNull()
    expect(save.recycled).toEqual({ kind: 'item', chain: 'rice', level: 3 })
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
    ['version 2, from a newer build', text({ ...stored(), version: 2 })],
    ['a fractional version', text({ ...stored(), version: 1.5 })],
    ['no board', text({ ...stored(), board: undefined })],
    ['a board that is not a list', text({ ...stored(), board: { 0: null } })],
    ['a board one cell short', text({ ...stored(), board: stored().board.slice(1) })],
    ['a board one cell long', text({ ...stored(), board: [...stored().board, null] })],
  ])('%s', (_, input) => {
    expect(parse(input)).toBeNull()
  })
})

describe('parse empties what is wrong inside a readable save', () => {
  test.each([
    ['an unknown chain', { kind: 'item', chain: 'cake', level: 1 }],
    ['a chain inherited from Object', { kind: 'item', chain: 'toString', level: 1 }],
    ['level 0', { kind: 'item', chain: 'rice', level: 0 }],
    ['a level past the top of the chain', { kind: 'item', chain: 'fish', level: 4 }],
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

    const parsed = parse(text(save))!

    expect(parsed.board[cell(6, 0)]).toBeNull()
    expect(parsed).toEqual(game)
  })

  test.each([
    ['an unknown chain', { kind: 'item', chain: 'cake', level: 1 }],
    ['an out-of-range level', { kind: 'item', chain: 'rice', level: 6 }],
    ['a generator', { kind: 'generator', id: 'riceBasket' }],
    ['text', 'rice'],
    ['nothing at all', undefined],
  ])('a recycled %s leaves the zone empty and keeps the board', (_, bad) => {
    const parsed = parse(text({ ...stored(), recycled: bad }))!

    expect(parsed.recycled).toBeNull()
    expect(parsed.board).toEqual(game.board)
  })

  test('a second copy of a generator is dropped', () => {
    const save = stored()
    save.board[cell(6, 0)] = { kind: 'generator', id: 'fishingRod' }

    const parsed = parse(text(save))!

    expect(parsed.board[cell(6, 0)]).toBeNull()
    expect(parsed.board.filter((piece) => piece?.kind === 'generator')).toHaveLength(2)
  })

  test('a missing generator goes back to its starting cell', () => {
    const save = stored()
    save.board[cell(0, 0)] = { kind: 'generator', id: 'oven' }

    const parsed = parse(text(save))!

    expect(parsed.board[cell(0, 0)]).toBeNull()
    expect(parsed.board[cell(5, 4)]).toEqual(generator('fishingRod'))
  })

  test('a missing generator whose starting cell is taken goes to the first empty cell', () => {
    const save = stored()
    save.board[cell(0, 0)] = null
    save.board[cell(5, 4)] = { kind: 'item', chain: 'fish', level: 2 }

    const parsed = parse(text(save))!

    expect(parsed.board[cell(5, 4)]).toEqual(item('fish', 2))
    expect(parsed.board[cell(0, 0)]).toEqual(generator('fishingRod'))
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

    expect(loadGame(storage)).toBeNull()
    saveGame(game, storage)
    expect(loadGame(storage)).toEqual(game)
    clearSave(storage)
    expect(loadGame(storage)).toBeNull()
  })

  test('saving twice stores the same text', () => {
    const { storage, map } = memory()

    saveGame(game, storage)
    const first = map.get(SAVE_KEY)
    saveGame(game, storage)

    expect(map.get(SAVE_KEY)).toBe(first)
  })

  test('an unreadable save is set aside before the game starts fresh', () => {
    const newer = text({ ...stored(), version: 2 })
    const { storage, map } = memory({ [SAVE_KEY]: newer })

    expect(loadGame(storage)).toBeNull()
    expect(map.get(DISCARDED_KEY)).toBe(newer)
  })

  test('storage that throws neither crashes nor loads anything', () => {
    const fail = () => {
      throw new DOMException('denied', 'SecurityError')
    }
    const broken = () => ({ getItem: fail, setItem: fail, removeItem: fail })

    for (const storage of [fail, broken]) {
      expect(loadGame(storage)).toBeNull()
      expect(() => saveGame(game, storage)).not.toThrow()
      expect(() => clearSave(storage)).not.toThrow()
    }
  })
})
