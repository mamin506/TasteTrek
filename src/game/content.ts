export type Look = { readonly emoji: string; readonly name: string }

// One level of a merge chain. `value` is what it is worth in coins: orders pay the sum of
// their items' values plus a bonus, and selling pays half. A level takes twice the level-1
// items of the one below it, so each value is a little more than double the last.
export type Level = Look & { readonly value: number }

// Each merge chain, keyed by its stable id, lists its levels from lowest to highest.
// Placeholder Tokyo content.
export const chains = {
  rice: [
    { emoji: '🌾', name: '稻穗', value: 1 },
    { emoji: '🍚', name: '米饭', value: 3 },
    { emoji: '🍙', name: '饭团', value: 8 },
    { emoji: '🍣', name: '寿司', value: 20 },
    { emoji: '🍱', name: '便当', value: 50 },
  ],
  fish: [
    { emoji: '🐟', name: '小鱼', value: 1 },
    { emoji: '🍥', name: '鱼板', value: 3 },
    { emoji: '🍜', name: '拉面', value: 8 },
  ],
} as const satisfies Record<string, readonly [Level, ...Level[]]>

export type ChainId = keyof typeof chains

// Each generator, keyed by its stable id, names the chain whose first level it makes.
export const generators = {
  riceBasket: { emoji: '🧺', name: '米篮', makes: 'rice' },
  fishingRod: { emoji: '🎣', name: '鱼竿', makes: 'fish' },
} as const satisfies Record<string, Look & { readonly makes: ChainId }>

export type GeneratorId = keyof typeof generators

// What each generator level makes and what the next level costs. `odds[i]` is the chance, in
// whole percent, that a tap makes the level-(i + 1) item of the chain; the odds add up to 100.
// `upgrade` is the coins to reach the next level, and null at the top.
//
// Prices assume about 35 coins a minute of calm order play, a guess from the order rewards and
// not a measurement: 500 is about 15 minutes of orders, and 1500 about 45 more.
export const generatorLevels = {
  1: { odds: [100], upgrade: 500 },
  2: { odds: [75, 25], upgrade: 1500 },
  3: { odds: [40, 50, 10], upgrade: null },
} as const satisfies Record<number, { readonly odds: readonly number[]; readonly upgrade: number | null }>

export type GeneratorLevel = keyof typeof generatorLevels

// The player's level ⭐. Delivering an order earns XP, and xpToNext(level) XP takes the player
// from `level` to the next: 20, 60, 120, 200, ... so reaching level n takes 10(n-1)n(n+1)/3 XP
// in all. At the same pace as the generator prices that is about 2 minutes to level 2, 8 to
// level 3, and 5 hours to level 10. `npm run levels` prints the whole table.
export function xpToNext(level: number): number {
  return 10 * level * (level + 1)
}

// What reaching a level pays: 体力, which may go past the max, and coins. Level 2 pays ⚡20
// and 40 coins, and each level after pays ⚡5 and 20 coins more.
export type Gift = { readonly energy: number; readonly coins: number }

export function levelGift(level: number): Gift {
  return { energy: 10 + 5 * level, coins: 20 * level }
}
