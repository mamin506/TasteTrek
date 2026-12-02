// Everything the game makes, pays, and unlocks, as data. docs/content-tokyo.md and
// docs/content-paris.md are the source of the names and caps: change them there first. Ids are stable, because saves store them and the
// art files are named after them.

// How a piece looks: an emoji, its name, and the path of its drawn icon in public/. The icon
// shows once it loads; until its art exists the emoji stands in.
export type Look = { readonly emoji: string; readonly name: string; readonly icon: string }

// One level of a merge chain. `coinValue` is what it is worth: an order pays its items' values
// and a fifth more, and selling pays half.
export type ChainItem = Look & { readonly coinValue: number }

// Coins for the item at each level of a 东京 chain, from level 1. A level takes twice the level-1
// items of the one below it and is worth about 2.3 times as much, so bigger items pay more per
// tap. A later city's items are worth its `scale` times as much. `npm run economy` shows what
// this does to the pace.
export const COIN_VALUES = [1, 3, 8, 20, 50, 115, 260, 600, 1400, 3200, 7400, 17_000, 39_000, 90_000, 200_000] as const

// A city on the route: its name, the emoji on its stop and on the header chip, and the line the
// 环球食谱 tells when she can fly there.
//   levels  how many player levels it lasts: the first city runs from level 1 until `levels`
//           more are reached, and the next one opens there
//   scale   how many times a 东京 item of the same level its items pay, in coins and 图鉴 coins
//   xp      the XP ⭐ each of its orders pays: `merge` for each merge its items took from level 1,
//           and `order` more for the order itself (see xpOf)
export type City = {
  readonly name: string
  readonly badge: string
  readonly story: string
  readonly levels: number
  readonly scale: number
  readonly xp: { readonly merge: number; readonly order: number }
}

// Each city with content, in the order she travels them.
//
// One level curve runs through every city (see xpToNext), so 巴黎's levels take 1,320 to 4,200
// XP, not much more than each other, while her generators come to make 2.65 times as much a
// tap. Paid by the merge alone, every 巴黎 level would take about as long as the first, half
// an hour. So a 巴黎 order pays a fixed 100 ⭐ on top of 3.5 ⭐ a merge: the 100 counts most while
// the orders are small, as she lands, and less as they grow with her generators, so her first
// level up comes within minutes and each level after takes a little longer than the one before.
// Tuned with `npm run economy -- --city paris`.
export const cities = {
  tokyo: { name: '东京', badge: '🗼', story: '环球食谱翻开了第一页，米饭和鲜鱼的香味从东京飘来。', levels: 10, scale: 1, xp: { merge: 1, order: 0 } },
  paris: {
    name: '巴黎',
    badge: '🥐',
    story: '环球食谱自己翻到了新的一页，可颂、奶酪和马卡龙的香味从纸上飘出来。巴黎的厨房在等你！',
    levels: 10,
    scale: 6,
    xp: { merge: 3.5, order: 100 },
  },
} as const satisfies Record<string, City>

export type CityId = keyof typeof cities

export const CITY_IDS = Object.keys(cities) as CityId[]

// The stops further along the route that have no content yet. The map shows them as 即将开放.
export const COMING_CITIES = [
  { id: 'mexicoCity', name: '墨西哥城', badge: '🌮' },
  { id: 'bangkok', name: '曼谷', badge: '🛕' },
  { id: 'beijing', name: '北京', badge: '🏮' },
] as const

