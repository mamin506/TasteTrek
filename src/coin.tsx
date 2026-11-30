// The gold coin drawn wherever the game shows coins. It is 1em square, so it takes the size of
// the text around it. It uses no gradient ids, so any number of copies, cloned ones included,
// draw the same.
const STAR = 'M16 10.8L17.47 14.38L21.33 14.67L18.38 17.17L19.29 20.93L16 18.9L12.71 20.93L13.62 17.17L10.67 14.67L14.53 14.38Z'

export function Coin({ class: className }: { class?: string }) {
  return (
    <svg class={className ? `coin ${className}` : 'coin'} viewBox="0 0 32 32" role="img" aria-label="金币">
      <circle cx="16" cy="17.4" r="14" fill="#b87a2a" opacity="0.25" />
      <circle cx="16" cy="16" r="14" fill="#eaa92a" />
      <circle cx="16" cy="16" r="13.4" fill="none" stroke="#cf8f1c" stroke-width="1.2" />
      <circle cx="16" cy="16" r="10.6" fill="#ffd04a" />
      <circle cx="16" cy="16" r="10.6" fill="none" stroke="#f2b432" stroke-width="1.2" />
      <ellipse cx="11.8" cy="10.6" rx="7" ry="4.4" fill="#fff" opacity="0.28" transform="rotate(-35 11.8 10.6)" />
      <ellipse cx="10.8" cy="9.8" rx="3.2" ry="1.7" fill="#fff" opacity="0.6" transform="rotate(-35 10.8 9.8)" />
      <path d={STAR} fill="#fff3c2" transform="translate(0 0.9)" />
      <path d={STAR} fill="#e9a224" stroke="#e9a224" stroke-width="0.8" stroke-linejoin="round" />
    </svg>
  )
}
