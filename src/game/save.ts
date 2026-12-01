import { CITY_IDS, GENERATOR_LEVELS, chains, cityOf, generators, generatorsOf, isOpen, xpToNext, type ChainId, type CityId, type GeneratorId, type GeneratorLevel } from './content.ts'
import { ENTRIES, type EntryKey } from './codex.ts'
import { MAX_ENERGY, type Energy } from './energy.ts'
import {
  COLS,
  ORDER_COUNT,
  ROWS,
  capOf,
  generator,
  item,
  levelOf,
  orderOf,
  present,
  sameOrder,
  startingCity,
  withOrders,
  type Board,
  type CityState,
  type Game,
  type Item,
  type Levels,
  type Order,
  type Piece,
  type PlayerLevel,
} from './model.ts'

export const SAVE_KEY = 'tastetrek.save'
// A save this build can't read is copied here before the game starts fresh, so a newer
// save (say, after a rollback to an older deploy) is set aside rather than overwritten.
export const DISCARDED_KEY = 'tastetrek.save.discarded'

export const VERSION = 8

// The stored shape, version 8. Pieces name their chain and generator by the stable ids in content.ts.
type SavedItem = { kind: 'item'; chain: ChainId; level: number }
type SavedPiece = SavedItem | { kind: 'generator'; id: GeneratorId }
// One city's own state.
type SavedCity = {
  board: (SavedPiece | null)[]
  sold: SavedItem | null
  orders: { wants: SavedItem[] }[]
  orderSeed: number
  levels: Partial<Record<GeneratorId, GeneratorLevel>>
  spawnSeed: number
}
type SaveFile = {
  version: typeof VERSION
  // The city she is in, and each city's state by its id.
  currentCity: CityId
  cities: Record<CityId, SavedCity>
  coins: number
  // The 体力 points, and the time in milliseconds since the epoch when they were true.
  energy: number
  energyAt: number
  // The player's level ⭐ and the XP toward the next one.
  level: number
  xp: number
  // The 美食图鉴 entries found, by key, in book order.
  found: EntryKey[]
}

type Raw = { readonly [key: string]: unknown }
type Migration = (save: Raw) => Raw

// MIGRATIONS[n] turns a version-n save into a version-(n + 1) save. To change the format,
// bump VERSION, add the step from the old version here, and make parse read the new shape.
const MIGRATIONS: Readonly<Record<number, Migration>> = {
  // Version 1 had no coins or orders, and called the sold item `recycled`. parse draws the orders.
  1: ({ recycled, ...save }) => ({ ...save, sold: recycled, coins: 0, orders: [], orderSeed: startingCity('tokyo').orderSeed }),
  // Version 2 had no generator levels. parse puts each generator it doesn't find at level 1.
  2: (save) => ({ ...save, levels: {}, spawnSeed: startingCity('tokyo').spawnSeed }),
  // Version 3 had no 体力. It starts full, and parse dates it to the load.
  3: (save) => ({ ...save, energy: MAX_ENERGY }),
  // Version 4 had no player level. It starts at level 1 with no XP.
  4: (save) => ({ ...save, level: 1, xp: 0 }),
  // Version 5 had 5 rice and 3 fish levels. Each item becomes the new item it looked like, even
  // above its generator's cap, where it waits until the generator unlocks it. The generator
  // levels 1 to 3 stay as they are, and parse draws four new orders.
  5: ({ board, sold, ...save }) => ({ ...save, board: Array.isArray(board) ? board.map(fromV5) : board, sold: fromV5(sold), orders: [] }),
  // Version 6 had no 美食图鉴. Everything she holds is found, and so is everything she must have
  // had to make it. Nothing is paid for what she found before the book.
  6: (save) => ({ ...save, found: foundBefore(save) }),
  // Version 7 had one city. Its board, 出售, orders, generator levels, and seeds become 东京's,
  // where she is, and parse starts every other city fresh.
  7: ({ board, sold, orders, orderSeed, levels, spawnSeed, ...save }) => ({
    ...save,
    currentCity: 'tokyo',
    cities: { tokyo: { board, sold, orders, orderSeed, levels, spawnSeed } },
  }),
}

