import type { KindId } from './kinds.ts'
import { seeded, shuffled } from '../random.ts'

export const TRAY_SLOTS = 5
// Slots drawn locked beside the tray, so a reward can unlock them later.
export const LOCKED_SLOTS = 2
// 移出 moves this many tiles from the front of the tray to the holding row.
export const REMOVE_COUNT = 3

export type TileId = number & { readonly __brand: 'TileId' }

export function tileId(n: number): TileId {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`not a tile id: ${n}`)
  return n as TileId
}

// x and y count half-tiles from the stack's top-left corner, so a tile spans two of each
// and a layer can sit half a tile off the one below. A higher z lies nearer the player.
export type Tile = { readonly id: TileId; readonly kind: KindId; readonly x: number; readonly y: number; readonly z: number }

// `stuck`: the tray is full but 撤回 or 移出 is still unused, so the player chooses to rescue or give up.
export type Status = 'playing' | 'stuck' | 'won' | 'lost'
export type Result = 'won' | 'lost'

export type Tool = 'undo' | 'remove' | 'shuffle'
export const TOOLS = ['undo', 'remove', 'shuffle'] as const satisfies readonly Tool[]
// The tools that empty slots in a full tray. 洗牌 only touches the board, so it can't rescue.
export const RESCUES = ['undo', 'remove'] as const satisfies readonly Tool[]

// Where every tile is. Held tiles were moved out of the tray by 移出 and can be tapped back in.
export type Layout = { readonly board: readonly Tile[]; readonly held: readonly Tile[]; readonly tray: readonly Tile[] }

export type Game = Layout & {
  readonly status: Status
  readonly used: Readonly<Record<Tool, boolean>>
  // The layout before the last tap, while 撤回 can still bring it back.
  readonly beforeTap: Layout | null
  // Seeds 洗牌, so a game replays exactly from its deal.
  readonly shuffleSeed: number
}

export type Action =
  | { readonly type: 'tap'; readonly tile: TileId }
  | { readonly type: 'undo' }
  | { readonly type: 'remove' }
  | { readonly type: 'shuffle' }
  | { readonly type: 'giveUp' }

export function startGame(board: readonly Tile[], shuffleSeed: number): Game {
  return {
    board,
    held: [],
    tray: [],
    status: board.length === 0 ? 'won' : 'playing',
    used: { undo: false, remove: false, shuffle: false },
    beforeTap: null,
    shuffleSeed,
  }
}

export function overlaps(a: Pick<Tile, 'x' | 'y'>, b: Pick<Tile, 'x' | 'y'>): boolean {
  return Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2
}

// A board tile is free when no tile on a higher layer overlaps it.
export function isFree(tile: Tile, board: readonly Tile[]): boolean {
  return !board.some((other) => other.z > tile.z && overlaps(other, tile))
}

// Everything a tap can take: the free board tiles, then the holding row.
export function freeTiles(game: Game): Tile[] {
  return [...game.board.filter((tile) => isFree(tile, game.board)), ...game.held]
}

export function canUse(game: Game, tool: Tool): boolean {
  if (game.used[tool]) return false
  if (game.status !== 'playing' && !(game.status === 'stuck' && (RESCUES as readonly Tool[]).includes(tool))) return false
  switch (tool) {
    case 'undo':
      return game.beforeTap !== null
    case 'remove':
      return game.tray.length > 0
    case 'shuffle':
      return game.board.length > 1
  }
}

// The tray with `tile` placed right after the last tile of its kind, or at the end.
export function placeInTray(tray: readonly Tile[], tile: Tile): Tile[] {
  const last = tray.findLastIndex((other) => other.kind === tile.kind)
  const at = last === -1 ? tray.length : last + 1
  return [...tray.slice(0, at), tile, ...tray.slice(at)]
}

// Returns the next game, or `game` itself when the action does nothing:
// a covered or unknown tile, a tool already used or with nothing to act on, or a finished game.
// A stuck game takes only a rescue tool or giving up.
export function play(game: Game, action: Action): Game {
  if (action.type === 'giveUp') return game.status === 'stuck' ? { ...game, status: 'lost' } : game
  if (action.type === 'tap') return game.status === 'playing' ? tap(game, action.tile) : game
  if (!canUse(game, action.type)) return game
  const used = { ...game.used, [action.type]: true }
  switch (action.type) {
    case 'undo':
      return { ...game, ...game.beforeTap, status: 'playing', used, beforeTap: null }
    case 'remove':
      return {
        ...game,
        status: 'playing',
        tray: game.tray.slice(REMOVE_COUNT),
        held: [...game.held, ...game.tray.slice(0, REMOVE_COUNT)],
        used,
        beforeTap: null,
      }
    case 'shuffle': {
      const kinds = shuffled(
        game.board.map((tile) => tile.kind),
        seeded(game.shuffleSeed),
      )
      return { ...game, board: game.board.map((tile, i) => ({ ...tile, kind: kinds[i] })), used, beforeTap: null }
    }
  }
}

function tap(game: Game, id: TileId): Game {
  const tile = freeTiles(game).find((free) => free.id === id)
  if (!tile) return game
  const placed = placeInTray(game.tray, tile)
  const tray = placed.filter((other) => other.kind === tile.kind).length === 3 ? placed.filter((other) => other.kind !== tile.kind) : placed
  const board = game.board.filter((other) => other !== tile)
  const held = game.held.filter((other) => other !== tile)
  const rescuable = !game.used.undo || !game.used.remove
  const status: Status =
    tray.length >= TRAY_SLOTS ? (rescuable ? 'stuck' : 'lost') : board.length + held.length + tray.length === 0 ? 'won' : 'playing'
  return { ...game, board, held, tray, status, beforeTap: { board: game.board, held: game.held, tray: game.tray } }
}
