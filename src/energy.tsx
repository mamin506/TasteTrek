import { useEffect, useState } from 'preact/hooks'
import { MAX_ENERGY, REGEN_MS, pointsAt, untilNextPoint, type Energy } from './game/energy.ts'

// The time now, read again on every render and at least once a second, so a countdown ticks.
function useNow(): number {
  const [, setTick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setTick((tick) => tick + 1), 1000)
    return () => clearInterval(timer)
  }, [])
  return Date.now()
}

// "0:42" for 42 seconds, counting a started second as a whole one.
function clock(ms: number): string {
  const seconds = Math.ceil(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

// The header's 体力: the points, the max, and below the max a ring and a countdown to the next point.
export function EnergyCounter({ energy }: { energy: Energy }) {
  const now = useNow()
  const points = pointsAt(energy, now)
  const wait = untilNextPoint(energy, now)
  const progress = wait === null ? 1 : 1 - wait / REGEN_MS
  return (
    <div class="energy" data-energy={points} role="status" aria-label={`体力 ${points}`}>
      <span class={wait === null ? 'energy-icon' : 'energy-icon regen'} style={{ '--regen': progress }} aria-hidden="true">
        ⚡
      </span>
      <span class="energy-count" aria-hidden="true">
        {points}
        <span class="energy-max">/{MAX_ENERGY}</span>
      </span>
      {wait !== null && (
        <span class="energy-timer" aria-hidden="true">
          {clock(wait)}
        </span>
      )}
    </div>
  )
}

// Shown when a generator tap finds no 体力. The 小游戏 earns more, or a minute brings one back.
export function EnergyEmpty({ energy, onPlay, onClose }: { energy: Energy; onPlay: () => void; onClose: () => void }) {
  const now = useNow()
  const points = pointsAt(energy, now)
  const wait = untilNextPoint(energy, now)
  return (
    <div class="level-sheet" role="dialog" aria-modal="true" aria-label="体力" data-energy-empty="" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="level-card energy-card">
        <p class="energy-card-emoji" aria-hidden="true">
          {points === 0 ? '😴' : '😊'}
        </p>
        <h2>{points === 0 ? '体力用完啦' : '体力回来啦'}</h2>
        <p class="energy-wait" data-energy-wait="">
          {points === 0 && wait !== null ? `${clock(wait)} 后 +1 ⚡` : `现在有 ⚡${points}`}
        </p>
        <button type="button" class="level-choice level-normal energy-play" data-energy-play="" onClick={onPlay}>
          <span>玩小游戏赚体力</span>
          <span aria-hidden="true">🎮</span>
        </button>
        <button type="button" class="level-cancel" onClick={onClose}>
          {points === 0 ? '等一会儿' : '继续合成'}
        </button>
      </div>
    </div>
  )
}
