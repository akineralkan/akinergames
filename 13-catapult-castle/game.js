/* Catapult Castle / Mancınık Kalesi */
(function () {
  const { W, H, cel, rand, clamp, lerp, pick } = AG;
  const GY = 520, G = 760, VMAX = 900, MAX_PULL = 150, MIN_PULL = 24, SUB = 4;
  const PIV = { x: 150, y: GY - 58 }, ARM = 92, ARM_REST = -1.05, ARM_STOP = ARM_REST + 0.32;
  const LAUNCH = { x: PIV.x + Math.cos(ARM_REST) * ARM, y: PIV.y + Math.sin(ARM_REST) * ARM };
  const CLIFF = 946, CLIFF_TOP = 150, IMPACT_MIN = 140, FRICTION = 900, TOPPLE_T = 0.5, INTRO_T = 1.05, BOMB_R = 85, BOMB_P = 140;
  const TRAY = { x: 10, y: 526, slot: 78, w: 74, h: 64 };
  const AMMO = ['boulder', 'cluster', 'bomb'];
  const SHOT = { boulder: { r: 15, m: 4 }, cluster: { r: 15, m: 3 }, bomb: { r: 15, m: 3 }, shard: { r: 9, m: 1.7 } };
  const MATS = {
    glass: { hp: 22, dens: 0.7, score: 10 },
    wood: { hp: 60, dens: 1.0, score: 20 },
    stone: { hp: 150, dens: 2.4, score: 40 },
    chest: { hp: 26, dens: 1.4, score: 50 },
    keg: { hp: 16, dens: 1.2, score: 30 },
    rock: { hp: 1e9, dens: 50, score: 0 },
    goblin: { hp: 24, dens: 0.8, score: 100 }
  };
  const CHIP = { glass: ['#bff4ff', '#ffffff', '#7fd3ef'], wood: ['#e0a05a', '#b4733a', '#f2c27b'], stone: ['#b3bdd0', '#7f8aa3', '#d9dfeb'],
    chest: ['#b86b34', '#ffd23f', '#7a4320'], keg: ['#c0763a', '#5b4636', '#ff7a2f'], goblin: ['#86dc56', '#ffffff'] };

  let A;
  let extra = 0, blastK = 1, lootK = 1, spares = 0;   // set from the upgrades at the start of every run
  let blocks, oldBlocks, shots, debris, fx, pops, coinsFly, blasts, rings, castle, phase, phaseT, ammo, sel;
  let aiming, dragS, pull, armAng, armV, shake, grace, restT, banner, shotsUsed, lootAcc, clearTicks, tickT, doneT;
  let statShots, saves, kills, sndBudget, fxBudget, clouds, hintT, creak, coinHud, flashT, announce = false, uid = 0, cause = 'shot', kc = {};

  /* ---------- helpers ---------- */
  const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const snd = (n, o) => { if (sndBudget-- > 0) A.sfx(n, o); };
  const fxp = (id, x, y, s, o) => { if (fxBudget-- > 0) A.fx(id, x, y, s, o); };
  const goblinsAlive = () => blocks.reduce((n, b) => n + (b.gob && !b.dead ? 1 : 0), 0);
  const shotsLeft = () => ammo.boulder + ammo.cluster + ammo.bomb;
  function pop(x, y, text, color, size) { pops.push({ x: clamp(x, 80, W - 80), y: clamp(y, 90, H - 40), text, color: color || '#ffffff', size: size || 24, t: 1.1 }); }
  function say(text, color, dur) { banner = { text, color: color || '#ffd23f', t: dur || 1.5, dur: dur || 1.5 }; }
  function setPhase(p) { phase = p; phaseT = 0; restT = 0; }
  function crackSet() {
    return [0, 1, 2].map(() => {
      let x = rand(0.2, 0.8), y = rand(0.05, 0.35); const pts = [[x, y]];
      for (let i = 0; i < 3; i++) { x = clamp(x + rand(-0.2, 0.2), 0.05, 0.95); y = clamp(y + rand(0.12, 0.26), 0.05, 0.95); pts.push([x, y]); }
      return pts;
    });
  }

  function mk(mat, x, y, w, h, o) {
    const M = MATS[mat];
    const b = { id: uid++, mat, x, y, w, h, vx: 0, vy: 0, hp: M.hp, max: M.hp, m: Math.max(0.3, w * h / 1000 * M.dens),
      static: mat === 'rock', dead: false, sup: false, sMin: 0, sMax: 0, supVx: 0, slipT: 0, over: 0, topple: null,
      tilt: 0, spin: 0, wob: 0, hitT: 0, cracks: crackSet(), seed: rand(0, 10), flag: false };
    if (mat === 'goblin') {
      b.gob = { cap: !!(o && o.cap), blink: rand(1, 4) };
      if (b.gob.cap) { b.hp = b.max = 60; }
    }
    blocks.push(b);
    return b;
  }

  /* ---------- castle builder ---------- */
  function matFor(n, f) {
    const r = Math.random();
    const pS = clamp(0.1 * (n - 2) + (f === 0 ? 0.15 : 0), 0, 0.7);
    const pG = clamp(0.4 - 0.04 * n, 0.12, 0.4) + (f > 0 ? 0.08 : 0);
    return r < pS ? 'stone' : r < pS + pG ? 'glass' : 'wood';
  }

  function buildCastle(n) {
    blocks = [];
    const nTow = n === 1 ? 1 : n === 2 ? 2 : (n >= 4 && Math.random() < 0.5 ? 3 : 2);
    const widths = Array.from({ length: nTow }, () => nTow === 3 ? rand(92, 108) : rand(100, 140));
    const gaps = Array.from({ length: nTow - 1 }, () => rand(22, 44));
    const total = widths.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0) + 12;
    const right = nTow === 1 ? rand(800, 860) : 936;
    let tx = right - total + 6;
    const slots = [], inner = [];
    let maxFloors = 0;
    for (let t = 0; t < nTow; t++) {
      const tw = widths[t];
      let floors = n === 1 ? 2 : clamp(Math.round(rand(1 + n * 0.2, 1.5 + n * 0.55)), 1, 4);
      if (t === nTow - 1 && maxFloors < 2 && n > 1) floors = Math.max(floors, 2);
      maxFloors = Math.max(maxFloors, floors);
      let y = GY;
      if (n >= 3 && floors <= 3 && Math.random() < 0.4) {
        const ph = Math.round(rand(36, 70));
        mk('rock', tx - 6, GY - ph, tw + 12, ph);
        y = GY - ph;
      }
      for (let f = 0; f < floors; f++) {
        const mat = matFor(n, f), pw = mat === 'stone' ? 22 : 18, ph = 72;
        mk(mat, tx, y - ph, pw, ph);
        mk(mat, tx + tw - pw, y - ph, pw, ph);
        const ix0 = tx + pw, ix1 = tx + tw - pw;
        inner.push({ x0: ix0, x1: ix1, y });
        slots.push({ x0: ix0, x1: ix1, y, kind: 'in' });
        const plankMat = mat === 'glass' && Math.random() < 0.5 ? 'wood' : mat;
        mk(plankMat, tx - 6, y - ph - 16, tw + 12, 16);
        y -= ph + 16;
      }
      // battlements on the roof, with a goblin flag on the tallest tower
      const mMat = Math.random() < 0.5 ? 'stone' : 'wood';
      const ml = mk(mMat, tx - 6, y - 20, 20, 20), mr = mk(mMat, tx + tw - 14, y - 20, 20, 20);
      (Math.random() < 0.5 ? ml : mr).flag = floors === maxFloors;
      slots.push({ x0: tx + 14, x1: tx + tw - 14, y, kind: 'roof' });
      tx += tw + (gaps[t] || 0);
    }
    // a lone wall in front from castle 2 on (tall: it can topple into the castle)
    const left = right - total + 6;
    if (n >= 2 && Math.random() < 0.55) {
      const wh = Math.round(rand(76, 118)), wx = left - rand(52, 90);
      mk(n >= 4 && Math.random() < 0.6 ? 'stone' : 'wood', wx, GY - wh, 24, wh);
      if (n >= 3 && Math.random() < 0.35) slots.push({ x0: wx - 2, x1: wx + 26, y: GY - wh, kind: 'post' });
    }
    // goblin knights
    const want = n === 1 ? 2 : n === 2 ? 3 : Math.min(slots.length, 3 + Math.floor(n * 0.6));
    const pool = slots.slice().sort(() => Math.random() - 0.5);
    const capP = n >= 3 ? Math.min(0.5, 0.15 + 0.05 * n) : 0;
    const used = new Set();
    for (let i = 0; i < Math.min(want, pool.length); i++) {
      const s = pool[i]; used.add(s);
      const cap = Math.random() < capP, gw = cap ? 32 : 28, gh = cap ? 38 : 34;
      const cx = s.kind === 'in' && s.x1 - s.x0 > 70 ? lerp(s.x0, s.x1, 0.35) : (s.x0 + s.x1) / 2;
      const g = mk('goblin', cx - gw / 2, s.y - gh, gw, gh, { cap });
      s.gx = g;
    }
    // treasure chests and powder kegs on free floor space
    const items = [];
    if (n === 1 || Math.random() < 0.6) items.push('chest');
    if (n >= 2 && Math.random() < 0.55) items.push('keg');
    if (n >= 5 && Math.random() < 0.4) items.push('keg');
    for (const it of items) {
      const s = inner.find(q => !q.item && (!slotTaken(q, used) || q.x1 - q.x0 >= 74));
      if (!s) break;
      s.item = true;
      const iw = it === 'chest' ? 30 : 24, ih = it === 'chest' ? 24 : 30;
      mk(it, s.x1 - iw - 2, s.y - ih, iw, ih);
    }
    function slotTaken(q, set) { for (const s of set) if (s.kind === 'in' && s.x0 === q.x0 && s.y === q.y) return true; return false; }
    // goblins on an 'in' slot shifted left when an item shares it
    for (const s of used) if (s.kind === 'in' && s.gx) {
      const q = inner.find(z => z.x0 === s.x0 && z.y === s.y);
      if (q && q.item) s.gx.x = s.x0 + 4;
    }
    ammo = { boulder: (n === 1 || n >= 6 ? 2 : 1) + extra, cluster: n >= 2 ? 1 : 0, bomb: 1 };
    sel = 'boulder';
  }

  /* ---------- run setup ---------- */
  function init(api) {
    A = api;
    clouds = Array.from({ length: 5 }, (_, i) => ({ x: i * 220 + rand(0, 120), y: rand(80, 210), s: rand(0.45, 0.75), v: rand(6, 14) }));
    // read-only view of the run for tools and tests
    api.peek = () => ({ kc, phase, castle, ammo: Object.assign({}, ammo), sel, spares, saves, kills, shotsUsed, statShots,
      goblins: blocks.filter(b => b.gob && !b.dead).map(b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2, cap: b.gob.cap })),
      blocks: blocks.filter(b => !b.dead).map(b => ({ mat: b.mat, x: b.x, y: b.y, w: b.w, h: b.h })),
      shots: shots.map(s => ({ kind: s.kind, x: s.x, y: s.y })), launch: LAUNCH, G, VMAX, MAX_PULL });
  }

  function reset(api) {
    extra = api.lvl('ammo');
    blastK = 1 + 0.15 * api.lvl('blast');
    lootK = 1 + 0.5 * api.lvl('loot');
    spares = api.lvl('spare');
    shots = []; debris = []; fx = []; pops = []; coinsFly = []; blasts = []; rings = []; oldBlocks = [];
    castle = 0; kc = {}; aiming = false; dragS = null; pull = { x: 0, y: 0 }; armAng = ARM_REST; armV = 0;
    shake = 0; grace = 0; banner = null; lootAcc = 0; statShots = 0; saves = 0; kills = 0; hintT = 0; creak = 0; flashT = 0;
    coinHud = { x: 250, y: 39 };
    nextCastle(api);
  }

  function nextCastle(api) {
    castle++;
    oldBlocks = blocks ? blocks.filter(b => !b.dead) : [];
    buildCastle(castle);
    shotsUsed = 0; shots = []; blasts = [];
    debris = debris.filter(d => d.kind === 'helmet');
    setPhase('intro');
    announce = true;
  }

  /* ---------- damage ---------- */
  function hurt(b, dmg) {
    if (b.dead || b.static || grace > 0 || !(dmg >= 1)) return;
    b.hp -= dmg; b.hitT = 0.12; b.wob = Math.min(0.3, b.wob + dmg / 300);
    if (b.hp <= 0) destroy(b);
  }
  function impact(b, s, om) {
    if (s <= IMPACT_MIN) return;
    cause = 'impact';
    hurt(b, (s - IMPACT_MIN) * Math.min(om, 6) * 0.035 * (b.gob ? 0.6 : 1));
  }

  function loot(base, x, y) {
    lootAcc += base * lootK;
    const n = Math.floor(lootAcc + 1e-6);
    lootAcc -= n;
    if (n <= 0) return 0;
    A.addCoins(n);
    for (let i = 0; i < Math.min(n, 6); i++) coinsFly.push({ x, y, sx: x + rand(-10, 10), sy: y, t: -i * 0.08 });
    return n;
  }

  function chips(b, n) {
    const cols = CHIP[b.mat] || CHIP.wood;
    for (let i = 0; i < n; i++) {
      const s = rand(6, Math.min(18, Math.max(8, Math.min(b.w, b.h) * 0.7)));
      debris.push({ kind: 'chip', x: b.x + rand(0, b.w), y: b.y + rand(0, b.h), vx: b.vx * 0.4 + rand(-180, 180), vy: b.vy * 0.4 + rand(-320, -60),
        ang: rand(0, 6), va: rand(-9, 9), w: s, h: s * rand(0.5, 1), color: pick(cols), life: rand(0.9, 1.5), max: 1.5, glass: b.mat === 'glass' });
    }
  }

  function destroy(b) {
    if (b.dead) return;
    b.dead = true;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (b.gob) return goblinDown(b);
    const M = MATS[b.mat];
    A.addScore(M.score);
    pop(cx, cy - 6, `+${M.score}`, '#ffffff', 18);
    chips(b, clamp(Math.round(b.w * b.h / 450), 3, 8));
    if (b.mat === 'glass') {
      snd('magic-shimmer-glass', { vol: 0.35, rate: rand(1.1, 1.5), max: 700 });
      snd('crystal-ping-1', { vol: 0.25, rate: rand(1.3, 1.8) });
      fxp('cfxr3-hit-ice-a-air-debris', cx, cy, 120);
    } else if (b.mat === 'wood') {
      snd('sfx-axe-chop-wood', { vol: 0.45, rate: rand(0.9, 1.2), max: 600 });
      fxp('cfxr2-debris-wood-hit-lit', cx, cy, 130);
    } else if (b.mat === 'stone') {
      snd('heavy-impacts', { vol: 0.4, rate: rand(0.9, 1.2), max: 800 });
      fxp('cfxr2-ground-hit-alt-debris-lit', cx, cy, 150);
      shake = Math.max(shake, 0.12);
    } else if (b.mat === 'chest') {
      const n = loot(2, cx, cy);
      pop(cx, cy - 34, { en: `TREASURE! +${n}`, tr: `HAZİNE! +${n}` }, '#ffd23f', 26);
      A.sfx('chest-opening', { vol: 0.5, max: 1200 });
      A.sfx('rpg-item-jingle', { vol: 0.4, max: 1400 });
      fxp('cfxr4-shiny-treasure-content', cx, cy, 160);
      cel.burst(fx, cx, cy, 14, ['#ffd23f', '#fff6a8', '#ffffff'], { max: 260 });
    } else if (b.mat === 'keg') {
      blasts.push({ x: cx, y: cy, t: 0.1, R: 88, p: 130 });
      pop(cx, cy - 30, { en: 'KABOOM!', tr: 'KABUM!' }, '#ff7a2f', 30);
    }
  }

  function goblinDown(b) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, cap = b.gob.cap, pts = cap ? 160 : 100;
    kills++; kc[cause] = (kc[cause] || 0) + 1;
    A.addScore(pts);
    pop(cx, b.y - 10, `+${pts}`, '#ffe14d', cap ? 32 : 28);
    loot(cap ? 1 : 0.5, cx, cy);
    snd('punch-hit', { vol: 0.5, rate: rand(1.1, 1.4), max: 600 });
    snd('magic-wand-glitter', { vol: 0.3, max: 800 });
    fxp('cfxr-magic-poof', cx, cy, 120);
    cel.burst(fx, cx, cy, 12, ['#86dc56', '#ffffff', '#ffe14d'], { max: 240 });
    debris.push({ kind: 'helmet', cap, x: cx, y: b.y + 6, vx: rand(-120, 120), vy: rand(-520, -380), ang: 0, va: rand(-10, 10), w: 24, h: 14, life: 1.6, max: 1.6 });
    shake = Math.max(shake, 0.1);
  }

  function boom(x, y, R, power) {
    shake = Math.max(shake, 0.4);
    flashT = 0.12;
    A.sfx('trailer-boom', { vol: 0.6, max: 1500 });
    snd('heavy-impacts', { vol: 0.35, max: 900 });
    A.fx('cfxr2-explosion-lit-omni', x, y, R * 2.6);
    fxp('cfxr-explosion-smoke-2-solo-hdr', x, y - 20, R * 2.2);
    cel.burst(fx, x, y, 30, ['#ffd23f', '#ff7a2f', '#ffffff', '#5a4a4a'], { max: 440, rmax: 12 });
    rings.push({ x, y, R, t: 0 });
    for (const b of blocks) {
      if (b.dead || b.static) continue;
      const cx = clamp(x, b.x, b.x + b.w), cy = clamp(y, b.y, b.y + b.h);
      const d = Math.hypot(cx - x, cy - y);
      if (d > R) continue;
      const f = 1 - d / R;
      if (b.topple) endTopple(b);
      cause = 'boom';
      hurt(b, b.gob ? power * f * 1.1 : power * (0.35 + 0.65 * f));
      if (b.dead) continue;
      let dx = b.x + b.w / 2 - x, dy = b.y + b.h / 2 - y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      const imp = 560 * (0.3 + 0.7 * f) / Math.sqrt(b.m);
      b.vx = clamp(b.vx + dx * imp, -700, 700); b.vy = clamp(b.vy + dy * imp - 140 * f, -700, 700);
      if (b.h > b.w * 1.5 && f > 0.15 && Math.abs(dx) > 0.2) startTopple(b, Math.sign(dx));
    }
    for (const s of shots) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < R && d > 1) { s.vx += (s.x - x) / d * 300; s.vy += (s.y - y) / d * 300; }
    }
  }

  /* ---------- toppling (a tall block tips over its bottom corner and lands lying down) ---------- */
  function startTopple(b, dir) {
    if (b.topple || b.static || b.gob || b.dead || !dir || b.h <= b.w * 1.5) return;
    b.topple = { dir, t: 0, px: dir > 0 ? b.x + b.w : b.x, py: b.y + b.h, w0: b.w, h0: b.h };
    snd(b.mat === 'stone' ? 'sfx-pickaxe-stone' : 'door-squeak-wood', { vol: 0.3, rate: 0.7, max: 600 });
  }
  function endTopple(b) {
    const tp = b.topple; b.topple = null;
    const nw = tp.h0, nh = tp.w0;
    let nx = tp.dir > 0 ? tp.px : tp.px - nw, ny = tp.py - nh;
    nx = clamp(nx, -40, W + 40 - nw);
    for (let k = 0; k < 2; k++) {
      for (const c of blocks) {
        if (c === b || c.dead || c.topple) continue;
        const ox = Math.min(nx + nw, c.x + c.w) - Math.max(nx, c.x);
        if (ox <= 2) continue;
        if (c.y < ny + nh && c.y + c.h > ny && c.y > tp.py - tp.h0 - 1) ny = c.y - nh;
      }
    }
    b.x = nx; b.y = ny; b.w = nw; b.h = nh;
    b.vx = tp.dir * 150; b.vy = 380; b.tilt = 0; b.spin = 0;
    snd('door-close-heavy', { vol: 0.35, rate: rand(0.9, 1.2), max: 700 });
    cel.burst(fx, nx + nw / 2, ny + nh, 10, ['#d9b48a', '#a8703f', '#ffffff'], { max: 200, g: 600 });
  }

  /* ---------- block physics: gravity, AABB stacking, friction, slide-off and topple ---------- */
  function stepWorld(dt) {
    const sdt = dt / SUB;
    for (let s = 0; s < SUB; s++) {
      for (const b of blocks) {
        if (b.dead || b.static) continue;
        if (b.topple) { b.topple.t += sdt; if (b.topple.t >= TOPPLE_T) endTopple(b); continue; }
        b.vy = Math.min(b.vy + G * sdt, 1400);
        if (b.sup && b.slipT <= 0) {
          const rel = b.vx - b.supVx, f = FRICTION * sdt;
          b.vx = Math.abs(rel) <= f ? b.supVx : b.vx - Math.sign(rel) * f;
        }
        b.slipT -= sdt;
        b.x += b.vx * sdt; b.y += b.vy * sdt;
        if (b.x + b.w > CLIFF) { b.x = CLIFF - b.w; if (b.vx > 0) { impact(b, b.vx, 5); b.vx = -b.vx * 0.2; } }
      }
      resolve(sdt);
    }
    for (const b of blocks) {
      if (b.dead || b.static) continue;
      if (b.x + b.w < -60 || b.x > W + 60 || b.y > H + 40) { cause = 'out'; if (b.gob) destroy(b); else b.dead = true; }
    }
  }

  function resolve(sdt) {
    const live = blocks.filter(b => !b.dead && !b.topple);
    live.sort((a, b) => (b.y + b.h) - (a.y + a.h));
    for (const b of live) { b.sup = false; b.sMin = 1e9; b.sMax = -1e9; b.supVx = 0; }
    for (let it = 0; it < 3; it++) {
      for (let i = 0; i < live.length; i++) {
        const a = live[i];
        if (!a.static && a.y + a.h > GY) {
          const s = a.vy;
          a.y = GY - a.h;
          if (s > 0) { impact(a, s, 5); a.vy = 0; if (s > 260) landPuff(a, s); }
          a.sup = true; a.sMin = -1e9; a.sMax = 1e9; a.supVx = 0;
        }
        for (let j = i + 1; j < live.length; j++) {
          const c = live[j];
          if (a.static && c.static) continue;
          const ox = Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x);
          if (ox <= 0) continue;
          const oy = Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y);
          if (oy <= 0) continue;
          if (oy <= ox) vertical(a, c, oy, sdt); else horizontal(a, c, ox);
        }
      }
    }
    // overhang: a block whose middle is past its support slides off it (tall ones topple)
    for (const b of live) {
      b.over = 0;
      if (b.static || !b.sup || b.sMin < -1e8) continue;
      const cx = b.x + b.w / 2;
      const dir = cx < b.sMin - 1 ? -1 : cx > b.sMax + 1 ? 1 : 0;
      if (!dir) continue;
      b.over = dir;
      if (!b.gob && b.h > b.w * 1.5) startTopple(b, dir);
      else { b.vx += dir * 700 * sdt; b.slipT = 0.04; }
    }
  }

  function vertical(a, c, oy, sdt) {
    let up = a.y + a.h / 2 < c.y + c.h / 2 ? a : c, lo = up === a ? c : a;
    if (up.static) { const t = up; up = lo; lo = t; }   // never move a static rock
    if (up.static) return;
    if (lo.static || up.y + up.h / 2 <= lo.y + lo.h / 2) up.y -= oy; else up.y += oy;
    const rel = up.vy - lo.vy;
    if (rel > 0) {
      if (rel > IMPACT_MIN) { impact(up, rel, lo.static ? 5 : lo.m); impact(lo, rel, up.m); if (rel > 300) landPuff(up, rel); }
      if (lo.static) up.vy = 0;
      else { const v = (up.m * up.vy + lo.m * lo.vy) / (up.m + lo.m); up.vy = v; lo.vy = v; }
    }
    up.sup = true; up.supVx = lo.static ? 0 : lo.vx;
    up.sMin = Math.min(up.sMin, Math.max(up.x, lo.x)); up.sMax = Math.max(up.sMax, Math.min(up.x + up.w, lo.x + lo.w));
    // a goblin under a heavy load gets squashed
    if (lo.gob && !up.static && up.m >= 0.9 && grace <= 0) { cause = 'crush'; lo.hp -= up.m * 7 * sdt; lo.hitT = 0.05; if (lo.hp <= 0) destroy(lo); }
  }

  function horizontal(a, c, ox) {
    const l = a.x + a.w / 2 < c.x + c.w / 2 ? a : c, r = l === a ? c : a;
    const il = l.static ? 0 : 1 / l.m, ir = r.static ? 0 : 1 / r.m;
    if (il + ir === 0) return;
    l.x -= ox * il / (il + ir); r.x += ox * ir / (il + ir);
    const rel = l.vx - r.vx;
    if (rel <= 0) return;
    if (rel > IMPACT_MIN) { impact(l, rel, r.static ? 5 : r.m); impact(r, rel, l.static ? 5 : l.m); }
    const e = 0.1;
    if (l.static) r.vx = l.vx + e * rel;
    else if (r.static) l.vx = r.vx - e * rel;
    else {
      const p = l.m * l.vx + r.m * r.vx, mt = l.m + r.m;
      l.vx = (p - r.m * e * rel) / mt; r.vx = (p + l.m * e * rel) / mt;
    }
    // a hard shove high on a tall block tips it over
    if (rel > 160) {
      const midY = (Math.max(l.y, r.y) + Math.min(l.y + l.h, r.y + r.h)) / 2;
      if (!r.static && midY < r.y + r.h * 0.6) startTopple(r, 1);
      if (!l.static && midY < l.y + l.h * 0.6) startTopple(l, -1);
    }
  }

  function landPuff(b, s) {
    if (Math.random() < 0.5) cel.burst(fx, b.x + b.w / 2, b.y + b.h, 5, ['#e8d2b0', '#ffffff'], { max: 120, rmax: 6 });
    if (s > 380 && !b.gob) snd(b.mat === 'stone' ? 'sfx-pickaxe-stone' : b.mat === 'glass' ? 'crystal-ping-1' : 'sfx-axe-chop-wood', { vol: 0.22, rate: rand(0.8, 1.1), max: 400 });
  }

  /* ---------- shots ---------- */
  function newShot(kind, x, y, vx, vy) {
    const S = SHOT[kind];
    return { kind, x, y, vx, vy, r: S.r, m: S.m, ang: 0, age: 0, still: 0, alive: true, touch: false, trail: 0 };
  }
  function launchVel() {
    const len = Math.min(MAX_PULL, Math.hypot(pull.x, pull.y));
    const ang = clamp(Math.atan2(-pull.y, Math.abs(pull.x) < 1 ? 1 : Math.abs(pull.x)), -1.45, 0.35);
    const sp = VMAX * len / MAX_PULL;
    return { vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, k: len / MAX_PULL };
  }

  function fire() {
    const v = launchVel();
    if (v.k * MAX_PULL < MIN_PULL || ammo[sel] <= 0) { pop(LAUNCH.x + 120, LAUNCH.y - 30, { en: 'Pull further back!', tr: 'Daha geri çek!' }, '#ffffff', 22); return; }
    ammo[sel]--; shotsUsed++; statShots++;
    shots.push(newShot(sel, LAUNCH.x, LAUNCH.y, v.vx, v.vy));
    armV = 18 + 16 * v.k;
    setPhase('fly');
    A.sfx('bow-release-1', { vol: 0.6, rate: 0.8 });
    A.sfx('trailer-woosh', { vol: 0.4 + 0.2 * v.k, max: 900 });
    A.fx('cfxr-smoke-poof', LAUNCH.x, LAUNCH.y, 110);
    cel.burst(fx, LAUNCH.x, LAUNCH.y, 10, ['#ffffff', '#e8d2b0'], { max: 200 });
    if (sel === 'bomb') A.sfx('fire-crackling-short', { vol: 0.3, max: 900 });
  }

  function split(s) {
    s.alive = false;
    const base = Math.atan2(s.vy, s.vx), sp = Math.hypot(s.vx, s.vy) * 1.06;
    for (const da of [-0.24, 0, 0.24]) shots.push(newShot('shard', s.x, s.y, Math.cos(base + da) * sp, Math.sin(base + da) * sp));
    A.sfx('trailer-woosh-quick', { vol: 0.5, max: 600 });
    A.sfx('sfx-pickaxe-stone', { vol: 0.3, rate: 1.4, max: 400 });
    A.fx('cfxr-lines-poof', s.x, s.y, 130);
    cel.burst(fx, s.x, s.y, 12, ['#ffffff', '#c9b9a8'], { max: 220 });
    pop(s.x, s.y - 30, { en: 'SPLIT!', tr: 'BÖLÜN!' }, '#7df9ff', 26);
  }

  function hitBlock(s, b) {
    const cx = clamp(s.x, b.x, b.x + b.w), cy = clamp(s.y, b.y, b.y + b.h);
    const dx = s.x - cx, dy = s.y - cy, d2 = dx * dx + dy * dy;
    if (d2 >= s.r * s.r) return;
    let d = Math.sqrt(d2), nx, ny;
    if (d < 0.001) {
      const l = s.x - b.x, r = b.x + b.w - s.x, t = s.y - b.y, bt = b.y + b.h - s.y, m = Math.min(l, r, t, bt);
      if (m === l) { nx = -1; ny = 0; d = -l; } else if (m === r) { nx = 1; ny = 0; d = -r; } else if (m === t) { nx = 0; ny = -1; d = -t; } else { nx = 0; ny = 1; d = -bt; }
    } else { nx = dx / d; ny = dy / d; }
    s.x += nx * (s.r - d); s.y += ny * (s.r - d);
    s.touch = true;
    const vn = (s.vx - b.vx) * nx + (s.vy - b.vy) * ny;
    if (vn >= 0) return;
    const sp = -vn;
    if (s.kind === 'bomb' && sp > 60) { s.alive = false; boom(s.x - nx * 4, s.y - ny * 4, BOMB_R * blastK, BOMB_P * (1 + 0.8 * (blastK - 1))); return; }
    const ib = b.static ? 0 : 1 / b.m, is = 1 / s.m;
    const J = 1.2 * sp / (is + ib);
    cause = 'shot';
    if (sp > 70) hurt(b, sp * s.m * 0.032);
    const broke = b.dead, kS = broke ? 0.6 : 1;
    s.vx += nx * J * is * kS; s.vy += ny * J * is * kS;
    if (!broke && ib > 0) {
      const kb = 0.6, dvx = -nx * J * ib * kb;
      b.vx = clamp(b.vx + dvx, -650, 650); b.vy = clamp(b.vy - ny * J * ib * kb, -650, 650);
      if (Math.abs(nx) > 0.5 && cy < b.y + b.h * 0.55 && Math.abs(dvx) > 100) startTopple(b, Math.sign(dvx));
    }
    if (sp > 160 && !broke) {
      const name = b.mat === 'stone' || b.static ? 'sfx-pickaxe-stone' : b.mat === 'glass' ? 'crystal-ping-1' : 'sfx-axe-chop-wood';
      snd(name, { vol: Math.min(0.5, sp / 1600), rate: rand(0.9, 1.15), max: 500 });
      if (sp > 300) fxp(b.mat === 'stone' || b.static ? 'cfxr2-sparks-hit-omni' : 'cfxr3-hit-misc-f-smoke-only', cx, cy, 90);
      if (sp > 420) shake = Math.max(shake, 0.12);
    }
  }

  function stepShots(dt) {
    const sdt = dt / SUB;
    for (const s of shots.slice()) {
      if (!s.alive) continue;
      s.age += dt;
      for (let k = 0; k < SUB && s.alive; k++) {
        s.vy += G * sdt; s.x += s.vx * sdt; s.y += s.vy * sdt;
        if (s.x + s.r > CLIFF && s.y > CLIFF_TOP) { s.x = CLIFF - s.r; if (s.vx > 0) { s.vx = -s.vx * 0.25; snd('sfx-pickaxe-stone', { vol: 0.3, rate: 0.8, max: 400 }); } }
        s.ang += s.vx * sdt / s.r;
        if (s.y + s.r > GY) {
          if (s.kind === 'bomb') { s.alive = false; boom(s.x, GY - 8, BOMB_R * blastK, BOMB_P * (1 + 0.8 * (blastK - 1))); break; }
          s.y = GY - s.r;
          if (s.vy > 200) { snd('heavy-impacts', { vol: Math.min(0.4, s.vy / 2000), rate: 1.2, max: 500 }); cel.burst(fx, s.x, GY, 8, ['#e8d2b0', '#7ed957', '#ffffff'], { max: 160 }); }
          s.vy = s.vy > 60 ? -s.vy * 0.28 : 0;
          s.vx *= Math.pow(0.2, sdt);
          s.touch = true;
        }
        for (const b of blocks) { if (b.dead || b.topple) continue; hitBlock(s, b); if (!s.alive) break; }
      }
      if (!s.alive) continue;
      const sp = Math.hypot(s.vx, s.vy);
      s.still = s.touch && sp < 40 ? s.still + dt : 0;
      s.touch = false;
      s.trail -= dt;
      if (sp > 300 && s.trail <= 0) { s.trail = 0.035; fx.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.35, max: 0.35, r: s.r * 0.6, color: s.kind === 'bomb' ? '#ffb15c' : '#ffffff', line: 0 }); }
      if (s.still > 0.5 || s.age > 7 || s.x > W + 80 || s.x < -80 || s.y > H + 80) {
        s.alive = false;
        if (s.x > -20 && s.x < W + 20 && s.y < H) { fxp('cfxr-smoke-poof', s.x, s.y, 70); cel.burst(fx, s.x, s.y, 6, ['#c9b9a8', '#ffffff'], { max: 120 }); }
      }
    }
    shots = shots.filter(s => s.alive);
    for (let i = blasts.length - 1; i >= 0; i--) {
      const bl = blasts[i]; bl.t -= dt;
      if (bl.t <= 0) { blasts.splice(i, 1); boom(bl.x, bl.y, bl.R, bl.p); }
    }
  }

  function calm() {
    if (shots.length || blasts.length) return false;
    for (const b of blocks) if (!b.dead && !b.static && (b.topple || Math.abs(b.vx) > 14 || Math.abs(b.vy) > 30)) return false;
    return true;
  }

  /* ---------- phases ---------- */
  function autoSel() { if (ammo[sel] <= 0) sel = AMMO.find(k => ammo[k] > 0) || 'boulder'; }
  function choose(kind) {
    if (ammo[kind] <= 0) { A.sfx('sfx-wood-thud-error', { vol: 0.35, max: 500 }); return; }
    if (sel !== kind) { sel = kind; A.sfx('sfx-ui-click-soft', { vol: 0.5 }); }
  }

  function evaluate() {
    if (!goblinsAlive()) return cleared();
    if (shotsLeft() > 0) { autoSel(); return setPhase('aim'); }
    if (spares > 0) {
      spares--; saves++;
      ammo.boulder++; sel = 'boulder';
      say({ en: 'SPARE BOULDER!', tr: 'YEDEK KAYA!' }, '#7df9ff', 1.6);
      A.sfx('chest-opening', { vol: 0.5, max: 1200 });
      A.sfx('magic-chimes', { vol: 0.45, max: 1500 });
      A.fx('cfxr2-pickup-magic-stars', TRAY.x + TRAY.w / 2, TRAY.y + 30, 150);
      A.fx('cfxr4-teleporter-rings-upwards-hdr-purple', LAUNCH.x, LAUNCH.y + 20, 200);
      cel.burst(fx, LAUNCH.x, LAUNCH.y, 18, ['#7df9ff', '#ffffff', '#ffd23f'], { max: 260 });
      return setPhase('aim');
    }
    setPhase('lost');
    say({ en: 'OUT OF SHOTS!', tr: 'ATIŞ KALMADI!' }, '#ff6b5e', 1.8);
    A.sfx('sfx-wood-thud-error', { vol: 0.5 });
    A.sfx('monster-roar', { vol: 0.25, rate: 1.9, max: 900 });
  }

  function cleared() {
    setPhase('clear');
    clearTicks = shotsLeft(); tickT = 0.7; doneT = 0;
    const bonus = 300 + 100 * castle;
    A.addScore(bonus);
    loot(1, 760, 300);
    if (shotsUsed === 1) {
      A.addScore(500);
      say({ en: 'ONE-SHOT CASTLE! +500', tr: 'TEK ATIŞTA KALE! +500' }, '#ffe14d', 1.8);
    } else say({ en: `CASTLE CLEARED! +${bonus}`, tr: `KALE DÜŞTÜ! +${bonus}` }, '#ffe14d', 1.8);
    A.sfx('sfx-victory-trumpets', { vol: 0.45, max: 2400 });
    A.fx('cfxr3-hit-magical-stars-rainbow', 760, 300, 420);
  }

  function clearStep(dt) {
    if (clearTicks > 0) {
      tickT -= dt;
      if (tickT <= 0) {
        const k = AMMO.find(q => ammo[q] > 0);
        const i = AMMO.indexOf(k), sx = TRAY.x + 6 + i * TRAY.slot + TRAY.w / 2;
        ammo[k]--; clearTicks--; tickT = 0.32;
        A.addScore(250);
        loot(0.5, sx, TRAY.y);
        pop(sx + 20, TRAY.y - 30, { en: '+250 SPARE SHOT', tr: '+250 ARTAN ATIŞ' }, '#7df9ff', 22);
        A.sfx('ui-ping', { vol: 0.45, rate: 1 + 0.1 * (4 - clearTicks) });
        A.fx('cfxr2-pickup-magic-star', sx, TRAY.y + 26, 100);
      }
      return;
    }
    doneT += dt;
    if (doneT > 1.0) nextCastle(A);
  }

  /* ---------- input: drag back anywhere, release to launch; tap mid-air to split ---------- */
  function traySlot(x, y) {
    if (y < TRAY.y - 4 || y > TRAY.y + TRAY.h + 6 || x < TRAY.x || x > TRAY.x + 6 + AMMO.length * TRAY.slot) return -1;
    return clamp(Math.floor((x - TRAY.x - 6) / TRAY.slot), 0, AMMO.length - 1);
  }
  function down(x, y, api) {
    if (api.time < 0.15 || phase === 'intro' || phase === 'lost' || phase === 'clear') return;
    const slot = traySlot(x, y);
    if (slot >= 0) { if (!aiming) choose(AMMO[slot]); return; }
    const cl = shots.find(s => s.kind === 'cluster' && s.alive);
    if (cl) { split(cl); return; }
    if (phase === 'aim' && ammo[sel] > 0) {
      aiming = true; dragS = { x, y }; pull = { x: 0, y: 0 }; creak = 0;
      api.sfx('door-squeak-wood', { vol: 0.3, rate: 0.8, max: 600 });
    }
  }
  function move(x, y, api) {
    if (!aiming) return;
    let dx = x - dragS.x, dy = y - dragS.y;
    const l = Math.hypot(dx, dy);
    if (l > MAX_PULL) { dx *= MAX_PULL / l; dy *= MAX_PULL / l; }
    pull = { x: dx, y: dy };
    const step = Math.floor(Math.min(l, MAX_PULL) / MAX_PULL * 4);
    if (step > creak) { creak = step; api.sfx('door-squeak-wood', { vol: 0.18, rate: 0.8 + step * 0.15, max: 300 }); }
  }
  function up() {
    if (!aiming) return;
    aiming = false;
    fire();
  }
  function keyDown(code) {
    const k = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[code];
    if (k != null && !aiming) choose(AMMO[k]);
    if (code === 'Space') { const cl = shots.find(s => s.kind === 'cluster' && s.alive); if (cl) split(cl); }
  }

  /* ---------- update ---------- */
  function update(dt, api) {
    sndBudget = 4; fxBudget = 3;
    phaseT += dt; hintT += dt;
    shake = Math.max(0, shake - dt); grace = Math.max(0, grace - dt); flashT = Math.max(0, flashT - dt);
    if (aiming && !api.pointer.down) aiming = false;   // paused or lost focus mid-drag
    // catapult arm: follows the pull, then springs forward on release and hits the stop bar
    if (aiming) { armAng = ARM_REST - launchVel().k * 1.9; armV = 0; }
    else {
      armV += ((ARM_REST - armAng) * 240 - armV * 13) * dt;
      armAng += armV * dt;
      if (armAng > ARM_STOP) { armAng = ARM_STOP; if (armV > 4) api.sfx('door-close-heavy', { vol: 0.25, rate: 1.3, max: 400 }); armV = -armV * 0.3; }
    }
    for (const c of clouds) { c.x += c.v * dt; if (c.x > W + 120) c.x = -120; }
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    if (phase === 'intro') {
      if (announce) {
        announce = false;
        say({ en: `CASTLE ${castle}`, tr: `KALE ${castle}` }, '#ffffff', 1.4);
        api.sfx('trailer-taiko', { vol: 0.35, max: 1400 });
        api.sfx('trailer-woosh', { vol: 0.3, max: 900 });
      }
      if (phaseT >= INTRO_T) { setPhase('aim'); grace = 0.3; oldBlocks = []; }
      visuals(dt);
      return;
    }
    stepWorld(dt);
    stepShots(dt);
    const alive = goblinsAlive();
    if (phase === 'aim') { if (!alive) cleared(); }
    else if (phase === 'fly') { if (!shots.length) setPhase('settle'); }
    else if (phase === 'settle') {
      restT = calm() ? restT + dt : 0;
      if ((restT > 0.35 && phaseT > 0.5) || phaseT > 4.5 || (!alive && phaseT > 0.9 && !blasts.length)) evaluate();
    } else if (phase === 'clear') clearStep(dt);
    else if (phase === 'lost') { if (phaseT > 1.8) api.end(); }
    visuals(dt);
  }

  function visuals(dt) {
    for (const b of blocks) {
      if (b.dead) continue;
      b.hitT = Math.max(0, b.hitT - dt); b.wob = Math.max(0, b.wob - dt * 0.8);
      if (b.static || b.topple) continue;
      if (!b.sup) b.tilt = clamp(b.tilt + b.spin * dt, -0.6, 0.6);
      else { b.tilt += (b.over * 0.28 - b.tilt) * Math.min(1, dt * 12); b.spin = b.over * 2.2; }
      if (b.gob) { b.gob.blink -= dt; if (b.gob.blink < -0.12) b.gob.blink = rand(1.5, 4); }
    }
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.life -= dt;
      if (d.life <= 0) { debris.splice(i, 1); continue; }
      d.vy += G * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.ang += d.va * dt;
      if (d.y > GY - d.h / 2) { d.y = GY - d.h / 2; d.vy *= -0.35; d.vx *= 0.7; d.va *= 0.6; }
    }
    for (let i = coinsFly.length - 1; i >= 0; i--) {
      const c = coinsFly[i];
      c.t += dt * 1.6;
      if (c.t >= 1) { coinsFly.splice(i, 1); snd('item-pickup', { vol: 0.3, rate: rand(1.1, 1.4), max: 400 }); continue; }
    }
    for (let i = pops.length - 1; i >= 0; i--) { pops[i].t -= dt; if (pops[i].t <= 0) pops.splice(i, 1); }
    for (let i = rings.length - 1; i >= 0; i--) { rings[i].t += dt; if (rings[i].t > 0.4) rings.splice(i, 1); }
  }

  /* ---------- drawing ---------- */
  function drawBackground(ctx, api) {
    cel.sky(ctx, '#62c4ff', '#ffe9b8');
    cel.circle(ctx, 390, 118, 44, '#ffe066', { line: 5, depth: 8, shade: '#ffc233' });
    cel.gloss(ctx, 376, 102, 12, 7, 0.6);
    for (const c of clouds) cel.cloud(ctx, c.x, c.y, c.s, '#ffffff');
    const e = phase === 'intro' && api.state !== 'menu' ? ease(clamp(phaseT / 0.85, 0, 1)) : 1;
    const trav = castle - 1 + e;
    // far mountains
    const mo = (trav * 90) % 480;
    cel.shape(ctx, c => {
      c.moveTo(-10, 440);
      for (let i = -1; i < 4; i++) {
        const x = i * 480 - mo;
        c.lineTo(x + 60, 330); c.lineTo(x + 150, 250); c.lineTo(x + 230, 320); c.lineTo(x + 320, 270); c.lineTo(x + 420, 360); c.lineTo(x + 480, 330);
      }
      c.lineTo(W + 10, 440); c.closePath();
    }, '#9fb3e6', { line: 5, depth: 10, shade: '#7f93cc' });
    for (let i = -1; i < 4; i++) {
      const x = i * 480 - mo;
      cel.poly(ctx, [[x + 128, 266], [x + 150, 250], [x + 174, 268], [x + 160, 276], [x + 148, 268], [x + 138, 276]], '#ffffff', { line: 4, depth: 0 });
    }
    // near hills with trees
    const ho = (trav * 260) % 360;
    for (let i = -1; i < 5; i++) {
      const x = i * 360 - ho;
      cel.ellipse(ctx, x + 180, GY + 30, 230, 110, 0, '#8fd65f', { line: 5, depth: 12, shade: '#6cb447' });
      for (const t of [[x + 120, GY - 66], [x + 250, GY - 52]]) {
        cel.rect(ctx, t[0] - 5, t[1], 10, 26, '#8b5a2b', { line: 4, depth: 3 });
        cel.circle(ctx, t[0], t[1] - 10, 24, '#4fae4a', { line: 4, depth: 7, shade: '#3a8a3a' });
      }
    }
    // the cliff behind the castle stops anything knocked to the right
    cel.shape(ctx, c => { c.moveTo(CLIFF, GY); c.lineTo(CLIFF - 4, CLIFF_TOP + 60); c.lineTo(CLIFF + 6, CLIFF_TOP + 10); c.lineTo(CLIFF + 2, CLIFF_TOP); c.lineTo(W + 20, CLIFF_TOP - 6); c.lineTo(W + 20, GY); c.closePath(); }, '#9a8b7f', { line: 5, depth: 8, shade: '#75685e' });
    cel.rect(ctx, CLIFF - 4, CLIFF_TOP - 10, W - CLIFF + 30, 16, '#7ed957', { line: 4, depth: 4, shade: '#5bb83a' }, 7);
    // ground
    cel.rect(ctx, -20, GY, W + 40, H - GY + 20, '#a8703f', { line: 5, depth: 0 });
    ctx.fillStyle = '#93602f';
    for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.ellipse((i * 137 + 40) % W, GY + 34 + (i % 3) * 16, 12, 6, 0, 0, Math.PI * 2); ctx.fill(); }
    cel.rect(ctx, -20, GY - 4, W + 40, 16, '#7ed957', { line: 4, depth: 5, shade: '#5bb83a' }, 6);
  }

  function drawBox(ctx, b, x, y) {
    const w = b.w, h = b.h;
    switch (b.mat) {
      case 'wood':
        cel.rect(ctx, x, y, w, h, '#e0a05a', { line: 4, depth: 5, shade: '#b4733a' }, 3);
        ctx.save(); ctx.strokeStyle = '#b4733a'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.beginPath();
        if (w >= h) { ctx.moveTo(x + 7, y + h * 0.4); ctx.lineTo(x + w * 0.6, y + h * 0.4); ctx.moveTo(x + w * 0.35, y + h * 0.72); ctx.lineTo(x + w - 7, y + h * 0.72); }
        else { ctx.moveTo(x + w * 0.4, y + 7); ctx.lineTo(x + w * 0.4, y + h * 0.6); ctx.moveTo(x + w * 0.7, y + h * 0.35); ctx.lineTo(x + w * 0.7, y + h - 7); }
        ctx.stroke(); ctx.restore();
        if (w > 15 && h > 15) { ctx.fillStyle = '#5b3b22'; for (const [px, py] of [[x + 5, y + 5], [x + w - 5, y + 5], [x + 5, y + h - 5], [x + w - 5, y + h - 5]]) { ctx.beginPath(); ctx.arc(px, py, 1.8, 0, 7); ctx.fill(); } }
        break;
      case 'stone':
        cel.rect(ctx, x, y, w, h, '#b3bdd0', { line: 4, depth: 6, shade: '#7f8aa3' }, 3);
        ctx.save(); ctx.strokeStyle = 'rgba(26,16,48,0.45)'; ctx.lineWidth = 2.5; ctx.beginPath();
        if (w >= h) for (let sx = x + 34; sx < x + w - 10; sx += 34) { ctx.moveTo(sx, y + 3); ctx.lineTo(sx, y + h - 3); }
        else for (let sy = y + 28; sy < y + h - 8; sy += 28) { ctx.moveTo(x + 3, sy); ctx.lineTo(x + w - 3, sy); }
        ctx.stroke(); ctx.restore();
        break;
      case 'glass':
        ctx.save(); ctx.globalAlpha = 0.9;
        cel.rect(ctx, x, y, w, h, '#c4f5ff', { line: 3.5, depth: 4, shade: '#86d6f0' }, 3);
        ctx.restore();
        ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath();
        const m = Math.min(w, h);
        ctx.moveTo(x + 5, y + m * 0.6); ctx.lineTo(x + m * 0.6, y + 5);
        ctx.moveTo(x + w - m * 0.55, y + h - 5); ctx.lineTo(x + w - 5, y + h - m * 0.55);
        ctx.stroke(); ctx.restore();
        break;
      case 'chest':
        cel.rect(ctx, x, y, w, h, '#b86b34', { line: 4, depth: 5, shade: '#8a4a22' }, 4);
        cel.rect(ctx, x, y, w, h * 0.38, '#cf7d3e', { line: 3.5, depth: 0 }, 4);
        cel.rect(ctx, x + w * 0.18, y, 5, h, '#ffd23f', { line: 2.5, depth: 0 });
        cel.rect(ctx, x + w * 0.82 - 5, y, 5, h, '#ffd23f', { line: 2.5, depth: 0 });
        cel.rect(ctx, x + w / 2 - 4, y + h * 0.3, 8, 9, '#ffd23f', { line: 2.5, depth: 0 }, 2);
        if (Math.sin(A.time * 3 + b.seed) > 0.6) cel.star(ctx, x + w - 3, y + 2, 6, 2.5, 4, '#fff6a8', { line: 2, depth: 0 });
        break;
      case 'keg':
        cel.rect(ctx, x, y, w, h, '#c0763a', { line: 4, depth: 5, shade: '#8f5226' }, Math.min(w, h) * 0.4);
        cel.rect(ctx, x - 1, y + h * 0.2, w + 2, 4, '#5b4636', { line: 2, depth: 0 });
        cel.rect(ctx, x - 1, y + h * 0.75, w + 2, 4, '#5b4636', { line: 2, depth: 0 });
        cel.circle(ctx, x + w / 2, y + h * 0.5, Math.min(w, h) * 0.24, '#ff4d4d', { line: 2.5, depth: 0 });
        cel.text(ctx, '!', x + w / 2, y + h * 0.52, Math.min(w, h) * 0.42, '#ffffff', { line: 2 });
        cel.line(ctx, x + w / 2, y, x + w / 2 + 4, y - 7, '#c9a66b', 2);
        cel.star(ctx, x + w / 2 + 4, y - 8, 5, 2, 5, '#ffd23f', { line: 1.5, depth: 0 }, A.time * 9);
        break;
      case 'rock':
        cel.rect(ctx, x, y + 4, w, h + 6, '#9a8b7f', { line: 5, depth: 9, shade: '#75685e' }, 12);
        cel.rect(ctx, x - 4, y - 2, w + 8, 14, '#7ed957', { line: 4, depth: 4, shade: '#5bb83a' }, 7);
        break;
    }
    // cracks show the damage
    const k = b.hp / b.max;
    if (k < 0.7 && b.mat !== 'rock') {
      ctx.save(); ctx.strokeStyle = 'rgba(26,16,48,0.75)'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath();
      const n = k < 0.35 ? 3 : k < 0.55 ? 2 : 1;
      for (let i = 0; i < n; i++) { const p = b.cracks[i]; ctx.moveTo(x + p[0][0] * w, y + p[0][1] * h); for (let j = 1; j < p.length; j++) ctx.lineTo(x + p[j][0] * w, y + p[j][1] * h); }
      ctx.stroke(); ctx.restore();
    }
    if (b.hitT > 0) { ctx.save(); ctx.globalAlpha = b.hitT * 5; ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, w, h); ctx.restore(); }
    if (b.flag) {
      cel.line(ctx, x + w / 2, y, x + w / 2, y - 38, '#5b3b22', 3);
      const wv = Math.sin(A.time * 5 + b.seed) * 3;
      cel.poly(ctx, [[x + w / 2 + 2, y - 38], [x + w / 2 + 30, y - 31 + wv], [x + w / 2 + 2, y - 22]], '#58c13a', { line: 3, depth: 3 });
      cel.circle(ctx, x + w / 2 + 12, y - 30 + wv * 0.4, 3.5, '#ffe14d', { line: 2, depth: 0 });
    }
  }

  function drawGoblin(ctx, b, x, y, api) {
    const g = b.gob, s = g.cap ? 1.14 : 1, cx = x + b.w / 2, by = y + b.h;
    const near = shots.some(q => Math.hypot(q.x - cx, q.y - by) < 240);
    const lost = phase === 'lost';
    const hop = lost ? -Math.abs(Math.sin(api.time * 9 + b.seed)) * 8 : 0;
    const bob = Math.sin(api.time * 4 + b.seed) * 1.2 + hop;
    const tgt = shots[0] || { x: LAUNCH.x, y: LAUNCH.y };
    const lx = clamp((tgt.x - cx) / 260, -1, 1) * 1.7, ly = clamp((tgt.y - by) / 260, -1, 1) * 1.2;
    // spear
    cel.line(ctx, cx + 13 * s, by - 4 + hop, cx + 15 * s, by - 40 * s + hop, '#8b5a2b', 2.5);
    cel.poly(ctx, [[cx + 15 * s, by - 50 * s + hop], [cx + 19 * s, by - 40 * s + hop], [cx + 11 * s, by - 40 * s + hop]], '#d9dfeb', { line: 2.5, depth: 0 });
    // feet and tunic
    cel.ellipse(ctx, cx - 6 * s, by - 3 + hop, 6 * s, 3.5 * s, 0, '#5b3b22', { line: 2.5, depth: 0 });
    cel.ellipse(ctx, cx + 6 * s, by - 3 + hop, 6 * s, 3.5 * s, 0, '#5b3b22', { line: 2.5, depth: 0 });
    cel.rect(ctx, cx - 10 * s, by - 19 * s + bob * 0.4, 20 * s, 15 * s, g.cap ? '#c23b3b' : '#7182a8', { line: 3, depth: 4 }, 5);
    cel.rect(ctx, cx - 10 * s, by - 9 * s + bob * 0.4, 20 * s, 3.5, '#5b3b22', { line: 0, depth: 0 });
    cel.circle(ctx, cx + 11 * s, by - 13 * s + bob * 0.4, 4 * s, '#86dc56', { line: 2.5, depth: 0 });
    // shield
    cel.shape(ctx, c => { const sx = cx - 12 * s, sy = by - 18 * s + bob * 0.4; c.moveTo(sx - 6, sy); c.lineTo(sx + 6, sy); c.lineTo(sx + 6, sy + 8); c.quadraticCurveTo(sx, sy + 15, sx - 6, sy + 8); c.closePath(); }, g.cap ? '#ffd23f' : '#c0763a', { line: 2.5, depth: 2 });
    // head with big pointy ears
    const hy = by - 27 * s + bob;
    cel.poly(ctx, [[cx - 7 * s, hy - 3], [cx - 21 * s, hy - 10 * s], [cx - 8 * s, hy + 5]], '#7bd34f', { line: 3, depth: 2, shade: '#5fae3c' });
    cel.poly(ctx, [[cx + 7 * s, hy - 3], [cx + 21 * s, hy - 10 * s], [cx + 8 * s, hy + 5]], '#7bd34f', { line: 3, depth: 2, shade: '#5fae3c' });
    cel.circle(ctx, cx, hy, 10.5 * s, '#86dc56', { line: 3, depth: 4, shade: '#5fae3c' });
    // eyes (blink) and angry brows
    const er = near ? 3.8 : 3.2;
    if (g.blink > 0) {
      for (const ex of [-4, 4]) { cel.circle(ctx, cx + ex * s, hy + 1, er, '#ffffff', { line: 2, depth: 0 }); ctx.fillStyle = cel.INK; ctx.beginPath(); ctx.arc(cx + ex * s + lx, hy + 1 + ly, 1.7, 0, 7); ctx.fill(); }
    } else { ctx.save(); ctx.strokeStyle = cel.INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 7 * s, hy + 1); ctx.lineTo(cx - 1.5 * s, hy + 1); ctx.moveTo(cx + 1.5 * s, hy + 1); ctx.lineTo(cx + 7 * s, hy + 1); ctx.stroke(); ctx.restore(); }
    ctx.save(); ctx.strokeStyle = cel.INK; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.beginPath();
    const brow = near ? -1.5 : 0;
    ctx.moveTo(cx - 7.5 * s, hy - 4 + brow); ctx.lineTo(cx - 1.5 * s, hy - 2.5); ctx.moveTo(cx + 7.5 * s, hy - 4 + brow); ctx.lineTo(cx + 1.5 * s, hy - 2.5);
    ctx.stroke();
    // mouth: a toothy grin, an "O" when a rock is coming, a cackle when you run out of shots
    if (near) { ctx.fillStyle = '#5a1630'; ctx.beginPath(); ctx.ellipse(cx, hy + 6.5, 2.6, 3, 0, 0, 7); ctx.fill(); }
    else {
      ctx.beginPath(); ctx.moveTo(cx - 5 * s, hy + 5); ctx.quadraticCurveTo(cx, hy + (lost ? 11 : 8.5), cx + 5 * s, hy + 5); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(cx + 1, hy + 5.5, 2.4, 2.6);
    }
    ctx.restore();
    // helmet with a nose guard and a plume
    cel.shape(ctx, c => { c.moveTo(cx - 12 * s, hy - 2 * s); c.arc(cx, hy - 2 * s, 12 * s, Math.PI, 0); c.closePath(); }, g.cap ? '#ffd23f' : '#b9c3d6', { line: 3, depth: 3, shade: g.cap ? '#e0a400' : '#8a95ab' });
    cel.rect(ctx, cx - 1.6, hy - 4 * s, 3.2, 7, g.cap ? '#ffd23f' : '#b9c3d6', { line: 2, depth: 0 });
    cel.ellipse(ctx, cx + 2 * s, hy - 15 * s, 4 * s, (g.cap ? 8 : 6) * s, 0.5, g.cap ? '#b44cff' : '#ff4d5e', { line: 2.5, depth: 2 });
  }

  function drawBlock(ctx, b, ox, api) {
    ctx.save();
    if (b.topple) {
      const tp = b.topple, k = clamp(tp.t / TOPPLE_T, 0, 1), a = tp.dir * Math.PI / 2 * k * k;
      ctx.translate(tp.px + ox, tp.py); ctx.rotate(a);
      drawBox(ctx, b, b.x - tp.px, b.y - tp.py);
    } else {
      const r = b.tilt + Math.sin(api.time * 32 + b.seed) * b.wob * 0.35;
      ctx.translate(b.x + b.w / 2 + ox, b.y + b.h / 2);
      if (r) ctx.rotate(r);
      if (b.gob) drawGoblin(ctx, b, -b.w / 2, -b.h / 2, api);
      else drawBox(ctx, b, -b.w / 2, -b.h / 2);
    }
    ctx.restore();
  }

  function drawAmmo(ctx, kind, x, y, r, ang) {
    if (kind === 'bomb') {
      cel.circle(ctx, x, y, r, '#2b2238', { line: 4, depth: 5, shade: '#160f22' });
      cel.gloss(ctx, x - r * 0.35, y - r * 0.4, r * 0.3, r * 0.17, 0.7);
      cel.rect(ctx, x + r * 0.3, y - r * 1.05, r * 0.5, r * 0.4, '#8a8fa8', { line: 2.5, depth: 0 }, 2);
      cel.line(ctx, x + r * 0.55, y - r * 1.05, x + r * 0.9, y - r * 1.5, '#c9a66b', 2.5);
      cel.star(ctx, x + r * 0.95, y - r * 1.6, r * 0.5, r * 0.22, 5, '#ffd23f', { line: 2, depth: 0 }, performance.now() / 90);
      return;
    }
    if (kind === 'cluster') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang || 0);
      const q = r * 0.55;
      for (const [px, py] of [[-q * 0.9, q * 0.55], [q * 0.9, q * 0.55], [0, -q * 0.85]]) cel.circle(ctx, px, py, q, '#a3c7d8', { line: 3, depth: 3, shade: '#7799aa' });
      ctx.strokeStyle = '#c9a66b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, q * 0.85, 0, 7); ctx.stroke();
      ctx.restore();
      return;
    }
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang || 0);
    cel.circle(ctx, 0, 0, r, kind === 'shard' ? '#a3c7d8' : '#a39486', { line: kind === 'shard' ? 3 : 4, depth: r * 0.35, shade: kind === 'shard' ? '#7799aa' : '#7c6e62' });
    ctx.fillStyle = 'rgba(26,16,48,0.35)';
    ctx.beginPath(); ctx.arc(r * 0.3, -r * 0.2, r * 0.2, 0, 7); ctx.arc(-r * 0.35, r * 0.3, r * 0.15, 0, 7); ctx.fill();
    ctx.restore();
    cel.gloss(ctx, x - r * 0.35, y - r * 0.4, r * 0.28, r * 0.15, 0.55);
  }

  function drawCatapult(ctx, api) {
    // A-frame with the padded stop bar
    cel.line(ctx, 118, GY - 40, 176, GY - 106, '#b87437', 9);
    cel.line(ctx, 206, GY - 40, 176, GY - 106, '#b87437', 9);
    cel.circle(ctx, 176, GY - 106, 8, '#c23b3b', { line: 3, depth: 2 });
    // arm
    ctx.save(); ctx.translate(PIV.x, PIV.y); ctx.rotate(armAng);
    cel.rect(ctx, -14, -7, ARM + 10, 14, '#c98444', { line: 4, depth: 4, shade: '#9a5e2c' }, 6);
    cel.rect(ctx, 30, -8, 6, 16, '#5b4636', { line: 2, depth: 0 });
    ctx.restore();
    const bx = PIV.x + Math.cos(armAng) * ARM, by = PIV.y + Math.sin(armAng) * ARM;
    // bucket
    ctx.save(); ctx.translate(bx, by); ctx.rotate(armAng + Math.PI / 2);
    cel.shape(ctx, c => { c.moveTo(-20, -4); c.lineTo(20, -4); c.quadraticCurveTo(18, 18, 0, 18); c.quadraticCurveTo(-18, 18, -20, -4); c.closePath(); }, '#8b5226', { line: 4, depth: 4 });
    ctx.restore();
    // ammo in the bucket
    if ((phase === 'aim' || aiming) && ammo[sel] > 0) drawAmmo(ctx, sel, bx, by - 4, SHOT[sel].r, 0);
    // base, torsion rope coil, wheels
    cel.poly(ctx, [[92, GY - 48], [214, GY - 48], [226, GY - 26], [80, GY - 26]], '#a8662f', { line: 5, depth: 5, shade: '#7e4a22' });
    const tens = aiming ? launchVel().k : 0;
    cel.circle(ctx, PIV.x, PIV.y, 14, AG.mixHex('#e8c27a', '#ff6b4a', tens), { line: 4, depth: 4 });
    ctx.save(); ctx.strokeStyle = cel.INK; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = -1; i <= 1; i++) { ctx.moveTo(PIV.x - 10, PIV.y + i * 6 - 3); ctx.lineTo(PIV.x + 10, PIV.y + i * 6 + 3); }
    ctx.stroke(); ctx.restore();
    for (const wx of [106, 200]) {
      cel.circle(ctx, wx, GY - 16, 17, '#8b5226', { line: 4, depth: 4 });
      ctx.save(); ctx.strokeStyle = cel.INK; ctx.lineWidth = 3; ctx.beginPath();
      for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + 0.3; ctx.moveTo(wx + Math.cos(a) * 13, GY - 16 + Math.sin(a) * 13); ctx.lineTo(wx - Math.cos(a) * 13, GY - 16 - Math.sin(a) * 13); }
      ctx.stroke(); ctx.restore();
      cel.circle(ctx, wx, GY - 16, 4.5, '#5b4636', { line: 2.5, depth: 0 });
    }
    // our pennant
    cel.line(ctx, 90, GY - 48, 90, GY - 96, '#5b3b22', 3);
    const wv = Math.sin(api.time * 5) * 3;
    cel.poly(ctx, [[92, GY - 96], [122, GY - 88 + wv], [92, GY - 78]], '#2d9cdb', { line: 3, depth: 3 });
  }

  function drawPreview(ctx) {
    const v = launchVel();
    let x = LAUNCH.x, y = LAUNCH.y, vx = v.vx, vy = v.vy;
    const pts = [];
    let hit = null;
    for (let i = 0; i < 28 && !hit; i++) {
      for (let k = 0; k < 3; k++) {
        vy += G * 0.015; x += vx * 0.015; y += vy * 0.015;
        if (y > GY - 6) { hit = [x, GY - 6]; break; }
        for (const b of blocks) if (!b.dead && x > b.x - 6 && x < b.x + b.w + 6 && y > b.y - 6 && y < b.y + b.h + 6) { hit = [x, y]; break; }
        if (hit) break;
      }
      if (x > W + 20) break;
      if (!hit) pts.push([x, y]);
    }
    ctx.save();
    pts.forEach(([px, py], i) => {
      ctx.globalAlpha = 1 - i / 34;
      cel.circle(ctx, px, py, i % 2 ? 4 : 5.5, i % 2 ? '#ffe14d' : '#ffffff', { line: 2.5, depth: 0 });
    });
    ctx.restore();
    if (hit) {
      ctx.save(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(hit[0], hit[1], sel === 'bomb' ? BOMB_R * blastK * 0.5 : 16, 0, 7); ctx.stroke(); ctx.restore();
    }
    // power meter by the catapult
    cel.rect(ctx, 28, GY - 168, 26, 112, '#2b2050', { line: 4, depth: 0 }, 10);
    const ph = 104 * v.k;
    if (ph > 2) cel.rect(ctx, 32, GY - 60 - ph, 18, ph, AG.mixHex('#5de2a5', '#ff5a5a', v.k), { line: 0, depth: 4 }, 7);
  }

  function drawTray(ctx, api) {
    cel.rect(ctx, TRAY.x, TRAY.y, AMMO.length * TRAY.slot + 10, TRAY.h + 4, '#6b4226', { line: 4, depth: 5, shade: '#4e2f1a' }, 14);
    AMMO.forEach((k, i) => {
      const x = TRAY.x + 6 + i * TRAY.slot, y = TRAY.y + 4, n = ammo[k], on = sel === k && n > 0;
      ctx.save(); if (!n) ctx.globalAlpha = 0.4;
      cel.rect(ctx, x, y, TRAY.w, TRAY.h - 6, on ? '#ffd23f' : '#f2d7b0', { line: 4, depth: 4, shade: on ? '#e0a400' : '#c9a77c' }, 12);
      const bob = on ? Math.sin(api.time * 6) * 2 : 0;
      drawAmmo(ctx, k, x + 28, y + 29 + bob, 15, 0);
      cel.text(ctx, `${n}`, x + TRAY.w - 14, y + TRAY.h - 20, 22, '#ffffff', { line: 5 });
      ctx.restore();
    });
    // spare boulders (second chance) waiting by the tray
    for (let i = 0; i < spares; i++) {
      const x = TRAY.x + AMMO.length * TRAY.slot + 34 + i * 40, y = TRAY.y + 34;
      drawAmmo(ctx, 'boulder', x, y, 13, 0);
      cel.circle(ctx, x + 10, y - 11, 8, '#7df9ff', { line: 2.5, depth: 0 });
      cel.text(ctx, '+', x + 10, y - 11, 14, '#ffffff', { line: 3 });
    }
  }

  function draw(ctx, api) {
    if (!blocks) return;
    drawBackground(ctx, api);
    const sh = shake > 0 ? shake * 22 : 0;
    ctx.save();
    if (sh) ctx.translate(rand(-sh, sh), rand(-sh, sh));
    const intro = phase === 'intro' && api.state !== 'menu';
    const e = intro ? ease(clamp(phaseT / 0.85, 0, 1)) : 1;
    if (intro && oldBlocks.length) {
      ctx.save(); ctx.globalAlpha = 1 - e;
      for (const b of oldBlocks) drawBlock(ctx, b, -e * 260, api);
      ctx.restore();
    }
    const ox = (1 - e) * (W - 420);
    for (const b of blocks) if (!b.dead && !b.gob) drawBlock(ctx, b, ox, api);
    for (const b of blocks) if (!b.dead && b.gob) drawBlock(ctx, b, ox, api);
    drawCatapult(ctx, api);
    for (const s of shots) drawAmmo(ctx, s.kind, s.x, s.y, s.r, s.ang);
    for (const d of debris) {
      ctx.save(); ctx.globalAlpha = clamp(d.life / 0.4, 0, 1); ctx.translate(d.x, d.y); ctx.rotate(d.ang);
      if (d.kind === 'helmet') {
        cel.shape(ctx, c => { c.moveTo(-12, 4); c.arc(0, 4, 12, Math.PI, 0); c.closePath(); }, d.cap ? '#ffd23f' : '#b9c3d6', { line: 3, depth: 3 });
        cel.ellipse(ctx, 2, -10, 4, 6, 0.5, d.cap ? '#b44cff' : '#ff4d5e', { line: 2.5, depth: 0 });
      } else {
        ctx.save(); if (d.glass) ctx.globalAlpha *= 0.85;
        cel.rect(ctx, -d.w / 2, -d.h / 2, d.w, d.h, d.color, { line: 3, depth: 0 }, 2);
        ctx.restore();
      }
      ctx.restore();
    }
    for (const r of rings) {
      ctx.save(); ctx.globalAlpha = 1 - r.t / 0.4; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8 * (1 - r.t / 0.4) + 2;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.R * (0.3 + r.t / 0.4 * 0.8), 0, 7); ctx.stroke(); ctx.restore();
    }
    cel.particles(ctx, fx, 1 / 60);
    if (aiming) drawPreview(ctx);
    ctx.restore();
    if (flashT > 0) { ctx.save(); ctx.globalAlpha = flashT * 2.5; ctx.fillStyle = '#fff7d6'; ctx.fillRect(0, 0, W, H); ctx.restore(); }

    // a shot above the top of the screen
    for (const s of shots) if (s.y < -s.r) {
      const x = clamp(s.x, 30, W - 30);
      cel.poly(ctx, [[x, 72], [x - 12, 92], [x + 12, 92]], '#ffffff', { line: 3, depth: 0 });
    }
    for (const p of pops) {
      ctx.save(); ctx.globalAlpha = clamp(p.t * 2.5, 0, 1);
      cel.text(ctx, typeof p.text === 'string' ? p.text : api.t(p.text), p.x, p.y - (1.1 - p.t) * 40, p.size, p.color);
      ctx.restore();
    }
    // coins fly to the payout pill
    ctx.save(); ctx.font = `30px ${cel.FONT}`;
    coinHud.x = 16 + ctx.measureText(`${api.ui('score')}: ${api.score}`).width + 40 + 10 + 24;
    ctx.restore();
    for (const c of coinsFly) {
      if (c.t < 0) continue;
      const t = ease(c.t), x = lerp(c.sx, coinHud.x, t), y = lerp(c.sy, coinHud.y, t) - Math.sin(t * Math.PI) * 120;
      cel.circle(ctx, x, y, 10, '#ffd23f', { line: 3, depth: 3, shade: '#e0a400' });
      cel.circle(ctx, x, y, 4.5, '#ffe680', { line: 1.5, depth: 0 });
    }

    if (api.state === 'menu') return;
    drawTray(ctx, api);
    // castle and goblins left
    cel.rect(ctx, W / 2 - 84, 16, 168, 44, '#ffffff', { line: 4, depth: 5 }, 22);
    cel.text(ctx, api.t({ en: `CASTLE ${castle}`, tr: `KALE ${castle}` }), W / 2, 39, 26, '#6b4226');
    const gl = goblinsAlive();
    cel.rect(ctx, W - 146, 16, 130, 46, '#ffffff', { line: 4, depth: 5 }, 22);
    cel.circle(ctx, W - 112, 39, 13, '#86dc56', { line: 3, depth: 3, shade: '#5fae3c' });
    cel.poly(ctx, [[W - 122, 36], [W - 138, 28], [W - 122, 43]], '#7bd34f', { line: 2.5, depth: 0 });
    cel.poly(ctx, [[W - 102, 36], [W - 86, 28], [W - 102, 43]], '#7bd34f', { line: 2.5, depth: 0 });
    cel.shape(ctx, c => { c.moveTo(W - 126, 35); c.arc(W - 112, 35, 14, Math.PI, 0); c.closePath(); }, '#b9c3d6', { line: 3, depth: 2 });
    cel.text(ctx, `× ${gl}`, W - 52, 40, 26, gl ? '#ff6b5e' : '#5de2a5');

    // hints
    const touch = api.pointer.type !== 'mouse';
    if (phase === 'aim' && statShots === 0 && !aiming && castle === 1) {
      const k = (hintT % 1.6) / 1.2, t = ease(clamp(k, 0, 1));
      const hx = lerp(LAUNCH.x + 40, LAUNCH.x - 60, t), hy = lerp(LAUNCH.y + 10, LAUNCH.y + 80, t);
      ctx.save(); ctx.globalAlpha = k > 1 ? 0 : 0.9;
      cel.circle(ctx, hx, hy, 15, '#ffffff', { line: 4, depth: 0 });
      ctx.restore();
      cel.text(ctx, api.t({ en: 'Drag back anywhere, then let go!', tr: 'Herhangi bir yerden geri sürükle, sonra bırak!' }), W / 2, 176 + Math.sin(api.time * 4) * 4, 28, '#ffffff');
    }
    const cl = shots.find(s => s.kind === 'cluster');
    if (cl && cl.age > 0.08) cel.text(ctx, api.t(touch ? { en: 'TAP to split!', tr: 'Bölmek için DOKUN!' } : { en: 'CLICK to split!', tr: 'Bölmek için TIKLA!' }), W / 2, 120, 32, '#7df9ff');
    if (phase === 'aim' && sel === 'cluster' && !aiming && !cl && ammo.cluster > 0 && statShots < 4) {
      cel.text(ctx, api.t({ en: 'Cluster rock: tap mid-air to split it in three', tr: 'Salkım kaya: havadayken dokun, üçe bölünsün' }), W / 2, 120, 22, '#ffffff');
    }
    if (banner) {
      const k = banner.t / banner.dur, sc = k > 0.85 ? 1 + (k - 0.85) * 3 : 1;
      ctx.save(); ctx.globalAlpha = clamp(banner.t * 3, 0, 1); ctx.translate(W / 2, 236); ctx.scale(sc, sc);
      cel.text(ctx, api.t(banner.text), 0, 0, 50, banner.color);
      ctx.restore();
    }
  }

  AG.create({
    id: 'catapult',
    title: { en: 'Catapult Castle', tr: 'Mancınık Kalesi' },
    help: {
      en: 'Pull back the catapult and launch boulders, bombs and cluster rocks at the goblin knights\' castles.\nKnock out every goblin before your shots run out: glass, wood and stone blocks crack, slide and topple, and powder kegs blow up.\nBombs blast everything nearby, cluster rocks split in three when you tap mid-air, and every shot left over pays a bonus.',
      tr: 'Mancınığı geri çek; goblin şövalyelerinin kalelerine kaya, bomba ve salkım kaya fırlat.\nAtışların bitmeden her goblini devir: cam, tahta ve taş bloklar çatlar, kayar ve devrilir; barut fıçıları patlar.\nBombalar çevresindeki her şeyi uçurur, salkım kayalar havadayken dokununca üçe bölünür ve artan her atış bonus kazandırır.'
    },
    controls: {
      en: 'Drag back anywhere and release to launch · Tap mid-air to split a cluster rock · Tap the ammo tray to pick a shot (keys 1-3, Space splits)',
      tr: 'Fırlatmak için herhangi bir yerden geri sürükle ve bırak · Salkım kayayı bölmek için havadayken dokun · Atış seçmek için cephane tepsisine dokun (1-3 tuşları, Boşluk böler)'
    },
    ambient: ['forest-birds', 0.1],
    coinRate: 0.0015, mastery: 40000,
    upgrades: [
      { id: 'ammo', icon: '🪨', max: 3, cost: 45, name: { en: 'Extra Ammo', tr: 'Ek Cephane' }, desc: { en: '+1 boulder at every castle per level', tr: 'Seviye başına her kalede +1 kaya' } },
      { id: 'blast', icon: '💣', max: 4, cost: 35, name: { en: 'Bigger Bombs', tr: 'Büyük Bombalar' }, desc: { en: '+15% bomb blast radius and power per level', tr: 'Seviye başına +%15 bomba patlama alanı ve gücü' } },
      { id: 'loot', icon: '💰', max: 4, cost: 30, name: { en: 'Goblin Gold', tr: 'Goblin Altını' }, desc: { en: '+50% gold from goblins, chests and spare shots per level', tr: 'Seviye başına goblinlerden, sandıklardan ve artan atışlardan +%50 altın' } },
      { id: 'spare', icon: '🛟', max: 2, cost: 80, grow: 2.2, name: { en: 'Spare Boulder', tr: 'Yedek Kaya' }, desc: { en: 'Out of shots? One more boulder, once per level each run', tr: 'Atışın mı bitti? Her turda seviye başına bir kez fazladan bir kaya' } }
    ],
    init, reset, update, draw, down, move, up, keyDown
  });
})();
