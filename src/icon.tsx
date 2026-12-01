import { useState } from 'preact/hooks'
import art from 'virtual:art'
import type { Look } from './game/content.ts'

// Icons the build found in public/art, and the ones that failed to load since the page opened.
const drawn = new Set(art)
const broken = new Set<string>()

// A piece's drawn icon when its art exists and loads, and its emoji otherwise.
export function Icon({ look }: { look: Look }) {
  const [, setFailed] = useState(0)
  if (!drawn.has(look.icon) || broken.has(look.icon)) return <>{look.emoji}</>
  return (
    <img
      class="icon"
      src={look.icon}
      alt=""
      draggable={false}
      onError={() => {
        broken.add(look.icon)
        setFailed((n) => n + 1)
      }}
    />
  )
}
