import { useState } from 'preact/hooks'
import { Coin } from './coin.tsx'
import { CITY_IDS, cities, generators, isOpen, levelRow, makerOf, type CityId } from './game/content.ts'
import { codexOf, entriesOf, keyOf, lookOfEntry, type Entry } from './game/codex.ts'
import { entryState, levelOf, valueOf, type Game } from './game/model.ts'
import { Icon } from './icon.tsx'

// 美食图鉴: a full-screen sheet over the board. Each city has a tab with its progress, opening on
// the city she is in; a city she hasn't reached shows 🔒 and every entry locked. Each
// of its generators a card: its seven levels in a row, then its chain in rows of five. A found
// entry shows its icon and name and opens a card about it; one still to find is a grey
// silhouette with ???, and one out of reach for now a silhouette with 🔒.
export function CodexView({ game, onClose }: { game: Game; onClose: () => void }) {
  const [city, setCity] = useState<CityId>(game.currentCity)
  const [open, setOpen] = useState<Entry | null>(null)
  const entries = entriesOf(city)
  const found = entries.filter((entry) => game.found.has(keyOf(entry))).length

  return (
    <div class="kitchen codex" data-codex="" role="dialog" aria-modal="true" aria-label="美食图鉴">
      <header class="kitchen-head">
        <button type="button" class="kitchen-back" onClick={onClose}>
          ‹ 返回
        </button>
        <h2 class="kitchen-title">美食图鉴 📖</h2>
      </header>
      <div class="codex-cities" role="tablist">
        {CITY_IDS.map((id) => (
          <button type="button" key={id} role="tab" aria-selected={id === city} class="codex-city" data-codex-city={id} onClick={() => setCity(id)}>
            {!isOpen(id, game.player.level) && <span aria-hidden="true">🔒 </span>}
            {cities[id].name}
          </button>
        ))}
        <span class="codex-progress" data-codex-progress={`${found}/${entries.length}`} aria-label={`已发现 ${found}/${entries.length}`}>
          <span class="codex-bar" aria-hidden="true">
            <span class="codex-bar-fill" style={{ width: `${(100 * found) / entries.length}%` }} />
          </span>
          <span aria-hidden="true">
            {found}/{entries.length}
          </span>
        </span>
      </div>
      <div class="codex-sections">
        {codexOf(city).map(({ generator, tiers, items }) => (
          <section key={generator} class="codex-section" data-codex-generator={generator}>
            <h3 class="codex-section-title">{generators[generator].name}</h3>
            <div class="codex-tiers">
              {tiers.map((entry) => (
                <EntryTile key={keyOf(entry)} game={game} entry={entry} onOpen={setOpen} />
              ))}
            </div>
            <div class="codex-items">
              {items.map((entry) => (
                <EntryTile key={keyOf(entry)} game={game} entry={entry} onOpen={setOpen} />
              ))}
            </div>
          </section>
        ))}
      </div>
      {open && <EntryCard game={game} entry={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function EntryTile({ game, entry, onOpen }: { game: Game; entry: Entry; onOpen: (entry: Entry) => void }) {
  const state = entryState(game, entry)
  const look = lookOfEntry(entry)
  const icon = (
    <span class={state === 'found' ? 'codex-icon' : 'codex-icon silhouette'} aria-hidden="true">
      <Icon look={look} />
    </span>
  )
  const attrs = { 'data-codex-entry': keyOf(entry), 'data-state': state, class: `codex-entry ${entry.kind} ${state}` }
  if (state === 'found') {
    return (
      <button type="button" {...attrs} aria-label={look.name} onClick={() => onOpen(entry)}>
        {icon}
        <span class="codex-name">{look.name}</span>
      </button>
    )
  }
  return (
    <div {...attrs} role="img" aria-label={state === 'locked' ? '未解锁' : '未发现'}>
      {icon}
      <span class="codex-name">{state === 'locked' ? '🔒' : '???'}</span>
    </div>
  )
}

// A found entry up close: its icon, name, and level, and what it is worth or how far it merges,
// and which generator it comes from.
function EntryCard({ game, entry, onClose }: { game: Game; entry: Entry; onClose: () => void }) {
  const look = lookOfEntry(entry)
  const maker = entry.kind === 'item' ? makerOf(entry.chain) : entry.id
  return (
    <div class="level-sheet" role="dialog" aria-modal="true" aria-label={look.name} data-codex-detail={keyOf(entry)} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="level-card codex-card">
        <span class={`codex-card-icon ${entry.kind}`} aria-hidden="true">
          <Icon look={look} />
        </span>
        <h2>{look.name}</h2>
        {entry.kind === 'item' ? (
          <>
            <p class="codex-card-level">第 {entry.level} 级</p>
            <p class="codex-card-facts">
              <span class="codex-fact" data-codex-value={valueOf(entry)}>
                价值 <Coin />
                {valueOf(entry)}
              </span>
              <span class="codex-fact">来自 {generators[maker].name}</span>
            </p>
          </>
        ) : (
          <>
            <p class="codex-card-level">
              {generators[maker].name} Lv{entry.level}
              {levelOf(game.cities[generators[maker].city].levels, maker) === entry.level && ' · 现在'}
            </p>
            <p class="codex-card-facts">
              <span class="codex-fact">可合成到第 {levelRow(maker, entry.level).itemCap} 级</span>
            </p>
          </>
        )}
        <button type="button" class="level-choice level-normal level-up-ok" onClick={onClose}>
          好的
        </button>
      </div>
    </div>
  )
}
