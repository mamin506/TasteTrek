import { CITY_IDS, COMING_CITIES, cities, spanOf, type CityId } from './game/content.ts'
import { routeState, type Game, type RouteState } from './game/model.ts'
import { NUDGE, play } from './motion.ts'

// One stop on the route: a city with content, or one still to come.
type Stop = { readonly id: string; readonly name: string; readonly badge: string; readonly state: RouteState; readonly note: string; readonly city: CityId | null }

// Where the stop `i` of `count` sits on the map, in percent of its width and height: the route
// winds down the page from 东京 at the top, left and right like a road on a picture map.
function spotOf(i: number, count: number): readonly [x: number, y: number] {
  return [i % 2 === 0 ? 30 : 70, 11 + (77 * i) / (count - 1)]
}

// 环球地图: the route of every city, with the ones she has finished ✓, the one she is in, the
// ones she can fly to, and the ones still locked. A tap on an open city flies her there.
export function MapView({ game, onTravel, onClose }: { game: Game; onTravel: (city: CityId) => void; onClose: () => void }) {
  const stops: Stop[] = [
    ...CITY_IDS.map((id) => {
      const state = routeState(game, id)
      return { id, name: cities[id].name, badge: cities[id].badge, state, note: noteOf(state, id), city: id }
    }),
    ...COMING_CITIES.map(({ id, name, badge }) => ({ id, name, badge, state: 'locked' as const, note: '即将开放', city: null })),
  ]
  // The road is drawn as far as she can go, and dotted after that.
  const reach = stops.findLastIndex((stop) => stop.state !== 'locked')
  const spots = stops.map((_, i) => spotOf(i, stops.length))

  function tap(stop: Stop, el: HTMLElement) {
    if (stop.state === 'current') onClose()
    else if (stop.city && stop.state !== 'locked') onTravel(stop.city)
    else play(el, NUDGE, { duration: 380, easing: 'ease-in-out' })
  }

  return (
    <div class="kitchen map" data-map="" role="dialog" aria-modal="true" aria-label="环球地图">
      <header class="kitchen-head">
        <button type="button" class="kitchen-back" onClick={onClose}>
          ‹ 返回
        </button>
        <h2 class="kitchen-title">环球地图 🗺️</h2>
      </header>
      <div class="map-board">
        <svg class="map-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {spots.slice(1).map(([x, y], i) => {
            const [px, py] = spots[i]
            const mid = (py + y) / 2
            return <path key={i} class={i < reach ? 'map-road travelled' : 'map-road'} d={`M ${px} ${py} C ${px} ${mid}, ${x} ${mid}, ${x} ${y}`} />
          })}
        </svg>
        <span class="map-deco map-cloud" style={{ left: '78%', top: '8%' }} aria-hidden="true">
          ☁️
        </span>
        <span class="map-deco map-cloud" style={{ left: '12%', top: '38%' }} aria-hidden="true">
          ☁️
        </span>
        <span class="map-deco map-wave" style={{ left: '80%', top: '48%' }} aria-hidden="true">
          🌊
        </span>
        <span class="map-deco map-cloud" style={{ left: '84%', top: '86%' }} aria-hidden="true">
          ☁️
        </span>
        <span class="map-deco map-plane" style={{ left: '50%', top: '20%' }} aria-hidden="true">
          ✈️
        </span>
        {stops.map((stop, i) => (
          <button
            type="button"
            key={stop.id}
            class={`map-stop ${stop.state}`}
            style={{ left: `${spots[i][0]}%`, top: `${spots[i][1]}%` }}
            data-map-city={stop.id}
            data-state={stop.state}
            aria-label={`${stop.name}，${stop.note}`}
            onClick={(e) => tap(stop, e.currentTarget)}
          >
            <span class="map-pin" aria-hidden="true">
              {stop.badge}
              {stop.state === 'done' && <span class="map-mark">✓</span>}
              {stop.state === 'locked' && <span class="map-mark">🔒</span>}
            </span>
            <span class="map-name">{stop.name}</span>
            <span class="map-note">{stop.note}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function noteOf(state: RouteState, city: CityId): string {
  switch (state) {
    case 'current':
      return '📍 你在这里'
    case 'done':
      return '已完成'
    case 'open':
      return '✈️ 可以出发'
    case 'locked':
      return `Lv ${spanOf(city).start} 解锁`
  }
}

// Shown once she reaches a new city's first level, after the 升级啦 card: the 环球食谱 turns to
// the new city, and she can fly now or stay and go later from the map.
export function TravelCard({ city, onGo, onStay }: { city: CityId; onGo: () => void; onStay: () => void }) {
  const { name, badge, story } = cities[city]
  return (
    <div class="level-sheet" role="dialog" aria-modal="true" aria-label={`飞往${name}`} data-travel={city}>
      <div class="level-card travel-card">
        <p class="travel-plane" aria-hidden="true">
          ✈️
        </p>
        <h2>飞往{name}！</h2>
        <p class="travel-badge" aria-hidden="true">
          📖 → {badge}
        </p>
        <p class="travel-story">{story}</p>
        <button type="button" class="level-choice level-normal travel-go" data-travel-go="" onClick={onGo}>
          出发
        </button>
        <button type="button" class="level-cancel" onClick={onStay}>
          稍后
        </button>
      </div>
    </div>
  )
}
