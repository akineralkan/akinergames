/* Gulp & Grow / Yut ve Büyü */
(function () {
  const { W, H, cel, rand, clamp, pick, dist } = AG;
  const INK = AG.INK;
  const FLOOR = 548, R0 = 18, RMAX = 68, TIERS = [23, 29, 36, 44, 53, 63];
  const HOLES = [170, 520, 805], HOLE_Y = 552, CLAMS = [345, 665];
  const EDIBLE = 0.92, LETHAL = 1.5;
  const SPECIES = [
    { body: '#ffe066', fin: '#ffb703', ry: 0.62, pat: 'none' },      // minnow
    { body: '#ff8c42', fin: '#ffffff', ry: 0.78, pat: 'stripes' },   // clownfish
    { body: '#3fa9ff', fin: '#ffd23f', ry: 0.82, pat: 'tang' },      // blue tang
    { body: '#b5e655', fin: '#7fb800', ry: 0.95, pat: 'spots' },     // puffer
    { body: '#2ec4b6', fin: '#ff9f1c', ry: 0.72, pat: 'line' },      // snapper
    { body: '#9b6bd6', fin: '#6a3fb0', ry: 0.86, pat: 'spots' }      // grouper
  ];
  const GOLD = { body: '#ffd23f', fin: '#fff09a', ry: 0.7, pat: 'gold' };
  const HERO = { body: '#ff8fd0', fin: '#ffd23f', ry: 0.82, pat: 'hero' };
  const L = {
    size: { en: 'SIZE', tr: 'BOY' }, max: { en: 'MAX', tr: 'TAM' }, dash: { en: 'DASH', tr: 'ATIL' },
    combo: n => ({ en: `COMBO x${n}!`, tr: `KOMBO x${n}!` }),
    sizeUp: n => ({ en: `SIZE ${n}!`, tr: `BOY ${n}!` }),
    ouch: { en: 'OUCH! You shrank', tr: 'AY! Küçüldün' }, puff: { en: 'SPIKY PUFF!', tr: 'DİKENLİ BALON!' },
    shark: { en: 'SHARK!', tr: 'KÖPEKBALIĞI!' }, eel: { en: 'EEL!', tr: 'YILANBALIĞI!' },
    pearl: { en: '+1 PEARL', tr: '+1 İNCİ' }, gold: { en: 'GOLDEN FISH! +3', tr: 'ALTIN BALIK! +3' },
    eaten: { en: 'GULPED!', tr: 'YUTULDUN!' },
    byShark: { en: 'A shark got you', tr: 'Köpekbalığına yem oldun' }, byEel: { en: 'An eel snapped you up', tr: 'Bir yılanbalığı seni kaptı' },
    byFish: { en: 'A bigger fish ate you', tr: 'Daha büyük bir balık seni yedi' },
    hintEat: { en: 'Green ring: gulp it!', tr: 'Yeşil halka: yut!' }, hintRun: { en: 'Red ring: swim away!', tr: 'Kırmızı halka: kaç!' },
    hintDash: { en: 'Tap or click to dash', tr: 'Atılmak için dokun ya da tıkla' }
  };

  let A, finsK = 1, dashCd = 2.6, reachK = 0.45, ptsK = 1, growK = 1, puffs = 0, puffMax = 0;
  let p, fish, preds, clams, fx, pops, bubbles, motes, weeds;
  let spawnT, sharkT, eelT, bubbleT, combo, comboT, bestTier, shake, dying, deathMsg, hintT, tapAt, keyMode, T;

  const rOf = m => Math.min(RMAX, R0 + 5 * Math.sqrt(Math.max(0, m)));
  const mOf = r => Math.pow((r - R0) / 5, 2);
  const tierOf = r => 1 + TIERS.filter(t => r >= t - 0.01).length;
  const edible = f => f.r < p.r * EDIBLE;
  const speedMax = () => (285 - p.r * 1.3) * finsK;
  const pop = (x, y, text, color, size, life) => pops.push({ x: clamp(x, 150, W - 150), y: clamp(y, 112, H - 50), text, color: color || '#fff', size: size || 26, t: life || 1, max: life || 1 });

  function init(api) {
    A = api;
    api.debug = () => ({ p, fish, preds, clams, puffs, bestTier, dying, combo });   // read-only peek for tests
    motes = Array.from({ length: 40 }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(1, 2.6), ph: rand(0, 6) }));
    weeds = [40, 250, 430, 610, 760, 935].map((x, i) => ({ x, h: rand(90, 160), ph: i * 1.7, c: i % 2 ? '#3fbf5f' : '#6bd36b' }));
  }

  function reset(api) {
    // Rule 2: read every upgrade once per run
    finsK = 1 + 0.08 * api.lvl('fins');
    dashCd = 2.6 / (1 + 0.15 * api.lvl('fins'));
    reachK = 0.45 + 0.12 * api.lvl('gulp');
    ptsK = 1 + 0.15 * api.lvl('gulp');
    growK = 1 + 0.15 * api.lvl('growth');
    puffs = puffMax = api.lvl('puff');
    p = { x: W / 2, y: 300, vx: 0, vy: 0, m: 0, r: R0, rT: R0, face: 1, tilt: 0, inv: 0, puffT: 0, dashT: 0, dvx: 0, dvy: 0, cd: 0, chomp: 0 };
    fish = []; preds = []; fx = []; pops = []; bubbles = [];
    clams = CLAMS.map(x => ({ x, y: 580, open: 0, t: rand(3, 6), openT: 0, pearl: false }));
    T = 0; spawnT = 0.4; sharkT = 16; eelT = 36; bubbleT = 0;
    combo = 0; comboT = 0; bestTier = 1; shake = 0; dying = 0; deathMsg = null; hintT = 6; tapAt = null; keyMode = false;
    for (let i = 0; i < 9; i++) spawnFish(i === 0 ? 'big' : 'edible', true);
    api.pointer.x = p.x; api.pointer.y = p.y;
  }

  function pickSpecies(r) {
    if (r < 15) return pick([0, 1]);
    if (r < 26) return pick([1, 2, 4]);
    if (r < 42) return pick([2, 3, 4, 5]);
    return pick([3, 4, 5]);
  }

  function spawnFish(kind, initial) {
    const pr = p.r;
    if (!kind) {
      const dangerOn = fish.filter(f => !edible(f)).length;
      const frac = Math.min(0.42, 0.2 + T / 300);
      kind = T > 8 && Math.random() < 0.05 ? 'gold' : T > 6 && dangerOn < 4 && Math.random() < frac ? 'danger' : 'edible';
    }
    let r;
    if (kind === 'gold') r = Math.max(8, pr * 0.45);
    else if (kind === 'danger') r = Math.min(105, pr * rand(1.12, 1.85));
    else if (kind === 'big') r = pr * 2.2;
    else r = Math.max(8, pr * rand(0.35, 0.85));
    const dir = Math.random() < 0.5 ? 1 : -1;
    const x = initial ? (kind === 'big' ? (dir > 0 ? W - 140 : 140) : rand(60, W - 60)) : (dir > 0 ? -r * 1.8 : W + r * 1.8);
    let y = rand(90, FLOOR - r * 0.8 - 10);
    if (initial && kind !== 'big' && Math.abs(y - 300) < 60 && Math.abs(x - W / 2) < 120) y += 140;
    const speed = kind === 'gold' ? 215 : rand(55, 120) * (r < 20 ? 1.2 : 1) * (1 + Math.min(0.5, T / 240));
    fish.push({ x, y, vx: dir * speed, vy: 0, dir, r, speed, pal: kind === 'gold' ? GOLD : SPECIES[pickSpecies(r)], gold: kind === 'gold', calm: 0, ph: rand(0, 6), dead: false });
  }

  /* ---------- input: the fish always swims toward the pointer; a tap (or click / Space) dashes ---------- */
  function dash(tx, ty) {
    if (p.cd > 0 || dying || !p) return;
    let dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d < 12) { dx = p.face; dy = 0; d = 1; }
    const v = speedMax() * 2.7;
    p.dvx = dx / d * v; p.dvy = dy / d * v; p.dashT = 0.3; p.cd = dashCd;
    if (Math.abs(dx) > 4) p.face = Math.sign(dx);
    A.sfx('trailer-woosh-quick', { vol: 0.45, max: 600 });
    A.sfx('splash-3', { vol: 0.2, rate: 1.8, max: 300 });
    A.fx('cfxr4-bubbles-hit', p.x - p.face * p.r, p.y, p.r * 3 + 40);
    cel.burst(fx, p.x - p.face * p.r, p.y, 8, ['#ffffff', '#bff3ff'], { max: 160, rmax: 6 });
  }
  function down(x, y, api) {
    if (api.time < 0.15) return;
    keyMode = false;
    if (api.pointer.type === 'mouse') dash(x, y);
    else tapAt = { x, y, t: api.time };
  }
  function move(x, y) {
    keyMode = false;
    if (tapAt && Math.hypot(x - tapAt.x, y - tapAt.y) > 40) tapAt = null;
  }
  function up(x, y, api) {
    if (tapAt && api.time - tapAt.t < 0.3 && Math.hypot(x - tapAt.x, y - tapAt.y) < 40) dash(x, y);
    tapAt = null;
  }
  function keyDown(code, api) {
    if (code !== 'Space' && code !== 'Enter') return;
    if (keyMode) dash(p.x + p.vx, p.y + p.vy); else dash(api.pointer.x, api.pointer.y);
  }

  /* ---------- getting hurt ---------- */
  function hit(kind, src, api) {
    if (p.inv > 0 || dying) return;
    const lethal = kind !== 'bite' || p.m < 0.6;
    if (src) { src.calm = 3; src.dir = Math.sign(src.x - p.x) || 1; src.vx = src.dir * src.speed * 1.6; }
    if (lethal && puffs > 0) {          // second chance: the spiky puff survives one deadly bite
      puffs--; p.inv = 2.4; p.puffT = 1.2; shake = 12;
      pop(p.x, p.y - p.r - 30, api.t(L.puff), '#ffe08a', 38, 1.4);
      api.sfx('sfx-shield-block', { vol: 0.7 });
      api.sfx('magic-smite', { vol: 0.4, max: 900 });
      api.fx('cfxr2-sparks-hit-omni', p.x, p.y, p.r * 5 + 80);
      api.fx('cfxr3-hit-misc-b', p.x, p.y, p.r * 4 + 60);
      cel.burst(fx, p.x, p.y, 18, ['#ffe08a', '#ffffff', '#ff8fd0'], { max: 340 });
      return;
    }
    if (lethal) {
      dying = 1.2; shake = 20;
      deathMsg = kind === 'shark' ? L.byShark : kind === 'eel' ? L.byEel : L.byFish;
      api.sfx('trailer-boom-impact', { vol: 0.55, max: 1500 });
      api.sfx('sfx-player-hurt', { vol: 0.6 });
      api.fx('cfxr-big-impact-hdr', p.x, p.y, 260);
      api.fx('cfxr2-bubbles-burst', p.x, p.y, 220, { hold: 1300 });
      cel.burst(fx, p.x, p.y, 26, [HERO.body, HERO.fin, '#ffffff'], { max: 380, rmax: 10 });
      return;
    }
    // a bite from a slightly bigger fish shrinks you
    p.m = Math.max(0, p.m * 0.62 - 0.3); p.inv = 1.6; shake = 9; combo = 0; comboT = 0;
    pop(p.x, p.y - p.r - 26, api.t(L.ouch), '#ff6b8a', 30, 1.2);
    api.sfx('sfx-player-hurt', { vol: 0.55 });
    api.sfx('punch-hit', { vol: 0.45, max: 500 });
    api.fx('cfxr3-hit-misc-a', p.x, p.y, p.r * 3 + 60);
    cel.burst(fx, p.x, p.y, 12, ['#ffffff', HERO.body], { max: 240 });
  }

  function eat(f, api) {
    f.dead = true;
    combo = comboT > 0 ? Math.min(6, combo + 1) : 1; comboT = 2.2;
    const mult = 1 + 0.2 * (combo - 1);
    const pts = Math.max(1, Math.round(f.r * ptsK * mult)) + (f.gold ? Math.round(100 * ptsK) : 0);
    api.addScore(pts);
    p.m = Math.min(mOf(RMAX), p.m + Math.pow(f.r / 10, 2) * 0.38 * growK);
    p.chomp = 0.25;
    api.sfx('splash-3', { vol: 0.35, rate: clamp(1.9 - f.r / 60, 0.9, 1.9), max: 350 });
    if (combo >= 2) api.sfx('crystal-ping-1', { vol: 0.3, rate: 0.9 + combo * 0.12 });
    api.fx('cfxr4-bubbles-hit', f.x, f.y, f.r * 3 + 40);
    cel.burst(fx, f.x, f.y, 8, [f.pal.body, '#ffffff', '#bff3ff'], { max: 200, rmax: 7 });
    pop(f.x, f.y - f.r, '+' + pts, '#ffffff', 22 + Math.min(14, f.r * 0.2), 0.8);
    if (combo >= 3) pop(p.x, p.y + p.r + 30, api.t(L.combo(combo)), '#7dff8a', 28, 0.9);
    if (f.gold) {
      api.addCoins(3);
      api.sfx('magic-wand-glitter', { vol: 0.5 }); api.sfx('sfx-coin-bag', { vol: 0.45, max: 900 });
      api.fx('cfxr3-hit-magical-stars-rainbow', f.x, f.y, 200);
      pop(f.x, f.y - f.r - 30, api.t(L.gold), '#ffd23f', 32, 1.3);
    }
  }

  /* ---------- update ---------- */
  function update(dt, api) {
    T = api.time;
    hintT -= dt; shake = Math.max(0, shake - dt * 30);
    for (const q of pops) { q.t -= dt; q.y -= 40 * dt; }
    pops = pops.filter(q => q.t > 0);
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }
    if (dying) { dying -= dt; if (dying <= 0) { dying = 0; api.end(); return; } }
    else movePlayer(dt, api);

    spawnT -= dt;
    const want = 9 + Math.min(5, Math.floor(T / 30));
    if (spawnT <= 0) { spawnT = 0.55; if (fish.length < want) spawnFish(); }
    if (!fish.some(f => edible(f) && f.x > -20 && f.x < W + 20) && spawnT > 0.25) { spawnFish('edible'); spawnT = 0.55; }
    updateFish(dt, api);
    updatePreds(dt, api);
    updateClams(dt, api);

    bubbleT -= dt;
    if (bubbleT <= 0) {
      bubbleT = rand(0.08, 0.22);
      const x = Math.random() < 0.4 ? pick(HOLES) + rand(-10, 10) : rand(0, W);
      bubbles.push({ x, y: HOLE_Y + rand(0, 30), r: rand(2, 6), vy: rand(40, 90), ph: rand(0, 6) });
    }
    for (const b of bubbles) { b.y -= b.vy * dt; b.x += Math.sin(T * 3 + b.ph) * 12 * dt; }
    bubbles = bubbles.filter(b => b.y > -10);
  }

  function movePlayer(dt, api) {
    const kx = (api.keys.has('ArrowRight') || api.keys.has('KeyD') ? 1 : 0) - (api.keys.has('ArrowLeft') || api.keys.has('KeyA') ? 1 : 0);
    const ky = (api.keys.has('ArrowDown') || api.keys.has('KeyS') ? 1 : 0) - (api.keys.has('ArrowUp') || api.keys.has('KeyW') ? 1 : 0);
    if (kx || ky) keyMode = true;
    let tx = api.pointer.x, ty = api.pointer.y;
    if (keyMode) { tx = p.x + kx * 140; ty = p.y + ky * 140; }
    const vmax = speedMax();
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    const sp = Math.min(vmax, d * 4.5);
    const wx = d > 1 ? dx / d * sp : 0, wy = d > 1 ? dy / d * sp : 0;
    if (p.dashT > 0) {
      p.dashT -= dt; p.vx = p.dvx; p.vy = p.dvy;
      if (Math.random() < 0.7) fx.push({ x: p.x - p.face * p.r * 1.2, y: p.y + rand(-p.r * 0.4, p.r * 0.4), vx: -p.vx * 0.2, vy: rand(-30, 30), life: 0.35, max: 0.35, r: rand(3, 7), color: '#e6fbff' });
    } else {
      const k = Math.min(1, dt * 7);
      p.vx += (wx - p.vx) * k; p.vy += (wy - p.vy) * k;
    }
    p.x = clamp(p.x + p.vx * dt, p.r * 1.2, W - p.r * 1.2);
    p.y = clamp(p.y + p.vy * dt, p.r * 0.9 + 6, FLOOR - p.r * 0.7);
    if (Math.abs(p.vx) > 25) p.face = Math.sign(p.vx);
    p.tilt = clamp(p.vy / (vmax * 2.2), -0.42, 0.42);
    p.inv -= dt; p.puffT -= dt; p.chomp -= dt;
    if (p.cd > 0) { p.cd -= dt; if (p.cd <= 0) api.sfx('ui-ping', { vol: 0.18, rate: 1.4 }); }
    p.rT = rOf(p.m);
    p.r += (p.rT - p.r) * Math.min(1, dt * 4);
    const tier = tierOf(p.rT);
    if (tier > bestTier) {
      bestTier = tier;
      api.addScore(60 * tier); api.addCoins(1);
      pop(p.x, p.y - p.r - 34, api.t(L.sizeUp(tier)), '#ffd23f', 44, 1.5);
      api.sfx('level-up', { vol: 0.5 });
      api.fx('cfxr2-pickup-magic-stars', p.x, p.y, p.r * 4 + 80);
      api.fx('cfxr4-bubbles-whirl', p.x, p.y, p.r * 5 + 100);
      cel.burst(fx, p.x, p.y, 16, ['#ffd23f', '#ffffff', HERO.body], { max: 300 });
    }
    if (Math.random() < dt * 1.5) bubbles.push({ x: p.x + p.face * p.r, y: p.y - p.r * 0.3, r: rand(2, 4), vy: rand(50, 80), ph: rand(0, 6) });
  }

  function updateFish(dt, api) {
    const mx = p.x + p.face * p.r * 0.95, my = p.y;
    const chase = 70 + Math.min(90, T * 0.6);
    for (const f of fish) {
      f.calm -= dt;
      const ok = edible(f);
      const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy);
      if (!dying && f.calm <= 0) {
        if (ok && d < 170) f.vy -= Math.sign(dy || 1) * 150 * dt;
        else if (!ok && d < 280) { f.vy += Math.sign(dy) * chase * dt; if (Math.sign(dx) === f.dir) f.x += f.dir * f.speed * 0.25 * dt; }
      }
      f.vy = clamp(f.vy * Math.pow(0.5, dt), -95, 95);
      f.x += f.vx * dt; f.y = clamp(f.y + f.vy * dt, 60, FLOOR - f.r * 0.8 - 6);
      if (f.gold && Math.random() < dt * 8) fx.push({ x: f.x + rand(-f.r, f.r), y: f.y + rand(-f.r, f.r) * 0.6, vx: 0, vy: -20, life: 0.5, max: 0.5, r: rand(2, 4), color: '#fff6a8', line: 2 });
      if (dying) continue;
      if (ok) {
        const reach = f.r * 0.9 + p.r * (reachK + (p.dashT > 0 ? 0.25 : 0));
        if (dist(mx, my, f.x, f.y) < reach || d < p.r * 0.8 + f.r * 0.4) eat(f, api);
      } else if (f.calm <= 0 && p.inv <= 0 && d < (p.r + f.r) * 0.78) {
        hit(f.r >= p.r * LETHAL ? 'fish' : 'bite', f, api);
      }
    }
    fish = fish.filter(f => !f.dead && !(f.vx > 0 && f.x > W + f.r * 2 + 30) && !(f.vx < 0 && f.x < -f.r * 2 - 30));
  }

  function updatePreds(dt, api) {
    sharkT -= dt;
    if (sharkT <= 0) {
      sharkT = Math.max(5, 14 - T * 0.05) + rand(-1, 2);
      const s = Math.max(1, 1.35 * p.r / 45), dir = Math.random() < 0.5 ? 1 : -1;
      const y = Math.random() < 0.65 ? clamp(p.y + rand(-30, 30), 90, FLOOR - 50) : rand(100, FLOOR - 60);
      const warn = Math.max(1.0, 1.7 - T * 0.004);
      preds.push({ kind: 'shark', phase: 'warn', t: warn, warn, y, dir, s, speed: Math.min(900, 560 + T * 1.6), x: dir > 0 ? -230 * s : W + 230 * s });
      api.sfx('heartbeat', { vol: 0.55, max: 1500 });
      pop(dir > 0 ? 150 : W - 150, y - 60 * s, api.t(L.shark), '#ff5a6e', 30, warn);
    }
    if (T > 30) {
      eelT -= dt;
      if (eelT <= 0) {
        eelT = Math.max(5.5, 13 - T * 0.04) + rand(-1, 2);
        const near = HOLES.reduce((a, b) => Math.abs(b - p.x) < Math.abs(a - p.x) ? b : a);
        const warn = Math.max(0.9, 1.4 - T * 0.003);
        preds.push({ kind: 'eel', phase: 'warn', t: warn, warn, hx: Math.random() < 0.6 ? near : pick(HOLES), topY: rand(100, 230), ext: 0, thick: Math.min(52, Math.max(30, p.r * 1.0)), ph: rand(0, 6) });
        api.sfx('dark-magic-cast', { vol: 0.35, max: 900 });
      }
    }
    for (const e of preds) {
      if (e.kind === 'shark') {
        if (e.phase === 'warn') { e.t -= dt; if (e.t <= 0) { e.phase = 'go'; api.sfx('trailer-whoosh-epic', { vol: 0.5, max: 1600 }); } continue; }
        e.x += e.dir * e.speed * dt;
        const s = e.s;
        for (const f of fish) if (!f.dead && Math.abs(f.y - e.y) < 50 * s && Math.abs(f.x - (e.x + e.dir * 130 * s)) < 40 * s + f.r) {
          f.dead = true; cel.burst(fx, f.x, f.y, 8, [f.pal.body, '#fff'], { max: 200 });
          api.fx('cfxr-water-splash-small', f.x, f.y, 90);
        }
        if (!dying && p.inv <= 0) {
          const parts = [[-110, 26], [-50, 40], [20, 46], [85, 40], [135, 26]];
          for (const [o, rr] of parts) if (dist(p.x, p.y, e.x + e.dir * o * s, e.y) < rr * s + p.r * 0.72) { hit('shark', null, api); break; }
        }
        if ((e.dir > 0 && e.x > W + 260 * s) || (e.dir < 0 && e.x < -260 * s)) e.done = true;
      } else {
        if (e.phase === 'warn') { e.t -= dt; if (e.t <= 0) { e.phase = 'up'; api.sfx('trailer-swoosh', { vol: 0.5, max: 900 }); api.sfx('monster-roar', { vol: 0.25, max: 800 }); api.fx('cfxr2-bubbles-burst', e.hx, HOLE_Y, 160, { hold: 900 }); } continue; }
        if (e.phase === 'up') { e.ext = Math.min(1, e.ext + dt / 0.28); if (e.ext >= 1) { e.phase = 'hold'; e.t = 0.55; } }
        else if (e.phase === 'hold') { e.t -= dt; if (e.t <= 0) e.phase = 'down'; }
        else { e.ext -= dt / 0.6; if (e.ext <= 0) e.done = true; }
        if (!dying && p.inv <= 0 && e.ext > 0.2) {
          const hy = HOLE_Y - (HOLE_Y - e.topY) * e.ext;
          const dd = p.y < hy ? dist(p.x, p.y, e.hx, hy) : Math.abs(p.x - e.hx);
          if (dd < e.thick * 0.5 + p.r * 0.7) hit('eel', null, api);
        }
      }
    }
    preds = preds.filter(e => !e.done);
  }

  function updateClams(dt, api) {
    for (const c of clams) {
      if (!c.openT) {
        c.open = Math.max(0, c.open - dt * 3);
        c.t -= dt;
        if (c.t <= 0) { c.openT = 3.5; c.pearl = true; api.sfx('chest-opening', { vol: 0.2, max: 700 }); }
        continue;
      }
      c.open = Math.min(1, c.open + dt * 3);
      c.openT = Math.max(0, c.openT - dt);
      if (!c.openT) { c.pearl = false; c.t = rand(6, 10); }
      if (c.pearl && !dying && dist(p.x, p.y, c.x, c.y - 16) < p.r + 24) {
        c.pearl = false; c.openT = Math.min(c.openT, 0.6) || 0.01;
        api.addCoins(1); api.addScore(Math.round(25 * ptsK));
        api.sfx('magic-chimes', { vol: 0.4, max: 900 });
        api.fx('cfxr2-pickup-magic-stars', c.x, c.y - 16, 130);
        pop(c.x, c.y - 50, api.t(L.pearl), '#ffffff', 28, 1.1);
        cel.burst(fx, c.x, c.y - 16, 10, ['#ffffff', '#ffd23f', '#bff3ff'], { max: 200 });
      }
    }
  }

  /* ---------- drawing ---------- */
  function fishShape(ctx, r, pal, wag, lw) {
    const rx = r * 1.3, ry = r * pal.ry;
    cel.poly(ctx, [[-rx * 0.8, 0], [-rx * 1.42, -ry * 0.85 + wag], [-rx * 1.25, wag * 0.3], [-rx * 1.42, ry * 0.85 + wag]], pal.fin, { line: lw, depth: lw * 0.8 });
    cel.poly(ctx, [[-rx * 0.45, -ry * 0.75], [-rx * 0.15, -ry * 1.38], [rx * 0.3, -ry * 0.88]], pal.fin, { line: lw, depth: 0 });
    const body = c => { c.moveTo(rx, 0); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); c.closePath(); };
    cel.shape(ctx, body, pal.body, { line: 0, depth: Math.max(3, ry * 0.28) });
    ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, lw * 0.5);
    if (pal.pat === 'stripes') for (const sx of [rx * 0.22, -rx * 0.38]) { ctx.fillRect(sx - rx * 0.1, -ry, rx * 0.2, ry * 2); ctx.strokeRect(sx - rx * 0.1, -ry - 2, rx * 0.2, ry * 2 + 4); }
    else if (pal.pat === 'tang') { ctx.fillStyle = '#1b3f8f'; ctx.beginPath(); ctx.ellipse(-rx * 0.15, -ry * 0.2, rx * 0.6, ry * 0.32, 0.1, 0, Math.PI * 2); ctx.fill(); }
    else if (pal.pat === 'spots') { ctx.fillStyle = AG.shade(pal.body, 0.7); for (const [a, b, k] of [[-0.3, -0.3, 0.14], [0.1, 0.25, 0.11], [-0.55, 0.2, 0.1], [0.25, -0.45, 0.09]]) { ctx.beginPath(); ctx.arc(rx * a, ry * b, r * k, 0, Math.PI * 2); ctx.fill(); } }
    else if (pal.pat === 'line') { ctx.fillStyle = '#d8fff9'; ctx.fillRect(-rx, -ry * 0.1, rx * 2, ry * 0.2); }
    else if (pal.pat === 'gold') { ctx.fillStyle = '#fff6c4'; ctx.beginPath(); ctx.ellipse(-rx * 0.1, -ry * 0.45, rx * 0.55, ry * 0.18, -0.1, 0, Math.PI * 2); ctx.fill(); }
    else if (pal.pat === 'hero') { ctx.fillStyle = '#ffd6ef'; ctx.beginPath(); ctx.ellipse(rx * 0.05, ry * 0.62, rx * 0.85, ry * 0.45, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    ctx.save(); ctx.beginPath(); body(ctx); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
    cel.poly(ctx, [[rx * 0.05, ry * 0.15], [-rx * 0.38, ry * 0.55 + wag * 0.4], [-rx * 0.05, ry * 0.52]], pal.fin, { line: lw * 0.7, depth: 0 });
  }
  function eye(ctx, x, y, er, lw, look) {
    cel.circle(ctx, x, y, er, '#ffffff', { line: Math.max(2, lw * 0.7), depth: 0 });
    cel.circle(ctx, x + er * 0.3 * (look ? look[0] : 1), y + er * 0.3 * (look ? look[1] : 0), er * 0.52, INK, { line: 0, depth: 0 });
    ctx.save(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + er * 0.12, y - er * 0.3, er * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }

  function drawRing(ctx, f, t) {
    const ok = edible(f), rx = f.r * 1.3 * 1.32 + 6, ry = f.r * f.pal.ry * 1.25 + 8;
    ctx.save(); ctx.translate(f.x - f.dir * f.r * 0.25, f.y + Math.sin(t * 2 + f.ph) * 3);
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    if (ok) {
      ctx.setLineDash([12, 8]); ctx.lineDashOffset = -t * 30;
      ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(26,16,48,0.7)'; ctx.stroke();
      ctx.lineWidth = 4; ctx.strokeStyle = f.gold ? '#ffe36a' : '#5dff6e'; ctx.stroke();
    } else {
      const k = 0.65 + 0.35 * Math.sin(t * 8 + f.ph);
      ctx.globalAlpha = k;
      ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(26,16,48,0.8)'; ctx.stroke();
      ctx.lineWidth = f.r >= p.r * LETHAL ? 6 : 4.5; ctx.strokeStyle = '#ff3355'; ctx.stroke();
    }
    ctx.restore();
  }

  function drawFish(ctx, f, t) {
    const ok = edible(f), lw = clamp(f.r * 0.17, 2.5, 6), bob = Math.sin(t * 2 + f.ph) * 3;
    ctx.save(); ctx.translate(f.x, f.y + bob); ctx.scale(f.dir, 1); ctx.rotate(clamp(f.vy / 300, -0.3, 0.3));
    const rx = f.r * 1.3, ry = f.r * f.pal.ry;
    fishShape(ctx, f.r, f.pal, Math.sin(t * 9 + f.ph) * ry * 0.22, lw);
    eye(ctx, rx * 0.5, -ry * 0.22, Math.max(3.5, f.r * 0.24), lw);
    if (!ok) {   // angry brow + teeth on anything that can bite you
      cel.line(ctx, rx * 0.28, -ry * 0.62, rx * 0.72, -ry * 0.42, INK, Math.max(1.5, lw * 0.5));
      for (let i = 0; i < 3; i++) cel.poly(ctx, [[rx * (0.72 + i * 0.09), ry * 0.18], [rx * (0.76 + i * 0.09), ry * 0.36], [rx * (0.8 + i * 0.09), ry * 0.16]], '#ffffff', { line: 1.5, depth: 0 });
    } else {
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, lw * 0.5); ctx.beginPath(); ctx.arc(rx * 0.82, ry * 0.12, ry * 0.14, 0.2, 2.2); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
    if (!ok && dist(f.x, f.y, p.x, p.y) < 300 && f.calm <= 0) {
      const bx = f.x + f.dir * f.r * 0.4, by = f.y - f.r * f.pal.ry - 22 + bob;
      cel.circle(ctx, bx, by, 13, '#ff3355', { line: 3, depth: 3 });
      cel.text(ctx, '!', bx, by + 1, 20, '#ffffff', { line: 3 });
    }
  }

  function drawHero(ctx, t) {
    if (dying) return;
    ctx.save(); ctx.translate(p.x, p.y);
    if (p.inv > 0 && p.puffT <= 0 && Math.floor(t * 14) % 2) ctx.globalAlpha = 0.45;
    // a soft white halo marks your fish at a glance
    ctx.save(); ctx.globalAlpha *= 0.55; ctx.lineWidth = 5; ctx.strokeStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(-p.face * p.r * 0.2, 0, p.r * 1.85 + 8, p.r * 1.2 + 8, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    ctx.scale(p.face, 1); ctx.rotate(p.tilt);
    let r = p.r;
    if (p.puffT > 0) {
      const k = Math.sin(Math.min(1, (1.2 - p.puffT) / 0.25) * Math.PI / 2);
      r = p.r * (1 + 0.3 * k);
      cel.star(ctx, 0, 0, r * 1.6, r * 1.15, 14, '#ffe08a', { line: 4, depth: 0 }, t * 3);
    }
    const lw = clamp(r * 0.16, 3, 6), rx = r * 1.3, ry = r * HERO.ry;
    fishShape(ctx, r, HERO, Math.sin(t * (p.dashT > 0 ? 22 : 11)) * ry * 0.25, lw);
    ctx.save(); ctx.globalAlpha *= 0.55; ctx.fillStyle = '#ff5fa8'; ctx.beginPath(); ctx.ellipse(rx * 0.42, ry * 0.25, r * 0.16, r * 0.09, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    const lx = clamp((A.pointer.x - p.x) * p.face / 200, -1, 1), ly = clamp((A.pointer.y - p.y) / 200, -1, 1);
    eye(ctx, rx * 0.5, -ry * 0.25, Math.max(5, r * 0.32), lw, [lx < 0 ? 0.2 : 1, ly]);
    const near = fish.some(f => !f.dead && edible(f) && dist(p.x + p.face * p.r, p.y, f.x, f.y) < f.r + p.r * 1.4);
    const open = p.chomp > 0 ? 1 - Math.abs(p.chomp - 0.125) / 0.125 : near ? 0.8 : 0;
    if (open > 0.05) cel.poly(ctx, [[rx * 1.02, -ry * 0.02], [rx * 0.62, ry * 0.08 - ry * 0.32 * open], [rx * 0.62, ry * 0.08 + ry * 0.32 * open]], '#7a1640', { line: lw * 0.6, depth: 0 });
    else { ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(rx * 0.78, ry * 0.08, ry * 0.16, 0.3, 2.0); ctx.stroke(); ctx.restore(); }
    ctx.restore();
  }

  function drawShark(ctx, e) {
    const s = e.s;
    ctx.save(); ctx.translate(e.x, e.y); ctx.scale(e.dir * s, s);
    const tw = Math.sin(A.time * 14) * 10;
    cel.poly(ctx, [[-128, 0], [-190, -58 + tw], [-168, 0], [-186, 46 + tw]], '#5d7f9f', { line: 5, depth: 6 });
    cel.poly(ctx, [[-20, -40], [14, -102], [52, -40]], '#5d7f9f', { line: 5, depth: 6 });
    const body = c => { c.moveTo(165, 8); c.quadraticCurveTo(125, -50, 0, -47); c.quadraticCurveTo(-112, -40, -142, -4); c.quadraticCurveTo(-110, 30, 0, 42); c.quadraticCurveTo(115, 46, 165, 8); c.closePath(); };
    cel.shape(ctx, body, '#7d9bb8', { line: 0, depth: 10 });
    ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
    ctx.fillStyle = '#e8f0f8'; ctx.beginPath(); ctx.moveTo(170, 12); ctx.quadraticCurveTo(90, 18, 0, 16); ctx.quadraticCurveTo(-90, 12, -150, -2); ctx.lineTo(-150, 60); ctx.lineTo(170, 60); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.beginPath(); body(ctx); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
    cel.poly(ctx, [[22, 24], [-12, 70], [54, 30]], '#5d7f9f', { line: 4, depth: 0 });
    ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(70 + i * 11, -22); ctx.quadraticCurveTo(64 + i * 11, -2, 70 + i * 11, 16); ctx.stroke(); }
    ctx.restore();
    // jaws with teeth
    cel.poly(ctx, [[166, 10], [104, 22], [150, 26]], '#8a1f3a', { line: 4, depth: 0 });
    for (let i = 0; i < 5; i++) cel.poly(ctx, [[110 + i * 11, 21 - i * 2], [115 + i * 11, 31 - i * 2.4], [120 + i * 11, 20 - i * 2.2]], '#ffffff', { line: 2, depth: 0 });
    eye(ctx, 118, -14, 9, 4, [1, 0.2]);
    cel.line(ctx, 104, -30, 132, -20, INK, 3);
    ctx.restore();
  }

  function eelHead(e) { return HOLE_Y - (HOLE_Y - e.topY) * e.ext; }
  function drawEel(ctx, e, t) {
    if (e.ext <= 0) return;
    const hy = eelHead(e), th = e.thick, n = 14, pts = [];
    for (let i = 0; i <= n; i++) { const k = i / n, y = HOLE_Y + 10 - (HOLE_Y + 10 - hy) * k; pts.push([e.hx + Math.sin(k * 7 + t * 9 + e.ph) * th * 0.35 * (1 - k * 0.6), y]); }
    const stroke = (w, c) => { ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke(); ctx.restore(); };
    stroke(th + 10, INK); stroke(th, '#7fae3a'); stroke(th * 0.35, '#c9e86b');
    ctx.save(); ctx.fillStyle = '#4e7a1f'; for (let i = 2; i < n; i += 2) { ctx.beginPath(); ctx.arc(pts[i][0] - th * 0.22, pts[i][1], th * 0.09, 0, Math.PI * 2); ctx.fill(); } ctx.restore();
    const [hx] = pts[n];
    const jaw = e.phase === 'hold' ? 0.5 + 0.3 * Math.sin(t * 20) : 0.6;
    cel.ellipse(ctx, hx, hy - th * 0.2, th * 0.62, th * 0.85, 0, '#7fae3a', { line: 5, depth: 6 });
    cel.poly(ctx, [[hx - th * 0.45, hy - th * 0.9], [hx, hy - th * (0.95 + jaw * 0.6)], [hx + th * 0.45, hy - th * 0.9]], '#8a1f3a', { line: 4, depth: 0 });
    for (const sx of [-0.25, 0.25]) eye(ctx, hx + th * sx, hy - th * 0.35, th * 0.17, 3, [0, -1]);
  }

  function drawWarnings(ctx, t) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 16);
    for (const e of preds) {
      if (e.phase !== 'warn') continue;
      const k = 1 - e.t / e.warn;
      if (e.kind === 'shark') {
        const hh = 50 * e.s;
        ctx.save(); ctx.fillStyle = `rgba(255,40,80,${0.08 + 0.12 * pulse})`; ctx.fillRect(0, e.y - hh, W, hh * 2);
        ctx.setLineDash([18, 12]); ctx.lineDashOffset = -e.dir * t * 120; ctx.strokeStyle = 'rgba(255,60,90,0.85)'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(0, e.y - hh); ctx.lineTo(W, e.y - hh); ctx.moveTo(0, e.y + hh); ctx.lineTo(W, e.y + hh); ctx.stroke(); ctx.restore();
        const bx = e.dir > 0 ? 46 : W - 46;
        for (let i = 0; i < 3; i++) {
          const cx = bx + e.dir * (48 + i * 30 + ((t * 90) % 30)), a = 0.4 + 0.6 * ((i + k * 3) % 3) / 3;
          ctx.save(); ctx.globalAlpha = a;
          cel.poly(ctx, [[cx - e.dir * 10, e.y - 16], [cx + e.dir * 10, e.y], [cx - e.dir * 10, e.y + 16]], '#ff3355', { line: 3, depth: 0 });
          ctx.restore();
        }
        cel.circle(ctx, bx, e.y, 30 + pulse * 4, '#ff3355', { line: 5, depth: 4 });
        cel.text(ctx, '!', bx, e.y + 2, 40, '#ffffff');
      } else {
        const w = e.thick * 1.3;
        ctx.save(); ctx.fillStyle = `rgba(255,40,80,${0.1 + 0.14 * pulse})`; ctx.fillRect(e.hx - w / 2, e.topY - e.thick, w, HOLE_Y - e.topY + e.thick); ctx.restore();
        cel.circle(ctx, e.hx, e.topY - e.thick - 22, 24 + pulse * 3, '#ff3355', { line: 4, depth: 3 });
        cel.text(ctx, '!', e.hx, e.topY - e.thick - 20, 32, '#ffffff');
        for (const sx of [-9, 9]) cel.circle(ctx, e.hx + sx, HOLE_Y, 4 + pulse * 2, '#fff36a', { line: 2, depth: 0 });
      }
    }
  }

  function drawBackdrop(ctx, t) {
    cel.sky(ctx, '#1fb5e8', '#0a3a74');
    ctx.save();
    ctx.fillStyle = 'rgba(190,245,255,0.35)';
    ctx.beginPath(); ctx.moveTo(0, 0); for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 14 + Math.sin(x * 0.03 + t * 1.6) * 5); ctx.lineTo(W, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 5; i++) {
      const x = 90 + i * 200 + Math.sin(t * 0.3 + i * 1.3) * 40;
      ctx.beginPath(); ctx.moveTo(x - 30, 0); ctx.lineTo(x + 45, 0); ctx.lineTo(x + 170, H); ctx.lineTo(x - 20, H); ctx.closePath(); ctx.fill();
    }
    // far reef silhouette
    ctx.fillStyle = '#0f5d96';
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 30) ctx.lineTo(x, 455 + Math.sin(x * 0.013) * 28 + Math.sin(x * 0.047) * 12);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#0c4e80'; ctx.lineCap = 'round'; ctx.lineWidth = 8;
    for (let i = 0; i < 9; i++) {
      const x = 50 + i * 110, h = 60 + (i * 37) % 50;
      ctx.beginPath(); ctx.moveTo(x, 470); ctx.quadraticCurveTo(x + Math.sin(t + i) * 14, 470 - h / 2, x + Math.sin(t * 0.8 + i) * 10, 470 - h); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(220,250,255,0.5)';
    for (const m of motes) { const y = (m.y + t * 6) % H; ctx.beginPath(); ctx.arc(m.x + Math.sin(t + m.ph) * 6, y, m.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  function drawReef(ctx, t) {
    for (const w of weeds) {
      const sw = Math.sin(t * 1.4 + w.ph) * 18;
      for (const [lw, c] of [[16, INK], [9, w.c]]) {
        ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = c;
        ctx.beginPath(); ctx.moveTo(w.x, 590); ctx.bezierCurveTo(w.x + sw, 590 - w.h * 0.35, w.x - sw, 590 - w.h * 0.7, w.x + sw * 1.2, 590 - w.h); ctx.stroke(); ctx.restore();
      }
    }
    // corals
    const coral = (x, y, c, k) => {
      const br = [[0, 0, 0, -50], [0, -24, -22, -50], [0, -34, 20, -62], [-22, -50, -30, -72], [20, -62, 30, -80]];
      for (const [a, b, cc, d] of br) cel.line(ctx, x + a * k, y + b * k, x + cc * k, y + d * k, c, 9 * k);
    };
    coral(70, 585, '#ff6fa5', 1.1); coral(905, 585, '#ff9f45', 1.2); coral(440, 588, '#ff9f45', 0.8);
    cel.circle(ctx, 600, 584, 26, '#f7a7d8', { line: 5, depth: 7 });
    ctx.save(); ctx.strokeStyle = '#c56aa6'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(600, 584, 14, 3.4, 6); ctx.stroke(); ctx.beginPath(); ctx.arc(600, 590, 7, 3.4, 6); ctx.stroke(); ctx.restore();
    // sand
    cel.shape(ctx, c => { c.moveTo(-10, H + 10); c.lineTo(-10, 580); for (let x = 0; x <= W + 20; x += 60) c.quadraticCurveTo(x + 30, 572 + (x % 120 ? 6 : -4), x + 60, 580); c.lineTo(W + 10, H + 10); c.closePath(); }, '#f4d58d', { line: 5, depth: 6 });
    ctx.save(); ctx.fillStyle = '#e0b86a'; for (let i = 0; i < 16; i++) { ctx.beginPath(); ctx.ellipse((i * 67) % W + 20, 590 + (i * 13) % 8, 5, 2.5, 0, 0, Math.PI * 2); ctx.fill(); } ctx.restore();
    // rock mounds with eel holes
    for (const hx of HOLES) {
      cel.shape(ctx, c => { c.moveTo(hx - 100, 600); c.quadraticCurveTo(hx - 92, 548, hx - 40, 544); c.quadraticCurveTo(hx, 532, hx + 46, 542); c.quadraticCurveTo(hx + 98, 552, hx + 104, 600); c.closePath(); }, '#7a5ca8', { line: 5, depth: 12 });
      cel.ellipse(ctx, hx, HOLE_Y, 30, 11, 0, '#22163d', { line: 4, depth: 0 });
    }
  }
  function drawHoleLips(ctx) {
    for (const hx of HOLES) {
      ctx.save(); ctx.lineCap = 'round';
      ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.beginPath(); ctx.ellipse(hx, HOLE_Y, 31, 12, 0, 0.15, Math.PI - 0.15); ctx.stroke();
      ctx.strokeStyle = '#8c6dbb'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(hx, HOLE_Y + 1, 31, 12, 0, 0.25, Math.PI - 0.25); ctx.stroke();
      ctx.restore();
    }
  }
  function drawClam(ctx, c, t) {
    const a = c.open * 0.9;
    cel.ellipse(ctx, c.x, c.y, 34, 13, 0, '#c58bd9', { line: 4, depth: 5 });
    if (c.pearl && c.open > 0.3) {
      cel.circle(ctx, c.x, c.y - 10, 11, '#ffffff', { line: 3, depth: 3, shade: '#d6dcff' });
      cel.gloss(ctx, c.x - 4, c.y - 14, 4, 2, 0.9);
      ctx.save(); ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 6); cel.star(ctx, c.x + 14, c.y - 24, 7, 3, 4, '#fff6a8', { line: 0, depth: 0 }, t); ctx.restore();
    }
    ctx.save(); ctx.translate(c.x - 32, c.y - 2); ctx.rotate(-a);
    cel.shape(ctx, q => { q.moveTo(0, 0); q.quadraticCurveTo(32, -30, 64, 0); q.closePath(); }, '#d9a3ea', { line: 4, depth: 4 });
    ctx.save(); ctx.strokeStyle = '#a873bd'; ctx.lineWidth = 2.5; for (const k of [0.3, 0.5, 0.7]) { ctx.beginPath(); ctx.moveTo(32, -2); ctx.lineTo(64 * k, -18 + Math.abs(k - 0.5) * 20); ctx.stroke(); } ctx.restore();
    ctx.restore();
  }

  function drawHud(ctx, api) {
    const x0 = W - 262, tier = tierOf(p.rT);
    cel.rect(ctx, x0, 14, 246, 50, '#ffffff', { line: 4, depth: 5 }, 25);
    cel.text(ctx, `${api.t(L.size)} ${tier}`, x0 + 20, 40, 26, '#ff8fd0', { align: 'left' });
    const bx = x0 + 120, bw = 110;
    cel.rect(ctx, bx, 29, bw, 22, '#1a1030', { line: 3, depth: 0 }, 11);
    const lo = tier === 1 ? R0 : TIERS[tier - 2], hi = tier > TIERS.length ? RMAX : TIERS[tier - 1];
    const frac = tier > TIERS.length ? 1 : clamp((p.rT - lo) / (hi - lo), 0, 1);
    if (frac > 0.04) cel.rect(ctx, bx + 3, 32, (bw - 6) * frac, 16, '#5dff6e', { line: 0, depth: 4 }, 8);
    if (tier > TIERS.length) cel.text(ctx, api.t(L.max), bx + bw / 2, 40, 16, '#ffffff', { line: 3 });
    // dash meter
    const dx = W - 44, dy = 100, ready = p.cd <= 0;
    cel.circle(ctx, dx, dy, 26, ready ? '#ffd23f' : '#ffffff', { line: 4, depth: 4 });
    if (!ready) { ctx.save(); ctx.fillStyle = 'rgba(255,210,63,0.9)'; ctx.beginPath(); ctx.moveTo(dx, dy); ctx.arc(dx, dy, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - p.cd / dashCd)); ctx.closePath(); ctx.fill(); ctx.restore(); }
    cel.text(ctx, api.t(L.dash), dx, dy + 1, 14, '#ffffff', { line: 3 });
    for (let i = 0; i < puffMax; i++) {
      const sx = W - 98 - i * 46, on = i < puffs;
      cel.star(ctx, sx, dy, 19, 13, 10, on ? '#ffe08a' : '#9aa3b8', { line: 3, depth: 3 }, api.time);
      cel.circle(ctx, sx, dy, 10, on ? '#ffb703' : '#7b8497', { line: 3, depth: 0 });
    }
  }

  function drawHint(ctx, api) {
    const a = clamp(hintT, 0, 1);
    ctx.save(); ctx.globalAlpha = a;
    cel.rect(ctx, W / 2 - 300, 446, 600, 84, 'rgba(26,16,48,0.72)', { line: 4, depth: 0 }, 22);
    const ring = (x, c, dash) => { ctx.save(); ctx.setLineDash(dash ? [9, 6] : []); ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.beginPath(); ctx.ellipse(x, 474, 22, 14, 0, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 3.5; ctx.strokeStyle = c; ctx.stroke(); ctx.restore(); };
    ring(W / 2 - 270, '#5dff6e', true); ring(W / 2 + 20, '#ff3355', false);
    cel.text(ctx, api.t(L.hintEat), W / 2 - 238, 475, 21, '#c8ffce', { align: 'left', line: 4 });
    cel.text(ctx, api.t(L.hintRun), W / 2 + 52, 475, 21, '#ffc2cc', { align: 'left', line: 4 });
    cel.text(ctx, api.t(L.hintDash), W / 2, 510, 19, '#ffe36a', { line: 4 });
    ctx.restore();
  }

  function idle(dt) {   // keeps the reef alive behind the menu card
    for (const f of fish) { f.x += f.vx * dt; if (f.x > W + 120) f.x = -120; if (f.x < -120) f.x = W + 120; }
  }

  function draw(ctx, api) {
    const t = api.state === 'playing' ? api.time : performance.now() / 1000;
    if (api.state === 'menu') idle(1 / 60);
    ctx.save();
    if (shake > 0.5) ctx.translate(rand(-shake, shake), rand(-shake, shake));
    drawBackdrop(ctx, t);
    for (const b of bubbles) {
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.3, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    for (const f of fish) drawRing(ctx, f, t);
    for (const f of fish) drawFish(ctx, f, t);
    drawReef(ctx, t);
    for (const e of preds) if (e.kind === 'eel') drawEel(ctx, e, t);
    drawHoleLips(ctx);
    for (const c of clams) drawClam(ctx, c, t);
    for (const e of preds) if (e.kind === 'shark' && e.phase === 'go') drawShark(ctx, e);
    drawHero(ctx, t);   // above the sharks, so a Spiky Puff save is visible
    cel.particles(ctx, fx, 1 / 60);
    drawWarnings(ctx, t);
    for (const q of pops) { ctx.save(); ctx.globalAlpha = clamp(q.t / q.max * 2, 0, 1); cel.text(ctx, q.text, q.x, q.y, q.size, q.color); ctx.restore(); }
    ctx.restore();
    if (api.state === 'menu') return;
    drawHud(ctx, api);
    if (hintT > 0 && api.state === 'playing') drawHint(ctx, api);
    if (dying || api.state === 'over') {
      cel.text(ctx, api.t(L.eaten), W / 2, 250, 64, '#ff5a6e');
      if (deathMsg) cel.text(ctx, api.t(deathMsg), W / 2, 312, 30, '#ffffff');
    }
  }

  AG.create({
    id: 'gulp',
    title: { en: 'Gulp & Grow', tr: 'Yut ve Büyü' },
    help: {
      en: 'Swim your little fish around the reef and gulp every fish with a GREEN ring: they are smaller than you. Fish with a RED ring are bigger: a bite shrinks you, and a giant one swallows you whole.\nEat to grow through 7 sizes. Sharks sweep across the reef (watch for the red lane) and eels lunge out of the rocks.\nGrab pearls from open clams and gulp golden fish for coins. Tap to dash!',
      tr: 'Minik balığınla resifte yüz ve YEŞİL halkalı her balığı yut: onlar senden küçük. KIRMIZI halkalılar senden büyük: ısırırlarsa küçülürsün, devleri seni tek lokmada yutar.\nYiyerek 7 boy büyü. Köpekbalıkları resifi boydan boya geçer (kırmızı şeride dikkat et), yılanbalıkları kayalardan fırlar.\nAltın için açık istiridyelerdeki incileri kap ve altın balıkları yut. Atılmak için dokun!'
    },
    controls: {
      en: 'Drag your finger (or move the mouse) and your fish swims toward it · Tap or click to dash · Arrows / WASD steer, Space dashes',
      tr: 'Parmağını sürükle (ya da fareyi oynat), balığın ona doğru yüzer · Atılmak için dokun ya da tıkla · Oklar / WASD ile yön ver, Boşluk ile atıl'
    },
    ambient: ['potion-bubbles', 0.08],
    coinRate: 0.012, mastery: 8000,
    upgrades: [
      { id: 'fins', icon: '💨', max: 5, cost: 30, name: { en: 'Faster Fins', tr: 'Hızlı Yüzgeçler' }, desc: { en: '+8% swim speed and a faster dash recharge per level', tr: 'Seviye başına +%8 yüzme hızı ve daha hızlı dolan atılma' } },
      { id: 'gulp', icon: '👄', max: 5, cost: 40, name: { en: 'Big Gulp', tr: 'Koca Lokma' }, desc: { en: 'Gulp from further away and +15% points per level', tr: 'Seviye başına daha uzaktan yut ve +%15 puan' } },
      { id: 'growth', icon: '🌱', max: 4, cost: 45, name: { en: 'Growth Spurt', tr: 'Büyüme Atağı' }, desc: { en: 'Grow 15% faster from every fish per level', tr: 'Seviye başına her balıktan %15 daha hızlı büyü' } },
      { id: 'puff', icon: '🐡', max: 2, cost: 80, grow: 2.2, name: { en: 'Spiky Puff', tr: 'Dikenli Balon' }, desc: { en: 'Puff up and survive one deadly bite per level, each run', tr: 'Her turda seviye başına bir ölümcül ısırıktan şişip kurtul' } }
    ],
    init, reset, update, draw, down, move, up, keyDown
  });
})();
