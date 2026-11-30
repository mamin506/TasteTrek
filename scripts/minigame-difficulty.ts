// How hard are 美食叠叠消 deals? Deals seeded games, plays each along its hidden solution and
// with a greedy player, and reports the greedy win rate and what limits it.
//
//   npm run difficulty                       300 games from seed 1, the 普通 deal
//   npm run difficulty -- --level hard       the 困难 deal
//   npm run difficulty -- --games 1000 --seed 5000
//   npm run difficulty -- --tiles 84 --kinds 11 --layers 8   another deal, to retune
//   npm run difficulty -- --sweep            the same, then each knob moved one at a time
import { parseArgs } from 'node:util'
import { LEVELS, type DealConfig, type LevelId } from '../src/minigame/deal.ts'
import { interval, measure, winRateWith, type Report } from '../src/minigame/difficulty.ts'
import { TRAY_SLOTS } from '../src/minigame/model.ts'

const { values } = parseArgs({
  options: {
    games: { type: 'string', default: '300' },
    seed: { type: 'string', default: '1' },
    level: { type: 'string', default: 'normal' },
    tiles: { type: 'string' },
    kinds: { type: 'string' },
    layers: { type: 'string' },
    sweep: { type: 'boolean', default: false },
  },
})
const games = whole(values.games, '--games')
const firstSeed = whole(values.seed, '--seed')
if (!(values.level in LEVELS)) throw new Error(`--level must be one of ${Object.keys(LEVELS).join(', ')}`)
const level = LEVELS[values.level as LevelId].config
const base: DealConfig = {
  tiles: values.tiles ? whole(values.tiles, '--tiles') : level.tiles,
  kinds: values.kinds ? whole(values.kinds, '--kinds') : level.kinds,
  layers: values.layers ? whole(values.layers, '--layers') : level.layers,
}

const report = measure(games, firstSeed, base)
const second = measure(games, firstSeed + games, base)
console.log(details(report, second).join('\n'))

if (values.sweep) {
  const knobs: { [K in keyof DealConfig]: DealConfig[K][] } = {
    tiles: [75, 78, 84, 90, 96, 105],
    kinds: [8, 9, 10, 11, 12, 13, 14],
    layers: [4, 6, 8, 10, 11, 12, 13, 14],
  }
  console.log(`\nEach knob moved alone from that deal, ${games} games from seed ${firstSeed}:`)
  for (const [knob, settings] of Object.entries(knobs) as [keyof DealConfig, number[]][]) {
    for (const value of settings) {
      const r = measure(games, firstSeed, { ...base, [knob]: value })
      const mark = value === base[knob] ? '  (as above)' : ''
      const needed = median(r.runs.map((run) => run.slotsNeeded))
      const free = mean(r.runs.map((run) => run.meanFree)).toFixed(1)
      console.log(`  ${`${knob} ${value}`.padEnd(10)} greedy ${rate(r)}  median slots needed ${needed}, free per tap ${free}${mark}`)
    }
  }
}

function details(r: Report, again: Report): string[] {
  const losses = r.runs.filter((run) => run.result === 'lost')
  const wins = r.runs.filter((run) => run.result === 'won')
  const tiles = r.config.tiles
  const needed = histogram(r.runs.map((run) => run.slotsNeeded))
  const consistent = r.runs.every((run) => (run.result === 'won') === run.slotsNeeded < TRAY_SLOTS)
  return [
    `Deal ${JSON.stringify(r.config)}${r.config === level ? ` (${values.level})` : ''}, ${r.games} games, seeds ${r.firstSeed} to ${r.firstSeed + r.games - 1}`,
    `  solution player   wins ${r.solutionWins}/${r.games}, tray never above ${r.solutionFullestTray}`,
    `  greedy player     ${rate(r)}`,
    `  same, seeds ${again.firstSeed} to ${again.firstSeed + again.games - 1}: ${rate(again)}`,
    ``,
    `Slots the greedy player needed (it plays on past a full tray):`,
    ...[...needed].map(([slots, count]) => `  ${String(slots).padStart(2)} ${'#'.repeat(Math.round((count / r.games) * 120))} ${count}`),
    `  win rate with a tray of ${[5, 6, 7, 8, 9, 10].map((slots) => `${slots}: ${pct(winRateWith(r.runs, slots))}`).join(', ')}`,
    `  every result agrees with "needed < ${TRAY_SLOTS} slots": ${consistent ? 'yes' : 'NO'}`,
    ``,
    `Where greedy loses, by tiles already cleared from the board:`,
    `  ${quartiles(losses.map((run) => (tiles - run.left) / tiles)).map(pct).join(' / ')} (quartiles)`,
    `Share of taps that were blind (no free tile matched the tray), up to the end of each game:`,
    `  wins ${pct(mean(wins.map((run) => run.blindTaps / run.taps)))}, losses ${pct(mean(losses.map((run) => run.blindTaps / run.taps)))}`,
    `Free tiles on offer per tap: ${mean(r.runs.map((run) => run.meanFree)).toFixed(1)} on average`,
  ]
}

function rate(r: Report): string {
  const [low, high] = interval(r.greedyWins, r.games)
  return `wins ${r.greedyWins}/${r.games} = ${pct(r.greedyWins / r.games)} (95% interval ${pct(low)} to ${pct(high)})`
}

function histogram(values: number[]): Map<number, number> {
  const counts = new Map<number, number>()
  for (let v = Math.min(...values); v <= Math.max(...values); v++) counts.set(v, 0)
  for (const v of values) counts.set(v, counts.get(v)! + 1)
  return counts
}

function quartiles(values: number[]): number[] {
  const sorted = values.toSorted((a, b) => a - b)
  return [0.25, 0.5, 0.75].map((q) => sorted[Math.floor(q * (sorted.length - 1))] ?? NaN)
}

function median(values: number[]): number {
  return quartiles(values)[1]
}

function mean(values: number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length
}

function pct(x: number): string {
  return `${(x * 100).toFixed(1)}%`
}

function whole(text: string, flag: string): number {
  const n = Number(text)
  if (!Number.isInteger(n) || n < 1) throw new Error(`${flag} wants a whole number above 0, not ${text}`)
  return n
}