// Each merge chain, keyed by its stable id, lists its 15 items from lowest to highest.
export const chains = {
  rice: chainOf('tokyo', 'rice', [
    ['🌾', '稻穗'],
    ['🍘', '米粒'],
    ['🍚', '米饭'],
    ['🍙', '饭团'],
    ['🌯', '细卷'],
    ['🌮', '手卷'],
    ['🍣', '寿司'],
    ['🍡', '军舰寿司'],
    ['🍽️', '寿司拼盘'],
    ['🍱', '便当'],
    ['🍛', '鳗鱼饭'],
    ['🥘', '亲子丼'],
    ['🌸', '樱花便当'],
    ['⛵', '寿司船'],
    ['🏯', '怀石料理'],
  ]),
  fish: chainOf('tokyo', 'fish', [
    ['🐟', '小鱼'],
    ['🐠', '鱼片'],
    ['🍥', '鱼板'],
    ['🧆', '鱼丸'],
    ['🍤', '天妇罗'],
    ['🐡', '烤秋刀鱼'],
    ['🥣', '味噌汤'],
    ['🍝', '乌冬面'],
    ['🍜', '拉面'],
    ['🥡', '豚骨拉面'],
    ['🦐', '海鲜丼'],
    ['🍢', '关东煮'],
    ['🍲', '寿喜烧'],
    ['🦞', '刺身拼盘'],
    ['🚢', '豪华刺身船'],
  ]),
  bread: chainOf('paris', 'bread', [
    ['🌾', '麦穗'],
    ['🧂', '面粉'],
    ['🫓', '面团'],
    ['🥯', '小圆面包'],
    ['🥖', '法棍'],
    ['🥐', '可颂'],
    ['🍫', '巧克力可颂'],
    ['🥧', '苹果派'],
    ['🍩', '闪电泡芙'],
    ['🍪', '马卡龙'],
    ['🍰', '歌剧院蛋糕'],
    ['🧁', '圣奥诺雷挞'],
    ['🎂', '马卡龙塔'],
    ['🏰', '泡芙塔'],
    ['👑', '凡尔赛甜点宴'],
  ]),
  dairy: chainOf('paris', 'dairy', [
    ['🥛', '牛奶'],
    ['🍦', '奶油'],
    ['🧈', '黄油'],
    ['🧀', '奶酪'],
    ['🍞', '法式吐司'],
    ['🥞', '可丽饼'],
    ['🧅', '洋葱汤'],
    ['🍮', '舒芙蕾'],
    ['🍳', '法式咸派'],
    ['🐌', '焗蜗牛'],
    ['🍷', '红酒炖牛肉'],
    ['🦆', '香煎鸭胸'],
    ['🦪', '马赛鱼汤'],
    ['🍽️', '法式大餐拼盘'],
    ['🌟', '米其林套餐'],
  ]),
}

export type ChainId = keyof typeof chains

export const GENERATOR_LEVELS = [1, 2, 3, 4, 5, 6, 7] as const
export type GeneratorLevel = (typeof GENERATOR_LEVELS)[number]

// One level of a generator.
//   odds          the chance, in whole percent, that a tap makes the item of level i + 1; they add up to 100
//   upgradePrice  the coins to upgrade to this level from the one below (0 at level 1)
//   unlockAt      how far through its city, as a fraction of the city's levels, she must be to buy it
//   itemCap       the highest item of the chain that merging can reach at this level
export type GeneratorStep = {
  readonly odds: readonly number[]
  readonly upgradePrice: number
  readonly unlockAt: number
  readonly itemCap: number
}
export type GeneratorLevelRow = Look & GeneratorStep
type Seven<T> = readonly [T, T, T, T, T, T, T]

// The level steps every 东京 generator climbs. Prices are tuned with `npm run economy` so the
// first upgrade comes a few minutes in and the last near the end of the city.
const TOKYO_STEPS: Seven<GeneratorStep> = [
  { odds: [100], upgradePrice: 0, unlockAt: 0, itemCap: 5 },
  { odds: [85, 15], upgradePrice: 150, unlockAt: 0.1, itemCap: 7 },
  { odds: [70, 25, 5], upgradePrice: 400, unlockAt: 0.2, itemCap: 9 },
  { odds: [60, 30, 10], upgradePrice: 1_000, unlockAt: 0.4, itemCap: 11 },
  { odds: [50, 32, 14, 4], upgradePrice: 2_000, unlockAt: 0.5, itemCap: 13 },
  { odds: [42, 35, 17, 6], upgradePrice: 3_500, unlockAt: 0.7, itemCap: 14 },
  { odds: [35, 35, 20, 10], upgradePrice: 4_500, unlockAt: 0.8, itemCap: 15 },
]

// 巴黎's steps: the same odds, caps, and unlock points as 东京. She arrives with what is left
// from 东京 (about 7,000 coins) and buys both Lv2s at her first level up. Lv2 and Lv3 cost
// 东京's prices times 巴黎's scale, and Lv4 to Lv7 a little more: at 东京's times the scale her
// last level in 巴黎 came quicker than the one before, and the dearer top keeps each level a
// little longer than the last and the last Lv7 in the city's last fifth, while every run still
// buys it. Tuned with `npm run economy -- --city paris`.
const PARIS_STEPS: Seven<GeneratorStep> = [
  { odds: [100], upgradePrice: 0, unlockAt: 0, itemCap: 5 },
  { odds: [85, 15], upgradePrice: 900, unlockAt: 0.1, itemCap: 7 },
  { odds: [70, 25, 5], upgradePrice: 2_400, unlockAt: 0.2, itemCap: 9 },
  { odds: [60, 30, 10], upgradePrice: 7_000, unlockAt: 0.4, itemCap: 11 },
  { odds: [50, 32, 14, 4], upgradePrice: 14_000, unlockAt: 0.5, itemCap: 13 },
  { odds: [42, 35, 17, 6], upgradePrice: 23_000, unlockAt: 0.7, itemCap: 14 },
  { odds: [35, 35, 20, 10], upgradePrice: 31_000, unlockAt: 0.8, itemCap: 15 },
]

