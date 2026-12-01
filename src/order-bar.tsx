import { Coin } from './coin.tsx'
import { flyCoins } from './coins.tsx'
import { ORDER_SLOTS } from './game/content.ts'
import { collect, deliver, here, lookOf, rewardOf, xpOf, type Game, type LevelUp, type Order } from './game/model.ts'
import { Icon } from './icon.tsx'
import { NUDGE, play } from './motion.ts'

// The order cards above the board: one easy, two medium, and one big. A card whose items are all on the board shows ✓, and a
// tap hands them over for its coins and XP ⭐. A tap on any other card gives a small nudge.
export function OrderBar({ game, onChange, onLevelUp }: { game: Game; onChange: (game: Game) => void; onLevelUp: (levelUp: LevelUp) => void }) {
  function hand(index: number, card: HTMLElement) {
    const outcome = deliver(game, index, Date.now())
    if (outcome.result === 'notReady') {
      play(card, NUDGE, { duration: 380, easing: 'ease-in-out' })
      return
    }
    flyCoins(card, outcome.earned)
    onChange(outcome.game)
    if (outcome.levelUp) onLevelUp(outcome.levelUp)
  }

  const { orders, board, levels } = here(game)
  return (
    <div class="orders">
      {orders.map((order, index) => {
        const { held } = collect(board, order.wants)
        const ready = held.every(Boolean)
        const reward = rewardOf(order)
        const xp = xpOf(order)
        return (
          <button
            type="button"
            // A new order is a new card, so it animates in.
            key={`${index}:${keyOf(order)}`}
            class={ready ? 'order ready' : 'order'}
            data-order={index}
            data-size={ORDER_SLOTS[index]}
            data-ready={String(ready)}
            data-reward={reward}
            data-order-xp={xp}
            aria-label={`订单：${order.wants.map((want) => lookOf(want, levels).name).join('和')}，${reward} 金币，${xp} 经验${ready ? '，可以交付' : ''}`}
            onClick={(e) => hand(index, e.currentTarget)}
          >
            <span class="order-wants">
              {order.wants.map((want, i) => (
                <span key={i} class={held[i] ? 'want held' : 'want'} data-chain={want.chain} data-level={want.level}>
                  <Icon look={lookOf(want, levels)} />
                </span>
              ))}
            </span>
            <span class="order-reward">
              <Coin /> {reward}
              <span class="order-xp">⭐{xp}</span>
            </span>
            {ready && (
              <span class="order-check" aria-hidden="true">
                ✓
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

function keyOf(order: Order): string {
  return order.wants.map((want) => `${want.chain}${want.level}`).join('+')
}
