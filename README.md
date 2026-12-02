# 味觉环游 (TasteTrek)

TasteTrek is a free, calm, Chinese-language merge game for one player. It runs in Safari on an iPad held in portrait. It has no purchases. Generator taps spend 体力 ⚡, which comes back one point every 20 seconds up to 150 and is also earned by winning the 小游戏. She starts in 东京 and flies to 巴黎 at player level 11. Each city keeps its own board, and she can fly back from the map. See [the game vision](docs/TasteTrekGame.md) and [the development plan](docs/DevelopmentPlan.md).

The app uses Vite, TypeScript, and Preact.

## Scripts

Run `npm install` once. To run the browser check, also install WebKit with `npx playwright install webkit`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the dev server with hot reload. |
| `npm run build` | Type-checks with `tsc -b`, then builds to `dist/`. |
| `npm run preview` | Serves the `dist/` build at `http://localhost:4173`. |
| `npm test` | Runs the Vitest unit tests in `src/**/*.test.ts`. |
| `npm run check` | Runs the Playwright checks in `e2e/` on WebKit, as an iPad in portrait and as an iPhone. |
| `npm run difficulty` | Measures how hard 美食叠叠消 deals are. See [Tuning the 小游戏](#tuning-the-小游戏). |
| `npm run economy` | Plays 东京 (or, with `--city paris`, 东京 then 巴黎) many times and prints when each player level and generator level comes. See [Tuning the economy](#tuning-the-economy). |
| `npm run icons` | Redraws the app icons in `public/` from `public/icon.svg`. See [The app icon](#the-app-icon). |

## The browser check

`npm run check` builds the app, serves it with `vite preview`, and loads it on each device profile. It fails if any of the following is true:

- The title 味觉环游 or the subtitle 环球美食合成游戏 is not visible.
- The page logs a console error or throws an uncaught error.
- The page scrolls horizontally or vertically, or the 7×9 board and the 出售 zone under it do not fit the viewport.
- Dragging a 稻穗 onto another does not merge them into 米粒.
- Dragging an item onto an empty cell does not move it, or dropping it off the board does not leave it in place.
- Dragging the 🧺 generator onto an empty cell does not move it.
- Tapping the 米篮 does not put a 稻穗 in its nearest empty cell, or two from it do not merge into 米粒.
- Tapping 🧺 on a full board does not show the hint 棋盘满啦，把不用的拖去出售吧, or the hint does not fade after about two seconds.
- A fresh game does not show four order cards (easy, medium, medium, big) and 0 coins, or the cards, board, and zone do not fit the screen.
- Merging up the items an order wants does not mark its card ✓, or tapping it does not take those items, raise the coins by its reward, and bring a new order.
- An order for two of an item is ready with only one, or tapping a card that is not ready changes anything.
- After a reload the coins and orders are not the same.
- Dragging an item onto 出售 does not take it off the board, pay half its value rounded up, and show it in the zone, or tapping the zone does not buy it back into the first empty cell for exactly what it sold for.
- Dropping a generator on 出售 does not leave it on the board with the coins unchanged.
- Tapping 厨房 does not list 米篮 and 鱼竿 at Lv1 with their level names, odds, and 可合成到第 5 级, the next level's name, odds, and cap, and a disabled 🔒 Lv 2 解锁 button over the price.
- At player level 2 with too few coins, the button does not read 还差 and the coins missing. With enough, 升级 does not take exactly its price, show the new level's name, odds, and cap on the card and a Lv badge on the board's generator, and keep them after a reload, or the next level is not locked until its player level. The top level does not show 已满级 ✨.
- Dragging an item onto an identical one at its generator's cap merges them, or does not leave both in place with the hint 🔒 升级<generator>到 Lv N 解锁.
- A version 5 save does not load with each item as the same dish at its new level (an old 🍱 as 便当, level 10, even above the cap), its coins, generator levels, and player level kept, and four new orders within the caps.
- Any item of either chain, or any generator level, does not show its drawn icon from `public/art/`, or an icon that fails to load does not show its emoji instead.
- The coins, 体力 with its countdown, the title, 小游戏, 图鉴, and 厨房 do not fit in one header row.
- Tapping 图鉴 📖 on a fresh game does not open 美食图鉴 with the 东京 tab at 6/44 and its 44 entries: the starting items and each generator's Lv1 found with their icons and names, items up to the cap as grey ??? silhouettes, and items above the cap and generator levels not yet unlocked as 🔒. The book overflows the screen across, or the page scrolls instead of the book.
- Merging the first 米饭 does not show a 新发现！米饭 toast with +18 above the board, raise the coins by 18, and let a drag or a card tap through while it shows, or the toast stays past about 2.5 seconds. Upgrading in 厨房 does not find the new generator level and pay for it.
- The 图鉴 does not show a find after a reload, or a tap on a found entry does not open its card with its icon, level, value, and generator, or a tap on one not found opens anything.
- A version 6 save does not load with every item on its board, every item below those, and its generator levels found, and with nothing paid for them.
- A fresh game is not in 东京 (`data-city="tokyo"` on the app), the header does not show the chip 🗼 东京 ▾, or tapping it does not open 环球地图 with 东京 as 你在这里, 巴黎 🔒 Lv 11 解锁, and 墨西哥城, 曼谷, and 北京 🔒 即将开放, all on screen. A tap on a locked stop flies her anywhere.
- An order that reaches level 11 does not show 飞往巴黎！ with its line from the 环球食谱 after 升级啦, or 出发 does not land on 巴黎's own board with 面粉袋 and 奶桶 at Lv1, four bread and dairy orders, its starting finds, and Lv11 at ⭐0/1320, the one level curve going on. 稍后 does not keep her in 东京 with 巴黎 open on the map.
- In 巴黎 the 厨房 does not read 巴黎厨房 with 面粉袋 and 奶桶 locked until player level 12, or the 图鉴 does not open on the 巴黎 tab at 6/44. Before level 11 its 巴黎 tab is not 🔒 with every entry locked.
- After a reload she is not still in 巴黎, or flying back to 东京 from the map does not find its board exactly as she left it, with 东京 ✓ on the map.
- In 巴黎 at a high level, the city chip and the level do not fit side by side under the header row, or the page or the map scrolls.
- A fresh game does not show Lv1 with ⭐0/20, or the level row does not fit between the header row and the order cards, even at level 23.
- An order card does not show its XP ⭐ next to its coins, or delivering it does not raise the XP by that much.
- An order that finishes a level does not open 升级啦！ with the new level and its gifts (⚡+20 and 40 coins for Lv2), pay them into the 体力 and coins, and keep the new level after a reload.
- A fresh game does not show a full ⚡150, a generator tap that makes an item does not spend one 体力, or the spent 体力 does not survive a reload.
- A minute after a spend (on Playwright's fake clock) the point does not come back, or the countdown does not go away at 100.
- With 0 体力, a generator tap makes an item, or does not open 体力用完啦 with a countdown to the next point, 等一会儿 to close it, and 玩小游戏赚体力 to open the level picker. On a full board the full-board hint shows instead.
- Tapping 小游戏 🎮 does not open 美食叠叠消 full screen with a stack of tiles, or the overlay scrolls.
- Tapping a free tile does not move it into the tray, or a tool (撤回, 移出, 洗牌) does not work exactly once.
- Greedy play on a fixed deal does not end in 再来一局, or playing a deal's hidden order does not reach the win screen.
- A win does not show 获得 ⚡+10 (普通) or ⚡+30 (困难) and add that much 体力, past 100 too, or a loss pays anything. Out of 体力, 玩小游戏赚体力 and a 普通 win do not make the generator work again.
- 返回 does not bring back the merge board exactly as it was.
- After a merge and a sale, a reload does not bring back the same board, coins, and 出售 zone.
- The page shows a 🪙 emoji anywhere (Apple draws it grey) instead of the drawn gold coin: in the header, the order cards, 出售 and its buy-back price, 厨房, and the coins that fly to the counter.
- `?reset=1`, or a stored save that is corrupt or from a newer version, does not start from the starting board.
- The page does not link a manifest that names it 味觉环游 and opens it standalone in portrait, or one of its icons or the apple-touch-icon does not load as an image.
- After a reload the service worker does not control the page, or with the network off a reload does not show the board.

With `?seed=<n>` in the URL, the 小游戏 deals the same game every time and marks each tile with its place in the winning order (`data-order` on the tile; the order cards use `data-order` too, so tile selectors include `[data-tile]`). The checks use this.

To check a live deploy, set `BASE_URL`. The check then skips the local build and server:

```sh
BASE_URL=https://your-deploy.vercel.app npm run check
```

Against `BASE_URL`, the check runs only the tests tagged `@live`: the title, one merge, one delivered order, a fresh game at Lv1, a save surviving a reload, opening the 小游戏, opening 厨房, opening the 图鉴, and opening the map in 东京. The full suite opens the site over 100 times in a few minutes, and Vercel's bot protection then answers this machine with a 403 security checkpoint. The full suite already runs locally before each push. Set `FULL=1` to run it against `BASE_URL` anyway.

To add a check, write a spec in `e2e/` and import `test` and `expect` from `./fixtures.ts`. That fixture fails the test on any console error or page error.

## Install on iPad

The game is meant to be opened from the Home Screen, where it fills the screen with no Safari bars and opens without a network once it has been opened online.

1. If the Home Screen already has a 味觉环游 icon from before, press and hold it and delete it. An icon added before the game had a manifest opens in Safari.
2. Open the game's address in Safari.
3. Tap Share (the square with an arrow pointing up), then 添加到主屏幕. The name shows 味觉环游. Tap 添加.
4. Open the game from the new icon while online once.

The Home Screen app keeps its own save, separate from Safari's, so it starts with a new game, and progress made in one does not show in the other. Play from the icon only. Safari can clear a site's storage after seven days without a visit, but not the storage of a Home Screen app.

### Offline and updates

`vite-plugin-pwa` builds `dist/sw.js`, a service worker that keeps the whole app in a cache: the page, the script, the styles, and the icons. After one online visit the game opens without a network. `vercel.json` serves `sw.js` and the manifest with `max-age=0`, so the browser always asks for the newest.

A new deploy reaches the installed app by itself. Each time the app opens or comes back on screen, the service worker checks for a new version, and when it finds one, it downloads it and takes over. The open page keeps running the old code until it reloads, which `src/service-worker.ts` decides. It reloads at once if the screen has not been touched since the app came up, and otherwise the next time the app comes back on screen, so never in the middle of a drag. It never reloads while a 小游戏 is open, because a 小游戏 run is not saved. The merge game is saved after every change, so a reload loses nothing.

### The app icon

`public/icon.svg` is the app icon, a smiling bowl of noodles drawn in shapes. It fills the square, because iOS and Android round the corners themselves, and everything drawn stays inside the middle 80% circle, so Android can also crop it to a circle. After changing it, run `npm run icons` to redraw `apple-touch-icon.png` (180×180), `icon-192.png`, and `icon-512.png` in WebKit, and commit them.

## Saving

The merge game is saved in `localStorage` under `tastetrek.save` after every change and loaded at startup: the city she is in, and for each city its board, the last item sold on 出售, the four orders, the seed the next order is drawn from, each of its generators' levels, and the random state the next generator tap rolls from; then, shared by every city, the coins, the 体力 ⚡ with the time it was last counted, and the player's level ⭐ with the XP toward the next. A 小游戏 run is not saved. If storage is blocked or full, the game plays on without saving.

`src/game/save.ts` owns the format, `{ version: 8, currentCity, cities: { tokyo: { board, sold, orders, orderSeed, levels, spawnSeed }, paris: { ... } }, coins, energy, energyAt, level, xp, found }`, with cities and pieces named by their ids in `src/game/content.ts`. `parse` starts a fresh game when a save is unreadable, from an unknown version, or holds no city with a 7×9 board. A city that is missing or whose board is not 7×9 starts fresh and the rest stays. In each city it empties any cell that does not hold one of that city's real pieces and puts each of its generators on its board exactly once. A `currentCity` that is not a city open at her level is 东京. Coins that are not a whole number from 0 up become 0. An item above its generator's cap is kept; it waits until the generator unlocks it. An order that does not ask for one or two real items of its city's chains from level 2 up to their generator's cap, or that repeats an earlier order, is drawn again from the seed. A generator whose level is not a real one (a whole number from 1 to 7) is at level 1, a level for a generator that is not one of the city's is dropped, and a `spawnSeed` that is not a whole number in [0, 2^32) is reset. `energy` that is not a whole number from 0 up is full (150). An `energyAt` that is not a number, or that is later than the load (the clock was set back), becomes the load time. A player `level` that is not a whole number from 1 up is 1, and `xp` that is not a whole number from 0 up is 0. XP of a whole level or more, which a retuned curve can leave, stops one short of the next level, so the next order levels up and pays the gift. `found` lists the 美食图鉴 entries found, by key (`rice-3`, `riceBasket-2`) in book order: a key the book does not know is dropped, and every item on the board and every generator level up to its own in the city she is in counts as found. Another city's starting board is found when she first arrives. A save it cannot read is first copied to `tastetrek.save.discarded`.

A version 1 save, from before orders, keeps its board and its 回收篮 item, starts with 0 coins, and draws four orders from a fixed seed. A version 2 save, from before generator levels, keeps everything and has every generator at level 1. A version 3 save, from before 体力, keeps everything and starts with full 体力 (150) as of the load. A version 4 save, from before the player level, keeps everything and starts at level 1 with no XP. A version 5 save, from before the 15-item chains, keeps everything but its orders: each item becomes the new item that looks the same (rice 🌾🍚🍙🍣🍱 become levels 1, 3, 4, 7, 10, and fish 🐟🍥🍜 levels 1, 3, 9), even above its generator's cap, the generator levels 1 to 3 stay, and four new orders are drawn. A version 6 save, from before the 美食图鉴, keeps everything and has found every item on its board and on 出售, every item below those in their chain, and every generator level up to its own, with nothing paid for them. A version 7 save, from before cities, keeps everything as 东京's, where she is, and 巴黎 starts fresh: both generators at Lv1, its starting items, and its four first orders.

To change the format, bump `VERSION`, add a step from the old version to `MIGRATIONS`, and make `parse` read the new shape. A save from an older version then runs through each step on load.

To start over, open the game with `?reset=1`. It clears the save, starts from the starting board, and removes `?reset=1` from the address so a refresh keeps the new game.

## Tuning the 小游戏

美食叠叠消 deals every game so that it can be won. `deal()` in `src/minigame/deal.ts` removes the stack one free tile at a time, then gives the tiles their kinds in consecutive triples along that order. Playing that hidden order never puts more than 3 tiles in the tray.

`LEVELS` in the same file sets each level's tile count, number of kinds, number of layers, and the 体力 a win pays: 普通 deals 90 tiles and pays 10, and 困难 deals 120 and pays 30. To see how hard the 普通 deal is, run:

```sh
npm run difficulty
```

The script deals 300 seeded games, plays each along its hidden order and with a greedy player that uses no tools, and prints the greedy win rate. It also prints how many tray slots the greedy player needed. To try other settings, pass `--tiles`, `--kinds`, or `--layers`. To move each setting one at a time, pass `--sweep`. To measure 困难, pass `--level hard`. `npm test` fails if the greedy win rate on 普通 leaves the 0.5% to 6% band. 困难 has no difficulty test on purpose.

## Tuning the economy

`src/game/content.ts` holds every number the economy runs on, in one place:

- `cities` lists the cities in order. A city's `levels` is how many player levels it lasts: 东京 runs from level 1 until 10 more are reached, and 巴黎, the next, opens at level 11 and lasts to 20. Its `scale` multiplies what its items pay in coins and 图鉴 coins: 东京 is 1 and 巴黎 6. Its `xp` sets the XP its orders pay (see below). `COMING_CITIES` lists the map stops after them (墨西哥城, 曼谷, 北京), which have no content yet.
- `chains` lists each chain's 15 items, each worth its `COIN_VALUES` entry: 1, 3, 8, 20, 50, about 2.3 times more each level. An order pays its items' value and a fifth more, and selling pays half.
- `generators` gives each generator its city, the chain it makes, and seven levels, with the same odds, caps, and unlock fractions in every city. 巴黎's prices are its own (see below). Each level has its name and icon, the `odds` of each item level a tap makes (up to level 4 at Lv7), its `upgradePrice`, its `itemCap`, the highest item its chain merges to (5, 7, 9, 11, 13, 14, 15, as in [docs/content-tokyo.md](docs/content-tokyo.md)), and its `unlockAt`, how far through the city she must be to buy it. `unlockLevel` turns that fraction into a player level, so a longer city moves every unlock with it: at 10 levels, Lv2 to Lv7 unlock at player levels 2, 3, 5, 6, 8, and 9.
- `orderLevels` sizes the four order cards from the chain's cap: a big card wants one of the two levels up to (cap + 5) / 2, a medium card one of the two below, and an easy card one of the three below that, never under level 2, so the smallest asks thin out as the caps rise (items 4 to 6 at cap 15). No card asks above the cap. A city's orders draw only from its own chains.
- Delivering an order earns XP ⭐: its city's `xp.merge` for each merge its items took from level 1, and `xp.order` more for the order, rounded. 东京 pays 1 a merge and nothing more, so a level-2 item pays 1, level 3 pays 3, and level 4 pays 7. 巴黎 pays 3.5 a merge and 100 an order, so its level-3 item pays 111 and its level-8 item 545. `xpToNext` sets the XP from each level to the next, 10 × level × (level + 1), one curve through every city: 1,100 from level 10, 1,320 from 11, and 4,200 from 20. A save's XP stays within its level, so a retuned curve never takes a level away. And `levelGift` sets what reaching a level pays: ⚡ 10 + 5 × level and 20 × level coins.
- `CODEX_REWARDS` sets what the 美食图鉴 pays the first time each entry is found: 2 × level² coins for items 1 to 10 (18 for a 米饭, 200 for a 便当, against 10 and 3,840 for an order of one), 500 to 2,000 for items 11 to 15, which no order asks for, and 5 × level² for a generator level (20 for Lv2, 245 for Lv7). All 15 items of a chain pay 3,000 coins and ⚡100 more, and all 44 entries of 东京 pay 5,000 and ⚡150. A later city pays its scale times these coins and the same 体力.

To see how long 东京 takes, run:

```sh
npm run economy
```

To see 巴黎, run `npm run economy -- --city paris`. Each run plays 东京 first and flies on at level 11 with the coins left over (about 7,000), and the times count from her arrival.

The script plays the city 200 times from a fresh game with the real draw, XP, gift, unlock, and price rules. Each time she hands over a random card, spends the 体力 its items take at her generators' odds, and buys each generator level as soon as it is unlocked and she has the coins. It prints the generator and item tables, then the median time to each player level, how long each level took, and the time to each generator level, with the 10th and 90th percentile runs, and the coins the 美食图鉴 paid. Each order's items count as found with every level below them, and each generator level when it is bought. The pace is a guess in `PACE` in `src/game/pace.ts`: 15 体力 a minute while the full bar of a new game lasts, then 8 a minute (3 regenerate, and a full bar at each session's start, 小游戏 wins, and level gifts add the rest). Pass `--opening` or `--steady` to try another. Spawns that no order uses are not counted, so real play is somewhat slower than the table.

`npm test` fails if level 2 takes more than 3 minutes, level 3 more than 10, the city less than 4.5 hours or more than 6, the first upgrade more than 10 minutes, any run ends the city without every generator level, or the last Lv7 comes before the city's last quarter. For 巴黎 it fails if level 12 takes more than 8 minutes from her arrival or longer than 东京's last level, any level takes less than 0.95 or more than 1.7 times the one before, the city takes less than 5 hours or more than 5.5, any run ends without every generator level, the last Lv7 comes before the last quarter, or an upgrade costs no more than the one below it.

| City | Levels | XP a merge, an order | Prices Lv2 to Lv7 | First level up | First upgrade | Last Lv7 | City end |
|---|---|---|---|---|---|---|---|
| 东京 | 1 to 10 | 1, 0 | 150, 400, 1,000, 2,000, 3,500, 4,500 | 2 min | 2 min | 4.0 h | 4.6 h, 85 orders |
| 巴黎 | 11 to 20 | 3.5, 100 | 900, 2,400, 7,000, 14,000, 23,000, 31,000 | 8 min | 8 min | 4.6 h | 5.2 h, 95 orders |

Minutes she plays at each level before the next, median of 200 runs (东京 to level 10, 巴黎 from 11, counted from her arrival):

| Level | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Minutes | 44 | 50 | 53 | 8 | 13 | 18 | 23 | 31 | 35 | 41 | 46 | 49 | 49 |

The medians above are from `npm run economy` at the guessed pace; 巴黎's count from her arrival. With one curve, 巴黎's levels take 1,320 to 4,200 XP, while her generators come to make 2.65 times as much a tap. Paid by the merge alone, as 东京 is, every 巴黎 level took about half an hour, the first included. Bigger or more orders would not change that: an order's XP and the 体力 it takes both grow with its items, so XP a minute stays the same. The 100 an order does: it pays most while the orders are small, as she lands, and less as they grow with her generators, so her first level up comes in 8 minutes and each level after takes a little longer than the one before. Level 12 takes 1.7 times as long as level 11, the steepest step: the XP left over from 东京's last order helps level 11 along, and the Lv2s she buys on reaching 12 make the next orders bigger. Lv4 to Lv7 cost a little more than 东京's prices times its scale, so the last levels keep getting longer and the last Lv7 is still a goal near the end.
