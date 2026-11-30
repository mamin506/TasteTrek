import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { deal, LEVELS, type Deal, type LevelId } from './minigame/deal.ts'
import { kinds } from './minigame/kinds.ts'
import { canUse, isFree, LOCKED_SLOTS, placeInTray, play, REMOVE_COUNT, TOOLS, TRAY_SLOTS, type Action, type Game, type Result, type Tile, type Tool } from './minigame/model.ts'
import { seeded } from './random.ts'
import './minigame.css'

const FLY_MS = 200
const POP_MS = 220
// A tile answers on pointerdown, so the click of a tap that ends the game lands on the panel
// that just opened under the finger. A new panel ignores input for this long.
const PANEL_SETTLE_MS = 400

const TOOL_LOOKS: Record<Tool, { icon: string; label: string }> = {
  undo: { icon: '↩️', label: '撤回' },
  remove: { icon: '📤', label: '移出' },
  shuffle: { icon: '🔀', label: '洗牌' },
}

type Props = { level: LevelId; onFinish: (result: Result) => void; onClose: () => void }

type Dealt = Deal & { readonly seed: number }

// What the last action moved, measured before the re-render, so tiles can glide to their new places.
type Change = { readonly action: Action; readonly before: Game; readonly rects: ReadonlyMap<string, DOMRect> }

