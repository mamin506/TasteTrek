import { describe, expect, test } from 'vitest'
import type { KindId } from './kinds.ts'
import { canUse, freeTiles, isFree, play, startGame, tileId, TOOLS, TRAY_SLOTS, type Game, type Tile } from './model.ts'

function tile(id: number, kind: KindId, x: number, y: number, z = 0): Tile {
  return { id: tileId(id), kind, x, y, z }
}

// A game in progress: `board` and `tray` as given, nothing used yet.
function game(board: Tile[], tray: Tile[] = [], held: Tile[] = []): Game {
  return { ...startGame(board, 7), tray, held }
}

// Tiles on one layer, two half-tiles apart, so none covers another.
function row(kinds: KindId[], firstId = 100, y = 0): Tile[] {
  return kinds.map((kind, i) => tile(firstId + i, kind, 2 * i, y))
}

const ids = (tiles: readonly Tile[]) => tiles.map((t) => t.id)
const kindsOf = (tiles: readonly Tile[]) => tiles.map((t) => t.kind)
const tap = (g: Game, t: Tile) => play(g, { type: 'tap', tile: t.id })

describe('free and covered tiles', () => {
  const bottom = tile(1, 'rice', 0, 0, 0)
  const besideBottom = tile(2, 'fish', 2, 0, 0)
  const farAway = tile(3, 'ramen', 6, 0, 0)
  const halfOff = tile(4, 'sushi', 1, 1, 1)

  test('a tile half a tile up and across covers the tiles it overlaps on lower layers', () => {
    const board = [bottom, besideBottom, farAway, halfOff]

    expect(isFree(bottom, board)).toBe(false)
    expect(isFree(besideBottom, board)).toBe(false)
    expect(isFree(farAway, board)).toBe(true)
    expect(isFree(halfOff, board)).toBe(true)
  })

  test('a tile exactly on top covers the one under it', () => {
    const top = tile(5, 'sushi', 0, 0, 2)

    expect(isFree(bottom, [bottom, top])).toBe(false)
    expect(isFree(top, [bottom, top])).toBe(true)
  })

  test('tiles side by side on one layer do not cover each other', () => {
    expect(isFree(bottom, [bottom, besideBottom])).toBe(true)
    expect(isFree(besideBottom, [bottom, besideBottom])).toBe(true)
  })

  test('a higher tile that only meets an edge or a corner does not cover', () => {
    const edge = tile(8, 'corn', 2, 0, 1)
    const corner = tile(9, 'corn', 2, 2, 1)

    expect(isFree(bottom, [bottom, edge])).toBe(true)
    expect(isFree(bottom, [bottom, corner])).toBe(true)
  })

  test('a tile on a lower layer never covers one above it', () => {
    const under = tile(6, 'fish', 1, 1, 0)
    const over = tile(7, 'rice', 0, 0, 1)

    expect(isFree(over, [under, over])).toBe(true)
  })

  test('a covered tile cannot be tapped, and becomes free once the tile over it is taken', () => {
    const g = game([bottom, halfOff])

    expect(tap(g, bottom)).toBe(g)
    const next = tap(g, halfOff)

    expect(ids(freeTiles(next))).toEqual([bottom.id])
    expect(ids(tap(next, bottom).tray)).toEqual([halfOff.id, bottom.id])
  })
})

