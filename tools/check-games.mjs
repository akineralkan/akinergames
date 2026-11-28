// Enforces DESIGN-RULES.md on every game folder: node tools/check-games.mjs
// Loads each game.js against a stub AG, captures the def passed to AG.create and checks the progression loop.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dirs = fs.readdirSync(ROOT).filter(d => /^\d\d-/.test(d) && fs.statSync(path.join(ROOT, d)).isDirectory()).sort();
const landing = fs.readFileSync(path.join(ROOT, 'assets/js/landing.js'), 'utf8');
const problems = [];
const bad = (dir, msg) => problems.push(`${dir}: ${msg}`);
const bilingual = o => o && typeof o.en === 'string' && o.en.trim() && typeof o.tr === 'string' && o.tr.trim();

function loadDef(dir, src) {
  let def = null;
  const noop = () => {};
  const any = new Proxy(noop, { get: () => any, apply: () => any });
  const AG = new Proxy({ W: 960, H: 600, create: d => { def = d; return any; } }, { get: (t, k) => (k in t ? t[k] : any) });
  const sandbox = { AG, window: any, document: any, localStorage: any, performance: { now: () => 0 }, requestAnimationFrame: noop, setTimeout: noop, Math, Array, Object, Set, Map, JSON, Number, String, console: { log: noop, warn: noop } };
  try { vm.runInNewContext(src, sandbox, { filename: `${dir}/game.js`, timeout: 2000 }); } catch (e) { bad(dir, `game.js failed to load: ${e.message}`); }
  return def;
}

for (const dir of dirs) {
  const file = path.join(ROOT, dir, 'game.js'), page = path.join(ROOT, dir, 'index.html');
  if (!fs.existsSync(file)) { bad(dir, 'missing game.js'); continue; }
  if (!fs.existsSync(page)) bad(dir, 'missing index.html');
  else {
    const html = fs.readFileSync(page, 'utf8');
    const a = html.indexOf('../assets/js/common.js'), b = html.indexOf('game.js"');
    if (a < 0 || b < 0 || a > b) bad(dir, 'index.html must load ../assets/js/common.js before game.js');
  }
  const src = fs.readFileSync(file, 'utf8');
  const def = loadDef(dir, src);
  if (!def) { bad(dir, 'game.js never calls AG.create(def)'); continue; }

  if (!def.id) bad(dir, 'def.id is missing');
  for (const k of ['title', 'help', 'controls']) if (!bilingual(def[k])) bad(dir, `def.${k} needs English and Turkish text`);
  if (!landing.includes(`'${dir}'`)) bad(dir, 'not listed in GAMES in assets/js/landing.js');

  // Rule 1: coins, shop, mastery (the leaderboard comes from the shell)
  if (!(def.coinRate > 0)) bad(dir, 'needs coinRate > 0 (coins per score point)');
  if (!(def.mastery > 0)) bad(dir, 'needs mastery > 0 (score for Mastery level 1)');
  if (!/\.addCoins\(/.test(src)) bad(dir, 'needs at least one api.addCoins(n) source during play');
  const ups = Array.isArray(def.upgrades) ? def.upgrades : [];
  if (ups.length < 3) bad(dir, `needs at least 3 upgrades (has ${ups.length})`);

  // Rule 2: every upgrade is well formed and is actually read by the game
  const ids = new Set();
  for (const u of ups) {
    const tag = `upgrade '${u && u.id}'`;
    if (!u || !/^[a-z][a-z0-9-]*$/.test(u.id || '')) { bad(dir, `${tag}: id must be lower-case`); continue; }
    if (u.id === 'lucky') bad(dir, `${tag}: 'lucky' is reserved for the shell's Lucky Coins`);
    if (ids.has(u.id)) bad(dir, `${tag}: duplicate id`);
    ids.add(u.id);
    if (!u.icon) bad(dir, `${tag}: needs an icon`);
    if (!bilingual(u.name) || !bilingual(u.desc)) bad(dir, `${tag}: name and desc need English and Turkish`);
    if (!(Number.isInteger(u.max) && u.max >= 1 && u.max <= 10)) bad(dir, `${tag}: max must be 1-10`);
    if (!(u.cost >= 10 && u.cost <= 200)) bad(dir, `${tag}: cost (level-1 price) should be 10-200`);
    if (u.grow != null && !(u.grow > 1 && u.grow <= 3)) bad(dir, `${tag}: grow must be in (1, 3]`);
    if (!new RegExp(`lvl\\(\\s*['"]${u.id}['"]\\s*\\)`).test(src)) bad(dir, `${tag}: never read with api.lvl('${u.id}'), so it does nothing`);
  }

  // Rule 4: fully playable in a phone browser with touch only
  const html = fs.existsSync(page) ? fs.readFileSync(page, 'utf8') : '';
  if (!/<meta name="viewport" content="[^"]*width=device-width[^"]*viewport-fit=cover/.test(html)) bad(dir, 'index.html needs <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">');
  const usesPointer = typeof def.down === 'function' || /api\.held\(\)|api\.pointer\.down/.test(src);
  if (!usesPointer) bad(dir, 'no touch input: give the game a down(x, y, api) handler or read api.held() / api.pointer');
  if (typeof def.keyDown === 'function' && typeof def.down !== 'function' && !/api\.held\(\)/.test(src)) bad(dir, 'keyDown actions need a touch twin in down(x, y, api)');
  if (/api\.keys\.has\(/.test(src) && !/api\.pointer|api\.held\(\)|function down\(/.test(src)) bad(dir, 'keyboard-only steering: add a pointer alternative (api.pointer / api.held())');
  if (/addEventListener\(\s*['"](mouse|touch|click|dblclick)|\.on(mouse|touch)\w*\s*=/.test(src)) bad(dir, 'listens to mouse/touch events directly: use the shell hooks down/move/up so touch and mouse both work');
  if (!/tap|touch|drag|swipe|hold|finger/i.test(def.controls?.en || '')) bad(dir, 'controls.en must name the touch gesture (tap / hold / drag / swipe)');
  if (!/dokun|sürükle|kaydır|basılı|parmak/i.test(def.controls?.tr || '')) bad(dir, 'controls.tr must name the touch gesture (dokun / basılı tut / sürükle / kaydır)');
}

const shell = fs.readFileSync(path.join(ROOT, 'assets/js/common.js'), 'utf8'), css = fs.readFileSync(path.join(ROOT, 'assets/css/site.css'), 'utf8');
if (!/pointerType/.test(shell) || !/ag-pause/.test(shell) || !/AudioContext/.test(shell)) problems.push('assets/js/common.js: mobile layer (pointer type, pause button, Web Audio) missing');
if (!/100dvh/.test(css) || !/max-height: 560px/.test(css)) problems.push('assets/css/site.css: mobile layout block missing');
for (const p of ['index.html']) if (!/viewport-fit=cover/.test(fs.readFileSync(path.join(ROOT, p), 'utf8'))) problems.push(`${p}: viewport meta needs viewport-fit=cover`);

if (!/upgrades|lvl\(/.test(fs.readFileSync(path.join(ROOT, 'assets/js/common.js'), 'utf8'))) problems.push('assets/js/common.js: progression layer missing');

if (problems.length) {
  console.error(`✗ ${problems.length} design-rule problem(s):\n  - ` + problems.join('\n  - '));
  process.exit(1);
}
console.log(`✓ ${dirs.length} games follow DESIGN-RULES.md (coins, 3+ upgrades, mastery, leaderboard, en/tr, mobile touch)`);
