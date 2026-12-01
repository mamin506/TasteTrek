import { Coin } from './coin.tsx'
import { xpToNext } from './game/content.ts'
import type { LevelUp, PlayerLevel } from './game/model.ts'

// The header's player level: the level, a thin bar that fills toward the next one, and the XP.
export function LevelBadge({ player }: { player: PlayerLevel }) {
  const next = xpToNext(player.level)
  return (
    <div
      class="player-level"
      data-player-level={player.level}
      data-xp={player.xp}
      data-xp-next={next}
      role="status"
      aria-label={`等级 ${player.level}，经验 ${player.xp}/${next}`}
    >
      <span class="player-lv" aria-hidden="true">
        Lv{player.level}
      </span>
      <span class="player-bar" aria-hidden="true">
        <span class="player-bar-fill" style={{ width: `${(100 * player.xp) / next}%` }} />
      </span>
      <span class="player-xp" aria-hidden="true">
        ⭐{player.xp}/{next}
      </span>
    </div>
  )
}

// Shown after an order that reached a new level. The gifts are already paid; this only says so.
// After two levels at once it shows the last level and both gifts added up.
export function LevelUpCard({ levelUp, onClose }: { levelUp: LevelUp; onClose: () => void }) {
  const { level, gift } = levelUp
  return (
    <div class="level-sheet" role="dialog" aria-modal="true" aria-label="升级啦" data-level-up={level} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="level-card level-up-card">
        <p class="level-up-star" aria-hidden="true">
          ⭐
        </p>
        <h2>升级啦！</h2>
        <p class="level-up-level">Lv {level}</p>
        <p class="level-up-gifts">
          <span class="level-up-gift" data-gift-energy={gift.energy}>
            ⚡+{gift.energy}
          </span>
          <span class="level-up-gift" data-gift-coins={gift.coins}>
            <Coin />+{gift.coins}
          </span>
        </p>
        <button type="button" class="level-choice level-normal level-up-ok" onClick={onClose}>
          好的
        </button>
      </div>
    </div>
  )
}
