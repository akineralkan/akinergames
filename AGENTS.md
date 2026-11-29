# AkinerGames: agent notes

A static website of cel-shaded cartoon mini games, one folder per game (`NN-name/index.html` + `game.js`).
Plain classic scripts (no modules, no build), so every page runs straight from `file://`.

## Hard rule: progression in every game

**Every game, existing or new, must have coins, an upgrade shop (3+ upgrades that change the core loop),
Mastery and a leaderboard.** Read `DESIGN-RULES.md` before you add or change a game, then run:

```
node tools/check-games.mjs
```

It must pass. Never ship a game without `coinRate`, `mastery`, `upgrades` and at least one `api.addCoins` source.

## Hard rule: every game works on phones

**Every game must be fully playable in a mobile browser with touch only, in landscape and portrait** (DESIGN-RULES.md
rule 4). Use only the shell's `down` / `move` / `up` hooks and `api.pointer`, never keyboard-only actions or hover;
`api.pointer.type` tells touch from mouse. The checker enforces what it can; play-test the rest on a phone.

## Where things live

- `assets/js/common.js`: the shared shell (`AG.create(def)`), the cel-shade kit (`AG.cel`), sound, VFX, and the
  progression layer (coins, shop, mastery and top-10 leaderboard, saved in `localStorage` as `ag-prog-<id>`).
- `assets/js/landing.js`: the hub data: `GAMES`, the filter categories (`CATS`, and `TAGS`: one to three per game) and the hub text.
- `assets/js/hub.js`: the hub page: the featured 3D carousel (swipe, arrows, keys, autoplay, filmstrip), Surprise me,
  the marquee, the library (category chips, search, sort), Jump back in, the Hall of Fame and the iris wipe into a game.
- `assets/css/site.css`: the shared styles and every game page; `assets/css/hub.css`: the hub page only.
- `assets/sounds/`: Freesound effects, credited in `CREDITS.txt`.
- `assets/vfx/`: the cartoon VFX library (`README.md`).
- `NN-game/art/`: a game's generated images (webp) and the prompts that made them (`prompts.json`). How to make,
  place and draw them: `tools/ART.md` (`tools/gen-art.mjs`, `tools/place-art.mjs`, `cel.img` / `cel.cover` in the shell).
- `templates/new-game/`: the starting point for a new game.
- `tools/check-games.mjs`: enforces the design rules.

## Other rules

- Every player-facing string has English and Turkish versions (`{ en, tr }`).
- Phones load the site over http(s) (static host or `npx serve`); `file://` is desktop only.
- In-game positions are in the 960×600 logical canvas.
