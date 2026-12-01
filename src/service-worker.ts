// Registers dist/sw.js, which keeps the game playable offline, and moves the page onto a new deploy.
// A new deploy's worker takes control as soon as it installs, but the page runs the code it loaded until
// it reloads. It reloads at once if nobody has touched the screen since the app came up, and otherwise the
// next time the app comes back on screen, so never mid-drag. It never reloads during a 小游戏, which is not saved.
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return
  // The first install also changes the controller, and that is not an update.
  const wasControlled = navigator.serviceWorker.controller !== null
  // Without a worker the game still plays, only not offline.
  const registration = navigator.serviceWorker.register('/sw.js')
  registration.catch(() => {})
  let updated = false
  let touched = false

  const reloadIfIdle = () => {
    if (updated && !touched && !document.querySelector('[data-minigame]')) location.reload()
  }

  addEventListener('pointerdown', () => (touched = true), { capture: true })
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    updated = wasControlled
    reloadIfIdle()
  })
  // An app on the Home Screen can stay open for days, so look for a new deploy whenever it comes back.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    touched = false
    reloadIfIdle()
    registration.then((r) => r.update()).catch(() => {})
  })
}