// The new level of each version-5 item, by chain then old level: 🌾🍚🍙🍣🍱 and 🐟🍥🍜.
export const V5_LEVELS: Readonly<Record<string, readonly number[]>> = { rice: [1, 3, 4, 7, 10], fish: [1, 3, 9] }

// A version-5 item at its new level. Anything else passes through for parse to judge, and an
// old level that never existed becomes level 0, which parse empties.
function fromV5(value: unknown): unknown {
  if (!isRaw(value) || value.kind !== 'item' || typeof value.chain !== 'string' || !Object.hasOwn(V5_LEVELS, value.chain)) return value
  const levels = V5_LEVELS[value.chain]
  const old = value.level
  return { ...value, level: typeof old === 'number' && Number.isInteger(old) && old >= 1 && old <= levels.length ? levels[old - 1] : 0 }
}

// The keys of each item on a version-6 board or on 出售 and every item below it in its chain,
// which merging it took, and of every level of each generator up to its own. parse drops any
// that are not real entries.
function foundBefore({ board, sold, levels }: Raw): string[] {
  const items = [...(Array.isArray(board) ? board : []), sold].flatMap((piece) =>
    isRaw(piece) && piece.kind === 'item' && typeof piece.chain === 'string' ? upTo(piece.chain, piece.level) : [],
  )
  const tiers = isRaw(levels) ? Object.entries(levels).flatMap(([id, level]) => upTo(id, level)) : []
  return [...items, ...tiers]
}

// `name`-1 up to `name`-`level`, when that top one is a real entry.
function upTo(name: string, level: unknown): string[] {
  if (typeof level !== 'number' || !ENTRIES.has(`${name}-${level}` as EntryKey)) return []
  return Array.from({ length: level }, (_, i) => `${name}-${i + 1}`)
}

// Brings a save up to `current`. A version below 1 never existed, and one above `current`
// was written by a newer build, so neither can be read.
export function migrate(save: Raw, current: number = VERSION, steps: Readonly<Record<number, Migration>> = MIGRATIONS): Raw | null {
  const from = save.version
  if (typeof from !== 'number' || !Number.isInteger(from) || from < 1 || from > current) return null
  let next = save
  for (let version = from; version < current; version++) {
    const step = steps[version]
    if (!step) return null
    next = { ...step(next), version: version + 1 }
  }
  return next
}

export function serialize(game: Game): string {
  const save: SaveFile = {
    version: VERSION,
    currentCity: game.currentCity,
    cities: Object.fromEntries(CITY_IDS.map((city) => [city, savedCity(city, game.cities[city])])) as Record<CityId, SavedCity>,
    coins: game.coins,
    energy: game.energy.points,
    energyAt: game.energy.at,
    level: game.player.level,
    xp: game.player.xp,
    found: [...ENTRIES.keys()].filter((key) => game.found.has(key)),
  }
  return JSON.stringify(save)
}

