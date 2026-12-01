import { describe, expect, test } from 'vitest'
import { codexOf, entriesOf, keyOf, record, type EntryKey } from './codex.ts'
import { levelRow } from './content.ts'
import { MAX_ENERGY } from './energy.ts'
import { boardFrom, cell, discover, drop, entryState, generator, item, sell, spawn, startingGame, upgrade, type Game } from './model.ts'

const NOW = 1_800_000_000_000

// Every 东京 entry but the ones named, as found.
const allBut = (...missing: EntryKey[]): ReadonlySet<EntryKey> =>
  new Set(entriesOf('tokyo').map(keyOf).filter((key) => !missing.includes(key)))

describe('the 东京 book', () => {
  test('has 44 entries: each generator\'s 7 levels, then its chain\'s 15 items', () => {
    const sections = codexOf('tokyo')

    expect(sections.map((section) => [section.generator, section.chain])).toEqual([
      ['riceBasket', 'rice'],
      ['fishingRod', 'fish'],
    ])
    expect(sections[0].tiers.map(keyOf)).toEqual(['riceBasket-1', 'riceBasket-2', 'riceBasket-3', 'riceBasket-4', 'riceBasket-5', 'riceBasket-6', 'riceBasket-7'])
    expect(sections[1].items.map(keyOf).slice(0, 3)).toEqual(['fish-1', 'fish-2', 'fish-3'])
    expect(sections[1].items).toHaveLength(15)
    expect(entriesOf('tokyo')).toHaveLength(44)
  })
})

describe('a new game', () => {
  test('has found the items on the starting board and each generator\'s first level, and nothing else', () => {
    expect([...startingGame.found].toSorted()).toEqual(['fish-1', 'fish-2', 'fishingRod-1', 'rice-1', 'rice-2', 'riceBasket-1'])
  })

  test('has nothing new to discover', () => {
    expect(discover(startingGame, NOW)).toEqual({ game: startingGame, finds: [] })
  })
})

describe('discover', () => {
  test('a merge that makes a new item finds it and pays its reward', () => {
    const board = boardFrom([
      [0, 0, item('rice', 2)],
      [1, 0, item('rice', 2)],
    ])
    const merged = drop(board, startingGame.levels, cell(0, 0), cell(1, 0))
    const game = { ...startingGame, board: merged.board, coins: 7 }

    const { game: next, finds } = discover(game, NOW)

    expect(finds).toEqual([{ kind: 'entry', entry: item('rice', 3), reward: { coins: 18, energy: 0 } }])
    expect(next.coins).toBe(7 + 18)
    expect(next.found.has('rice-3')).toBe(true)
    expect(next.board).toBe(game.board)
  })

  test('a spawn of a new item finds it', () => {
    // A level-2 basket makes a 米粒 15% of the time, new to a game that has found only 稻穗.
    const game: Game = { ...startingGame, board: boardFrom([[3, 4, generator('riceBasket')]]), levels: { riceBasket: 2, fishingRod: 1 }, found: new Set(['rice-1', 'riceBasket-1', 'riceBasket-2', 'fishingRod-1']) }
    const spawned = spawnUntil(game, 2)

    const { game: next, finds } = discover(spawned, NOW)

    expect(finds).toEqual([{ kind: 'entry', entry: item('rice', 2), reward: { coins: 8, energy: 0 } }])
    expect(next.coins).toBe(spawned.coins + 8)
  })

  test('an upgrade finds the generator\'s new level and pays its reward', () => {
    const game = { ...startingGame, coins: levelRow('fishingRod', 2).upgradePrice, player: { level: 2, xp: 0 } }
    const upgraded = upgrade(game, 'fishingRod')
    if (upgraded.result !== 'upgraded') throw new Error(upgraded.result)

    const { game: next, finds } = discover(upgraded.game, NOW)

    expect(finds).toEqual([{ kind: 'entry', entry: { kind: 'generator', id: 'fishingRod', level: 2 }, reward: { coins: 20, energy: 0 } }])
    expect(next.coins).toBe(20)
  })

  test('pays each new entry once: running it again, or the item leaving and coming back, pays nothing', () => {
    const board = boardFrom([
      [0, 0, item('fish', 3)],
      [3, 4, generator('fishingRod')],
      [1, 4, generator('riceBasket')],
    ])
    const first = discover({ ...startingGame, board }, NOW)
    expect(first.finds).toHaveLength(1)

    expect(discover(first.game, NOW)).toEqual({ game: first.game, finds: [] })

    const sold = sell(first.game, cell(0, 0))
    expect(discover(sold.game, NOW).finds).toEqual([])
    expect(discover({ ...sold.game, board }, NOW).finds).toEqual([])
  })

  test.each([
    [item('rice', 4), 32],
    [item('fish', 7), 98],
    [item('rice', 10), 200],
    [item('fish', 11), 500],
    [item('rice', 15), 2000],
  ])('finding %o pays %i coins', (found, coins) => {
    const game = { ...startingGame, board: boardFrom([[0, 0, found]]) }

    expect(discover(game, NOW).finds).toEqual([{ kind: 'entry', entry: found, reward: { coins, energy: 0 } }])
  })

  test.each([
    [3, [20, 45]],
    [7, [20, 45, 80, 125, 180, 245]],
  ] as const)('reaching level %i of a generator found at level 1 pays each level on the way', (level, coins) => {
    const game = { ...startingGame, levels: { riceBasket: level, fishingRod: 1 } as const }

    expect(discover(game, NOW).finds.map((find) => find.reward.coins)).toEqual(coins)
  })

  test('several new items at once are each found, in book order', () => {
    const board = boardFrom([
      [0, 0, item('fish', 4)],
      [1, 0, item('rice', 5)],
      [2, 0, item('rice', 3)],
    ])

    const { game, finds } = discover({ ...startingGame, board }, NOW)

    expect(finds.map((find) => find.kind === 'entry' && keyOf(find.entry))).toEqual(['rice-3', 'rice-5', 'fish-4'])
    expect(game.coins).toBe(18 + 50 + 32)
  })

  test('the last item of a chain also pays the chain bonus of coins and 体力, once', () => {
    const game: Game = {
      ...startingGame,
      board: boardFrom([[0, 0, item('rice', 15)]]),
      coins: 0,
      energy: { points: 40, at: NOW },
      found: allBut('rice-15', 'fish-15'),
    }

    const { game: next, finds } = discover(game, NOW)

    expect(finds).toEqual([
      { kind: 'entry', entry: item('rice', 15), reward: { coins: 2000, energy: 0 } },
      { kind: 'chain', chain: 'rice', reward: { coins: 3000, energy: 100 } },
    ])
    expect(next.coins).toBe(5000)
    expect(next.energy.points).toBe(140)
    expect(discover(next, NOW).finds).toEqual([])
  })

  test('the last entry of the city pays the city bonus too, once, and 体力 may go past the max', () => {
    const game: Game = {
      ...startingGame,
      board: boardFrom([[0, 0, item('fish', 15)]]),
      coins: 0,
      energy: { points: MAX_ENERGY, at: NOW },
      found: allBut('fish-15'),
    }

    const { game: next, finds } = discover(game, NOW)

    expect(finds.map((find) => find.kind)).toEqual(['entry', 'chain', 'city'])
    expect(finds[2]).toEqual({ kind: 'city', city: 'tokyo', reward: { coins: 5000, energy: 150 } })
    expect(next.coins).toBe(2000 + 3000 + 5000)
    expect(next.energy.points).toBe(MAX_ENERGY + 100 + 150)
    expect(discover(next, NOW).finds).toEqual([])
  })

  test('a generator level that finishes the city pays the city bonus but no chain bonus', () => {
    const game: Game = { ...startingGame, board: boardFrom([]), coins: 0, levels: { riceBasket: 7, fishingRod: 7 }, found: allBut('fishingRod-7') }

    expect(discover(game, NOW).finds.map((find) => find.kind)).toEqual(['entry', 'city'])
  })
})