// Each generator, keyed by its stable id: the city it belongs to, its name, the chain whose
// items it makes, and its seven levels, each with its own name and look.
export const generators = {
  riceBasket: {
    city: 'tokyo',
    name: '米篮',
    makes: 'rice',
    levels: levelsOf('tokyo', 'riceBasket', TOKYO_STEPS, [
      ['🧺', '草编小篮'],
      ['🧺', '竹篮'],
      ['🪣', '木米桶'],
      ['🏺', '陶瓷米缸'],
      ['🫕', '铜釜'],
      ['♨️', '电饭煲'],
      ['🤖', '智能料理机'],
    ]),
  },
  fishingRod: {
    city: 'tokyo',
    name: '鱼竿',
    makes: 'fish',
    levels: levelsOf('tokyo', 'fishingRod', TOKYO_STEPS, [
      ['🎣', '竹竿'],
      ['🎣', '木钓竿'],
      ['🎣', '卷线钓竿'],
      ['🎣', '碳纤维竿'],
      ['🥅', '渔网'],
      ['🚤', '小渔船'],
      ['🛥️', '声呐渔船'],
    ]),
  },
  flourSack: {
    city: 'paris',
    name: '面粉袋',
    makes: 'bread',
    levels: levelsOf('paris', 'flourSack', PARIS_STEPS, [
      ['🛍️', '面粉小袋'],
      ['🧺', '面包篮'],
      ['🪨', '石磨'],
      ['🪵', '揉面台'],
      ['🧱', '砖窑烤炉'],
      ['🔥', '电烤箱'],
      ['🤖', '智能烘焙机'],
    ]),
  },
  milkPail: {
    city: 'paris',
    name: '奶桶',
    makes: 'dairy',
    levels: levelsOf('paris', 'milkPail', PARIS_STEPS, [
      ['🪣', '小奶桶'],
      ['🛢️', '木奶桶'],
      ['⚱️', '搅乳器'],
      ['🗜️', '奶酪模具'],
      ['🗄️', '奶酪地窖'],
      ['🧊', '冷藏柜'],
      ['🤖', '智能奶酪工坊'],
    ]),
  },
} as const satisfies Record<string, { readonly city: CityId; readonly name: string; readonly makes: ChainId; readonly levels: Seven<GeneratorLevelRow> }>

export type GeneratorId = keyof typeof generators

export function levelRow(id: GeneratorId, level: GeneratorLevel): GeneratorLevelRow {
  return generators[id].levels[level - 1]
}

// The level after `level`, or null at the top.
export function nextLevel(level: GeneratorLevel): GeneratorLevel | null {
  return level < GENERATOR_LEVELS.length ? ((level + 1) as GeneratorLevel) : null
}

// The generator that makes `chain`. Every chain has exactly one.
export function makerOf(chain: ChainId): GeneratorId {
  return (Object.keys(generators) as GeneratorId[]).find((id) => generators[id].makes === chain)!
}

// A city's generators, in table order, and the chains they make.
export function generatorsOf(city: CityId): readonly GeneratorId[] {
  return (Object.keys(generators) as GeneratorId[]).filter((id) => generators[id].city === city)
}

export function chainsOf(city: CityId): readonly ChainId[] {
  return generatorsOf(city).map((id) => generators[id].makes)
}

export function cityOf(chain: ChainId): CityId {
  return generators[makerOf(chain)].city
}

// A city's player levels: it starts at `start` and lasts `levels`, so the next city starts at start + levels.
export type CitySpan = { readonly start: number; readonly levels: number }

// Each city starts where the ones before it end.
export function spanOf(city: CityId): CitySpan {
  const ids = Object.keys(cities) as CityId[]
  const before = ids.slice(0, ids.indexOf(city))
  return { start: 1 + before.reduce((sum, id) => sum + cities[id].levels, 0), levels: cities[city].levels }
}

// The player level a fraction of the way through a city: 0 is its first level and 1 the first
// level of the next city. Rounded to the nearest level, so 0.1 of a 10-level city from level 1 is level 2.
export function playerLevelAt(span: CitySpan, fraction: number): number {
  return span.start + Math.round(fraction * span.levels)
}

