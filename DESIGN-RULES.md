# AkinerGames design rules

These rules apply to **every game in this folder**: the ten that exist now and every game added later.
`node tools/check-games.mjs` enforces them and fails on any game that breaks one.

## Rule 1: every game has a progression loop

A game is not done until it has all four layers of the meta loop. The shared shell (`assets/js/common.js`)
supplies the UI and the save. Each game supplies the data and the hooks.

| Layer | What the player gets | What the game must declare |
| --- | --- | --- |
| **Coins** | Every run pays out coins: `score × coinRate` plus pickups, with the Lucky Coins and Mastery bonuses on top. The HUD shows the payout growing during the run. | `coinRate` (coins per score point, tuned so a decent run pays roughly 20–60 coins), plus at least one `api.addCoins(n)` source in play (pickups, combos, milestones). |
| **Upgrade shop** | A 🛒 Upgrades panel on the menu and game-over screens. Upgrades are permanent and cost more at each level. | `upgrades`: **at least 3** game-specific upgrades. The shell adds the shared 🍀 Lucky Coins upgrade itself. |
| **Mastery** | Lifetime score fills Mastery levels. Each level gives +5% coins and shows on the hub card. | `mastery`: the score needed for level 1. Each later level needs 60% more than level 1 did. Size it to about 3–5 good runs. |
| **Leaderboard** | A 🏆 top-10 table per game (name, score, date), the "You placed #n" message after a run, and a Hall of Fame on the hub. | Nothing: the shell records every run that scores. |

## Rule 2: upgrades change the core loop

- Each upgrade changes how the game plays. Read it with `api.lvl('<id>')` inside `reset(api)` at the start of each run, and use the value in `update`/`draw`.
- Every game has a mix of kinds:
  - at least one **"more room"** upgrade (time, tolerance, range, fuel, a slower hazard);
  - at least one **"more reward"** upgrade (points, a multiplier, pickup reach);
  - ideally one **"second chance"** upgrade (shield, net, extra life; cap `max` at 2 and use `grow: 2.2`).
- Upgrade shape:

  ```js
  { id: 'tank', icon: '⛽', max: 5, cost: 30, grow: 1.7,   // grow defaults to 1.7
    name: { en: 'Bigger Tank', tr: 'Büyük Depo' },
    desc: { en: '+25% fuel per level', tr: 'Seviye başına +%25 yakıt' } }
  ```
- Level-1 cost is 25–90 coins. A full shop takes many runs to fill, but the first purchase comes after 1–2 runs.
- A "second chance" upgrade shows a popup, a sound and an effect when it saves the player, so they can see it working.

## Rule 3: shared look, sound and language

- Every game uses the cel-shaded cartoon style from `AG.cel`: flat fills, hard shadow crescents and thick ink outlines.
- Every player-facing string comes in English and Turkish (`{ en, tr }`), including upgrade names and descriptions.
- Game events use the shared sounds (`api.sfx`, `api.loop`, `ambient`) and VFX (`api.fx`). See `assets/vfx/README.md`.

## Rule 4: every game is fully playable in a phone browser

A game is not done until it can be played from start to finish on a phone, in both landscape and portrait,
with touch only. The shell (`assets/js/common.js` + `assets/css/site.css`) handles most of this. Each game must:

- **Use only the shell's pointer hooks** (`down(x, y, api)`, `move`, `up`, `api.pointer`, `api.held()`). Never listen for
  `mouse*` or `touch*` events yourself, and never rely on hover. The shell turns mouse, touch and pen into the same calls,
  in 960×600 game pixels.
- **Have a touch way to do everything.** A keyboard key may be a shortcut but never the only way (`keyDown` needs a
  matching `down`). Steering keys (`api.keys.has('ArrowLeft')`) need a pointer alternative, like steering toward the finger.
- **Adapt where touch differs from a mouse.** `api.pointer.type` is `'mouse'`, `'touch'` or `'pen'`. Example: Bubble Pop
  fires on click with a mouse, but on touch you drag to aim and release to fire, because a finger can't hover.
- **Keep touch targets big.** Anything tappable in the canvas should be at least about 44 game pixels, since the canvas
  shrinks to about 375 px wide on a phone in portrait.
- **Say it in the controls text.** `controls` names the touch gesture (tap / hold / drag / swipe, in Turkish
  dokun / basılı tut / sürükle / kaydır).

What the shell already provides, so games must not fight it:

- Responsive layout: a compact header on short (landscape) screens, a stacked header on narrow ones, the canvas sized by
  `100dvh`, safe-area insets, and menus / the shop / the leaderboard floating over the whole screen on small screens.
- A ⏸ pause button (no keyboard on phones), a ⛶ full-screen button (with a landscape lock where the browser allows it),
  and a "turn your phone sideways" hint in portrait.
- No pinch, double-tap zoom, text selection or pull-to-refresh on the game page.
- Sound that works on iOS and Android: Web Audio over http(s), unlocked on the first touch, with every sound the game
  uses preloaded from its own `game.js`. (From `file://` the shell falls back to `<audio>`.)

Phones open the site over http(s), not from the desktop folder: serve the folder (any static host, or
`npx serve` on the same Wi-Fi) and open the address on the phone.

## Adding a new game

1. Copy `templates/new-game/` to `NN-your-game/` and fill in `game.js` (it already has the coins, upgrades and mastery hooks).
2. Add the game to `GAMES` in `assets/js/landing.js`: `id`, `dir`, `bg`, `title`, `desc` and an `svg` icon, and give it
   one to three categories in `TAGS` (keys of `CATS`). The hub's carousel, filters and NEW ribbon pick it up from there.
3. Run `node tools/check-games.mjs` and fix anything it reports.
4. Play it on a phone (or in a browser's device emulation with touch on) in landscape and portrait, start to finish.