describe('entryState', () => {
  const tier = (level: 2 | 3) => ({ kind: 'generator', id: 'riceBasket', level }) as const

  test('in a new game: the starting items are found, items up to the level-1 cap of 5 are to find, and the rest are locked', () => {
    expect([1, 2, 3, 5, 6, 15].map((level) => entryState(startingGame, item('rice', level)))).toEqual(['found', 'found', 'unknown', 'unknown', 'locked', 'locked'])
  })

  test('a generator level is locked until the player level that unlocks it, then to find, then found once reached', () => {
    expect(entryState(startingGame, tier(2))).toBe('locked')
    expect(entryState({ ...startingGame, player: { level: 2, xp: 0 } }, tier(2))).toBe('unknown')
    expect(entryState({ ...startingGame, found: new Set([...startingGame.found, 'riceBasket-2']) }, tier(2))).toBe('found')
  })

  test('an upgrade lifts the cap, so more items are to find', () => {
    const game = { ...startingGame, levels: { riceBasket: 2, fishingRod: 1 } as const }

    expect([7, 8].map((level) => entryState(game, item('rice', level)))).toEqual(['unknown', 'locked'])
    expect(entryState(game, item('fish', 6))).toBe('locked')
  })

  test('an item found above the cap, from an old save, shows as found', () => {
    expect(entryState({ ...startingGame, found: new Set([...startingGame.found, 'rice-10']) }, item('rice', 10))).toBe('found')
  })
})

describe('record', () => {
  test('ignores keys that are not entries', () => {
    const found = new Set<EntryKey>(['rice-1'])

    expect(record(found, ['rice-16', 'rice-0', 'bread-1' as EntryKey])).toEqual({ found, finds: [] })
  })
})

// Taps the generator on `game`'s board until it makes an item of `level`, returning that game.
function spawnUntil(game: Game, level: number): Game {
  const at = game.board.findIndex((piece) => piece?.kind === 'generator')
  for (let seed = 1; seed < 100; seed++) {
    const outcome = spawn({ ...game, spawnSeed: seed }, at as ReturnType<typeof cell>, NOW)
    if (outcome.result === 'spawned' && outcome.item.level === level) return outcome.game
  }
  throw new Error(`no seed below 100 spawns level ${level}`)
}
