import { describe, expect, test } from 'vitest'
import { chains, cities } from './content.ts'
import { COLS, ROWS, boardFrom, capOf, cell, discover, gainXp, generator, here, item, present, orderOf, startingCity, startingGame, type CityState, type Game } from './model.ts'
import { MAX_ENERGY } from './energy.ts'
import { DISCARDED_KEY, SAVE_KEY, clearSave, loadGame, migrate, parse, saveGame, serialize } from './save.ts'

// The moment each save is loaded, a few minutes after `game` last changed its 体力.
const NOW = 1_800_000_300_000
const read = (text: unknown) => parse(text, NOW)

// A game some way into play: generators moved and upgraded, items merged up both chains, one
// of them above its generator's cap (a 拉面 from before the 15-item chains), a 饭团 sold, coins
// earned, four orders on the cards, and every item below the ones she has, and every
// generator level she reached, found in the 美食图鉴.
const tokyo: CityState = {
  board: boardFrom([
    [0, 0, generator('fishingRod')],
    [6, 8, generator('riceBasket')],
    [1, 0, item('rice', 1)],
    [2, 0, item('rice', 3)],
    [3, 3, item('rice', 7)],
    [4, 4, item('fish', 9)],
    [5, 7, item('fish', 1)],
  ]),
  sold: item('rice', 4),
  orders: [orderOf([item('fish', 3)]), orderOf([item('rice', 2), item('rice', 4)]), orderOf([item('rice', 2), item('rice', 2)]), orderOf([item('fish', 5)])],
  orderSeed: 2024,
  levels: { riceBasket: 3, fishingRod: 2 },
  spawnSeed: 31337,
}
const game: Game = {
  currentCity: 'tokyo',
  cities: { ...startingGame.cities, tokyo },
  coins: 137,
  energy: { points: 37, at: NOW - 250_000 },
  player: { level: 4, xp: 57 },
  found: new Set([
    ...[1, 2, 3, 4, 5, 6, 7].map((level) => `rice-${level}` as const),
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((level) => `fish-${level}` as const),
    'riceBasket-1',
    'riceBasket-2',
    'riceBasket-3',
    'fishingRod-1',
    'fishingRod-2',
  ]),
}

// The stored JSON of `game`, as a plain object to break on purpose.
type StoredCity = { board: unknown[]; sold: unknown; orders: unknown[]; orderSeed: unknown; levels: unknown; spawnSeed: unknown }
type Stored = {
  version: unknown
  currentCity: unknown
  cities: Record<string, StoredCity>
  coins: unknown
  energy: unknown
  energyAt: unknown
  level: unknown
  xp: unknown
  found: unknown
}
// `game` with `change` made to its 东京.
const withTokyo = (change: Partial<CityState>, rest: Partial<Game> = {}): Game => ({ ...game, ...rest, cities: { ...game.cities, tokyo: { ...tokyo, ...change } } })
const startingBoard = startingCity('tokyo').board

const stored = () => JSON.parse(serialize(game)) as Stored
// The stored JSON of `game` with `change` made to its 东京.
const storedTokyo = (change: Partial<StoredCity>) => {
  const save = stored()
  return { ...save, cities: { ...save.cities, tokyo: { ...save.cities.tokyo, ...change } } }
}
// `game` as version 7 stored it, with 东京's state at the top and no other city.
const v7 = () => {
  const { cities, currentCity, ...save } = stored()
  return { ...save, ...cities.tokyo, version: 7 }
}
const text = (value: unknown) => JSON.stringify(value)

