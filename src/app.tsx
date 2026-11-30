import { useLayoutEffect, useState } from 'preact/hooks'
import { BoardView } from './board-view.tsx'
import { CoinCounter } from './coins.tsx'
import { startingGame, type Game } from './game/model.ts'
import { loadGame, saveGame } from './game/save.ts'
import { LEVELS, type LevelId } from './minigame/deal.ts'
import { MinigameView } from './minigame-view.tsx'
import { OrderBar } from './order-bar.tsx'

// The 小游戏 button first asks for a level, then opens that game.
type Minigame = { readonly step: 'closed' } | { readonly step: 'choosing' } | { readonly step: 'playing'; readonly level: LevelId }

export function App() {
  // The merge game lives here, above the board, so everything that joins the save shares one state.
  const [game, setGame] = useState<Game>(() => loadGame() ?? startingGame)
  // Saved as each change renders, so the save never lags what's on screen.
  useLayoutEffect(() => saveGame(game), [game])
  const [minigame, setMinigame] = useState<Minigame>({ step: 'closed' })
  const close = () => setMinigame({ step: 'closed' })
  return (
    <main class="game">
      <header class="masthead">
        <CoinCounter coins={game.coins} />
        <div class="title">
          <h1>味觉环游</h1>
          <p class="subtitle">环球美食合成游戏</p>
        </div>
        <button type="button" class="minigame-open" onClick={() => setMinigame({ step: 'choosing' })}>
          小游戏 🎮
        </button>
      </header>
      <div class="play-area">
        <div class="table">
          <OrderBar game={game} onChange={setGame} />
          <BoardView game={game} onChange={setGame} />
        </div>
      </div>
      {/* Rewards for a finished 小游戏 will hook into onFinish. */}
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
      {minigame.step === 'playing' && <MinigameView level={minigame.level} onFinish={() => {}} onClose={close} />}
    </main>
  )
}