describe('the tray', () => {
  test('a tapped tile goes right after the last tile of its kind, or at the end', () => {
    const [rice, fish, sushi, rice2, fish2] = row(['rice', 'fish', 'sushi', 'rice', 'fish'])
    let g = game([rice, fish, sushi, rice2, fish2])

    for (const t of [rice, fish, sushi, rice2, fish2]) g = tap(g, t)

    expect(kindsOf(g.tray)).toEqual(['rice', 'rice', 'fish', 'fish', 'sushi'])
    expect(ids(g.tray)).toEqual([rice.id, rice2.id, fish.id, fish2.id, sushi.id])
  })

  test('the third of a kind clears all three and keeps the order of the rest', () => {
    const [rice, fish, rice2, sushi, rice3] = row(['rice', 'fish', 'rice', 'sushi', 'rice'])
    let g = game([rice, fish, rice2, sushi, rice3, tile(9, 'ramen', 0, 4)])

    for (const t of [rice, fish, rice2, sushi]) g = tap(g, t)
    expect(kindsOf(g.tray)).toEqual(['rice', 'rice', 'fish', 'sushi'])
    g = tap(g, rice3)

    expect(kindsOf(g.tray)).toEqual(['fish', 'sushi'])
    expect(g.status).toBe('playing')
  })

  // Pairs only, one short of a full tray, so the next tile decides.
  const almostFull = (['rice', 'rice', 'fish', 'fish', 'sushi', 'sushi'] as const).slice(0, TRAY_SLOTS - 1)

  const fillLastSlot = (used: Partial<Game['used']> = {}) => {
    const ramen = tile(1, 'ramen', 0, 0)
    const g = game([ramen, tile(2, 'ramen', 2, 0), tile(3, 'corn', 4, 0)], row([...almostFull], 10, 4))
    return tap({ ...g, used: { ...g.used, ...used } }, ramen)
  }

  test('filling the last slot with 撤回 and 移出 both used loses the game', () => {
    const next = fillLastSlot({ undo: true, remove: true })

    expect(next.tray).toHaveLength(TRAY_SLOTS)
    expect(next.status).toBe('lost')
  })

  test('filling the last slot with a rescue tool left asks instead of losing', () => {
    expect(fillLastSlot().status).toBe('stuck')
    expect(fillLastSlot({ undo: true }).status).toBe('stuck')
    expect(fillLastSlot({ remove: true }).status).toBe('stuck')
    expect(fillLastSlot({ undo: true, remove: true, shuffle: false }).status).toBe('lost')
  })

  test('a stuck game offers only the unused rescue tools, and no taps', () => {
    const stuck = fillLastSlot({ remove: true })

    expect(canUse(stuck, 'undo')).toBe(true)
    expect(canUse(stuck, 'remove')).toBe(false)
    expect(canUse(stuck, 'shuffle')).toBe(false)
    expect(play(stuck, { type: 'tap', tile: tileId(3) })).toBe(stuck)
  })

  test('撤回 rescues a stuck game back to the tray before the last tap', () => {
    const next = play(fillLastSlot(), { type: 'undo' })

    expect(next.status).toBe('playing')
    expect(next.tray).toHaveLength(TRAY_SLOTS - 1)
  })

  test('移出 rescues a stuck game by moving tiles to the holding row', () => {
    const next = play(fillLastSlot(), { type: 'remove' })

    expect(next.status).toBe('playing')
    expect(next.tray).toHaveLength(TRAY_SLOTS - 3)
    expect(next.held).toHaveLength(3)
  })

  test('giving up a stuck game loses it, and does nothing in a game still playing', () => {
    const stuck = fillLastSlot()
    expect(play(stuck, { type: 'giveUp' }).status).toBe('lost')

    const playing = game(row(['rice']))
    expect(play(playing, { type: 'giveUp' })).toBe(playing)
  })

  test('a last-slot tile that makes a triple clears instead of losing', () => {
    const six = row([...almostFull], 10, 4)
    const rice = tile(1, 'rice', 0, 0)
    const g = game([rice, tile(2, 'ramen', 2, 0)], six)

    const next = tap(g, rice)

    expect(kindsOf(next.tray)).toEqual(almostFull.filter((k) => k !== 'rice'))
    expect(next.status).toBe('playing')
  })

  test('clearing the last tiles wins the game', () => {
    const rice = tile(1, 'rice', 0, 0)
    const g = game([rice], row(['rice', 'rice'], 10, 4))

    const next = tap(g, rice)

    expect(next).toMatchObject({ board: [], held: [], tray: [], status: 'won' })
  })

  test('a finished game ignores every action', () => {
    const rice = tile(1, 'rice', 0, 0)
    const won = tap(game([rice], row(['rice', 'rice'], 10, 4)), rice)
    const lost = play(fillLastSlot(), { type: 'giveUp' })

    for (const finished of [won, lost]) {
      for (const action of [{ type: 'undo' }, { type: 'remove' }, { type: 'shuffle' }, { type: 'giveUp' }, { type: 'tap', tile: tileId(3) }] as const) {
        expect(play(finished, action)).toBe(finished)
      }
    }
  })
})