// Reads a stored save. Text that isn't a save of a known version, or that holds no city with a
// COLS × ROWS board, gives null. Inside a readable save, a city that is missing or has a board
// of the wrong size starts fresh, and inside a city a cell or sold item that isn't one of its
// real pieces becomes empty, an order that isn't a real order of its chains, or repeats an
// earlier one, is drawn again, and a generator without a real level is at level 1. A current
// city that isn't a real city open at her level is the first city. Coins that aren't a whole
// number from 0 up become 0, 体力 that isn't a whole number from 0 up is full, and a player
// level or XP that isn't a whole number in range is repaired by playerOf.
// `now` dates 体力 with no time of its own, and stands in for a time after it, which a
// clock set back can leave.
export function parse(text: unknown, now: number): Game | null {
  if (typeof text !== 'string') return null
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  const save = isRaw(data) ? migrate(data) : null
  if (!save || !isRaw(save.cities)) return null
  const saved = save.cities
  const read = CITY_IDS.map((city) => [city, isRaw(saved[city]) ? cityFrom(saved[city], city) : null] as const)
  if (read.every(([, state]) => state === null)) return null
  const cities = Object.fromEntries(read.map(([city, state]) => [city, state ?? startingCity(city)])) as Record<CityId, CityState>
  const { coins, energy, energyAt, level, xp } = save
  const player = playerOf(level, xp)
  const currentCity = CITY_IDS.find((city) => city === save.currentCity && isOpen(city, player.level)) ?? CITY_IDS[0]
  return {
    currentCity,
    cities,
    coins: typeof coins === 'number' && Number.isSafeInteger(coins) && coins >= 0 ? coins : 0,
    energy: energyOf(energy, energyAt, now),
    player,
    found: foundOf(save.found, currentCity, cities[currentCity]),
  }
}

