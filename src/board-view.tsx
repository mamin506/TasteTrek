import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Coin } from './coin.tsx'
import { flyCoins } from './coins.tsx'
import { generators } from './game/content.ts'
import { COLS, ROWS, buyBack, cell, drop, here, levelOf, lookOf, mergeOf, sell, sellPrice, spawn, withBoard, type Cell, type Game, type Lock } from './game/model.ts'
import { Icon } from './icon.tsx'
import { NUDGE, play, sparkle } from './motion.ts'

const LIFT = '1.12'
const SETTLE = { duration: 200, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' }
// How far a press on a generator may wander and still count as a tap, in CSS pixels.
const TAP_SLOP = 8
const HINT_MS = 2000

// A pointer held on a tile. An item drags from the first touch. A generator stays a
// press, which a release turns into a tap, until the pointer travels TAP_SLOP away.
type Press = { pointerId: number; from: Cell; startX: number; startY: number; tile: HTMLElement; dragging: boolean }

// How tiles reach their places once the board re-renders.
// A settling or flying tile starts at its old on-screen offset from its new cell.
// A sold item starts where its tile was dropped, at the tile's size. A spawn above level 1
// lands with a burst of sparkles.
type Offset = { dx: number; dy: number }
type Landing =
  | { kind: 'pop'; at: Cell }
  | { kind: 'settle'; tiles: readonly ({ at: Cell; scale: string } & Offset)[] }
  | ({ kind: 'fly'; at: Cell; bonus: boolean } & Offset)
  | { kind: 'sold'; from: DOMRect }

// `onNoEnergy` runs when a generator tap finds no 体力.
export function BoardView({ game, onChange, onNoEnergy }: { game: Game; onChange: (game: Game) => void; onNoEnergy: () => void }) {
  // `sold` is the last item dropped on 出售, which one tap buys back for what it sold for.
  const { board, sold, levels } = here(game)
  const [lifted, setLifted] = useState<Cell | null>(null)
  const [hover, setHover] = useState<Cell | null>(null)
  // The hint keeps its text while it fades out.
  const [hint, setHint] = useState({ text: '', shown: false })
  const [overZone, setOverZone] = useState(false)
  const boardRef = useRef<HTMLDivElement>(null)
  const zoneRef = useRef<HTMLButtonElement>(null)
  const press = useRef<Press | null>(null)
  const landing = useRef<Landing | null>(null)
  const hintTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useLayoutEffect(() => {
    if (landing.current && boardRef.current && zoneRef.current) land(boardRef.current, zoneRef.current, landing.current)
    landing.current = null
  }, [board])

  useEffect(() => () => clearTimeout(hintTimer.current), [])

  // iOS Safari still zooms on a fast double tap inside a `touch-action: none` board.
  // Cancelling touchend stops that; the drag runs on pointer events, which this leaves alone.
  useEffect(() => {
    const el = boardRef.current
    if (!el) return
    const cancel = (e: TouchEvent) => e.preventDefault()
    el.addEventListener('touchend', cancel, { passive: false })
    return () => el.removeEventListener('touchend', cancel)
  }, [])

  // Shows a calm line under the board for HINT_MS. A new hint replaces the one showing.
  function showHint(text: string) {
    clearTimeout(hintTimer.current)
    setHint({ text, shown: true })
    hintTimer.current = setTimeout(() => setHint({ text, shown: false }), HINT_MS)
  }

  const hintFull = () => showHint(FULL_HINT)

  function onPointerDown(e: PointerEvent) {
    const el = boardRef.current!
    if (press.current || e.button !== 0) return
    const from = cellAtPoint(el, e.clientX, e.clientY)
    const tile = from === null ? null : tileAt(el, from)
    if (from === null || !tile) return
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    for (const animation of tile.getAnimations()) animation.finish()
    const dragging = board[from]?.kind === 'item'
    press.current = { pointerId: e.pointerId, from, startX: e.clientX, startY: e.clientY, tile, dragging }
    if (dragging) setLifted(from)
    setHover(from)
  }

  function onPointerMove(e: PointerEvent) {
    const p = press.current
    if (!p || e.pointerId !== p.pointerId) return
    const dx = e.clientX - p.startX
    const dy = e.clientY - p.startY
    if (!p.dragging) {
      if (Math.hypot(dx, dy) < TAP_SLOP) return
      p.dragging = true
      setLifted(p.from)
    }
    p.tile.style.translate = `${dx}px ${dy}px`
    setHover(cellAtPoint(boardRef.current!, e.clientX, e.clientY))
    setOverZone(contains(zoneRef.current!, e.clientX, e.clientY))
  }

  function finish(e: PointerEvent, dropped: boolean) {
    const p = press.current
    if (!p || e.pointerId !== p.pointerId) return
    press.current = null
    setLifted(null)
    setHover(null)
    setOverZone(false)
    if (!p.dragging) {
      if (dropped) tap(p.from, p.tile)
      return
    }

    const sale = dropped && contains(zoneRef.current!, e.clientX, e.clientY) ? sell(game, p.from) : null
    if (sale?.result === 'sold') {
      landing.current = { kind: 'sold', from: p.tile.getBoundingClientRect() }
      p.tile.style.translate = ''
      flyCoins(zoneRef.current!, sale.price)
      onChange(sale.game)
      return
    }

    const el = boardRef.current!
    const to = dropped ? cellAtPoint(el, e.clientX, e.clientY) : null
    const outcome = to === null ? null : drop(board, levels, p.from, to)
    if (to === null || !outcome || outcome.result === 'none' || outcome.result === 'locked') {
      const translate = p.tile.style.translate || '0px 0px'
      p.tile.style.translate = ''
      play(p.tile, [{ translate, scale: LIFT }, { translate: '0px 0px', scale: '1' }], SETTLE)
      if (outcome?.result === 'locked') {
        // Both items hop, as if they tried, and the hint names the upgrade that lets them merge.
        play(tileAt(el, to!), BOUNCE, { duration: 420, easing: 'ease-out' })
        play(p.tile, BOUNCE, { duration: 420, delay: 200, easing: 'ease-out' })
        showHint(lockHint(outcome.lock))
      }
      return
    }

    const moved = { at: to, ...offset(p.tile, cellAt(el, to)), scale: LIFT }
    const swappedBack = () => ({ at: p.from, ...offset(tileAt(el, to)!, cellAt(el, p.from)), scale: '1' })
    landing.current =
      outcome.result === 'merged'
        ? { kind: 'pop', at: to }
        : { kind: 'settle', tiles: outcome.result === 'moved' ? [moved] : [moved, swappedBack()] }
    p.tile.style.translate = ''
    onChange(withBoard(game, outcome.board))
  }

  function tap(generator: Cell, tile: HTMLElement) {
    const outcome = spawn(game, generator, Date.now())
    if (outcome.result !== 'spawned') {
      play(tile, SHAKE, { duration: 380, easing: 'ease-in-out' })
      if (outcome.result === 'full') hintFull()
      else onNoEnergy()
      return
    }
    play(tile, SQUISH, { duration: 220, easing: 'ease-out' })
    landing.current = { kind: 'fly', at: outcome.at, bonus: outcome.item.level > 1, ...offset(tile, cellAt(boardRef.current!, outcome.at)) }
    onChange(outcome.game)
  }

  function buyBackSold() {
    const zone = zoneRef.current!
    const outcome = buyBack(game)
    if (outcome.result === 'nothingSold') return
    if (outcome.result !== 'boughtBack') {
      play(zone, NUDGE, { duration: 380, easing: 'ease-in-out' })
      if (outcome.result === 'full') hintFull()
      return
    }
    landing.current = { kind: 'fly', at: outcome.at, bonus: false, ...offset(heldOf(zone), cellAt(boardRef.current!, outcome.at)) }
    onChange(outcome.game)
  }

  const hovered = lifted !== null && hover !== null && hover !== lifted ? mergeOf(board[lifted], board[hover], levels) : null
  const sellTarget = lifted !== null && overZone && board[lifted]?.kind === 'item'

  return (
    <>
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
            const look = piece && lookOf(piece, levels)
            const target = index === hover ? hovered?.result : undefined
            return (
              <div
                key={index}
                class={target === 'merged' ? 'cell merge-target' : target === 'locked' ? 'cell lock-target' : 'cell'}
                data-cell={index}
                data-chain={piece?.kind === 'item' ? piece.chain : undefined}
                data-level={piece?.kind === 'item' ? piece.level : undefined}
                data-generator={piece?.kind === 'generator' ? piece.id : undefined}
                data-gen-level={piece?.kind === 'generator' ? levelOf(levels, piece.id) : undefined}
                role={look ? 'img' : undefined}
                aria-label={piece?.kind === 'generator' ? `${generators[piece.id].name} Lv${levelOf(levels, piece.id)} ${look!.name}` : look?.name}
              >
                {piece && look && (
                  <span class={['tile', piece.kind, index === lifted && 'lifted'].filter(Boolean).join(' ')}>
                    <Icon look={look} />
                    {piece.kind === 'generator' && <span class={`gen-level gen-level-${levelOf(levels, piece.id)}`}>Lv{levelOf(levels, piece.id)}</span>}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </div>
      <p class={hint.shown ? 'hint shown' : 'hint'} role="status" data-hint="">
        {hint.text}
      </p>
      <button
        type="button"
        class={sellTarget ? 'sell sell-target' : 'sell'}
        ref={zoneRef}
        data-sell=""
        data-chain={sold?.chain}
        data-level={sold?.level}
        onClick={buyBackSold}
      >
        <span class="sell-label">
          <Coin /> 出售
        </span>
        {sold && (
          <span class="sell-held">
            <span class="held-tile" aria-label={lookOf(sold, levels).name}>
              <Icon look={lookOf(sold, levels)} />
            </span>
            <span class="held-hint">
              点我买回 <Coin />
              {sellPrice(sold)}
            </span>
          </span>
        )}
      </button>
    </>
  )
}

const FULL_HINT = '棋盘满啦，把不用的拖去出售吧'

// What to upgrade so two items at their cap can merge: 升级米篮到 Lv 3 解锁.
function lockHint(lock: Lock): string {
  return `🔒 升级${generators[lock.generator].name}到 Lv ${lock.level} 解锁`
}

// A soft hop for two items that can't merge yet.
const BOUNCE: Keyframe[] = [
  { transform: 'translateY(0) scale(1)' },
  { transform: 'translateY(-12%) scale(1.04, 0.96)', offset: 0.3 },
  { transform: 'translateY(0) scale(0.98, 1.02)', offset: 0.6 },
  { transform: 'translateY(-4%) scale(1)', offset: 0.8 },
  { transform: 'translateY(0) scale(1)' },
]

const SQUISH: Keyframe[] = [
  { transform: 'scale(1)' },
  { transform: 'scale(1.12, 0.86)', offset: 0.4 },
  { transform: 'scale(0.96, 1.05)', offset: 0.75 },
  { transform: 'scale(1)' },
]

const SHAKE: Keyframe[] = [
  { transform: 'translateX(0)' },
  { transform: 'translateX(-3px) rotate(-3deg)', offset: 0.25 },
  { transform: 'translateX(3px) rotate(3deg)', offset: 0.5 },
  { transform: 'translateX(-2px) rotate(-1.5deg)', offset: 0.75 },
  { transform: 'translateX(0)' },
]

function land(el: HTMLElement, zone: HTMLElement, landing: Landing) {
  switch (landing.kind) {
    case 'pop':
      play(
        tileAt(el, landing.at),
        [{ transform: 'scale(0.6)' }, { transform: 'scale(1.18)', offset: 0.55 }, { transform: 'scale(1)' }],
        { duration: 260, easing: 'ease-out' },
      )
      return
    case 'settle':
      for (const { at, dx, dy, scale } of landing.tiles) {
        play(tileAt(el, at), [{ translate: `${dx}px ${dy}px`, scale, zIndex: 1 }, { translate: '0px 0px', scale: '1', zIndex: 1 }], SETTLE)
      }
      return
    case 'fly':
      // About 250ms in flight, then a small pop as it lands.
      play(
        tileAt(el, landing.at),
        [
          { translate: `${landing.dx}px ${landing.dy}px`, scale: '0.45', zIndex: 1, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' },
          { translate: '0px 0px', scale: '1.14', zIndex: 1, offset: 0.75 },
          { translate: '0px 0px', scale: '1', zIndex: 1 },
        ],
        { duration: 330 },
      )
      if (landing.bonus) sparkle(cellAt(el, landing.at), 6, 250)
      return
    case 'sold': {
      // The item shrinks from where it was dropped into the zone's slot.
      const held = heldOf(zone)
      const to = held.getBoundingClientRect()
      const { dx, dy } = offset(landing.from, to)
      play(
        held,
        [
          { translate: `${dx}px ${dy}px`, scale: `${landing.from.height / to.height}` },
          { translate: '0px 0px', scale: '0.85', offset: 0.8 },
          { translate: '0px 0px', scale: '1' },
        ],
        { duration: 300, easing: 'ease-out' },
      )
      return
    }
  }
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

function contains(el: HTMLElement, x: number, y: number): boolean {
  const rect = el.getBoundingClientRect()
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
}

function heldOf(zone: HTMLElement): HTMLElement {
  return zone.querySelector<HTMLElement>('.held-tile')!
}

// How far the centre of `from` sits from the centre of `to`, on screen.
function offset(from: Element | DOMRect, to: Element | DOMRect): Offset {
  const a = from instanceof Element ? from.getBoundingClientRect() : from
  const b = to instanceof Element ? to.getBoundingClientRect() : to
  return { dx: a.left + a.width / 2 - (b.left + b.width / 2), dy: a.top + a.height / 2 - (b.top + b.height / 2) }
}
