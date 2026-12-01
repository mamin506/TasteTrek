import { Coin } from './coin.tsx'
import { CoinCounter } from './coins.tsx'
import { chains, generators, levelRow, nextLevel, type ChainId, type GeneratorId, type GeneratorLevel } from './game/content.ts'
import { upgrade, type Game } from './game/model.ts'
import { POP, play, sparkle } from './motion.ts'

// 厨房: one card per generator with its level, what a tap makes now, what the next level
// makes and costs, and a 升级 button. A full-screen sheet over the board, like the 小游戏.
export function KitchenView({ game, onChange, onClose }: { game: Game; onChange: (game: Game) => void; onClose: () => void }) {
  function buy(id: GeneratorId, card: HTMLElement) {
    const outcome = upgrade(game, id)
    if (outcome.result !== 'upgraded') return
    onChange(outcome.game)
    play(card, POP, { duration: 420, easing: 'ease-out' })
    sparkle(card.querySelector('.kitchen-gen')!, 8)
  }

  return (
    <div class="kitchen" data-kitchen="" role="dialog" aria-modal="true" aria-label="厨房">
      <header class="kitchen-head">
        <button type="button" class="kitchen-back" onClick={onClose}>
          ‹ 返回
        </button>
        <h2 class="kitchen-title">厨房 🧑‍🍳</h2>
        <CoinCounter coins={game.coins} />
      </header>
      <div class="kitchen-cards">
        {(Object.keys(generators) as GeneratorId[]).map((id) => {
          const { name, makes } = generators[id]
          const level = game.levels[id]
          const { emoji } = levelRow(id, level)
          const next = nextLevel(level)
          const price = next === null ? null : levelRow(id, next).upgradePrice
          const short = price === null ? 0 : price - game.coins
          return (
            <section key={id} class="kitchen-card" data-kitchen-generator={id} data-gen-level={level}>
              <div class="kitchen-top">
                <span class="kitchen-gen" aria-hidden="true">
                  {emoji}
                </span>
                <div class="kitchen-name">
                  <h3>{name}</h3>
                  <span class="kitchen-level" aria-label={`${level} 级`}>
                    <span class="kitchen-lv">Lv{level}</span>
                    {[1, 2, 3].map((star) => (
                      <span key={star} class={star <= level ? 'star on' : 'star'} aria-hidden="true">
                        ★
                      </span>
                    ))}
                  </span>
                </div>
              </div>
              <div class="kitchen-row">
                <span class="kitchen-label">现在</span>
                {/* Keyed by level, so new odds animate in after an upgrade. */}
                <Odds key={level} id={id} chain={makes} level={level} />
              </div>
              {next !== null && (
                <div class="kitchen-row next">
                  <span class="kitchen-label">Lv{next}</span>
                  <Odds id={id} chain={makes} level={next} />
                </div>
              )}
              <button
                type="button"
                class={price === null ? 'kitchen-upgrade maxed' : short > 0 ? 'kitchen-upgrade short' : 'kitchen-upgrade'}
                data-upgrade=""
                disabled={price === null || short > 0}
                onClick={(e) => buy(id, e.currentTarget.closest<HTMLElement>('.kitchen-card')!)}
              >
                {price === null ? (
                  '已满级 ✨'
                ) : (
                  <>
                    {short > 0 ? '还差' : '升级'} <Coin />
                    {short > 0 ? short : price}
                  </>
                )}
              </button>
              {short > 0 && (
                <span class="kitchen-price">
                  升级要 <Coin />
                  {price}
                </span>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}

// What a tap on a generator of `chain` at `level` makes: each item it can make and its chance.
function Odds({ id, chain, level }: { id: GeneratorId; chain: ChainId; level: GeneratorLevel }) {
  return (
    <span class="odds">
      {levelRow(id, level).odds.map((percent, i) => {
        const look = chains[chain][i]
        return (
          <span key={i} class="odd" aria-label={`${look.name} ${percent}%`}>
            <span class="odd-icon">{look.emoji}</span>
            {percent}%
          </span>
        )
      })}
    </span>
  )
}
