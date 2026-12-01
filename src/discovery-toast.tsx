import { useEffect, useRef } from 'preact/hooks'
import { Coin } from './coin.tsx'
import { flyCoins } from './coins.tsx'
import { chains, cities, generators, makerOf, type Look } from './game/content.ts'
import { keyOf, lookOfEntry, type Find } from './game/codex.ts'
import { Icon } from './icon.tsx'
import { sparkle } from './motion.ts'

// A find waiting to be shown, with an id that stays the same while it is on screen.
export type Toast = { readonly id: number; readonly find: Find }

// How long a toast stays, and how many show at once. The rest wait their turn.
const SHOWN_MS = 2500
const AT_ONCE = 3

// The finds of the last few changes, as small cards that slide in under the header and leave by
// themselves. They let every touch through, so a drag under one goes on as if it weren't there.
export function DiscoveryToasts({ toasts, onDone }: { toasts: readonly Toast[]; onDone: (id: number) => void }) {
  return (
    <div class="discoveries" role="status" aria-live="polite">
      {toasts.slice(0, AT_ONCE).map((toast) => (
        <DiscoveryToast key={toast.id} toast={toast} onDone={() => onDone(toast.id)} />
      ))}
    </div>
  )
}

function DiscoveryToast({ toast, onDone }: { toast: Toast; onDone: () => void }) {
  const el = useRef<HTMLDivElement>(null)
  const { find } = toast
  const { look, title } = shownAs(find)

  useEffect(() => {
    // The coins are already counted; these show where they came from.
    flyCoins(el.current!, find.reward.coins)
    if (find.kind !== 'entry') sparkle(el.current!, 10)
    const timer = setTimeout(onDone, SHOWN_MS)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div
      ref={el}
      class={`discovery discovery-${find.kind}`}
      data-discovery={find.kind === 'entry' ? keyOf(find.entry) : find.kind}
      data-discovery-coins={find.reward.coins}
    >
      <span class="discovery-icon" aria-hidden="true">
        <Icon look={look} />
      </span>
      <span class="discovery-text">
        <span class="discovery-title">{title}</span>
        <span class="discovery-reward">
          <Coin />+{find.reward.coins}
          {find.reward.energy > 0 && <span class="discovery-energy">⚡+{find.reward.energy}</span>}
        </span>
      </span>
    </div>
  )
}

function shownAs(find: Find): { look: Look; title: string } {
  switch (find.kind) {
    case 'entry':
      return { look: lookOfEntry(find.entry), title: `新发现！${lookOfEntry(find.entry).name}` }
    case 'chain': {
      const chain = chains[find.chain]
      return { look: chain[chain.length - 1], title: `${generators[makerOf(find.chain)].name}系列集齐！` }
    }
    case 'city':
      return { look: { emoji: '📖', name: '美食图鉴', icon: '' }, title: `${cities[find.city].name}图鉴完成！` }
  }
}
