import { GENERATOR_LEVELS, chains, generators, xpToNext, type ChainId, type GeneratorId, type GeneratorLevel } from './content.ts'
import { ENTRIES, type EntryKey } from './codex.ts'
import { MAX_ENERGY, type Energy } from './energy.ts'
import {
  COLS,
  ORDER_COUNT,
  ROWS,
  capOf,
  generator,
  item,
  orderOf,
  present,
  sameOrder,
  startingBoard,
  startingGame,
  withOrders,
  type Board,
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

export const VERSION = 7

// The stored shape, version 7. Pieces name their chain and generator by the stable ids in content.ts.
type SavedItem = { kind: 'item'; chain: ChainId; level: number }
type SavedPiece = SavedItem | { kind: 'generator'; id: GeneratorId }
type SaveFile = {
  version: typeof VERSION
  board: (SavedPiece | null)[]
  sold: SavedItem | null
  coins: number
  orders: { wants: SavedItem[] }[]
  orderSeed: number
  levels: Record<GeneratorId, GeneratorLevel>
  spawnSeed: number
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
  1: ({ recycled, ...save }) => ({ ...save, sold: recycled, coins: 0, orders: [], orderSeed: startingGame.orderSeed }),
  // Version 2 had no generator levels. parse puts each generator it doesn't find at level 1.
  2: (save) => ({ ...save, levels: {}, spawnSeed: startingGame.spawnSeed }),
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
    board: game.board.map((piece) => piece && saved(piece)),
    sold: game.sold && savedItem(game.sold),
    coins: game.coins,
    orders: game.orders.map((order) => ({ wants: order.wants.map(savedItem) })),
    orderSeed: game.orderSeed,
    levels: game.levels,
    spawnSeed: game.spawnSeed,
    energy: game.energy.points,
    energyAt: game.energy.at,
    level: game.player.level,
    xp: game.player.xp,
    found: [...ENTRIES.keys()].filter((key) => game.found.has(key)),
  }
  return JSON.stringify(save)
}

// Reads a stored save. Text that isn't a save of a known version, or whose board isn't
// COLS × ROWS cells, gives null. Inside a readable save, a cell or sold item that isn't a
// real piece becomes empty, coins that aren't a whole number from 0 up become 0, an order
// that isn't a real order, or repeats an earlier one, is drawn again, a generator
// without a real level is at level 1, 体力 that isn't a whole number from 0 up is full, and a
// player level or XP that isn't a whole number in range is repaired by playerOf.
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
  if (!save || !Array.isArray(save.board) || save.board.length !== COLS * ROWS) return null
  const { coins, orderSeed, spawnSeed, energy, energyAt, level, xp } = save
  const levels = levelsOf(save.levels)
  const slots: (Order | null)[] = []
  for (let i = 0; i < ORDER_COUNT; i++) {
    const order = Array.isArray(save.orders) ? orderFrom(save.orders[i], levels) : null
    slots.push(order && !slots.some((slot) => slot && sameOrder(slot, order)) ? order : null)
  }
  const board = withEachGenerator(save.board.map(pieceOf))
  return {
    board,
    sold: itemOf(save.sold),
    coins: typeof coins === 'number' && Number.isSafeInteger(coins) && coins >= 0 ? coins : 0,
    ...withOrders(slots, isSeed(orderSeed) ? orderSeed : startingGame.orderSeed, levels),
    levels,
    spawnSeed: isSeed(spawnSeed) ? spawnSeed : startingGame.spawnSeed,
    energy: energyOf(energy, energyAt, now),
    player: playerOf(level, xp),
    found: foundOf(save.found, board, levels),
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

function saved(piece: Piece): SavedPiece {
  return piece.kind === 'item' ? savedItem(piece) : { kind: 'generator', id: piece.id }
}

function savedItem(piece: Item): SavedItem {
  return { kind: 'item', chain: piece.chain, level: piece.level }
}

function itemOf(value: unknown): Item | null {
  const piece = pieceOf(value)
  return piece?.kind === 'item' ? piece : null
}

// One or two items, each from level 2 up to its chain's cap, so an order never asks for an item she can't merge to.
function orderFrom(value: unknown, levels: Levels): Order | null {
  if (!isRaw(value) || !Array.isArray(value.wants)) return null
  const wants = value.wants.map(itemOf)
  if (!wants.every((want) => want !== null && want.level >= 2 && want.level <= capOf(want.chain, levels))) return null
  return wants.length === 1 || wants.length === 2 ? orderOf(wants as [Item] | [Item, Item]) : null
}

// Every generator in content.ts, each at its saved level if that is a real one, else at level 1.
function levelsOf(value: unknown): Levels {
  const saved = isRaw(value) ? value : {}
  const levelOf = (id: GeneratorId): GeneratorLevel => {
    const level = saved[id]
    return GENERATOR_LEVELS.includes(level as GeneratorLevel) ? (level as GeneratorLevel) : 1
  }
  return { riceBasket: levelOf('riceBasket'), fishingRod: levelOf('fishingRod') }
}

// The entries in `value` that are real ones, and everything on `board` and up to `levels`,
// which she can only have by finding it: a key the book doesn't know is dropped.
function foundOf(value: unknown, board: Board, levels: Levels): ReadonlySet<EntryKey> {
  const saved = Array.isArray(value) ? value.filter((key): key is EntryKey => typeof key === 'string' && ENTRIES.has(key as EntryKey)) : []
  return new Set([...saved, ...present(board, levels)])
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

function pieceOf(value: unknown): Piece | null {
  if (!isRaw(value)) return null
  const { kind, chain, level, id } = value
  if (kind === 'item' && typeof chain === 'string' && Object.hasOwn(chains, chain)) {
    const max = chains[chain as ChainId].length
    return typeof level === 'number' && Number.isInteger(level) && level >= 1 && level <= max ? item(chain as ChainId, level) : null
  }
  if (kind === 'generator' && typeof id === 'string' && Object.hasOwn(generators, id)) return generator(id as GeneratorId)
  return null
}

// Each generator stands on the board exactly once. A repeat is dropped. A missing one, lost
// to repair or new in content.ts, goes to its starting cell, or the first empty cell if that's taken.
function withEachGenerator(cells: readonly (Piece | null)[]): Board {
  const seen = new Set<GeneratorId>()
  const board = cells.map((piece) => {
    if (piece?.kind !== 'generator') return piece
    if (seen.has(piece.id)) return null
    seen.add(piece.id)
    return piece
  })
  for (const id of Object.keys(generators) as GeneratorId[]) {
    if (seen.has(id)) continue
    const home = startingBoard.findIndex((piece) => piece?.kind === 'generator' && piece.id === id)
    const at = home !== -1 && board[home] === null ? home : board.indexOf(null)
    if (at !== -1) board[at] = generator(id)
  }
  return board
}

function isRaw(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
