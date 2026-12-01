import { useLayoutEffect, useState } from 'preact/hooks'
import { BoardView } from './board-view.tsx'
import { CoinCounter } from './coins.tsx'
import { EnergyCounter, EnergyEmpty } from './energy.tsx'
import { gain } from './game/energy.ts'
import { startingGame, type Game, type LevelUp } from './game/model.ts'
import { loadGame, saveGame } from './game/save.ts'
import { KitchenView } from './kitchen-view.tsx'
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
  const [noEnergy, setNoEnergy] = useState(false)
  const [levelUp, setLevelUp] = useState<LevelUp | null>(null)
  return (
    <main class="game">
      <header class="masthead">
        <div class="masthead-stats">
          <CoinCounter coins={game.coins} />
          <EnergyCounter energy={game.energy} />
        </div>
        <div class="title">
          <h1>味觉环游</h1>
          <p class="subtitle">环球美食合成游戏</p>
        </div>
        {/* On a phone the labels are read aloud but not shown, so the four fit in one row. */}
        <div class="masthead-actions">
          <button type="button" class="head-button" onClick={() => setMinigame({ step: 'choosing' })}>
            <span class="head-label">小游戏</span> 🎮
          </button>
          <button type="button" class="head-button" data-kitchen-open="" onClick={() => setKitchen(true)}>
            <span class="head-label">厨房</span> 🧑‍🍳
          </button>
        </div>
        <LevelBadge player={game.player} />
      </header>
      <div class="play-area">
        <div class="table">
          <OrderBar game={game} onChange={setGame} onLevelUp={setLevelUp} />
          <BoardView game={game} onChange={setGame} onNoEnergy={() => setNoEnergy(true)} />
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
      {kitchen && <KitchenView game={game} onChange={setGame} onClose={() => setKitchen(false)} />}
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