// A city's state as saved, or null when its board isn't COLS × ROWS cells. Inside, every piece
// that isn't one of the city's real pieces is emptied, and the rest is repaired as parse says.
function cityFrom(save: Raw, city: CityId): CityState | null {
  if (!Array.isArray(save.board) || save.board.length !== COLS * ROWS) return null
  const start = startingCity(city)
  const { orderSeed, spawnSeed } = save
  const levels = levelsOf(save.levels, city)
  const slots: (Order | null)[] = []
  for (let i = 0; i < ORDER_COUNT; i++) {
    const order = Array.isArray(save.orders) ? orderFrom(save.orders[i], city, levels) : null
    slots.push(order && !slots.some((slot) => slot && sameOrder(slot, order)) ? order : null)
  }
  return {
    board: withEachGenerator(save.board.map((value) => pieceOf(value, city)), city),
    sold: itemOf(save.sold, city),
    ...withOrders(city, slots, isSeed(orderSeed) ? orderSeed : start.orderSeed, levels),
    levels,
    spawnSeed: isSeed(spawnSeed) ? spawnSeed : start.spawnSeed,
  }
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const browserStorage = () => localStorage

// Storage can be missing or throw (private browsing, blocked site data, a full quota).
// Then these do nothing and the game plays on without saving.

export function loadGame(now: number, storage: () => Store = browserStorage): Game | null {
  try {
    const text = storage().getItem(SAVE_KEY)
    if (text === null) return null
    const game = parse(text, now)
    if (!game) storage().setItem(DISCARDED_KEY, text)
    return game
  } catch {
    return null
  }
}

export function saveGame(game: Game, storage: () => Store = browserStorage): void {
  try {
    storage().setItem(SAVE_KEY, serialize(game))
  } catch {
    // Not saving is the fallback.
  }
}

export function clearSave(storage: () => Store = browserStorage): void {
  try {
    storage().removeItem(SAVE_KEY)
  } catch {
    // Unavailable storage holds no save.
  }
}

function savedCity(city: CityId, state: CityState): SavedCity {
  return {
    board: state.board.map((piece) => piece && saved(piece)),
    sold: state.sold && savedItem(state.sold),
    orders: state.orders.map((order) => ({ wants: order.wants.map(savedItem) })),
    orderSeed: state.orderSeed,
    levels: Object.fromEntries(generatorsOf(city).map((id) => [id, levelOf(state.levels, id)])),
    spawnSeed: state.spawnSeed,
  }
}

function saved(piece: Piece): SavedPiece {
  return piece.kind === 'item' ? savedItem(piece) : { kind: 'generator', id: piece.id }
}

function savedItem(piece: Item): SavedItem {
  return { kind: 'item', chain: piece.chain, level: piece.level }
}

function itemOf(value: unknown, city: CityId): Item | null {
  const piece = pieceOf(value, city)
  return piece?.kind === 'item' ? piece : null
}

// One or two of the city's items, each from level 2 up to its chain's cap, so an order never
// asks for an item she can't merge to.
function orderFrom(value: unknown, city: CityId, levels: Levels): Order | null {
  if (!isRaw(value) || !Array.isArray(value.wants)) return null
  const wants = value.wants.map((want) => itemOf(want, city))
  if (!wants.every((want) => want !== null && want.level >= 2 && want.level <= capOf(want.chain, levels))) return null
  return wants.length === 1 || wants.length === 2 ? orderOf(wants as [Item] | [Item, Item]) : null
}

// Each of the city's generators, at its saved level if that is a real one, else at level 1.
function levelsOf(value: unknown, city: CityId): Levels {
  const saved = isRaw(value) ? value : {}
  const levelOf = (level: unknown): GeneratorLevel => (GENERATOR_LEVELS.includes(level as GeneratorLevel) ? (level as GeneratorLevel) : 1)
  return Object.fromEntries(generatorsOf(city).map((id) => [id, levelOf(saved[id])]))
}

// The entries in `value` that are real ones, and everything in front of her in the city she is
// in, which she can only have by finding it: a key the book doesn't know is dropped.
function foundOf(value: unknown, city: CityId, state: CityState): ReadonlySet<EntryKey> {
  const saved = Array.isArray(value) ? value.filter((key): key is EntryKey => typeof key === 'string' && ENTRIES.has(key as EntryKey)) : []
  return new Set([...saved, ...present(city, state)])
}

function energyOf(points: unknown, at: unknown, now: number): Energy {
  return {
    points: typeof points === 'number' && Number.isSafeInteger(points) && points >= 0 ? points : MAX_ENERGY,
    at: typeof at === 'number' && Number.isFinite(at) ? Math.min(at, now) : now,
  }
}

// A level that isn't a whole number from 1 up is level 1. XP that isn't a whole number from 0
// up is 0, and XP of a whole level or more (say, after the curve was retuned) stops one short,
// so the next order levels up and pays the gift.
function playerOf(level: unknown, xp: unknown): PlayerLevel {
  const at = typeof level === 'number' && Number.isSafeInteger(level) && level >= 1 ? level : 1
  const toward = typeof xp === 'number' && Number.isSafeInteger(xp) && xp >= 0 ? xp : 0
  return { level: at, xp: Math.min(toward, xpToNext(at) - 1) }
}

function isSeed(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 2 ** 32
}

// A piece of `city`: an item of one of its chains or one of its generators.
function pieceOf(value: unknown, city: CityId): Piece | null {
  if (!isRaw(value)) return null
  const { kind, chain, level, id } = value
  if (kind === 'item' && typeof chain === 'string' && Object.hasOwn(chains, chain) && cityOf(chain as ChainId) === city) {
    const max = chains[chain as ChainId].length
    return typeof level === 'number' && Number.isInteger(level) && level >= 1 && level <= max ? item(chain as ChainId, level) : null
  }
  if (kind === 'generator' && typeof id === 'string' && Object.hasOwn(generators, id) && generators[id as GeneratorId].city === city) {
    return generator(id as GeneratorId)
  }
  return null
}

// Each of the city's generators stands on its board exactly once. A repeat is dropped. A missing
// one, lost to repair or new in content.ts, goes to its starting cell, or the first empty cell if
// that's taken.
function withEachGenerator(cells: readonly (Piece | null)[], city: CityId): Board {
  const seen = new Set<GeneratorId>()
  const board = cells.map((piece) => {
    if (piece?.kind !== 'generator') return piece
    if (seen.has(piece.id)) return null
    seen.add(piece.id)
    return piece
  })
  const start = startingCity(city).board
  for (const id of generatorsOf(city)) {
    if (seen.has(id)) continue
    const home = start.findIndex((piece) => piece?.kind === 'generator' && piece.id === id)
    const at = home !== -1 && board[home] === null ? home : board.indexOf(null)
    if (at !== -1) board[at] = generator(id)
  }
  return board
}

function isRaw(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