describe('serialize and parse', () => {
  test('a game round-trips exactly', () => {
    expect(read(serialize(game))).toEqual(game)
    expect(read(serialize(startingGame))).toEqual(startingGame)
  })

  test('the same game always stores the same text', () => {
    expect(serialize(read(serialize(game))!)).toBe(serialize(game))
  })

  test('keeps an item above its generator\'s cap', () => {
    // A level-2 fishing rod merges fish up to level 7.
    expect(capOf('fish', tokyo.levels)).toBe(7)
    expect(here(read(serialize(game))!).board[cell(4, 4)]).toEqual(item('fish', 9))
  })

  test('the stored form is version 8 with each city by its id and pieces and generators named by their content ids', () => {
    const save = stored()
    const city = save.cities.tokyo

    expect(save.version).toBe(8)
    expect(save.currentCity).toBe('tokyo')
    expect(Object.keys(save.cities)).toEqual(['tokyo', 'paris'])
    expect(city.board).toHaveLength(COLS * ROWS)
    expect(city.board[cell(3, 3)]).toEqual({ kind: 'item', chain: 'rice', level: 7 })
    expect(city.board[cell(0, 0)]).toEqual({ kind: 'generator', id: 'fishingRod' })
    expect(city.board[cell(6, 0)]).toBeNull()
    expect(city.sold).toEqual({ kind: 'item', chain: 'rice', level: 4 })
    expect(save.coins).toBe(137)
    expect(city.orders[1]).toEqual({ wants: [{ kind: 'item', chain: 'rice', level: 2 }, { kind: 'item', chain: 'rice', level: 4 }] })
    expect(city.orderSeed).toBe(2024)
    expect(city.levels).toEqual({ riceBasket: 3, fishingRod: 2 })
    expect(city.spawnSeed).toBe(31337)
    expect(save.cities.paris.levels).toEqual({ flourSack: 1, milkPail: 1 })
    expect(save.energy).toBe(37)
    expect(save.energyAt).toBe(NOW - 250_000)
    expect(save.level).toBe(4)
    expect(save.xp).toBe(57)
    // In book order: each generator's levels, then its chain.
    expect(save.found).toEqual([
      'riceBasket-1', 'riceBasket-2', 'riceBasket-3',
      'rice-1', 'rice-2', 'rice-3', 'rice-4', 'rice-5', 'rice-6', 'rice-7',
      'fishingRod-1', 'fishingRod-2',
      'fish-1', 'fish-2', 'fish-3', 'fish-4', 'fish-5', 'fish-6', 'fish-7', 'fish-8', 'fish-9',
    ])
  })

  test('keeps a found entry that is no longer on the board', () => {
    const later = { ...game, found: new Set([...game.found, 'rice-12' as const]) }

    expect(read(serialize(later))!.found).toEqual(later.found)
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
    ['version 9, from a newer build', text({ ...stored(), version: 9 })],
    ['a fractional version', text({ ...stored(), version: 1.5 })],
    ['no cities', text({ ...stored(), cities: undefined })],
    ['cities that are a list', text({ ...stored(), cities: [stored().cities.tokyo] })],
    ['no city it knows', text({ ...stored(), cities: { rome: stored().cities.tokyo } })],
    ['no city with a 7×9 board', text({ ...stored(), cities: { tokyo: { ...stored().cities.tokyo, board: [] }, paris: 'paris' } })],
    ['a version 7 board one cell short', text({ ...v7(), board: v7().board.slice(1) })],
  ])('%s', (_, input) => {
    expect(read(input)).toBeNull()
  })
})

