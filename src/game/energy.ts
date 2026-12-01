// 体力 ⚡: each generator tap that makes an item spends one point. Points come back one every
// REGEN_MS up to MAX_ENERGY, and a won 小游戏 pays more, even past the max.

export const MAX_ENERGY = 150
export const REGEN_MS = 20_000

// `points` was the energy at `at`, in milliseconds since the epoch. Below MAX_ENERGY it grows
// by one every REGEN_MS after `at`, so it keeps growing while the app is closed. At or above
// MAX_ENERGY it holds still and `at` means nothing.
export type Energy = { readonly points: number; readonly at: number }

export const fullEnergy: Energy = { points: MAX_ENERGY, at: 0 }

// The same energy written as of `now`: the points regenerated since `at` are counted in, and
// `at` moves forward by whole minutes only, so the minute in progress keeps its progress.
// A clock set back before `at` regenerates nothing until it catches up.
export function settle(energy: Energy, now: number): Energy {
  if (energy.points >= MAX_ENERGY) return { points: energy.points, at: now }
  const regenerated = Math.floor(Math.max(0, now - energy.at) / REGEN_MS)
  if (energy.points + regenerated >= MAX_ENERGY) return { points: MAX_ENERGY, at: now }
  return { points: energy.points + regenerated, at: energy.at + regenerated * REGEN_MS }
}

export function pointsAt(energy: Energy, now: number): number {
  return settle(energy, now).points
}

// Takes one point, or gives null when there is none to take.
export function spend(energy: Energy, now: number): Energy | null {
  const settled = settle(energy, now)
  return settled.points < 1 ? null : { ...settled, points: settled.points - 1 }
}

// Adds `amount` points, which may go past MAX_ENERGY.
export function gain(energy: Energy, amount: number, now: number): Energy {
  const settled = settle(energy, now)
  return { ...settled, points: settled.points + amount }
}

// Milliseconds until the next point comes back, or null at or above MAX_ENERGY.
export function untilNextPoint(energy: Energy, now: number): number | null {
  const settled = settle(energy, now)
  return settled.points >= MAX_ENERGY ? null : settled.at + REGEN_MS - now
}
