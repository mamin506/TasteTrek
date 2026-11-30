import { describe, expect, test } from 'vitest'
import { deal, LEVELS, STACK_HEIGHT, STACK_WIDTH } from './deal.ts'

const STANDARD = LEVELS.normal.config
import { overlaps, play } from './model.ts'
import { seeded } from '../random.ts'

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1)

describe('deal', () => {
  test.each(SEEDS.slice(0, 20))('seed %i: 75 to 105 tiles, and every kind a multiple of 3', (seed) => {
    const { game } = deal(seeded(seed), STANDARD)
    const counts = new Map<string, number>()
    for (const tile of game.board) counts.set(tile.kind, (counts.get(tile.kind) ?? 0) + 1)

    expect(game.board.length % 3).toBe(0)
    expect(game.board.length).toBeGreaterThanOrEqual(75)
    expect(game.board.length).toBeLessThanOrEqual(105)
    expect(counts.size).toBe(STANDARD.kinds)
    for (const count of counts.values()) expect(count % 3).toBe(0)
  })

  test('playing the hidden order wins every deal and never holds more than 3 in the tray', () => {
    for (const seed of SEEDS) {
      const dealt = deal(seeded(seed), STANDARD)
      let game = dealt.game
      let fullest = 0

      for (const tile of dealt.solution) {
        const next = play(game, { type: 'tap', tile })
        expect(next, `seed ${seed}: tile ${tile} was covered`).not.toBe(game)
        fullest = Math.max(fullest, game.tray.length + 1)
        game = next
      }

      expect(game.status, `seed ${seed}`).toBe('won')
      expect(fullest, `seed ${seed}`).toBeLessThanOrEqual(3)
    }
  })

  test('the hidden order taps each tile once', () => {
    const { game, solution } = deal(seeded(5), STANDARD)

    expect(solution.toSorted((a, b) => a - b)).toEqual(game.board.map((tile) => tile.id).toSorted((a, b) => a - b))
  })

  test('every tile sits inside the stack, and no two on one layer overlap, on every level', () => {
    for (const { config } of Object.values(LEVELS)) for (const seed of SEEDS.slice(0, 20)) {
      const { board } = deal(seeded(seed), config).game
      expect(board).toHaveLength(config.tiles)
      for (const tile of board) {
        expect(tile.x).toBeGreaterThanOrEqual(0)
        expect(tile.y).toBeGreaterThanOrEqual(0)
        expect(tile.x + 2).toBeLessThanOrEqual(STACK_WIDTH)
        expect(tile.y + 2).toBeLessThanOrEqual(STACK_HEIGHT)
        const neighbours = board.filter((other) => other !== tile && other.z === tile.z && overlaps(other, tile))
        expect(neighbours).toEqual([])
      }
    }
  })

  test('the same seed deals the same game, and another seed a different one', () => {
    expect(deal(seeded(42), STANDARD)).toEqual(deal(seeded(42), STANDARD))
    expect(deal(seeded(42), STANDARD).game.board).not.toEqual(deal(seeded(43), STANDARD).game.board)
  })

  test('refuses a tile count that is not a multiple of 3', () => {
    expect(() => deal(seeded(1), { ...STANDARD, tiles: 91 })).toThrow(RangeError)
  })
})
