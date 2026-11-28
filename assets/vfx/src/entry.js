// Bundled to ../vfx.js as window.AGVFX (npx esbuild entry.js --bundle --format=iife --minify --outfile=../vfx.js)
import { playRecipe, recipeDuration } from './player.js'
import { getRecipe, hasRecipe, listRecipes } from './recipes/index.js'
import { VFX_EXTENT } from './extents.js'
window.AGVFX = { playRecipe, recipeDuration, getRecipe, hasRecipe, listRecipes, EXTENT: VFX_EXTENT }
