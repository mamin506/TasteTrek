import type { Look } from '../game/content.ts'

// Every food a tile can show. A deal uses some of them. The first six come from the merge chains.
export const kinds = {
  rice: { emoji: '🍚', name: '米饭' },
  onigiri: { emoji: '🍙', name: '饭团' },
  sushi: { emoji: '🍣', name: '寿司' },
  fish: { emoji: '🐟', name: '小鱼' },
  naruto: { emoji: '🍥', name: '鱼板' },
  ramen: { emoji: '🍜', name: '拉面' },
  dumpling: { emoji: '🥟', name: '饺子' },
  shrimp: { emoji: '🍤', name: '炸虾' },
  dango: { emoji: '🍡', name: '团子' },
  strawberry: { emoji: '🍓', name: '草莓' },
  peach: { emoji: '🍑', name: '桃子' },
  croissant: { emoji: '🥐', name: '可颂' },
  doughnut: { emoji: '🍩', name: '甜甜圈' },
  watermelon: { emoji: '🍉', name: '西瓜' },
  corn: { emoji: '🌽', name: '玉米' },
  carrot: { emoji: '🥕', name: '胡萝卜' },
} as const satisfies Record<string, Omit<Look, 'icon'>>

export type KindId = keyof typeof kinds

export const KIND_IDS = Object.keys(kinds) as KindId[]
