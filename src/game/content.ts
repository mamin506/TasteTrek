export type Level = { readonly emoji: string; readonly name: string }

// Each merge chain, keyed by its stable id, lists its levels from lowest to highest.
// Placeholder Tokyo content.
export const chains = {
  rice: [
    { emoji: '🌾', name: '稻穗' },
    { emoji: '🍚', name: '米饭' },
    { emoji: '🍙', name: '饭团' },
    { emoji: '🍣', name: '寿司' },
    { emoji: '🍱', name: '便当' },
  ],
  fish: [
    { emoji: '🐟', name: '小鱼' },
    { emoji: '🍥', name: '鱼板' },
    { emoji: '🍜', name: '拉面' },
  ],
} as const satisfies Record<string, readonly [Level, ...Level[]]>

export type ChainId = keyof typeof chains
