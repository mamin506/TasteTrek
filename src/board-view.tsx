import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { COLS, ROWS, cell, drop, lookOf, merged, startingBoard, type Board, type Cell } from './game/model.ts'

const LIFT = '1.12'
const SETTLE = { duration: 200, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' }

type Drag = { pointerId: number; from: Cell; startX: number; startY: number; tile: HTMLElement }

// How tiles reach their new cells once the board re-renders after a drop.
// A settling tile starts at its old on-screen offset from its new cell.
type Landing =
  | { kind: 'pop'; at: Cell }
  | { kind: 'settle'; tiles: readonly { at: Cell; dx: number; dy: number; scale: string }[] }

export function BoardView() {
  const [board, setBoard] = useState<Board>(startingBoard)
  const [lifted, setLifted] = useState<Cell | null>(null)
  const [hover, setHover] = useState<Cell | null>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const landing = useRef<Landing | null>(null)

  useLayoutEffect(() => {
    if (landing.current && boardRef.current) land(boardRef.current, landing.current)
    landing.current = null
  }, [board])

  function onPointerDown(e: PointerEvent) {
    const el = boardRef.current!
    if (drag.current || e.button !== 0) return
    const from = cellAtPoint(el, e.clientX, e.clientY)
    const tile = from === null ? null : tileAt(el, from)
    if (from === null || !tile) return
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    for (const animation of tile.getAnimations()) animation.finish()
    drag.current = { pointerId: e.pointerId, from, startX: e.clientX, startY: e.clientY, tile }
    setLifted(from)
    setHover(from)
  }

  function onPointerMove(e: PointerEvent) {
    const d = drag.current
    if (!d || e.pointerId !== d.pointerId) return
    d.tile.style.translate = `${e.clientX - d.startX}px ${e.clientY - d.startY}px`
    setHover(cellAtPoint(boardRef.current!, e.clientX, e.clientY))
  }

  function finish(e: PointerEvent, dropped: boolean) {
    const d = drag.current
    if (!d || e.pointerId !== d.pointerId) return
    drag.current = null
    setLifted(null)
    setHover(null)

    const el = boardRef.current!
    const to = dropped ? cellAtPoint(el, e.clientX, e.clientY) : null
    const outcome = to === null ? null : drop(board, d.from, to)
    if (to === null || !outcome || outcome.result === 'none') {
      const translate = d.tile.style.translate || '0px 0px'
      d.tile.style.translate = ''
      play(d.tile, [{ translate, scale: LIFT }, { translate: '0px 0px', scale: '1' }], SETTLE)
      return
    }

    const moved = { at: to, ...offset(d.tile, cellAt(el, to)), scale: LIFT }
    const swappedBack = () => ({ at: d.from, ...offset(tileAt(el, to)!, cellAt(el, d.from)), scale: '1' })
    landing.current =
      outcome.result === 'merged'
        ? { kind: 'pop', at: to }
        : { kind: 'settle', tiles: outcome.result === 'moved' ? [moved] : [moved, swappedBack()] }
    d.tile.style.translate = ''
    setBoard(outcome.board)
  }

  const mergeTarget =
    lifted !== null && hover !== null && hover !== lifted && merged(board[lifted], board[hover]) ? hover : null

  return (
    <div class="board-frame">
      <div
        class="board"
        ref={boardRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => finish(e, true)}
        onPointerCancel={(e) => finish(e, false)}
        onLostPointerCapture={(e) => finish(e, false)}
      >
        {board.map((piece, index) => {
          const look = piece && lookOf(piece)
          return (
            <div
              key={index}
              class={index === mergeTarget ? 'cell merge-target' : 'cell'}
              data-cell={index}
              data-chain={piece?.kind === 'item' ? piece.chain : undefined}
              data-level={piece?.kind === 'item' ? piece.level : undefined}
              data-generator={piece?.kind === 'generator' ? piece.id : undefined}
              role={look ? 'img' : undefined}
              aria-label={look?.name}
            >
              {piece && look && (
                <span class={['tile', piece.kind, index === lifted && 'lifted'].filter(Boolean).join(' ')}>{look.emoji}</span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function land(el: HTMLElement, landing: Landing) {
  if (landing.kind === 'pop') {
    play(
      tileAt(el, landing.at),
      [{ transform: 'scale(0.6)' }, { transform: 'scale(1.18)', offset: 0.55 }, { transform: 'scale(1)' }],
      { duration: 260, easing: 'ease-out' },
    )
    return
  }
  for (const { at, dx, dy, scale } of landing.tiles) {
    play(tileAt(el, at), [{ translate: `${dx}px ${dy}px`, scale, zIndex: 1 }, { translate: '0px 0px', scale: '1', zIndex: 1 }], SETTLE)
  }
}

function play(target: Element | null, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
  if (!target || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  target.animate(keyframes, options)
}

function cellAtPoint(el: HTMLElement, x: number, y: number): Cell | null {
  const rect = el.getBoundingClientRect()
  const col = Math.floor(((x - rect.left) / rect.width) * COLS)
  const row = Math.floor(((y - rect.top) / rect.height) * ROWS)
  return col >= 0 && col < COLS && row >= 0 && row < ROWS ? cell(col, row) : null
}

function cellAt(el: HTMLElement, at: Cell): HTMLElement {
  return el.querySelector<HTMLElement>(`[data-cell="${at}"]`)!
}

function tileAt(el: HTMLElement, at: Cell): HTMLElement | null {
  return cellAt(el, at).querySelector<HTMLElement>('.tile')
}

// How far the centre of `from` sits from the centre of `to`, on screen.
function offset(from: Element, to: Element): { dx: number; dy: number } {
  const a = from.getBoundingClientRect()
  const b = to.getBoundingClientRect()
  return { dx: a.left + a.width / 2 - (b.left + b.width / 2), dy: a.top + a.height / 2 - (b.top + b.height / 2) }
}
