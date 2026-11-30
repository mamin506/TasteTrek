import { deal, LEVELS, type DealConfig } from './deal.ts'
import { freeTiles, play, type Game, type Result, type Tile, type TileId } from './model.ts'
import { pick, seeded, type Rng } from '../random.ts'

// Plays `order` tap by tap. Throws if a tap does nothing, which means the order took a covered tile.
// `fullestTray` counts each tapped tile as it lands, before a triple clears.
export function playOrder(game: Game, order: readonly TileId[]): { game: Game; fullestTray: number } {
  let fullestTray = 0
  for (const tile of order) {
    const next = play(game, { type: 'tap', tile })
    if (next === game) throw new Error(`tile ${tile} could not be tapped`)
    fullestTray = Math.max(fullestTray, game.tray.length + 1)
    game = next
  }
  return { game, fullestTray }
}

export type GreedyRun = {
  readonly result: Result
  // Up to the end of the real game, which a full tray ends.
  readonly taps: number
  // Taps where no free tile matched a kind already in the tray.
  readonly blindTaps: number
  // Tiles left on the board when the real game ended.
  readonly left: number
  // Free tiles on offer at each of those taps, on average.
  readonly meanFree: number
  // The most tiles the tray held after clearing, playing on past a full tray to the end.
  // The run wins with any tray that has more slots than this.
  readonly slotsNeeded: number
}

// A player with no plan and no tools: take a free tile whose kind has 2 in the tray, else 1,
// else any free tile. Ties go to `rng`.
export function greedy(start: Game, rng: Rng): GreedyRun {
  let game = start
  let ended: Omit<GreedyRun, 'slotsNeeded'> | null = null
  let taps = 0
  let blindTaps = 0
  let offered = 0
  let slotsNeeded = 0
  while (game.status !== 'won') {
    const inTray = (tile: Tile) => game.tray.filter((other) => other.kind === tile.kind).length
    const free = freeTiles(game)
    const best = Math.max(...free.map(inTray))
    if (best === 0) blindTaps++
    offered += free.length
    const next = play(game, { type: 'tap', tile: pick(free.filter((tile) => inTray(tile) === best), rng).id })
    if (next === game) throw new Error('greedy tapped a tile it could not take')
    taps++
    slotsNeeded = Math.max(slotsNeeded, next.tray.length)
    // This player never uses tools, so a stuck tray is a loss.
    const full = next.status === 'lost' || next.status === 'stuck'
    if (full && !ended) ended = { result: 'lost', taps, blindTaps, left: next.board.length, meanFree: offered / taps }
    // Play on past a full tray, to learn how many slots this deal would have needed.
    game = full ? { ...next, status: 'playing' } : next
  }
  return { ...(ended ?? { result: 'won', taps, blindTaps, left: 0, meanFree: offered / taps }), slotsNeeded }
}

export type Report = {
  readonly config: DealConfig
  readonly games: number
  readonly firstSeed: number
  readonly solutionWins: number
  // The most tiles the tray ever held while playing a solution, over every deal.
  readonly solutionFullestTray: number
  readonly greedyWins: number
  readonly runs: readonly GreedyRun[]
}

// Deals `games` games from seeds firstSeed, firstSeed + 1, ... and plays each twice: once along
// its hidden solution and once greedily. The greedy player breaks ties with seed + 1e9.
export function measure(games: number, firstSeed = 1, config: DealConfig = LEVELS.normal.config): Report {
  let solutionWins = 0
  let solutionFullestTray = 0
  const runs: GreedyRun[] = []
  for (let seed = firstSeed; seed < firstSeed + games; seed++) {
    const { game, solution } = deal(seeded(seed), config)
    const solved = playOrder(game, solution)
    if (solved.game.status === 'won') solutionWins++
    solutionFullestTray = Math.max(solutionFullestTray, solved.fullestTray)
    runs.push(greedy(game, seeded(seed + 1e9)))
  }
  return { config, games, firstSeed, solutionWins, solutionFullestTray, greedyWins: runs.filter((run) => run.result === 'won').length, runs }
}

// The share of runs that a tray with `slots` slots would have let win.
export function winRateWith(runs: readonly GreedyRun[], slots: number): number {
  return runs.filter((run) => run.slotsNeeded < slots).length / runs.length
}

// The 95% Wilson score interval for `wins` out of `games`.
export function interval(wins: number, games: number): readonly [number, number] {
  const z = 1.96
  const p = wins / games
  const centre = (p + (z * z) / (2 * games)) / (1 + (z * z) / games)
  const half = (z * Math.sqrt((p * (1 - p)) / games + (z * z) / (4 * games * games))) / (1 + (z * z) / games)
  return [centre - half, centre + half]
}
