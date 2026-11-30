import { BoardView } from './board-view.tsx'

export function App() {
  return (
    <main class="game">
      <header class="masthead">
        <h1>味觉环游</h1>
        <p class="subtitle">环球美食合成游戏</p>
      </header>
      <div class="play-area">
        <BoardView />
      </div>
    </main>
  )
}
