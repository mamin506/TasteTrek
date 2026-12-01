import { describe, expect, test } from 'vitest'
import { MAX_ENERGY, REGEN_MS, gain, pointsAt, settle, spend, untilNextPoint, type Energy } from './energy.ts'

const SECOND = 1000
// One regeneration period, so the tests follow REGEN_MS and MAX_ENERGY when they're retuned.
const TICK = REGEN_MS
const DAY = 24 * 60 * 60 * SECOND
// An arbitrary moment to count from, so no test leans on the epoch.
const T = 1_800_000_000_000

const at = (points: number, time = T): Energy => ({ points, at: time })

describe('regeneration', () => {
  test('one point comes back each whole regeneration period below the max', () => {
    expect(pointsAt(at(40), T)).toBe(40)
    expect(pointsAt(at(40), T + TICK - 1)).toBe(40)
    expect(pointsAt(at(40), T + TICK)).toBe(41)
    expect(pointsAt(at(40), T + 7 * TICK + TICK / 2)).toBe(47)
  })

  test('stops at the max', () => {
    expect(pointsAt(at(MAX_ENERGY - 2), T + 2 * TICK)).toBe(MAX_ENERGY)
    expect(pointsAt(at(MAX_ENERGY - 2), T + 5 * TICK)).toBe(MAX_ENERGY)
  })

  test('three days away fills an empty bar to the max and not beyond', () => {
    expect(pointsAt(at(0), T + 3 * DAY)).toBe(MAX_ENERGY)
  })

  test('nothing regenerates at or above the max', () => {
    expect(pointsAt(at(MAX_ENERGY), T + 3 * DAY)).toBe(MAX_ENERGY)
    expect(pointsAt(at(MAX_ENERGY + 30), T + 3 * DAY)).toBe(MAX_ENERGY + 30)
    expect(untilNextPoint(at(MAX_ENERGY), T)).toBeNull()
    expect(untilNextPoint(at(MAX_ENERGY + 30), T + 10 * TICK)).toBeNull()
  })

  test('a clock set back before the last change regenerates nothing and takes nothing', () => {
    expect(pointsAt(at(40), T - 10 * TICK)).toBe(40)
  })

  test('the countdown runs to the next whole period', () => {
    expect(untilNextPoint(at(40), T)).toBe(TICK)
    expect(untilNextPoint(at(40), T + TICK / 4)).toBe((TICK * 3) / 4)
    expect(untilNextPoint(at(40), T + 2 * TICK + (TICK * 3) / 10)).toBe((TICK * 7) / 10)
  })

  test('settling twice at the same moment changes nothing more', () => {
    const once = settle(at(40), T + 3 * TICK + 5 * SECOND)
    expect(settle(once, T + 3 * TICK + 5 * SECOND)).toEqual(once)
  })
})

describe('spend', () => {
  test('takes one point', () => {
    expect(pointsAt(spend(at(40), T)!, T)).toBe(39)
  })

  test('counts in what regenerated before taking the point', () => {
    expect(pointsAt(spend(at(40), T + 3 * TICK)!, T + 3 * TICK)).toBe(42)
  })

  test('keeps the progress of the period in progress', () => {
    const spent = spend(at(40), T + (TICK * 3) / 4)!

    expect(pointsAt(spent, T + (TICK * 3) / 4)).toBe(39)
    expect(untilNextPoint(spent, T + (TICK * 3) / 4)).toBe(TICK / 4)
    expect(pointsAt(spent, T + TICK)).toBe(40)
  })

  test('from the max, the first point comes back one period after the spend', () => {
    const spent = spend(at(MAX_ENERGY), T + DAY)!

    expect(pointsAt(spent, T + DAY)).toBe(MAX_ENERGY - 1)
    expect(untilNextPoint(spent, T + DAY)).toBe(TICK)
    expect(pointsAt(spent, T + DAY + TICK)).toBe(MAX_ENERGY)
  })

  test('above the max, a spend leaves it above the max with nothing regenerating', () => {
    const spent = spend(at(MAX_ENERGY + 30), T)!

    expect(pointsAt(spent, T + DAY)).toBe(MAX_ENERGY + 29)
  })

  test('at 0 there is nothing to spend', () => {
    expect(spend(at(0), T)).toBeNull()
    expect(spend(at(0), T + TICK - 1)).toBeNull()
  })

  test('at 0, a point that has come back can be spent', () => {
    expect(pointsAt(spend(at(0), T + TICK)!, T + TICK)).toBe(0)
  })
})

describe('gain', () => {
  test('adds points, past the max too', () => {
    expect(pointsAt(gain(at(40), 10, T), T)).toBe(50)
    expect(pointsAt(gain(at(95), 30, T), T)).toBe(125)
    expect(pointsAt(gain(at(MAX_ENERGY), 10, T), T)).toBe(MAX_ENERGY + 10)
  })

  test('past the max, regeneration waits until a spend takes it below', () => {
    const rich = gain(at(MAX_ENERGY - 5, T - TICK / 2), 10, T)

    expect(pointsAt(rich, T + DAY)).toBe(MAX_ENERGY + 5)
    expect(untilNextPoint(rich, T)).toBeNull()
  })

  test('below the max, the period in progress keeps its progress', () => {
    const gained = gain(at(40), 10, T + (TICK * 3) / 4)

    expect(pointsAt(gained, T + (TICK * 3) / 4)).toBe(50)
    expect(untilNextPoint(gained, T + (TICK * 3) / 4)).toBe(TICK / 4)
  })
})