// A city opens to her at its first player level, and stays open.
export function isOpen(city: CityId, playerLevel: number): boolean {
  return playerLevel >= spanOf(city).start
}

// The player level at which a generator level can be bought.
export function unlockLevel(id: GeneratorId, level: GeneratorLevel): number {
  return playerLevelAt(spanOf(generators[id].city), levelRow(id, level).unlockAt)
}

// The kinds of order card. Each card on screen keeps its kind: one easy, two medium, one big.
export const ORDER_SLOTS = ['easy', 'medium', 'medium', 'big'] as const
export type OrderSize = (typeof ORDER_SLOTS)[number]

// The item levels an order of `size` asks for, for a chain whose cap is `cap`: a big order the
// two levels up to `top`, a medium one the two below those, and an easy one the three levels
// below medium. `top` climbs one level for every two the cap does, so at the caps 5, 7, 9, 11,
// 13, 14, 15 a big order wants up to level 5, 6, 7, 8, 9, 10, 10 and an easy one from level 2,
// 2, 2, 2, 3, 4, 4: the orders grow with the generators without asking for a day of taps, and the
// smallest asks thin out as she goes. Never level 1, which is a single tap, and never above the cap.
export function orderLevels(size: OrderSize, cap: number): { readonly from: number; readonly to: number } {
  const top = Math.min(cap, Math.round((cap + 5) / 2))
  const easyTop = Math.max(2, top - 4)
  if (size === 'big') return { from: Math.max(easyTop + 2, top - 1), to: top }
  if (size === 'medium') return { from: easyTop + 1, to: Math.max(easyTop + 1, top - 2) }
  return { from: Math.max(2, easyTop - 2), to: easyTop }
}

// The chance an easy or medium order asks for two items instead of one. A big order asks for one.
export const TWO_ITEMS = 0.3

// The player's level ⭐. Delivering an order earns XP, and xpToNext(level) XP takes the player
// from `level` to the next: 20, 60, 120, 200, ... so reaching level n takes 10(n-1)n(n+1)/3 XP
// in all. One curve runs through every city. `npm run economy` prints how long each level takes.
export function xpToNext(level: number): number {
  return 10 * level * (level + 1)
}

// What reaching a level pays: 体力, which may go past the max, and coins. Level 2 pays ⚡20
// and 40 coins, and each level after pays ⚡5 and 20 coins more.
export type Gift = { readonly energy: number; readonly coins: number }

export function levelGift(level: number): Gift {
  return { energy: 10 + 5 * level, coins: 20 * level }
}

// What the 美食图鉴 pays, all in one place. The first time an item or a generator level is
// found pays its coins once: `item[i]` for the item of level i + 1, `generator[i]` for
// generator level i + 1. Up to level 10 an item pays 2 × level²: 18 for a 米饭, about two
// orders of it, down to 200 for a 便当, a twentieth of an order. Items 11 to 15, which no order
// asks for, are the long challenge and pay more. A generator level pays 5 × level², a twentieth
// or less of its price. Finding all 15 items of a chain pays `chain`, and every entry of a city
// pays `city`, both once. These are 东京's coins: a later city pays its `scale` times as many,
// and the same 体力. `npm run economy` counts the item and generator coins in the pace: about
// 2,700 over 东京, which brings its end some 15 minutes sooner.
export type Reward = { readonly coins: number; readonly energy: number }

export const CODEX_REWARDS = {
  item: [2, 8, 18, 32, 50, 72, 98, 128, 162, 200, 500, 750, 1_000, 1_500, 2_000],
  generator: [5, 20, 45, 80, 125, 180, 245],
  chain: { coins: 3_000, energy: 100 },
  city: { coins: 5_000, energy: 150 },
} as const satisfies {
  readonly item: { readonly length: 15 } & readonly number[]
  readonly generator: Seven<number>
  readonly chain: Reward
  readonly city: Reward
}

function chainOf(city: CityId, id: string, looks: readonly (readonly [emoji: string, name: string])[]): readonly ChainItem[] {
  return looks.map(([emoji, name], i) => ({ emoji, name, icon: `/art/${city}/${id}-${i + 1}.svg`, coinValue: COIN_VALUES[i] * cities[city].scale }))
}

function levelsOf(city: CityId, id: string, steps: Seven<GeneratorStep>, looks: Seven<readonly [emoji: string, name: string]>): Seven<GeneratorLevelRow> {
  return steps.map((step, i) => ({ emoji: looks[i][0], name: looks[i][1], icon: `/art/${city}/${id}-${i + 1}.svg`, ...step })) as unknown as Seven<GeneratorLevelRow>
}
