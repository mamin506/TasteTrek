// Plays a Web Animation unless the player asked for reduced motion.
export function play(target: Element | null, keyframes: Keyframe[], options: KeyframeAnimationOptions): Animation | null {
  if (!target || reducedMotion()) return null
  return target.animate(keyframes, options)
}

export function reducedMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches
}

// A small side-to-side shake for a tap that can't do anything yet.
export const NUDGE: Keyframe[] = [
  { transform: 'translateX(0)' },
  { transform: 'translateX(-4px)', offset: 0.25 },
  { transform: 'translateX(4px)', offset: 0.5 },
  { transform: 'translateX(-2px)', offset: 0.75 },
  { transform: 'translateX(0)' },
]

// A small burst of ✨ out from the middle of `target`, for something worth a little cheer.
export function sparkle(target: Element, count: number, delay = 0) {
  if (reducedMotion()) return
  const box = target.getBoundingClientRect()
  const reach = Math.max(box.width, box.height) * 0.6 + 12
  for (let i = 0; i < count; i++) {
    const star = document.createElement('span')
    star.className = 'sparkle'
    star.textContent = '✨'
    star.style.left = `${box.left + box.width / 2}px`
    star.style.top = `${box.top + box.height / 2}px`
    document.body.append(star)
    const angle = (i / count) * 2 * Math.PI - Math.PI / 2
    const dx = Math.cos(angle) * reach
    const dy = Math.sin(angle) * reach
    const burst = star.animate(
      [
        { translate: '-50% -50%', scale: '0.3', opacity: 0 },
        { translate: `calc(-50% + ${dx * 0.7}px) calc(-50% + ${dy * 0.7}px)`, scale: '1', opacity: 1, offset: 0.45 },
        { translate: `calc(-50% + ${dx}px) calc(-50% + ${dy}px)`, scale: '0.6', opacity: 0 },
      ],
      { duration: 650, delay, easing: 'ease-out', fill: 'both' },
    )
    burst.onfinish = burst.oncancel = () => star.remove()
  }
}

// A happy pop, for a card or tile that just got better.
export const POP: Keyframe[] = [{ scale: '1' }, { scale: '1.06', offset: 0.35 }, { scale: '0.98', offset: 0.7 }, { scale: '1' }]
