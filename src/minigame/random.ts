// Uniform numbers in [0, 1). Seeded, so a deal replays exactly from its seed.
export type Rng = () => number

// mulberry32: tiny, fast, and plenty for dealing tiles.
export function seeded(seed: number): Rng {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// A whole number in [0, 2^32), for seeding another generator.
export function nextSeed(rng: Rng): number {
  return Math.floor(rng() * 4294967296)
}

export function pick<T>(items: readonly T[], rng: Rng): T {
  if (items.length === 0) throw new RangeError('nothing to pick from')
  return items[Math.floor(rng() * items.length)]
}

export function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
