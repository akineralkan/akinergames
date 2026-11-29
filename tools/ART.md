# Generated game art

Games draw generated images (backgrounds, sprites, animation strips) where a picture beats code art, and keep
their code-drawn version as the fallback while an image loads. Art is made with a Gemini image model through
OpenRouter, cut out and packed with `sharp`, and committed as small `.webp` files in `NN-game/art/`.

## Setup

- `npm install` once (it only installs `sharp` for the tools; the site itself has no build).
- OpenRouter key: env `OPENROUTER_API_KEY` or the gitignored `tools/.openrouter-key`. Never commit it.

## Workflow for one game

1. **Plan** what the code draws that an image would do better: the backdrop(s), the hero in a few poses,
   pickups, hazards, props. Keep hitboxes and gameplay in code; only the look changes.
2. **Prompts** go in `NN-game/art/prompts.json`, one entry per image:
   ```json
   { "sprites": { "kind": "sprites", "aspect": "1:1", "prompt": "Nine sprites ... 1 (top left) ..." } }
   ```
   Kinds: `bg` (16:9 scene), `sprites` (3x3 sheet of different objects on white), `frames` (an animation: the
   same thing in N poses on white), `object` (one sprite on white). Add `"characters": false` to a sheet with no
   characters (an effect, objects only). `tools/art-style.mjs` appends the shared style (cel-shaded cartoon,
   thick black ink lines, no text) and the eyes/anatomy rule to every prompt.
3. **Generate**: `node tools/gen-art.mjs NN-game <asset>` (model `google/gemini-3.1-flash-lite-image`, about
   $0.034 an image). Each answer is kept as a take in `out/art-takes/NN-game/` with its prompt and cost; an asset
   that has a take is never generated again unless you pass `--new`.
4. **Look** at every take before placing it (a small preview jpg, not the full image), and retake with a
   clearer prompt when it is wrong (extra characters, broken anatomy, text, grid lines through sprites).
5. **Place** with `tools/place-art.mjs`:
   - `bg <take> NN-game/art/<name>.webp --w 1376 --h 768`
   - `sprites <take> 3x3 <dest1.webp> ... <dest9.webp> --max 256` (`-` skips a cell)
   - `frames <take> 2x2 NN-game/art/<name>.webp --max 160 [--anchor bottom|center|top]` (one strip of equal frames)
   - `sheet out/check.jpg <files...>` builds a contact sheet on a checkerboard to check the cut-outs.
6. **Use** it in `game.js`: list the files in the definition, `art: { hero: 'art/hero.webp', flame: { src:
   'art/flame.webp', frames: 4 } }`, then draw with `cel.img(ctx, api.art.hero, x, y, w, h, { rot, frame, flip,
   alpha, ax, ay })` or `cel.cover(ctx, api.art.bg, 0, 0, W, H)`. Both return `false` until the image has loaded:
   draw the old code art in that case. Add motion: drifting layers, a slow zoom on backdrops, bobbing, squash,
   tilt with velocity, looping frame strips (`frame: api.time * fps`).
7. **Check** in a browser (`npx serve` or any static server): every image loads, nothing in the console, the
   art lines up with the hitboxes, and it still reads on a phone. Run `node tools/check-games.mjs`.
8. **Commit and push** that game before starting the next one.

## Rules

- One game at a time, finished, committed and pushed, then the next.
- Same style everywhere (art-style.mjs). No text inside images: labels stay in code so they are translated.
- Sprites are cut out by flood-filling the white background from each cell's edge, so ask for thick black
  outlines; white inside an outline (a helmet, a cloud) survives.
- Keep files small: backgrounds about 1376x768 webp, sprites at most 256 px, strips at most 160 px a frame.
- Takes in `out/` are local and gitignored; the placed `.webp` files and `prompts.json` are committed.
