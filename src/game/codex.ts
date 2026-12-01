// The 美食图鉴: every item of every chain and every level of every generator, grouped by city,
// and what finding each one first pays. Only content.ts goes in, so the model, the save, and
// the pace script can all build on it.
import {
  CODEX_REWARDS,
  GENERATOR_LEVELS,
  chains,
  cities,
  cityOf,
  generators,
  generatorsOf,
  levelRow,
  type ChainId,
  type CityId,
  type GeneratorId,
  type GeneratorLevel,
  type Look,
  type Reward,
} from './content.ts'

export type Entry =
  | { readonly kind: 'item'; readonly chain: ChainId; readonly level: number }
  | { readonly kind: 'generator'; readonly id: GeneratorId; readonly level: GeneratorLevel }

// An entry by name, as saves store it and as its art file is named: rice-3, riceBasket-2.
export type EntryKey = `${ChainId}-${number}` | `${GeneratorId}-${number}`

export function keyOf(entry: Entry): EntryKey {
  return entry.kind === 'item' ? `${entry.chain}-${entry.level}` : `${entry.id}-${entry.level}`
}

export function lookOfEntry(entry: Entry): Look {
  return entry.kind === 'item' ? chains[entry.chain][entry.level - 1] : levelRow(entry.id, entry.level)
}

// One generator's part of a city's book: its seven levels, then the items of its chain.
export type CodexSection = {
  readonly generator: GeneratorId
  readonly chain: ChainId
  readonly tiers: readonly Entry[]
  readonly items: readonly Entry[]
}

export function codexOf(city: CityId): readonly CodexSection[] {
  return generatorsOf(city).map((id) => {
    const chain = generators[id].makes
    return {
      generator: id,
      chain,
      tiers: GENERATOR_LEVELS.map((level) => ({ kind: 'generator', id, level }) as const),
      items: chains[chain].map((_, i) => ({ kind: 'item', chain, level: i + 1 }) as const),
    }
  })
}

// The city whose book holds `entry`.
export function cityOfEntry(entry: Entry): CityId {
  return entry.kind === 'item' ? cityOf(entry.chain) : generators[entry.id].city
}

export function entriesOf(city: CityId): readonly Entry[] {
  return codexOf(city).flatMap((section) => [...section.tiers, ...section.items])
}

// Every entry in every city, by key, in book order.
export const ENTRIES: ReadonlyMap<EntryKey, Entry> = new Map(
  (Object.keys(cities) as CityId[]).flatMap((city) => entriesOf(city).map((entry) => [keyOf(entry), entry] as const)),
)

// One thing a find pays for: a new entry, a whole chain, or a whole city.
export type Find =
  | { readonly kind: 'entry'; readonly entry: Entry; readonly reward: Reward }
  | { readonly kind: 'chain'; readonly chain: ChainId; readonly reward: Reward }
  | { readonly kind: 'city'; readonly city: CityId; readonly reward: Reward }

// Adds the entries in `seen` to `found`. Each one new to `found` pays its reward, in book order,
// then each chain and each city that this completes pays its bonus. Since `found` only grows,
// nothing pays twice. With nothing new, `found` comes back as the same set.
export function record(found: ReadonlySet<EntryKey>, seen: Iterable<EntryKey>): { found: ReadonlySet<EntryKey>; finds: readonly Find[] } {
  const fresh = new Set([...seen].filter((key) => ENTRIES.has(key) && !found.has(key)))
  if (fresh.size === 0) return { found, finds: [] }
  const next = new Set([...found, ...fresh])
  const finds: Find[] = [...ENTRIES].filter(([key]) => fresh.has(key)).map(([, entry]) => ({ kind: 'entry', entry, reward: rewardOf(entry) }))
  const completes = (entries: readonly Entry[]) =>
    entries.some((entry) => fresh.has(keyOf(entry))) && entries.every((entry) => next.has(keyOf(entry)))
  for (const city of Object.keys(cities) as CityId[]) {
    for (const { chain, items } of codexOf(city)) {
      if (completes(items)) finds.push({ kind: 'chain', chain, reward: scaled(CODEX_REWARDS.chain, city) })
    }
    if (completes(entriesOf(city))) finds.push({ kind: 'city', city, reward: scaled(CODEX_REWARDS.city, city) })
  }
  return { found: next, finds }
}

// The coins and 体力 of `finds` added up.
export function totalOf(finds: readonly Find[]): Reward {
  return finds.reduce((sum, find) => ({ coins: sum.coins + find.reward.coins, energy: sum.energy + find.reward.energy }), { coins: 0, energy: 0 })
}

function rewardOf(entry: Entry): Reward {
  return scaled({ coins: (entry.kind === 'item' ? CODEX_REWARDS.item : CODEX_REWARDS.generator)[entry.level - 1], energy: 0 }, cityOfEntry(entry))
}

// A 东京 reward as `city` pays it: its scale times the coins, and the same 体力.
function scaled(reward: Reward, city: CityId): Reward {
  return { coins: reward.coins * cities[city].scale, energy: reward.energy }
}
