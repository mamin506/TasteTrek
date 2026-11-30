import { levelOf, startingBoard } from './game/model.ts'

export function BoardView() {
  const board = startingBoard
  return (
    <div class="board-frame">
      <div class="board">
        {board.map((item, index) => {
          const level = item && levelOf(item)
          return (
            <div
              key={index}
              class="cell"
              data-cell={index}
              data-chain={item?.chain}
              data-level={item?.level}
              role={level ? 'img' : undefined}
              aria-label={level?.name}
            >
              {level && <span class="tile">{level.emoji}</span>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
