# VFX library

Cartoon DOM + Web Animations effects, copied from the Chronicles of Luna VFX library (`src/ui/vfx/`).

- `vfx.js` – the bundled build (IIFE). `common.js` loads it automatically and exposes it as `window.AGVFX`.
- `src/` – the source: `player.js`, the recipe packs in `recipes/`, `extents.js` (each recipe's measured width, used to size effects) and `entry.js`.

## Use in a game

```js
api.fx('cfxr-slash-blue', x, y, 200);            // x, y in the 960x600 canvas space, 200 = width in px
api.fx('cfxr4-wind-zone', x, y, 300, { hold: 1500, delay: 100 }); // loop recipes stop after `hold` ms
AGVFX.listRecipes();                             // every recipe id
```

## Rebuild after editing `src/`

```
C:\ChroniclesOfLuna\node_modules\.bin\esbuild.cmd src\entry.js --bundle --format=iife --minify --outfile=vfx.js
```

Sounds are in `../sounds/` (Freesound, credited in `../sounds/CREDITS.txt`) and play through `api.sfx(name)` / `api.loop(name)`.