describe('parse starts a city fresh when its own state cannot be read, and keeps the rest', () => {
  test.each([
    ['no board', undefined],
    ['a board that is not a list', { 0: null } as unknown as unknown[]],
    ['a board one cell short', stored().cities.tokyo.board.slice(1)],
    ['a board one cell long', [...stored().cities.tokyo.board, null]],
  ])('东京 with %s', (_, board) => {
    expect(read(text(storedTokyo({ board })))).toEqual({ ...game, cities: { ...game.cities, tokyo: startingCity('tokyo') } })
  })

  test.each([
    ['missing', undefined],
    ['text', 'paris'],
  ])('巴黎 %s', (_, bad) => {
    const save = stored()

    expect(read(text({ ...save, cities: { tokyo: save.cities.tokyo, paris: bad } }))).toEqual(game)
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
    save.cities.tokyo.board[cell(6, 0)] = bad

    const parsed = read(text(save))!

    expect(here(parsed).board[cell(6, 0)]).toBeNull()
    expect(parsed).toEqual(game)
  })

  test.each([
    ['an unknown chain', { kind: 'item', chain: 'cake', level: 1 }],
    ['an out-of-range level', { kind: 'item', chain: 'rice', level: 16 }],
    ['a generator', { kind: 'generator', id: 'riceBasket' }],
    ['text', 'rice'],
    ['nothing at all', undefined],
  ])('a sold %s leaves the zone empty and keeps the board', (_, bad) => {
    const parsed = read(text(storedTokyo({ sold: bad })))!

    expect(here(parsed).sold).toBeNull()
    expect(here(parsed).board).toEqual(tokyo.board)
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
    save.cities.tokyo.orders[1] = bad

    const parsed = read(text(save))!

    expect(here(parsed).orders[0]).toEqual(tokyo.orders[0])
    expect(here(parsed).orders[2]).toEqual(tokyo.orders[2])
    expect(here(parsed).orders[3]).toEqual(tokyo.orders[3])
    expect(here(parsed).orders[1].wants.every((want) => want.level >= 2 && want.level <= capOf(want.chain, tokyo.levels))).toBe(true)
    expect([tokyo.orders[0], tokyo.orders[2], tokyo.orders[3]]).not.toContainEqual(here(parsed).orders[1])
    expect(here(parsed).orderSeed).not.toBe(tokyo.orderSeed)
    expect(read(text(save))).toEqual(parsed)
  })

  test('missing orders are all drawn, four different ones', () => {
    const parsed = read(text(storedTokyo({ orders: undefined })))!

    expect(here(parsed).orders).toHaveLength(4)
    expect(new Set(here(parsed).orders.map((order) => JSON.stringify(order))).size).toBe(4)
  })

  test('an order missing from the end is drawn and the others stay', () => {
    const parsed = read(text(storedTokyo({ orders: stored().cities.tokyo.orders.slice(0, 3) })))!

    expect(here(parsed).orders.slice(0, 3)).toEqual(tokyo.orders.slice(0, 3))
    expect(here(parsed).orders).toHaveLength(4)
  })

  test('the wants of an order are read in any order', () => {
    const save = stored()
    save.cities.tokyo.orders[1] = { wants: [{ kind: 'item', chain: 'rice', level: 4 }, { kind: 'item', chain: 'rice', level: 2 }] }

    expect(read(text(save))).toEqual(game)
  })

  test.each([
    ['below 0', -1],
    ['a fraction', 0.5],
    ['2^32 or more', 2 ** 32],
    ['text', '2024'],
  ])('an order seed %s is replaced and the orders stay', (_, bad) => {
    const parsed = read(text(storedTokyo({ orderSeed: bad })))!

    expect(here(parsed).orders).toEqual(tokyo.orders)
    expect(here(parsed).orderSeed).toBe(startingCity('tokyo').orderSeed)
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
    const parsed = read(text(storedTokyo({ levels: { riceBasket: bad, fishingRod: 2 } })))

    expect(parsed).toEqual(withTokyo({ levels: { riceBasket: 1, fishingRod: 2 } }))
  })

  test('a level for a generator content.ts does not know is dropped', () => {
    expect(read(text(storedTokyo({ levels: { riceBasket: 3, fishingRod: 2, oven: 3 } })))).toEqual(game)
  })

  test.each([
    ['missing', undefined],
    ['a list', [3, 2]],
    ['text', 'max'],
  ])('levels that are %s put every generator at level 1', (_, bad) => {
    expect(read(text(storedTokyo({ levels: bad })))).toEqual(withTokyo({ levels: { riceBasket: 1, fishingRod: 1 } }))
  })

  test.each([
    ['below 0', -1],
    ['a fraction', 0.5],
    ['2^32 or more', 2 ** 32],
    ['text', '31337'],
    ['missing', undefined],
  ])('a spawn seed %s is replaced and the rest stays', (_, bad) => {
    expect(read(text(storedTokyo({ spawnSeed: bad })))).toEqual(withTokyo({ spawnSeed: startingCity('tokyo').spawnSeed }))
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

  test('a level-11 save from the old curve keeps its level, stops one short of 12, and its next XP levels up', () => {
    // The old curve took 1320 XP from level 11; the per-city curve takes 巴黎's first, 20 × its scale.
    const loaded = read(text({ ...stored(), level: 11, xp: 1000 }))!
    expect(loaded.player).toEqual({ level: 11, xp: 20 * cities.paris.scale - 1 })
    expect(gainXp(loaded, 1, NOW).levelUp).toMatchObject({ level: 12 })
  })

  test('a 美食图鉴 key it does not know, or that is not text, is dropped and the rest stay', () => {
    const parsed = read(text({ ...stored(), found: ['rice-2', 'rice-16', 'rice-0', 'taco-2', 'oven-1', 'fishingRod-8', 7, null, { kind: 'item' }, 'fish-12'] }))!

    expect([...parsed.found].toSorted()).toEqual(
      ['rice-2', 'fish-12', 'rice-1', 'rice-3', 'rice-7', 'fish-9', 'fish-1', 'riceBasket-1', 'riceBasket-2', 'riceBasket-3', 'fishingRod-1', 'fishingRod-2'].toSorted(),
    )
  })

  test.each([
    ['missing', undefined],
    ['text', 'rice-1'],
    ['an object', { 'rice-1': true }],
  ])('a 美食图鉴 that is %s holds only what is on the board and the generator levels', (_, bad) => {
    const parsed = read(text({ ...stored(), found: bad }))!

    expect([...parsed.found].toSorted()).toEqual(
      ['rice-1', 'rice-3', 'rice-7', 'fish-9', 'fish-1', 'riceBasket-1', 'riceBasket-2', 'riceBasket-3', 'fishingRod-1', 'fishingRod-2'].toSorted(),
    )
  })

  test('an item on the board or a generator level missing from the 美食图鉴 counts as found', () => {
    const parsed = read(text({ ...stored(), found: [] }))!

    expect(parsed.found.has('fish-9')).toBe(true)
    expect(parsed.found.has('riceBasket-3')).toBe(true)
    expect(parsed.found.has('fish-8')).toBe(false)
  })

  test('a game in 巴黎 round-trips, with 东京 kept as she left it', () => {
    const inParis: Game = { ...game, currentCity: 'paris', player: { level: 13, xp: 40 }, found: new Set([...game.found, ...present('paris', startingCity('paris'))]) }

    expect(read(serialize(inParis))).toEqual(inParis)
  })

  test.each([
    ['a city it does not know', 'rome'],
    ['a city not open at her level', 'paris'],
    ['text that is not a city', 7],
    ['missing', undefined],
  ])('a current city that is %s is 东京', (_, bad) => {
    expect(read(text({ ...stored(), currentCity: bad }))!.currentCity).toBe('tokyo')
  })

  test('a 东京 piece on the 巴黎 board, or a 巴黎 piece on the 东京 board, is emptied', () => {
    const save = stored()
    save.cities.tokyo.board[cell(6, 0)] = { kind: 'item', chain: 'bread', level: 2 }
    save.cities.paris.board[cell(0, 0)] = { kind: 'item', chain: 'rice', level: 2 }
    save.cities.paris.board[cell(1, 0)] = { kind: 'generator', id: 'riceBasket' }

    expect(read(text(save))).toEqual(game)
  })

  test('a 巴黎 order asking for a 东京 item is drawn again from 巴黎', () => {
    const save = stored()
    save.cities.paris.orders[2] = { wants: [{ kind: 'item', chain: 'rice', level: 3 }] }

    const paris = read(text(save))!.cities.paris

    expect(paris.orders[2].wants.every((want) => want.chain === 'bread' || want.chain === 'dairy')).toBe(true)
    expect(paris.orders.filter((_, i) => i !== 2)).toEqual(startingCity('paris').orders.filter((_, i) => i !== 2))
  })

  test('a 巴黎 generator level is kept, and a 东京 one stored under 巴黎 is dropped', () => {
    const save = stored()
    save.cities.paris.levels = { flourSack: 4, milkPail: 2, riceBasket: 7 }

    expect(read(text(save))!.cities.paris.levels).toEqual({ flourSack: 4, milkPail: 2 })
  })

  test('only the city she is in counts as found: 巴黎\'s starting items wait until she gets there', () => {
    const fresh = read(serialize(startingGame))!

    expect(fresh.found.has('bread-1')).toBe(false)
    expect(read(serialize({ ...startingGame, currentCity: 'paris', player: { level: 11, xp: 0 } }))!.found.has('bread-1')).toBe(true)
  })

  test('a second copy of a generator is dropped', () => {
    const save = stored()
    save.cities.tokyo.board[cell(6, 0)] = { kind: 'generator', id: 'fishingRod' }

    const parsed = read(text(save))!

    expect(here(parsed).board[cell(6, 0)]).toBeNull()
    expect(here(parsed).board.filter((piece) => piece?.kind === 'generator')).toHaveLength(2)
  })

  test('a missing generator goes back to its starting cell', () => {
    const save = stored()
    save.cities.tokyo.board[cell(0, 0)] = { kind: 'generator', id: 'oven' }

    const parsed = read(text(save))!

    expect(here(parsed).board[cell(0, 0)]).toBeNull()
    expect(here(parsed).board[cell(5, 4)]).toEqual(generator('fishingRod'))
  })

  test('a missing generator whose starting cell is taken goes to the first empty cell', () => {
    const save = stored()
    save.cities.tokyo.board[cell(0, 0)] = null
    save.cities.tokyo.board[cell(5, 4)] = { kind: 'item', chain: 'fish', level: 2 }

    const parsed = read(text(save))!

    expect(here(parsed).board[cell(5, 4)]).toEqual(item('fish', 2))
    expect(here(parsed).board[cell(0, 0)]).toEqual(generator('fishingRod'))
  })
})

// `game` as version 5 stored it, before the 15-item chains: the same pieces at their old levels
// (🌾🍚🍙🍣🍱 were rice 1 to 5, 🐟🍥🍜 fish 1 to 3), and orders in the old levels too.
const OLD: Record<string, Record<number, number>> = { rice: { 1: 1, 3: 2, 4: 3, 7: 4, 10: 5 }, fish: { 1: 1, 3: 2, 9: 3 } }
const old = (piece: unknown) => {
  const saved = piece as { kind: string; chain: string; level: number } | null
  return saved?.kind === 'item' ? { ...saved, level: OLD[saved.chain][saved.level] } : saved
}
const v6 = () => {
  const { found, ...save } = v7()
  return { ...save, version: 6 }
}
const v5 = () => ({
  ...v6(),
  version: 5,
  board: v7().board.map(old),
  sold: old(v7().sold),
  orders: [
    { wants: [{ kind: 'item', chain: 'fish', level: 3 }] },
    { wants: [{ kind: 'item', chain: 'rice', level: 2 }] },
    { wants: [{ kind: 'item', chain: 'rice', level: 4 }] },
  ],
})

// What a save from before the 15-item chains loads as: `expected`, with four orders drawn afresh within the caps.
function expectMigrated(parsed: Game | null, expected: Game) {
  const { orders, orderSeed } = here(parsed!)
  expect(parsed).toEqual({ ...expected, cities: { ...expected.cities, tokyo: { ...here(expected), orders, orderSeed } } })
  expect(orders).toHaveLength(4)
  expect(new Set(here(parsed!).orders.map((order) => JSON.stringify(order))).size).toBe(4)
  for (const want of here(parsed!).orders.flatMap((order) => order.wants)) {
    expect(want.level).toBeGreaterThanOrEqual(2)
    expect(want.level).toBeLessThanOrEqual(capOf(want.chain, here(expected).levels))
  }
}

describe('a version 7 save', () => {
  test('loads with everything it held as 东京, where she is, and a fresh 巴黎', () => {
    expect(read(text(v7()))).toEqual(game)
  })

  test('keeps a player past 东京 in 东京, with 巴黎 open to her and still fresh', () => {
    const parsed = read(text({ ...v7(), level: 12, xp: 0 }))!

    expect(parsed.currentCity).toBe('tokyo')
    expect(parsed.cities.tokyo).toEqual(tokyo)
    expect(parsed.cities.paris).toEqual(startingCity('paris'))
  })

  test('then saves as version 8 and loads back the same', () => {
    const parsed = read(text(v7()))!

    expect(JSON.parse(serialize(parsed)).version).toBe(8)
    expect(read(serialize(parsed))).toEqual(parsed)
  })
})

describe('a version 6 save', () => {
  test('finds every item on the board and on 出售, every item below them, and each generator level up to its own', () => {
    // 稻穗, 米饭, 寿司 and the sold 饭团 find rice 1 to 7; 小鱼 and 拉面, above the level-2 rod's cap, fish 1 to 9.
    expect(read(text(v6()))).toEqual(game)
  })

  test('finds nothing else', () => {
    const save = v6()
    save.board = save.board.map((piece) => ((piece as { kind?: string } | null)?.kind === 'generator' ? piece : null))
    save.board[cell(3, 3)] = { kind: 'item', chain: 'fish', level: 3 }

    const parsed = read(text({ ...save, sold: { kind: 'item', chain: 'rice', level: 2 }, levels: { riceBasket: 2, fishingRod: 1 } }))!

    expect([...parsed.found].toSorted()).toEqual(['fish-1', 'fish-2', 'fish-3', 'fishingRod-1', 'rice-1', 'rice-2', 'riceBasket-1', 'riceBasket-2'])
  })

  test('pays nothing for what it found', () => {
    const parsed = read(text(v6()))!

    expect(discover(parsed, NOW)).toEqual({ game: parsed, finds: [] })
    expect(parsed.coins).toBe(game.coins)
    expect(parsed.energy).toEqual(game.energy)
  })

  test('skips pieces and levels that are not real', () => {
    const save = v6()
    save.board[cell(6, 0)] = { kind: 'item', chain: 'rice', level: 99 }
    save.board[cell(6, 1)] = { kind: 'item', chain: 'taco', level: 2 }

    const parsed = read(text({ ...save, levels: { riceBasket: 3, fishingRod: 'two', oven: 4 } }))!

    expect([...parsed.found].filter((key) => key.startsWith('fishingRod'))).toEqual(['fishingRod-1'])
    expect(parsed.found).toEqual(new Set([...game.found].filter((key) => key !== 'fishingRod-2')))
  })

  test('then saves as version 8 and loads back the same', () => {
    const parsed = read(text(v6()))!

    expect(JSON.parse(serialize(parsed)).version).toBe(8)
    expect(read(serialize(parsed))).toEqual(parsed)
  })
})

describe('a version 5 save', () => {
  test.each([
    ['rice', 1, 1, '🌾'],
    ['rice', 2, 3, '🍚'],
    ['rice', 3, 4, '🍙'],
    ['rice', 4, 7, '🍣'],
    ['rice', 5, 10, '🍱'],
    ['fish', 1, 1, '🐟'],
    ['fish', 2, 3, '🍥'],
    ['fish', 3, 9, '🍜'],
  ] as const)('turns %s level %i into level %i, the same %s, on the board and on 出售', (chain, from, to, emoji) => {
    const save = v5()
    save.board[cell(6, 0)] = { kind: 'item', chain, level: from }

    const parsed = read(text({ ...save, sold: { kind: 'item', chain, level: from } }))!

    expect(here(parsed).board[cell(6, 0)]).toEqual(item(chain, to))
    expect(here(parsed).sold).toEqual(item(chain, to))
    expect(chains[chain][to - 1].emoji).toBe(emoji)
  })

  test('keeps everything else, items above their cap too, and draws four new orders within the caps', () => {
    expectMigrated(read(text(v5())), game)
  })

  test.each([1, 2, 3] as const)('keeps a level-%i generator at that level', (level) => {
    expect(here(read(text({ ...v5(), levels: { riceBasket: level, fishingRod: level } }))!).levels).toEqual({ riceBasket: level, fishingRod: level })
  })

  test('keeps a 🍱 that a level-1 basket cannot merge yet', () => {
    const save = v5()
    save.board[cell(6, 0)] = { kind: 'item', chain: 'rice', level: 5 }

    const parsed = read(text({ ...save, levels: { riceBasket: 1, fishingRod: 1 } }))!

    expect(here(parsed).board[cell(6, 0)]).toEqual(item('rice', 10))
    expect(capOf('rice', here(parsed).levels)).toBe(5)
  })

  test('empties an item at a level version 5 never had', () => {
    const save = v5()
    save.board[cell(6, 0)] = { kind: 'item', chain: 'fish', level: 4 }

    expect(here(read(text(save))!).board[cell(6, 0)]).toBeNull()
  })

  test('then saves as version 8 and loads back the same', () => {
    const parsed = read(text(v5()))!

    expect(JSON.parse(serialize(parsed)).version).toBe(8)
    expect(read(serialize(parsed))).toEqual(parsed)
  })
})

describe('a version 1 save', () => {
  const v1 = { version: 1, board: v5().board, recycled: { kind: 'item', chain: 'fish', level: 2 } }

  test('keeps its board, its recycled item as the sold one, and starts with no coins and four drawn orders', () => {
    const parsed = read(text(v1))!

    expect(here(parsed).board).toEqual(tokyo.board)
    expect(here(parsed).sold).toEqual(item('fish', 3))
    expect(parsed.coins).toBe(0)
    expect(parsed.player).toEqual({ level: 1, xp: 0 })
    expect(here(parsed).orders).toHaveLength(4)
    expect(new Set(here(parsed).orders.map((order) => JSON.stringify(order))).size).toBe(4)
  })

  test('draws the same orders every time, and then saves as version 8', () => {
    const parsed = read(text(v1))!

    expect(read(text(v1))).toEqual(parsed)
    expect(JSON.parse(serialize(parsed)).version).toBe(8)
    expect(read(serialize(parsed))).toEqual(parsed)
  })

  test('the starting board saved by version 1 loads with no coins, its 🍚 and 🍥 at their new levels', () => {
    // Version 1 stored the same cells, with 🍚 and 🍥 as level 2.
    const parsed = read(text({ version: 1, board: JSON.parse(serialize(startingGame)).cities.tokyo.board, recycled: null }))!

    expect(here(parsed).board).toEqual(startingBoard.map((piece) => (piece?.kind === 'item' && piece.level === 2 ? item(piece.chain, 3) : piece)))
    expect(here(parsed).sold).toBeNull()
    expect(parsed.coins).toBe(0)
  })
})

describe('a version 2 save', () => {
  const { levels, spawnSeed, energy, energyAt, level, xp, ...v2 } = { ...v5(), version: 2 }

  test('keeps its board, sold item, and coins, has every generator at level 1, full 体力, and player level 1', () => {
    expectMigrated(
      read(text(v2)),
      withTokyo(
        { levels: { riceBasket: 1, fishingRod: 1 }, spawnSeed: startingCity('tokyo').spawnSeed },
        {
          found: new Set([...game.found].filter((key) => !['riceBasket-2', 'riceBasket-3', 'fishingRod-2'].includes(key))),
          energy: { points: MAX_ENERGY, at: NOW },
          player: { level: 1, xp: 0 },
        },
      ),
    )
  })

  test('then saves as version 8 and loads back the same', () => {
    const parsed = read(text(v2))!

    expect(JSON.parse(serialize(parsed)).version).toBe(8)
    expect(read(serialize(parsed))).toEqual(parsed)
  })
})

describe('a version 3 save', () => {
  const { energy, energyAt, level, xp, ...v3 } = { ...v5(), version: 3 }

  test('keeps everything and starts with full 体力, dated to the load, and player level 1', () => {
    expectMigrated(read(text(v3)), { ...game, energy: { points: MAX_ENERGY, at: NOW }, player: { level: 1, xp: 0 } })
  })

  test('then saves as version 8 and loads back the same', () => {
    const parsed = read(text(v3))!

    expect(JSON.parse(serialize(parsed))).toMatchObject({ version: 8, energy: MAX_ENERGY, energyAt: NOW })
    expect(read(serialize(parsed))).toEqual(parsed)
  })
})

describe('a version 4 save', () => {
  const { level, xp, ...v4 } = { ...v5(), version: 4 }

  test('keeps everything and starts at player level 1 with no XP', () => {
    expectMigrated(read(text(v4)), { ...game, player: { level: 1, xp: 0 } })
  })

  test('then saves as version 8 and loads back the same', () => {
    const parsed = read(text(v4))!

    expect(JSON.parse(serialize(parsed))).toMatchObject({ version: 8, level: 1, xp: 0 })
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
    const newer = text({ ...stored(), version: 9 })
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