describe('撤回 undo', () => {
  test('restores the layout from before the last tap', () => {
    const [rice, fish, sushi] = row(['rice', 'fish', 'sushi'])
    const covered = tile(1, 'ramen', 3, 1, -1)
    const before = tap(game([rice, fish, sushi, covered]), rice)

    const undone = play(tap(before, fish), { type: 'undo' })

    expect(undone).toEqual({ ...before, used: { ...before.used, undo: true }, beforeTap: null })
  })

  test('brings back a triple that the last tap cleared', () => {
    const rice = tile(1, 'rice', 0, 0)
    const other = tile(2, 'fish', 2, 0)
    const before = game([rice, other], row(['rice', 'rice'], 10, 4))

    const undone = play(tap(before, rice), { type: 'undo' })

    expect(ids(undone.board)).toEqual([rice.id, other.id])
    expect(kindsOf(undone.tray)).toEqual(['rice', 'rice'])
  })

  test('has nothing to undo before the first tap', () => {
    const g = game(row(['rice', 'fish']))

    expect(canUse(g, 'undo')).toBe(false)
    expect(play(g, { type: 'undo' })).toBe(g)
  })
})

describe('移出 remove', () => {
  test('moves the first three tray tiles to the holding row, where they can be tapped back', () => {
    const tray = row(['rice', 'rice', 'fish', 'sushi'], 10, 4)
    const g = play(game([tile(1, 'ramen', 0, 0), tile(2, 'corn', 2, 0)], tray), { type: 'remove' })

    expect(ids(g.held)).toEqual(ids(tray.slice(0, 3)))
    expect(ids(g.tray)).toEqual([tray[3].id])
    expect(ids(freeTiles(g))).toEqual([1, 2, ...ids(tray.slice(0, 3))])

    const back = tap(g, tray[2])
    expect(kindsOf(back.tray)).toEqual(['sushi', 'fish'])
    expect(ids(back.held)).toEqual(ids(tray.slice(0, 2)))
  })

  test('moves what there is when the tray holds fewer than three', () => {
    const tray = row(['rice'], 10, 4)
    const g = play(game([tile(1, 'ramen', 0, 0)], tray), { type: 'remove' })

    expect(ids(g.held)).toEqual([tray[0].id])
    expect(g.tray).toEqual([])
  })

  test('does nothing with an empty tray', () => {
    const g = game(row(['rice', 'fish']))

    expect(play(g, { type: 'remove' })).toBe(g)
  })

  test('the game is won only once the holding row is empty too', () => {
    const [rice1, rice2] = row(['rice', 'rice'], 10, 4)
    const rice3 = tile(1, 'rice', 0, 0)
    const g = play(game([rice3], [rice1, rice2]), { type: 'remove' })

    const afterBoard = tap(g, rice3)
    expect(afterBoard.status).toBe('playing')

    const done = tap(tap(afterBoard, rice1), rice2)
    expect(done.status).toBe('won')
  })
})

describe('洗牌 shuffle', () => {
  const board = [...row(['rice', 'rice', 'rice', 'fish', 'fish', 'fish', 'sushi', 'sushi', 'sushi']), tile(1, 'ramen', 1, 1, 1)]

  test('deals the same kinds back onto the same places', () => {
    const tray = row(['corn'], 10, 4)
    const g = game(board, tray)

    const next = play(g, { type: 'shuffle' })

    expect(kindsOf(next.board).toSorted()).toEqual(kindsOf(board).toSorted())
    expect(next.board.map(({ id, x, y, z }) => ({ id, x, y, z }))).toEqual(board.map(({ id, x, y, z }) => ({ id, x, y, z })))
    expect(kindsOf(next.board)).not.toEqual(kindsOf(board))
    expect(next.tray).toEqual(tray)
  })

  test('replays the same way from the same game', () => {
    const g = game(board)

    expect(play(g, { type: 'shuffle' })).toEqual(play(g, { type: 'shuffle' }))
  })
})

describe('each tool works once per run', () => {
  test.each(TOOLS)('%s', (tool) => {
    const [rice, fish, sushi, corn] = row(['rice', 'fish', 'sushi', 'corn'])
    const start = tap(tap(game([rice, fish, sushi, corn]), rice), fish)

    const once = play(start, { type: tool })
    expect(once).not.toBe(start)
    expect(once.used[tool]).toBe(true)
    expect(canUse(once, tool)).toBe(false)

    const again = tap(once, sushi)
    expect(play(again, { type: tool })).toBe(again)
  })
})
