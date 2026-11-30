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