export function MinigameView({ level, onFinish, onClose }: Props) {
  // With ?seed=<n> the deal is fixed and each tile shows its place in the hidden solution.
  const fixedSeed = useMemo(() => seedFrom(location.search), [])
  const [dealt, setDealt] = useState<Dealt>(() => dealFrom(fixedSeed ?? randomSeed(), level))
  const [game, setGame] = useState<Game>(dealt.game)
  const rootRef = useRef<HTMLDivElement>(null)
  const tapAreas = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)]
  const change = useRef<Change | null>(null)
  const orderOf = useMemo(() => (fixedSeed === null ? null : new Map(dealt.solution.map((id, step) => [id, step]))), [dealt])

  useLayoutEffect(() => {
    const c = change.current
    change.current = null
    if (c && rootRef.current && !reducedMotion()) glide(rootRef.current, c, game)
  }, [game])

  useEffect(() => {
    if (game.status === 'won' || game.status === 'lost') onFinish(game.status)
  }, [game.status])

  // The status whose panel has been open long enough to take input.
  const [settled, setSettled] = useState(game.status)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(game.status), PANEL_SETTLE_MS)
    return () => clearTimeout(timer)
  }, [game.status])
  const inert = settled !== game.status

  // As on the merge board: iOS Safari can still zoom on a fast double tap, and taps here are
  // pointer events, so cancelling touchend costs nothing. Buttons sit outside these areas.
  useEffect(() => {
    const cancel = (e: TouchEvent) => e.preventDefault()
    const areas = tapAreas.map((ref) => ref.current!)
    for (const el of areas) el.addEventListener('touchend', cancel, { passive: false })
    return () => {
      for (const el of areas) el.removeEventListener('touchend', cancel)
    }
  }, [])

  function act(action: Action, target?: HTMLElement) {
    const next = play(game, action)
    if (next === game) {
      if (target && !reducedMotion()) target.animate(NUDGE, { duration: 320, easing: 'ease-in-out' })
      return
    }
    change.current = { action, before: game, rects: rectsOf(rootRef.current!) }
    setGame(next)
  }

  function tap(e: PointerEvent, tile: Tile) {
    if (e.button !== 0) return
    e.preventDefault()
    act({ type: 'tap', tile: tile.id }, e.currentTarget as HTMLElement)
  }

  function again() {
    const next = dealFrom(fixedSeed === null ? randomSeed() : dealt.seed + 1, level)
    change.current = null
    setDealt(next)
    setGame(next.game)
  }

  const look = (tile: Tile) => kinds[tile.kind]
  const left = game.board.length + game.held.length

  return (
    <div class="mini" ref={rootRef} data-minigame="" data-status={game.status} role="dialog" aria-modal="true" aria-label="美食叠叠消">
      <header class="mini-head">
        <button type="button" class="mini-back" onClick={onClose}>
          ‹ 返回
        </button>
        <h2 class="mini-title">美食叠叠消</h2>
        <span class="mini-left">还剩 {left} 张</span>
      </header>
      <div class="mini-stage">
        <div class="mini-column">
          <div class="mini-stack" ref={tapAreas[0]}>
            {game.board.map((tile) => {
              const free = isFree(tile, game.board)
              return (
                <span
                  key={tile.id}
                  class="mini-tile"
                  data-tile=""
                  data-id={tile.id}
                  data-kind={tile.kind}
                  data-free={String(free)}
                  data-order={orderOf?.get(tile.id)}
                  role="button"
                  aria-label={look(tile).name}
                  aria-disabled={!free}
                  style={{ '--x': tile.x, '--y': tile.y, zIndex: tile.z + 1 }}
                  onPointerDown={(e) => tap(e, tile)}
                >
                  {look(tile).emoji}
                </span>
              )
            })}
          </div>
          <div class="mini-tools">
            {TOOLS.map((tool) => (
              <button
                key={tool}
                type="button"
                class={game.used[tool] ? 'mini-tool used' : 'mini-tool'}
                data-tool={tool}
                disabled={!canUse(game, tool)}
                onClick={() => act({ type: tool })}
              >
                <span aria-hidden="true">{TOOL_LOOKS[tool].icon}</span>
                {TOOL_LOOKS[tool].label}
                {!game.used[tool] && <span class="mini-badge">1</span>}
              </button>
            ))}
          </div>
          <div class="mini-held" ref={tapAreas[1]}>
            {Array.from({ length: REMOVE_COUNT }, (_, i) => {
              const tile = game.held[i]
              return (
                <div key={i} class="mini-slot">
                  {tile && (
                    <span
                      class="mini-tile"
                      data-tile=""
                      data-held=""
                      data-id={tile.id}
                      data-kind={tile.kind}
                      data-free="true"
                      data-order={orderOf?.get(tile.id)}
                      role="button"
                      aria-label={look(tile).name}
                      onPointerDown={(e) => tap(e, tile)}
                    >
                      {look(tile).emoji}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
          <div class="mini-tray">
            {Array.from({ length: TRAY_SLOTS }, (_, i) => {
              const tile = game.tray[i]
              return (
                <div key={i} class="mini-slot" data-tray={i} data-kind={tile?.kind}>
                  {tile && (
                    <span class="mini-tile" data-id={tile.id} role="img" aria-label={look(tile).name}>
                      {look(tile).emoji}
                    </span>
                  )}
                </div>
              )
            })}
            {Array.from({ length: LOCKED_SLOTS }, (_, i) => (
              <div key={`locked-${i}`} class="mini-slot mini-slot-locked" data-tray-locked aria-label="未解锁">
                🔒
              </div>
            ))}
          </div>
        </div>
      </div>
      {game.status === 'stuck' && (
        <div class="mini-panel" data-result="stuck" inert={inert}>
          <div class="mini-card">
            <p class="mini-emoji">🫣</p>
            <h3>托盘满啦！</h3>
            <p class="mini-note">要用道具救一下吗？</p>
            <div class="mini-actions">
              {canUse(game, 'undo') && (
                <button type="button" class="mini-button primary" data-rescue="undo" onClick={() => act({ type: 'undo' })}>
                  撤回
                </button>
              )}
              {canUse(game, 'remove') && (
                <button type="button" class="mini-button primary" data-rescue="remove" onClick={() => act({ type: 'remove' })}>
                  移出
                </button>
              )}
              <button type="button" class="mini-button" onClick={() => act({ type: 'giveUp' })}>
                认输
              </button>
            </div>
          </div>
        </div>
      )}
      {game.status === 'lost' && (
        <div class="mini-panel" data-result="lost" inert={inert}>
          <div class="mini-card">
            <p class="mini-emoji">🍵</p>
            <h3>差一点点！</h3>
            <p class="mini-note">托盘满啦，喝口茶再来</p>
            <div class="mini-actions">
              <button type="button" class="mini-button primary" onClick={again}>
                再来一局
              </button>
              <button type="button" class="mini-button" onClick={onClose}>
                返回
              </button>
            </div>
          </div>
        </div>
      )}
      {game.status === 'won' && (
        <div class="mini-panel" data-result="won" inert={inert}>
          <div class="mini-card">
            <p class="mini-emoji mini-cheer">🎉</p>
            <h3>全部消除啦！</h3>
            <p class="mini-note mini-reward" data-reward={LEVELS[level].reward}>
              获得 ⚡+{LEVELS[level].reward}
            </p>
            <div class="mini-actions">
              <button type="button" class="mini-button primary" onClick={onClose}>
                返回
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const NUDGE: Keyframe[] = [
  { transform: 'translateX(0)' },
  { transform: 'translateX(-3px) rotate(-2deg)', offset: 0.25 },
  { transform: 'translateX(3px) rotate(2deg)', offset: 0.5 },
  { transform: 'translateX(-2px)', offset: 0.75 },
  { transform: 'translateX(0)' },
]

function dealFrom(seed: number, level: LevelId): Dealt {
  return { seed, ...deal(seeded(seed), LEVELS[level].config) }
}

function randomSeed(): number {
  return Math.floor(Math.random() * 4294967296)
}

function seedFrom(search: string): number | null {
  const text = new URLSearchParams(search).get('seed')
  if (text === null || !/^\d{1,10}$/.test(text)) return null
  const seed = Number(text)
  return seed < 4294967296 ? seed : null
}

function reducedMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches
}

function rectsOf(root: HTMLElement): Map<string, DOMRect> {
  return new Map([...root.querySelectorAll<HTMLElement>('[data-id]')].map((el) => [el.dataset.id!, el.getBoundingClientRect()]))
}

// Every tile that changed place glides there from where it was on screen. A tap that clears a
// triple flies the tile to its slot, pops all three, then closes the gap behind them.
function glide(root: HTMLElement, { action, before, rects }: Change, game: Game) {
  if (action.type === 'shuffle') {
    for (const el of root.querySelectorAll('.mini-stack .mini-tile')) {
      el.animate([{ scale: '1' }, { scale: '0.7', offset: 0.45 }, { scale: '1' }], { duration: 320, easing: 'ease-in-out' })
    }
    return
  }
  const tapped = action.type === 'tap' ? [...before.board, ...before.held].find((tile) => tile.id === action.tile) : undefined
  const cleared = tapped !== undefined && !game.tray.includes(tapped)
  for (const el of root.querySelectorAll<HTMLElement>('[data-id]')) {
    const from = rects.get(el.dataset.id!)
    if (!from) continue
    for (const animation of el.getAnimations()) animation.cancel()
    const to = el.getBoundingClientRect()
    if (Math.abs(from.left - to.left) < 0.5 && Math.abs(from.top - to.top) < 0.5) continue
    const delay = cleared ? FLY_MS + POP_MS / 2 : 0
    el.animate(
      [
        { translate: `${from.left - to.left}px ${from.top - to.top}px`, scale: `${from.width / to.width}`, zIndex: 50 },
        { translate: '0px 0px', scale: '1', zIndex: 50 },
      ],
      { duration: FLY_MS, delay, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'backwards' },
    )
  }
  if (tapped && cleared) pop(root, rects, placeInTray(before.tray, tapped), tapped)
}

// Ghosts of the cleared triple: the tapped tile flies to its slot, then all three swell and fade.
function pop(root: HTMLElement, rects: ReadonlyMap<string, DOMRect>, placed: readonly Tile[], tapped: Tile) {
  const slots = root.querySelectorAll<HTMLElement>('[data-tray]')
  placed.forEach((tile, i) => {
    const from = rects.get(String(tile.id))
    if (tile.kind !== tapped.kind || !from || !slots[i]) return
    const to = slots[i].getBoundingClientRect()
    const ghost = document.createElement('span')
    ghost.className = 'mini-tile mini-ghost'
    ghost.textContent = kinds[tile.kind].emoji
    Object.assign(ghost.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px`, fontSize: `${to.height * 0.6}px` })
    root.append(ghost)
    ghost
      .animate(
        [
          { translate: `${from.left - to.left}px ${from.top - to.top}px`, scale: `${from.width / to.width}` },
          { translate: '0px 0px', scale: '1', offset: FLY_MS / (FLY_MS + POP_MS) },
          { translate: '0px 0px', scale: '1.3', opacity: 0 },
        ],
        { duration: FLY_MS + POP_MS, easing: 'ease-out' },
      )
      .finished.then(
        () => ghost.remove(),
        () => ghost.remove(),
      )
  })
}
