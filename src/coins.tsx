import { useEffect, useRef, useState } from 'preact/hooks'
import { Coin } from './coin.tsx'
import { play, reducedMotion } from './motion.ts'

// Coins fly to the counter in FLIGHT_MS, then the counter counts up over TICK_MS.
const FLIGHT_MS = 450
const STAGGER_MS = 70
const TICK_MS = 400

// The header's coin counter. `data-coins` is always the true count; the number on screen
// counts up to it once flying coins arrive, and straight down when coins are spent.
export function CoinCounter({ coins }: { coins: number }) {
  const [shown, setShown] = useState(coins)
  const shownRef = useRef(coins)
  const el = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const from = shownRef.current
    if (from === coins) return
    const show = (value: number) => {
      shownRef.current = value
      setShown(value)
    }
    if (reducedMotion()) return show(coins)
    const rising = coins > from
    const start = performance.now() + (rising ? FLIGHT_MS : 0)
    if (rising) play(el.current, [{ scale: '1' }, { scale: '1.15', offset: 0.4 }, { scale: '1' }], { duration: TICK_MS, delay: FLIGHT_MS, easing: 'ease-out' })
    let frame = 0
    const tick = (now: number) => {
      const t = Math.min(Math.max((now - start) / TICK_MS, 0), 1)
      show(Math.round(from + (coins - from) * (1 - (1 - t) ** 2)))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [coins])

  return (
    <div class="coins" ref={el} data-coins={coins} role="status" aria-label={`金币 ${coins}`}>
      <Coin class="coin-icon" />
      <span class="coin-count">{shown}</span>
    </div>
  )
}

// Sends a few coins from `from` to the coin counter, more for a bigger reward. Each is a copy
// of the counter's own coin.
export function flyCoins(from: Element, amount: number) {
  const target = document.querySelector('.coin-icon')
  if (!target || reducedMotion()) return
  const a = from.getBoundingClientRect()
  const b = target.getBoundingClientRect()
  const count = Math.min(5, 1 + Math.floor(amount / 6))
  for (let i = 0; i < count; i++) {
    const coin = document.createElement('span')
    coin.className = 'flying-coin'
    const face = target.cloneNode(true) as Element
    face.setAttribute('class', 'coin')
    coin.setAttribute('aria-hidden', 'true')
    coin.append(face)
    // Fan the coins out a little at the start so a handful reads as a handful.
    const spread = (i - (count - 1) / 2) * 14
    coin.style.left = `${a.left + a.width / 2 + spread}px`
    coin.style.top = `${a.top + a.height / 2}px`
    document.body.append(coin)
    const dx = b.left + b.width / 2 - (a.left + a.width / 2 + spread)
    const dy = b.top + b.height / 2 - (a.top + a.height / 2)
    const flight = coin.animate(
      [
        { translate: '-50% -50%', scale: '0.6', opacity: 0 },
        { translate: '-50% calc(-50% - 18px)', scale: '1.1', opacity: 1, offset: 0.2 },
        { translate: `calc(-50% + ${dx}px) calc(-50% + ${dy}px)`, scale: '0.8', opacity: 1 },
      ],
      { duration: FLIGHT_MS, delay: i * STAGGER_MS, easing: 'cubic-bezier(0.45, 0, 0.55, 1)', fill: 'both' },
    )
    flight.onfinish = flight.oncancel = () => coin.remove()
  }
}
