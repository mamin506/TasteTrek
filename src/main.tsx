import { render } from 'preact'
import './index.css'
import { App } from './app.tsx'
import { clearSave } from './game/save.ts'
import { registerServiceWorker } from './service-worker.ts'

// `?reset=1` clears the save so the game starts from the starting board. It then drops
// itself from the address, so a later refresh keeps the new game.
const url = new URL(location.href)
if (url.searchParams.get('reset') === '1') {
  clearSave()
  url.searchParams.delete('reset')
  history.replaceState(null, '', url)
}

render(<App />, document.getElementById('app')!)
if (import.meta.env.PROD) registerServiceWorker()
