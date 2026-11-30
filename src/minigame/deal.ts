import { KIND_IDS, type KindId } from './kinds.ts'
import { overlaps, startGame, tileId, type Game, type Tile, type TileId } from './model.ts'
import { nextSeed, pick, shuffled, type Rng } from '../random.ts'

// The stack's footprint in half-tiles: 7 tiles across, 8 down, sized for a portrait screen.
export const STACK_WIDTH = 14
export const STACK_HEIGHT = 16

export type DealConfig = {
  // How many tiles, a multiple of 3.
  readonly tiles: number
  // How many kinds of food one deal uses.
  readonly kinds: number
  readonly layers: number
}

// 困难 keeps about as many tiles per layer as 普通, so the stack grows taller, not wider.
// `reward` is the 体力 a win pays.
export const LEVELS = {
  normal: { name: '普通', config: { tiles: 90, kinds: 9, layers: 12 }, reward: 10 },
  hard: { name: '困难', config: { tiles: 120, kinds: 9, layers: 16 }, reward: 30 },
} as const satisfies Record<string, { readonly name: string; readonly config: DealConfig; readonly reward: number }>

export type LevelId = keyof typeof LEVELS

// `solution` taps every tile, each while it is free, and never holds more than 3 in the tray.
export type Deal = { readonly game: Game; readonly solution: readonly TileId[] }

type Spot = { readonly x: number; readonly y: number; readonly z: number }

// Builds the stack, then a removal order that only ever takes a free tile, then gives the
// tiles their kinds in consecutive triples along that order. Playing the order fills the
// tray with one kind at a time, three at a time, so every deal can be won.
export function deal(rng: Rng, config: DealConfig): Deal {
  if (config.tiles % 3 !== 0) throw new RangeError(`${config.tiles} tiles is not a multiple of 3`)
  if (config.kinds > KIND_IDS.length) throw new RangeError(`only ${KIND_IDS.length} kinds of food exist`)
  const spots = stack(rng, config)
  const order = removalOrder(spots, rng)
  const foods = shuffled(KIND_IDS, rng).slice(0, config.kinds)
  const triples = shuffled(
    Array.from({ length: config.tiles / 3 }, (_, i) => foods[i % foods.length]),
    rng,
  )
  const kindAt = new Map<number, KindId>(order.map((spot, step) => [spot, triples[Math.floor(step / 3)]]))
  const board: Tile[] = spots.map((spot, i) => ({ id: tileId(i), kind: kindAt.get(i)!, ...spot }))
  return { game: startGame(board, nextSeed(rng)), solution: order.map((spot) => board[spot].id) }
}

// Layers from the bottom up, each a cluster on its own grid, half a tile off the one below
// in x, y, or both. Lower layers are wider, so the stack reads as a heap.
function stack(rng: Rng, { tiles, layers }: DealConfig): Spot[] {
  const sizes = layerSizes(tiles, layers)
  const spots: Spot[] = []
  let offset: Offset = OFFSETS[0]
  for (let z = 0; z < layers; z++) {
    if (z > 0) offset = pick(OFFSETS.filter((other) => other !== offset), rng)
    spots.push(...layer(rng, z, offset, sizes[z]))
  }
  return spots
}

const OFFSETS = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
] as const

type Offset = (typeof OFFSETS)[number]

// Shares `tiles` across the layers, tapering from the bottom (weight 2L) to the top (L + 1).
function layerSizes(tiles: number, layers: number): number[] {
  const weights = Array.from({ length: layers }, (_, z) => 2 * layers - z)
  const total = weights.reduce((sum, w) => sum + w, 0)
  const sizes = weights.map((w) => Math.floor((tiles * w) / total))
  sizes[0] += tiles - sizes.reduce((sum, n) => sum + n, 0)
  return sizes
}

// `size` spots on this layer's grid, mirrored left to right, scattered over a cluster up to
// about twice that size around a centre that drifts a little up or down.
function layer(rng: Rng, z: number, [ox, oy]: Offset, size: number): Spot[] {
  const cols = (STACK_WIDTH - ox) >> 1
  const rows = (STACK_HEIGHT - oy) >> 1
  if (size > cols * rows) throw new RangeError(`layer ${z} cannot hold ${size} tiles`)
  const middle = (cols - 1) / 2
  const centreRow = (rows - 1) / 2 + (rng() - 0.5) * rows * 0.35
  const wide = 0.7 + rng() * 0.6
  const tall = 0.7 + rng() * 0.6

  // A unit is a column and its mirror, or the middle column alone.
  const units: { cols: number[]; row: number; score: number }[] = []
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col <= middle; col++) {
      const across = (middle - col) / wide
      const down = (row - centreRow) / tall
      const mirror = cols - 1 - col
      units.push({ cols: mirror === col ? [col] : [col, mirror], row, score: across * across + down * down + rng() * 2.5 })
    }
  }
  units.sort((a, b) => a.score - b.score)
  const spread = size * (1.3 + rng() * 0.9)
  let reach = 0
  let area = 0
  while (reach < units.length && area < spread) area += units[reach++].cols.length
  const order = [...shuffled(units.slice(0, reach), rng), ...units.slice(reach)]

  const chosen = new Set<(typeof units)[number]>()
  let count = 0
  for (const unit of order) {
    if (count + unit.cols.length > size) continue
    chosen.add(unit)
    count += unit.cols.length
    if (count === size) break
  }
  const at = (col: number, row: number): Spot => ({ x: ox + 2 * col, y: oy + 2 * row, z })
  const spots = [...chosen].flatMap((unit) => unit.cols.map((col) => at(col, unit.row)))
  // Pairs alone cannot make an odd size once the middle column runs out: add one side of the next pair.
  if (spots.length < size) {
    const spare = order.find((unit) => !chosen.has(unit))!
    spots.push(at(spare.cols[0], spare.row))
  }
  return spots
}

// Removes the whole stack one free tile at a time, each picked at random from the free tiles.
function removalOrder(spots: readonly Spot[], rng: Rng): number[] {
  const under = spots.map((spot) => spots.flatMap((other, j) => (other.z < spot.z && overlaps(spot, other) ? [j] : [])))
  const blockers = spots.map((spot) => spots.filter((other) => other.z > spot.z && overlaps(spot, other)).length)
  let free = spots.flatMap((_, i) => (blockers[i] === 0 ? [i] : []))
  const order: number[] = []
  while (free.length > 0) {
    const next = pick(free, rng)
    order.push(next)
    free = free.filter((i) => i !== next)
    for (const j of under[next]) if (--blockers[j] === 0) free.push(j)
  }
  return order
}
