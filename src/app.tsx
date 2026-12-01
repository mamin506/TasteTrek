import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { BoardView } from './board-view.tsx'
import { CodexView } from './codex-view.tsx'
import { CoinCounter } from './coins.tsx'
import { DiscoveryToasts, type Toast } from './discovery-toast.tsx'
import { EnergyCounter, EnergyEmpty } from './energy.tsx'
import { gain } from './game/energy.ts'
import { cities, type CityId } from './game/content.ts'
import { discover, startingGame, travel, type Game, type LevelUp } from './game/model.ts'
import { loadGame, saveGame } from './game/save.ts'
import { KitchenView } from './kitchen-view.tsx'
import { MapView, TravelCard } from './map-view.tsx'
import { LEVELS, type LevelId } from './minigame/deal.ts'
import { MinigameView } from './minigame-view.tsx'
import { OrderBar } from './order-bar.tsx'
import { LevelBadge, LevelUpCard } from './player-level.tsx'

// The 小游戏 button first asks for a level, then opens that game.
type Minigame = { readonly step: 'closed' } | { readonly step: 'choosing' } | { readonly step: 'playing'; readonly level: LevelId }

export function App() {
  // The merge game lives here, above the board, so everything that joins the save shares one state.
  const [game, setGame] = useState<Game>(() => loadGame(Date.now()) ?? startingGame)
  // Saved as each change renders, so the save never lags what's on screen.
  useLayoutEffect(() => saveGame(game), [game])
  const [minigame, setMinigame] = useState<Minigame>({ step: 'closed' })
  const close = () => setMinigame({ step: 'closed' })
  const [kitchen, setKitchen] = useState(false)
  const [codex, setCodex] = useState(false)
  const [noEnergy, setNoEnergy] = useState(false)
  const [levelUp, setLevelUp] = useState<LevelUp | null>(null)
  const [map, setMap] = useState(false)
  // The city a level up just opened, offered once the 升级啦 card is closed.
  const [opened, setOpened] = useState<CityId | null>(null)
  // Set by a flight, so the new city's table slides in; the first one just appears.
  const [arrived, setArrived] = useState(false)
  const [toasts, setToasts] = useState<readonly Toast[]>([])
  const nextToast = useRef(0)
  // Every change from the board, the orders, and 厨房 comes through here, so whatever it makes
  // is found in the 美食图鉴 and paid for in the same render.
  function change(next: Game) {
    const { game, finds } = discover(next, Date.now())
    setGame(game)
    if (finds.length > 0) setToasts((shown) => [...shown, ...finds.map((find) => ({ id: nextToast.current++, find }))])
  }
  function leveledUp(next: LevelUp) {
    setLevelUp(next)
    if (next.opened.length > 0) setOpened(next.opened[next.opened.length - 1])
  }
  // Arriving finds whatever the city starts with, as any change does.
  function fly(city: CityId) {
    setMap(false)
    setOpened(null)
    const outcome = travel(game, city)
    if (outcome.result !== 'travelled') return
    setArrived(true)
    change(outcome.game)
  }
  const { name, badge } = cities[game.currentCity]
  return (
    <main class="game" data-city={game.currentCity}>
      <header class="masthead">
        <div class="masthead-stats">
          <CoinCounter coins={game.coins} />
          <EnergyCounter energy={game.energy} />
        </div>
        <div class="title">
          <h1>味觉环游</h1>
          <p class="subtitle">环球美食合成游戏</p>
        </div>
        {/* On a phone the labels are read aloud but not shown, so all of it fits in one row. */}
        <div class="masthead-actions">
          <button type="button" class="head-button" onClick={() => setMinigame({ step: 'choosing' })}>
            <span class="head-label">小游戏</span> 🎮
          </button>
          <button type="button" class="head-button" data-codex-open="" onClick={() => setCodex(true)}>
            <span class="head-label">图鉴</span> 📖
          </button>
          <button type="button" class="head-button" data-kitchen-open="" onClick={() => setKitchen(true)}>
            <span class="head-label">厨房</span> 🧑‍🍳
          </button>
        </div>
        <div class="masthead-row">
          <button type="button" class="city-chip" data-city-chip={game.currentCity} aria-label={`${name}，打开地图`} onClick={() => setMap(true)}>
            <span aria-hidden="true">{badge}</span> {name} <span class="city-chip-caret" aria-hidden="true">▾</span>
          </button>
          <LevelBadge player={game.player} />
        </div>
        <DiscoveryToasts toasts={toasts} onDone={(id) => setToasts((shown) => shown.filter((toast) => toast.id !== id))} />
      </header>
      <div class="play-area">
        {/* A new city is a new table, so it slides in fresh. */}
        <div class={arrived ? 'table arrive' : 'table'} key={game.currentCity}>
          <OrderBar game={game} onChange={change} onLevelUp={leveledUp} />
          <BoardView game={game} onChange={change} onNoEnergy={() => setNoEnergy(true)} />
        </div>
      </div>
      {minigame.step === 'choosing' && (
        <div class="level-sheet" role="dialog" aria-modal="true" aria-label="选择难度" onClick={(e) => e.target === e.currentTarget && close()}>
          <div class="level-card">
            <h2>美食叠叠消</h2>
            <p>选择难度</p>
            {(Object.keys(LEVELS) as LevelId[]).map((id) => (
              <button type="button" key={id} class={`level-choice level-${id}`} data-pick-level={id} onClick={() => setMinigame({ step: 'playing', level: id })}>
                <span>{LEVELS[id].name}</span>
                <small>{LEVELS[id].config.tiles} 张</small>
              </button>
            ))}
            <button type="button" class="level-cancel" onClick={close}>
              返回
            </button>
          </div>
        </div>
      )}
      {noEnergy && (
        <EnergyEmpty
          energy={game.energy}
          onPlay={() => {
            setNoEnergy(false)
            setMinigame({ step: 'choosing' })
          }}
          onClose={() => setNoEnergy(false)}
        />
      )}
      {levelUp && <LevelUpCard levelUp={levelUp} onClose={() => setLevelUp(null)} />}
      {opened && !levelUp && <TravelCard city={opened} onGo={() => fly(opened)} onStay={() => setOpened(null)} />}
      {map && <MapView game={game} onTravel={fly} onClose={() => setMap(false)} />}
      {kitchen && <KitchenView game={game} onChange={change} onClose={() => setKitchen(false)} />}
      {codex && <CodexView game={game} onClose={() => setCodex(false)} />}
      {minigame.step === 'playing' && (
        <MinigameView
          level={minigame.level}
          onFinish={(result) => {
            // A win pays its level's 体力; a loss pays nothing.
            const { reward } = LEVELS[minigame.level]
            if (result === 'won') setGame((game) => ({ ...game, energy: gain(game.energy, reward, Date.now()) }))
          }}
          onClose={close}
        />
      )}
    </main>
  )
}
