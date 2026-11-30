import { chains, generators, type ChainId, type GeneratorId } from './content.ts'
import { COLS, ROWS, generator, item, startingBoard, type Board, type Game, type Piece } from './model.ts'

export const SAVE_KEY = 'tastetrek.save'
// A save this build can't read is copied here before the game starts fresh, so a newer
// save (say, after a rollback to an older deploy) is set aside rather than overwritten.
export const DISCARDED_KEY = 'tastetrek.save.discarded'

export const VERSION = 1

// The stored shape, version 1. Pieces name their chain and generator by the stable ids in content.ts.
type SavedPiece = { kind: 'item'; chain: ChainId; level: number } | { kind: 'generator'; id: GeneratorId }
type SaveFile = { version: typeof VERSION; board: (SavedPiece | null)[]; recycled: SavedPiece | null }

type Raw = { readonly [key: string]: unknown }
type Migration = (save: Raw) => Raw

// MIGRATIONS[n] turns a version-n save into a version-(n + 1) save. To change the format,
// bump VERSION, add the step from the old version here, and make parse read the new shape.
const MIGRATIONS: Readonly<Record<number, Migration>> = {}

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
  const save: SaveFile = { version: VERSION, board: game.board.map((piece) => piece && saved(piece)), recycled: game.recycled && saved(game.recycled) }
  return JSON.stringify(save)
}

// Reads a stored save. Text that isn't a save of a known version, or whose board isn't
// COLS × ROWS cells, gives null. Inside a readable save, a cell or recycled item that
// isn't a real piece becomes empty.
export function parse(text: unknown): Game | null {
  if (typeof text !== 'string') return null
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  const save = isRaw(data) ? migrate(data) : null
  if (!save || !Array.isArray(save.board) || save.board.length !== COLS * ROWS) return null
  const recycled = pieceOf(save.recycled)
  return { board: withEachGenerator(save.board.map(pieceOf)), recycled: recycled?.kind === 'item' ? recycled : null }
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const browserStorage = () => localStorage

// Storage can be missing or throw (private browsing, blocked site data, a full quota).
// Then these do nothing and the game plays on without saving.

export function loadGame(storage: () => Store = browserStorage): Game | null {
  try {
    const text = storage().getItem(SAVE_KEY)
    if (text === null) return null
    const game = parse(text)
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
  return piece.kind === 'item' ? { kind: 'item', chain: piece.chain, level: piece.level } : { kind: 'generator', id: piece.id }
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
