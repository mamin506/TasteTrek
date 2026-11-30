import { describe, expect, test } from 'vitest'
import { MAX_ENERGY, gain, pointsAt, settle, spend, untilNextPoint, type Energy } from './energy.ts'

const SECOND = 1000
const MINUTE = 60 * SECOND
const DAY = 24 * 60 * MINUTE
// An arbitrary moment to count from, so no test leans on the epoch.
const T = 1_800_000_000_000

const at = (points: number, time = T): Energy => ({ points, at: time })

describe('regeneration', () => {
  test('one point comes back each whole minute below the max', () => {
    expect(pointsAt(at(40), T)).toBe(40)
    expect(pointsAt(at(40), T + MINUTE - 1)).toBe(40)
    expect(pointsAt(at(40), T + MINUTE)).toBe(41)
    expect(pointsAt(at(40), T + 7 * MINUTE + 30 * SECOND)).toBe(47)
  })

  test('stops at the max', () => {
    expect(pointsAt(at(98), T + 2 * MINUTE)).toBe(100)
    expect(pointsAt(at(98), T + 5 * MINUTE)).toBe(100)
  })

  test('three days away fills an empty bar to the max and not beyond', () => {
    expect(pointsAt(at(0), T + 3 * DAY)).toBe(MAX_ENERGY)
  })

  test('nothing regenerates at or above the max', () => {
    expect(pointsAt(at(100), T + 3 * DAY)).toBe(100)
    expect(pointsAt(at(130), T + 3 * DAY)).toBe(130)
    expect(untilNextPoint(at(100), T)).toBeNull()
    expect(untilNextPoint(at(130), T + 10 * MINUTE)).toBeNull()
  })

  test('a clock set back before the last change regenerates nothing and takes nothing', () => {
    expect(pointsAt(at(40), T - 10 * MINUTE)).toBe(40)
  })

  test('the countdown runs to the next whole minute', () => {
    expect(untilNextPoint(at(40), T)).toBe(MINUTE)
    expect(untilNextPoint(at(40), T + 18 * SECOND)).toBe(42 * SECOND)
    expect(untilNextPoint(at(40), T + 2 * MINUTE + 18 * SECOND)).toBe(42 * SECOND)
  })

  test('settling twice at the same moment changes nothing more', () => {
    const once = settle(at(40), T + 3 * MINUTE + 5 * SECOND)
    expect(settle(once, T + 3 * MINUTE + 5 * SECOND)).toEqual(once)
  })
})

describe('spend', () => {
  test('takes one point', () => {
    expect(pointsAt(spend(at(40), T)!, T)).toBe(39)
  })

  test('counts in what regenerated before taking the point', () => {
    expect(pointsAt(spend(at(40), T + 3 * MINUTE)!, T + 3 * MINUTE)).toBe(42)
  })

  test('keeps the progress of the minute in progress', () => {
    const spent = spend(at(40), T + 40 * SECOND)!

    expect(pointsAt(spent, T + 40 * SECOND)).toBe(39)
    expect(untilNextPoint(spent, T + 40 * SECOND)).toBe(20 * SECOND)
    expect(pointsAt(spent, T + MINUTE)).toBe(40)
  })

  test('from the max, the first point comes back a minute after the spend', () => {
    const spent = spend(at(100), T + DAY)!

    expect(pointsAt(spent, T + DAY)).toBe(99)
    expect(untilNextPoint(spent, T + DAY)).toBe(MINUTE)
    expect(pointsAt(spent, T + DAY + MINUTE)).toBe(100)
  })

  test('above the max, a spend leaves it above the max with nothing regenerating', () => {
    const spent = spend(at(130), T)!

    expect(pointsAt(spent, T + DAY)).toBe(129)
  })

  test('at 0 there is nothing to spend', () => {
    expect(spend(at(0), T)).toBeNull()
    expect(spend(at(0), T + MINUTE - 1)).toBeNull()
  })

  test('at 0, a point that has come back can be spent', () => {
    expect(pointsAt(spend(at(0), T + MINUTE)!, T + MINUTE)).toBe(0)
  })
})

describe('gain', () => {
  test('adds points, past the max too', () => {
    expect(pointsAt(gain(at(40), 10, T), T)).toBe(50)
    expect(pointsAt(gain(at(95), 30, T), T)).toBe(125)
    expect(pointsAt(gain(at(100), 10, T), T)).toBe(110)
  })

  test('past the max, regeneration waits until a spend takes it below', () => {
    const rich = gain(at(95, T - 30 * SECOND), 10, T)

    expect(pointsAt(rich, T + DAY)).toBe(105)
    expect(untilNextPoint(rich, T)).toBeNull()
  })

  test('below the max, the minute in progress keeps its progress', () => {
    const gained = gain(at(40), 10, T + 40 * SECOND)

    expect(pointsAt(gained, T + 40 * SECOND)).toBe(50)
    expect(untilNextPoint(gained, T + 40 * SECOND)).toBe(20 * SECOND)
  })
})
