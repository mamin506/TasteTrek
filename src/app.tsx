import { useState } from 'preact/hooks'
import { BoardView } from './board-view.tsx'
import { MinigameView } from './minigame-view.tsx'

export function App() {
  const [minigame, setMinigame] = useState(false)
  return (
    <main class="game">
      <header class="masthead">
        <div class="title">
          <h1>味觉环游</h1>
          <p class="subtitle">环球美食合成游戏</p>
        </div>
        <button type="button" class="minigame-open" onClick={() => setMinigame(true)}>
          小游戏 🎮
        </button>
      </header>
      <div class="play-area">
        <BoardView />
      </div>
      {/* Rewards for a finished 小游戏 will hook into onFinish. */}
      {minigame && <MinigameView onFinish={() => {}} onClose={() => setMinigame(false)} />}
    </main>
  )
}
