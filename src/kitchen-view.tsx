import { Coin } from './coin.tsx'
import { CoinCounter } from './coins.tsx'
import { GENERATOR_LEVELS, chains, cities, generators, generatorsOf, levelRow, nextLevel, type GeneratorId, type GeneratorLevel } from './game/content.ts'
import { here, levelOf, upgrade, type Game } from './game/model.ts'
import { Icon } from './icon.tsx'
import { POP, play, sparkle } from './motion.ts'

// 厨房: one card per generator of the city she is in, with its level and name, what a tap makes now and how far its
// chain merges, the same for the next level, and a 升级 button that shows the price, the coins
// still missing, or the player level that unlocks it. A full-screen sheet over the board.
export function KitchenView({ game, onChange, onClose }: { game: Game; onChange: (game: Game) => void; onClose: () => void }) {
  function buy(id: GeneratorId, card: HTMLElement) {
    const outcome = upgrade(game, id)
    if (outcome.result !== 'upgraded') return
    onChange(outcome.game)
    play(card, POP, { duration: 420, easing: 'ease-out' })
    sparkle(card.querySelector('.kitchen-gen')!, 8)
  }

  return (
    <div class="kitchen" data-kitchen={game.currentCity} role="dialog" aria-modal="true" aria-label="厨房">
      <header class="kitchen-head">
        <button type="button" class="kitchen-back" onClick={onClose}>
          ‹ 返回
        </button>
        <h2 class="kitchen-title">
          {cities[game.currentCity].name}厨房 🧑‍🍳
        </h2>
        <CoinCounter coins={game.coins} />
      </header>
      <div class="kitchen-cards">
        {generatorsOf(game.currentCity).map((id) => {
          const level = levelOf(here(game).levels, id)
          const now = levelRow(id, level)
          const next = nextLevel(level)
          const outcome = upgrade(game, id)
          const price = next === null ? null : levelRow(id, next).upgradePrice
          const state = outcome.result === 'upgraded' ? 'ready' : outcome.result
          return (
            <section key={id} class="kitchen-card" data-kitchen-generator={id} data-gen-level={level} data-upgrade-state={state}>
              <div class="kitchen-top">
                <span class="kitchen-gen" aria-hidden="true">
                  <Icon look={now} />
                </span>
                <div class="kitchen-name">
                  <h3>
                    {generators[id].name} <span class="kitchen-level-name">{now.name}</span>
                  </h3>
                  <span class="kitchen-level" aria-label={`${level} 级`}>
                    <span class="kitchen-lv">Lv{level}</span>
                    {GENERATOR_LEVELS.map((star) => (
                      <span key={star} class={star <= level ? 'star on' : 'star'} aria-hidden="true">
                        ★
                      </span>
                    ))}
                  </span>
                </div>
              </div>
              {/* Keyed by level, so the new odds animate in after an upgrade. */}
              <Step key={level} id={id} level={level} label="现在" />
              {next !== null && <Step id={id} level={next} label={`Lv${next} ${levelRow(id, next).name}`} next />}
              <button
                type="button"
                class={`kitchen-upgrade ${state}`}
                data-upgrade=""
                disabled={state !== 'ready'}
                onClick={(e) => buy(id, e.currentTarget.closest<HTMLElement>('.kitchen-card')!)}
              >
                {outcome.result === 'maxLevel' ? (
                  '已满级 ✨'
                ) : outcome.result === 'locked' ? (
                  `🔒 玩家 Lv ${outcome.playerLevel} 解锁`
                ) : outcome.result === 'notEnoughCoins' ? (
                  <>
                    还差 <Coin />
                    {outcome.short}
                  </>
                ) : (
                  <>
                    升级 <Coin />
                    {price}
                  </>
                )}
              </button>
              {(state === 'locked' || state === 'notEnoughCoins') && (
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

// What a tap on the generator at `level` makes, each item with its chance, and the highest item its chain merges to.
function Step({ id, level, label, next = false }: { id: GeneratorId; level: GeneratorLevel; label: string; next?: boolean }) {
  const { odds, itemCap } = levelRow(id, level)
  const chain = chains[generators[id].makes]
  return (
    <div class={next ? 'kitchen-row next' : 'kitchen-row'} data-step={next ? 'next' : 'now'}>
      <span class="kitchen-label">{label}</span>
      <span class="odds">
        {odds.map((percent, i) => (
          <span key={i} class="odd" aria-label={`${chain[i].name} ${percent}%`}>
            <span class="odd-icon">
              <Icon look={chain[i]} />
            </span>
            {percent}%
          </span>
        ))}
      </span>
      <span class="kitchen-cap" data-cap={itemCap}>
        可合成到第 {itemCap} 级
      </span>
    </div>
  )
}
