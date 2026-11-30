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
