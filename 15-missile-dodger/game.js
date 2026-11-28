/* Missile Dodger / Füze Atlatmaca
   A tiny stunt plane in an endless sky. Homing missiles are faster than the plane but turn wider, so tight loops
   make them overshoot, and two missiles that meet blow each other up for combo points. */
(function () {
  const { W, H, cel, rand, clamp, pick } = AG;
  const INK = AG.INK, TAU = Math.PI * 2;
  const SPEED = 250, BOOST_V = 450, TURN = 4.0, HIT_R = 18, PICK_R = 34, SC = 1.15;
  const BTN = { x: W - 80, y: H - 80, r: 54 };       // the boost button (a 108 px tap target)
  const KINDS = {
    red:    { v: 300, turn: 1.3,  fuel: 10,  len: 36, body: '#ffffff', nose: '#ff4d5e', fin: '#e23a4c', pts: 50 },
    yellow: { v: 430, turn: 0.85, fuel: 7.5, len: 42, body: '#fff6cf', nose: '#ffb703', fin: '#ff8a1c', pts: 60 },
    purple: { v: 280, turn: 2.0,  fuel: 7,   len: 30, body: '#f1e6ff', nose: '#9b6bd6', fin: '#6a3fb0', pts: 70 }
  };
  // sky colours over a run: day -> golden hour -> sunset -> night (top, bottom, cloud tint)
  const SKY = [[0, '#49b4ff', '#d8f5ff', '#ffffff'], [55, '#ff9f68', '#ffe3a3', '#fff1dc'],
    [110, '#6a3394', '#ff8a6b', '#ffd6c8'], [165, '#120b34', '#3b2a7c', '#b9a8ff']];
  const L = {
    boost: { en: 'BOOST', tr: 'TURBO' },
    combo: n => ({ en: `COMBO x${n}!`, tr: `KOMBO x${n}!` }),
    boom: { en: 'BOOM!', tr: 'BUM!' },
    chain: n => ({ en: `CHAIN x${n}!`, tr: `ZİNCİR x${n}!` }),
    close: { en: 'CLOSE CALL!', tr: 'KIL PAYI!' },
    fizzle: { en: 'FIZZLE', tr: 'SÖNDÜ' },
    flare: { en: 'FLARE SAVE!', tr: 'FİŞEK KURTARDI!' },
    shot: { en: 'SHOT DOWN!', tr: 'VURULDUN!' },
    shotBy: { en: 'A missile caught your tail', tr: 'Bir füze kuyruğunu yakaladı' },
    coin: { en: '+1 COIN', tr: '+1 ALTIN' },
    secs: n => ({ en: `${n} SECONDS!`, tr: `${n} SANİYE!` }),
    yellow: { en: 'SPEEDY MISSILES!', tr: 'HIZLI FÜZELER!' },
    purple: { en: 'SEEKER MISSILES!', tr: 'AVCI FÜZELER!' },
    salvo: { en: 'SALVO!', tr: 'YAYLIM ATEŞİ!' },
    hintTouch: { en: 'Drag anywhere to steer · Tap to boost', tr: 'Yön için sürükle · Turbo için dokun' },
    hintMouse: { en: 'Point to steer · Click to boost', tr: 'Yön için imleci göster · Turbo için tıkla' },
    hint2: { en: 'Loop tight and lure missiles into each other!', tr: 'Keskin dön, füzeleri birbirine çarptır!' }
  };

  let A, engine, nightStars;
  let turnK = 1, boostDur = 1, boostCdMax = 6, pullR = 0, starK = 1, flares = 0, flareMax = 0;   // upgrades
  let pl, cam, missiles, warns, stars, coins, decoys, booms, puffs, sparks, pops, trail;
  let T, pts, combo, comboT, bestCombo, shake, flash, dying, boostT, boostCd, nextSpawn, nextStar, nextCoin, nextArc;
  let milestone, joy, ctrl, mouseSeen, hintT, banner, seen, lastDraw, kills, closeCalls, starsGot;

  const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; };
  const sx = x => x - cam.x + W / 2, sy = y => y - cam.y + H / 2;
  const dd = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const onScreen = (x, y, m) => { const X = sx(x), Y = sy(y); m = m || 0; return X > -m && X < W + m && Y > -m && Y < H + m; };
  function hash(i, j, s) {
    let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function skyAt(t) {
    let i = 0;
    while (i < SKY.length - 1 && t > SKY[i + 1][0]) i++;
    if (i === SKY.length - 1) return SKY[i].slice(1);
    const a = SKY[i], b = SKY[i + 1], k = (t - a[0]) / (b[0] - a[0]);
    return [1, 2, 3].map(n => toHex(AG.mixHex(a[n], b[n], k)));
  }
  // AG.mixHex returns rgb(); turn it back into hex so it can be mixed again (cloud tints)
  const toHex = c => '#' + c.match(/\d+/g).slice(0, 3).map(v => (+v).toString(16).padStart(2, '0')).join('');
  const pop = (x, y, text, color, size, life) => pops.push({ x, y, text, color: color || '#fff', size: size || 26, t: life || 1, max: life || 1 });
  const addPts = n => { pts += n; };

  function init(api) {
    A = api;
    engine = api.loop('fire-crackling-short', 0);
    nightStars = Array.from({ length: 70 }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(1.2, 3), ph: rand(0, 6) }));
    api.debug = () => ({ pl, cam, missiles, warns, stars, coins, flares, combo, bestCombo, T, dying, boostCd, boostT, kills, closeCalls, starsGot, pts });
  }

  function reset(api) {
    // Rule 2: every upgrade is read once per run
    turnK = 1 + 0.12 * api.lvl('wings');
    const b = api.lvl('boost');
    boostDur = 1.0 + 0.15 * b; boostCdMax = 6 / (1 + 0.18 * b);
    const m = api.lvl('magnet');
    pullR = m ? 70 + 45 * m : 0; starK = 1 + 0.15 * m;
    flares = flareMax = api.lvl('flare');
    pl = { x: 0, y: 0, a: -0.35, roll: 0, v: SPEED, inv: 0, alive: true };
    cam = { x: Math.cos(pl.a) * 70, y: Math.sin(pl.a) * 70 };
    missiles = []; warns = []; stars = []; coins = []; decoys = []; booms = []; puffs = []; sparks = []; pops = []; trail = [];
    T = 0; pts = 0; combo = 0; comboT = 0; bestCombo = 0; shake = 0; flash = 0; dying = 0; boostT = 0; boostCd = 0;
    nextSpawn = 1.8; nextStar = 0.6; nextCoin = 4; nextArc = 2.5; milestone = 30; joy = null; mouseSeen = false;
    ctrl = api.pointer.type !== 'mouse' || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ? 'touch' : 'mouse';   // a phone that pressed the HTML Play button still gets the touch hint
    hintT = 6; banner = null; seen = {}; kills = 0; closeCalls = 0; starsGot = 0;
    for (let i = 0; i < 6; i++) spawnStar(true);
    if (engine) engine.set(false);
  }

  /* ---------- input (Rule 4): touch = floating stick + tap to boost, mouse = point + click ---------- */
  function boost(api) {
    if (!pl.alive || boostCd > 0) return;
    boostT = boostDur; boostCd = boostCdMax;
    api.sfx('trailer-whoosh-epic', { vol: 0.4, max: 900 });
    api.sfx('fire-crackling-short', { vol: 0.25, max: 500, rate: 1.4 });
    api.fx('cfxr-lines-poof', sx(pl.x), sy(pl.y), 200);
    cel.burst(sparks, pl.x - Math.cos(pl.a) * 30, pl.y - Math.sin(pl.a) * 30, 10, ['#ffd23f', '#ff9f1c', '#ffffff'], { max: 220, life: 0.5 });
    shake = Math.max(shake, 4);
  }
  function down(x, y, api) {
    if (dying || !pl.alive) return;
    const touch = api.pointer.type !== 'mouse';
    ctrl = touch ? 'touch' : 'mouse';
    if (Math.hypot(x - BTN.x, y - BTN.y) < BTN.r + 12) { if (api.time > 0.15) boost(api); joy = null; return; }
    if (touch) { joy = { ax: x, ay: y, x, y, t: api.time, moved: false }; return; }
    mouseSeen = true;
    if (api.time > 0.15) boost(api);      // the click that started the run does not boost
  }
  function move(x, y, api) {
    if (api.pointer.type === 'mouse' && !joy) { ctrl = 'mouse'; mouseSeen = true; return; }
    if (!joy) return;
    joy.x = x; joy.y = y;
    const dx = x - joy.ax, dy = y - joy.ay, d = Math.hypot(dx, dy);
    if (d > 16) joy.moved = true;
    if (d > 90) { joy.ax = x - dx / d * 90; joy.ay = y - dy / d * 90; }   // the stick follows a long drag
  }
  function up(x, y, api) {
    if (joy && !joy.moved && joy.t > 0.15 && api.time - joy.t < 0.28) boost(api);   // quick tap = boost
    joy = null;
  }
  function keyDown(code, api) {
    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'ArrowUp' || code === 'KeyW') boost(api);
  }

  /* ---------- spawning ---------- */
  function spawnStar(initial, at) {
    const a = pl.a + rand(-1.5, 1.5), d = initial ? rand(140, 560) : rand(560, 900);
    stars.push(at || { x: pl.x + Math.cos(a) * d, y: pl.y + Math.sin(a) * d, ph: rand(0, 6), pull: false });
  }
  function spawnArc() {   // a curved line of stars ahead: a route worth flying
    const a = pl.a + rand(-0.6, 0.6), d = rand(420, 560), cx0 = pl.x + Math.cos(a) * d, cy0 = pl.y + Math.sin(a) * d;
    const dir = a + Math.PI / 2 + rand(-0.4, 0.4), bend = rand(-0.25, 0.25);
    for (let i = -2; i <= 2; i++) {
      const t = dir + bend * i;
      stars.push({ x: cx0 + Math.cos(t) * i * 62, y: cy0 + Math.sin(t) * i * 62 + Math.abs(i) * bend * 60, ph: i, pull: false });
    }
  }
  function spawnCoin() {
    const a = pl.a + rand(-1.0, 1.0), d = rand(420, 640);
    coins.push({ x: pl.x + Math.cos(a) * d, y: pl.y + Math.sin(a) * d, ph: rand(0, 6), pull: false });
  }
  function kindFor() {
    const wy = T > 35 ? Math.min(0.9, (T - 35) / 50) : 0, wp = T > 70 ? Math.min(0.7, (T - 70) / 60) : 0;
    const r = Math.random() * (1 + wy + wp);
    return r < 1 ? 'red' : r < 1 + wy ? 'yellow' : 'purple';
  }
  function edgeDist(a) {
    const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    return Math.min(c > 1e-3 ? (W / 2) / c : 1e9, s > 1e-3 ? (H / 2) / s : 1e9);
  }
  function addWarn(kind, ang, delay) {
    warns.push({ kind, ang, t: 1.15 + (delay || 0), max: 1.15 + (delay || 0) });
    if (!delay) A.sfx('ui-ping', { vol: 0.3, rate: 1.5 });
    if (kind !== 'red' && !seen[kind]) { seen[kind] = 1; banner = { text: L[kind], t: 2, color: KINDS[kind].nose }; }
  }
  function launch(w) {
    const d = edgeDist(w.ang) + 60;
    const x = cam.x + Math.cos(w.ang) * d, y = cam.y + Math.sin(w.ang) * d;
    const k = KINDS[w.kind];
    missiles.push({ kind: w.kind, K: k, x, y, a: Math.atan2(pl.y - y, pl.x - x), v: k.v, fuel: k.fuel, puffT: 0, fz: 0, spin: 0,
      dead: false, close: false, nearDone: false, decoy: null, decoyT: 0, age: 0 });
    A.sfx('trailer-woosh-quick', { vol: 0.28, rate: 0.8, max: 700 });
  }

  /* ---------- hits, explosions, combos ---------- */
  function boom(x, y, s, smoky) {
    booms.push({ x, y, t: 0, max: 0.45 + 0.2 * s, r: 34 * s });
    cel.burst(sparks, x, y, Math.round(10 * s), ['#ffd23f', '#ff9f1c', '#ff5a3c', '#ffffff'], { max: 260 * s, rmax: 7, life: 0.7 });
    for (let i = 0; i < (smoky ? 7 : 4); i++) puffs.push({ x: x + rand(-14, 14) * s, y: y + rand(-14, 14) * s, r: rand(10, 16) * s, life: 1.2, max: 1.2, c: '#8d86a3', vx: rand(-30, 30), vy: rand(-30, 30) });
    if (onScreen(x, y, -20)) A.fx(s > 1.2 ? 'cfxr2-explosion-lit-omni' : 'cfxr-explosion-2', sx(x), sy(y), 120 * s + 60);
  }
  function collide(a, b, api) {
    const list = [a, b];
    a.dead = b.dead = true;
    for (let i = 0; i < list.length; i++) {                  // the blast takes out other missiles nearby: chains
      for (const o of missiles) if (!o.dead && dd(o, list[i]) < 75) { o.dead = true; list.push(o); }
    }
    const scoring = pl.alive;
    for (const m of list) {
      boom(m.x, m.y, 1.1, true);
      if (!scoring) continue;
      combo++; kills++;
      const p = m.K.pts * combo;
      addPts(p);
      pop(m.x, m.y - 26, '+' + p, '#ffe36a', 24 + Math.min(16, combo * 2), 0.9);
    }
    const cx0 = (a.x + b.x) / 2, cy0 = (a.y + b.y) / 2;
    if (scoring) {
      comboT = 3.2; bestCombo = Math.max(bestCombo, combo);
      api.addCoins(list.length >= 3 ? 3 : 1);                  // in-run coins: every missile crash pays
      if (combo >= 4) api.addCoins(1);
      pop(cx0, cy0 - 60, api.t(list.length >= 3 ? L.chain(list.length) : combo >= 2 ? L.combo(combo) : L.boom), list.length >= 3 ? '#ff8ad8' : '#ffffff', combo >= 2 ? 40 : 34, 1.2);
      api.sfx('crystal-ping-1', { vol: 0.35, rate: Math.min(2, 0.9 + combo * 0.12) });
    }
    api.sfx('trailer-boom-impact', { vol: 0.5, max: 1300 });
    api.sfx('heavy-impacts', { vol: 0.35, max: 700, rate: 1.2 });
    shake = Math.max(shake, 9 + list.length * 2); flash = Math.max(flash, 0.18);
  }
  function fizzleOut(m, api) {
    m.dead = true;
    boom(m.x, m.y, 0.6, false);
    if (api.state === 'playing') api.sfx('trailer-boom', { vol: 0.16, rate: 1.6, max: 450 });
    if (pl.alive) { addPts(10); pop(m.x, m.y - 20, api.t(L.fizzle), '#d6d0ff', 20, 0.8); }
  }
  function hitPlane(m, api) {
    m.dead = true;
    boom(m.x, m.y, 1.2, true);
    if (flares > 0) {                    // second chance: a decoy flare eats the hit and lures nearby missiles
      flares--; pl.inv = 1.8; shake = 14; flash = 0.35;
      const f = { x: pl.x - Math.cos(pl.a) * 60, y: pl.y - Math.sin(pl.a) * 60, vx: -Math.cos(pl.a) * 80, vy: -Math.sin(pl.a) * 80 + 30, t: 2.2 };
      decoys.push(f);
      for (const o of missiles) if (!o.dead && dd(o, pl) < 520) { o.decoy = f; o.decoyT = 2.0; }
      pop(pl.x, pl.y - 64, api.t(L.flare), '#ffe08a', 40, 1.5);
      api.sfx('sfx-shield-block', { vol: 0.7 });
      api.sfx('magic-smite', { vol: 0.45, max: 1000 });
      api.fx('cfxr2-sparks-hit-omni', sx(pl.x), sy(pl.y), 260);
      api.fx('cfxr3-hit-light-a-air', sx(f.x), sy(f.y), 200);
      cel.burst(sparks, pl.x, pl.y, 22, ['#fff7c2', '#ffd23f', '#ff8ad8', '#ffffff'], { max: 360 });
      return;
    }
    pl.alive = false; dying = 1.4; shake = 24; flash = 0.6; joy = null;
    boom(pl.x, pl.y, 1.8, true);
    cel.burst(sparks, pl.x, pl.y, 26, ['#ff4d5e', '#ffd23f', '#ffffff', '#6ec9ff'], { max: 420, rmax: 10, life: 1.1 });
    api.sfx('trailer-deep-impact', { vol: 0.6, max: 1800 });
    api.sfx('sfx-player-hurt', { vol: 0.5 });
    api.fx('cfxr-big-impact-hdr', sx(pl.x), sy(pl.y), 320);
    engine.set(false);
  }

  /* ---------- update ---------- */
  function flyPlane(dt, api) {
    let target = null;
    if (ctrl === 'touch' && joy) {
      const dx = joy.x - joy.ax, dy = joy.y - joy.ay;
      if (Math.hypot(dx, dy) > 14) target = Math.atan2(dy, dx);
    } else if (ctrl === 'mouse' && mouseSeen) {
      const dx = api.pointer.x - sx(pl.x), dy = api.pointer.y - sy(pl.y);
      if (Math.hypot(dx, dy) > 30) target = Math.atan2(dy, dx);
    }
    const kl = api.keys.has('ArrowLeft') || api.keys.has('KeyA'), kr = api.keys.has('ArrowRight') || api.keys.has('KeyD');
    const rate = TURN * turnK * (boostT > 0 ? 0.9 : 1);
    let turn = 0;
    if (kl || kr) turn = ((kr ? 1 : 0) - (kl ? 1 : 0)) * rate * dt;
    else if (target != null) turn = clamp(angDiff(pl.a, target), -rate * dt, rate * dt);
    pl.a += turn;
    pl.roll += (clamp(turn / (rate * dt || 1), -1, 1) - pl.roll) * Math.min(1, dt * 8);
    boostT = Math.max(0, boostT - dt); boostCd = Math.max(0, boostCd - dt);
    pl.v += ((boostT > 0 ? BOOST_V : SPEED) - pl.v) * Math.min(1, dt * (boostT > 0 ? 9 : 3));
    pl.x += Math.cos(pl.a) * pl.v * dt; pl.y += Math.sin(pl.a) * pl.v * dt;
    pl.inv = Math.max(0, pl.inv - dt);
    pushTrail();
    if (boostT > 0 && Math.random() < 0.7) puffs.push({ x: pl.x - Math.cos(pl.a) * 34, y: pl.y - Math.sin(pl.a) * 34, r: rand(5, 9), life: 0.35, max: 0.35, c: '#ffb347', vx: 0, vy: 0 });
  }
  function pushTrail() {
    const ws = 1 - 0.38 * Math.abs(pl.roll), c = Math.cos(pl.a), s = Math.sin(pl.a), w = 36 * ws * SC;
    trail.push({ x1: pl.x - c * 2 + s * w, y1: pl.y - s * 2 - c * w, x2: pl.x - c * 2 - s * w, y2: pl.y - s * 2 + c * w, life: 0.75 });
    if (trail.length > 90) trail.shift();
  }
  function followCam(dt) {
    const lead = pl.alive ? 80 + (boostT > 0 ? 50 : 0) : 0;
    const k = Math.min(1, dt * 3.5);
    cam.x += (pl.x + Math.cos(pl.a) * lead - cam.x) * k; cam.y += (pl.y + Math.sin(pl.a) * lead - cam.y) * k;
  }

  function stepMissiles(dt, api, live) {
    const spdK = 1 + Math.min(0.22, T / 450);
    for (const m of missiles) {
      if (m.dead) continue;
      m.age += dt;
      m.puffT -= dt;
      if (m.puffT <= 0) {
        m.puffT = 0.035;
        const tl = m.K.len * SC / 2 + 4;
        puffs.push({ x: m.x - Math.cos(m.a) * tl, y: m.y - Math.sin(m.a) * tl, r: rand(4, 7), life: m.fz > 0 ? 0.6 : 1.0, max: 1.0, c: m.fz > 0 ? '#6f6888' : '#f3f0ff', vx: 0, vy: 0 });
      }
      if (m.fz > 0) {                                  // out of fuel: tumbles, then pops
        m.fz -= dt; m.v *= Math.pow(0.35, dt); m.a += m.spin * dt;
        m.x += Math.cos(m.a) * m.v * dt; m.y += Math.sin(m.a) * m.v * dt;
        if (m.fz <= 0) fizzleOut(m, api);
        continue;
      }
      m.fuel -= dt;
      if (m.fuel <= 0) { m.fz = 0.9; m.spin = rand(3, 6) * (Math.random() < 0.5 ? -1 : 1); continue; }
      let tx = null, ty = null;
      if (m.decoyT > 0 && m.decoy) { m.decoyT -= dt; tx = m.decoy.x; ty = m.decoy.y; }
      else if (live && pl.alive) {
        tx = pl.x; ty = pl.y;
        if (m.kind === 'purple') { tx += Math.cos(pl.a) * pl.v * 0.3; ty += Math.sin(pl.a) * pl.v * 0.3; }   // seekers aim ahead
      }
      if (tx != null) {
        const want = Math.atan2(ty - m.y, tx - m.x);
        m.a += clamp(angDiff(m.a, want), -m.K.turn * dt, m.K.turn * dt);
      }
      m.v = m.K.v * spdK;
      m.x += Math.cos(m.a) * m.v * dt; m.y += Math.sin(m.a) * m.v * dt;
    }
    if (live) {
      for (let i = 0; i < missiles.length; i++) {
        const a = missiles[i];
        if (a.dead) continue;
        for (let j = i + 1; j < missiles.length; j++) {
          const b = missiles[j];
          if (!b.dead && a.age > 0.25 && b.age > 0.25 && dd(a, b) < 24) { collide(a, b, api); break; }
        }
      }
      for (const m of missiles) {
        if (m.dead || !pl.alive) continue;
        const d = dd(m, pl);
        if (d < HIT_R && pl.inv <= 0) { hitPlane(m, api); continue; }
        if (d < 58 && m.fz <= 0) m.close = true;
        else if (m.close && !m.nearDone && d > 95) {
          m.nearDone = true; closeCalls++;
          addPts(20); pop(pl.x, pl.y - 50, api.t(L.close) + ' +20', '#9ff7ff', 22, 0.8);
          api.sfx('film-blade-whoosh', { vol: 0.3, max: 600 });
        }
      }
    }
    // missiles far behind are cleaned up (they would run out of fuel anyway)
    missiles = missiles.filter(m => !m.dead && dd(m, pl) < 2200);
  }

  function stepPickups(dt, api) {
    nextStar -= dt; nextCoin -= dt; nextArc -= dt;
    if (nextStar <= 0) { nextStar = 0.9; if (stars.length < 9) spawnStar(false); }
    if (nextArc <= 0) { nextArc = rand(5, 7); spawnArc(); }
    if (nextCoin <= 0) { nextCoin = rand(5.5, 8); spawnCoin(); }
    const grab = (o, isCoin) => {
      const d = dd(o, pl);
      if (pullR && d < pullR) o.pull = true;
      if (o.pull) { const k = Math.min(1, dt * 9); o.x += (pl.x - o.x) * k; o.y += (pl.y - o.y) * k; }
      if (d < PICK_R) {
        o.got = true;
        if (isCoin) {
          api.addCoins(1); addPts(10);
          pop(pl.x, pl.y - 44, api.t(L.coin), '#ffd23f', 26, 1);
          api.sfx('sfx-coin-bag', { vol: 0.4, max: 700 });
          api.fx('cfxr4-shiny-treasure-content', sx(o.x), sy(o.y), 150);
        } else {
          starsGot++;
          const p = Math.round(25 * starK);
          addPts(p);
          pop(o.x, o.y - 24, '+' + p, '#fff3a6', 22, 0.7);
          api.sfx('item-pickup', { vol: 0.32, rate: 1 + (starsGot % 5) * 0.08 });
          api.fx('cfxr2-pickup-magic-star', sx(o.x), sy(o.y), 100);
        }
        cel.burst(sparks, o.x, o.y, 7, isCoin ? ['#ffd23f', '#fff09a'] : ['#ffe36a', '#ffffff'], { max: 160, rmax: 5, life: 0.5 });
      }
    };
    for (const s of stars) grab(s, false);
    for (const c of coins) grab(c, true);
    stars = stars.filter(s => !s.got && dd(s, pl) < 1400);
    coins = coins.filter(c => !c.got && dd(c, pl) < 1500);
  }

  function update(dt, api) {
    T = api.time;
    hintT -= dt;
    shake = Math.max(0, shake - dt * 40); flash = Math.max(0, flash - dt * 1.6);
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    if (dying) {
      dying -= dt;
      pl.x += Math.cos(pl.a) * pl.v * dt * 0.3; pl.y += Math.sin(pl.a) * pl.v * dt * 0.3; pl.v *= Math.pow(0.2, dt);
      followCam(dt);
      stepMissiles(dt, api, false);
      if (dying <= 0) { dying = 0; api.end(); }
      return;
    }
    flyPlane(dt, api);
    followCam(dt);
    addPts(10 * dt);                                         // survival points
    if (T >= milestone) {
      api.addCoins(2); addPts(100);
      pop(pl.x, pl.y - 80, api.t(L.secs(milestone)) + ' +100', '#7dff8a', 32, 1.4);
      api.sfx('level-up', { vol: 0.35, max: 1200 });
      api.fx('cfxr2-pickup-magic-stars', sx(pl.x), sy(pl.y) - 40, 180);
      milestone += 30;
    }
    // missiles: warnings at the screen edge first, then launch
    nextSpawn -= dt;
    const live = missiles.filter(m => m.fz <= 0).length + warns.length;
    const cap = Math.min(10, 2 + Math.floor(T / 12));
    if (nextSpawn <= 0) {
      if (live < cap) {
        nextSpawn = Math.max(1.15, 3.0 - T * 0.022);
        const ang = T < 20 ? pl.a + Math.PI + rand(-1.7, 1.7) : rand(0, TAU);
        if (T > 80 && Math.random() < 0.22 && live + 3 <= cap + 1) {
          const k = kindFor();
          for (let i = 0; i < 3; i++) addWarn(k, ang + (i - 1) * 0.28, i * 0.18);
          banner = banner || { text: L.salvo, t: 1.4, color: '#ff5a5a' };
        } else addWarn(kindFor(), ang);
      } else nextSpawn = 0.5;
    }
    for (const w of warns) { w.t -= dt; if (w.t <= 0) launch(w); }
    warns = warns.filter(w => w.t > 0);
    stepMissiles(dt, api, true);
    for (const f of decoys) { f.t -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= Math.pow(0.5, dt); if (Math.random() < 0.6) sparks.push({ x: f.x, y: f.y, vx: rand(-60, 60), vy: rand(-60, 60), life: 0.4, max: 0.4, r: rand(2, 5), color: pick(['#fff7c2', '#ffd23f', '#ff8ad8']) }); }
    decoys = decoys.filter(f => f.t > 0);
    stepPickups(dt, api);
    // the missile engines get louder the more of them are close
    const near = missiles.filter(m => m.fz <= 0 && dd(m, pl) < 420).length;
    engine.set(near > 0, Math.min(0.32, 0.08 + 0.06 * near));
    api.setScore(pts);
  }

  /* ---------- drawing ---------- */
  function cloudLayer(ctx, par, cell, s0, s1, seed, density, tint, alpha) {
    const ox = cam.x * par, oy = cam.y * par;
    const i0 = Math.floor((ox - W / 2 - 260) / cell), i1 = Math.floor((ox + W / 2 + 260) / cell);
    const j0 = Math.floor((oy - H / 2 - 200) / cell), j1 = Math.floor((oy + H / 2 + 200) / cell);
    ctx.save(); ctx.globalAlpha = alpha;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      if (hash(i, j, seed) > density) continue;
      const x = (i + hash(i, j, seed + 1)) * cell - ox + W / 2, y = (j + hash(i, j, seed + 2)) * cell - oy + H / 2;
      cel.cloud(ctx, x, y, s0 + (s1 - s0) * hash(i, j, seed + 3), tint);
    }
    ctx.restore();
  }
  function drawSky(ctx) {
    const [top, bot, tint] = skyAt(T);
    cel.sky(ctx, top, bot);
    const night = clamp((T - 115) / 50, 0, 1);
    if (night > 0) {
      ctx.save(); ctx.globalAlpha = night;
      for (const s of nightStars) {
        const x = ((s.x - cam.x * 0.03) % W + W) % W, y = ((s.y - cam.y * 0.03) % H + H) % H;
        cel.star(ctx, x, y, s.r * 2.2, s.r, 4, '#fff7c2', { line: 0, depth: 0 }, s.ph);
      }
      ctx.restore();
    }
    // the sun sinks over the run, then the moon rises
    const sunY = 110 + T * 3.4;
    if (sunY < H + 90) {
      const sc = AG.mixHex('#ffe45c', '#ff7a3c', clamp(T / 120, 0, 1));
      ctx.save(); ctx.globalAlpha = 0.25; cel.circle(ctx, 790, sunY, 92, '#fff3b0', { line: 0, depth: 0 }); ctx.restore();
      cel.circle(ctx, 790, sunY, 62, sc, { line: 5, depth: 10 });
    }
    if (night > 0) {
      const my = 120 + (1 - night) * 200;
      cel.circle(ctx, 170, my, 44, '#fff7dc', { line: 5, depth: 0 });
      cel.circle(ctx, 186, my - 8, 38, top, { line: 0, depth: 0 });
    }
    cloudLayer(ctx, 0.2, 330, 0.32, 0.5, 11, 0.42, AG.mixHex(tint, bot, 0.45), 0.75);
    cloudLayer(ctx, 0.5, 420, 0.55, 0.85, 23, 0.4, tint, 0.92);
  }
  function drawMotes(ctx) {   // world-fixed sparkles: they show how fast you are flying
    const cell = 150;
    const i0 = Math.floor((cam.x - W / 2) / cell), i1 = Math.floor((cam.x + W / 2) / cell);
    const j0 = Math.floor((cam.y - H / 2) / cell), j1 = Math.floor((cam.y + H / 2) / cell);
    ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      if (hash(i, j, 77) > 0.55) continue;
      const x = (i + hash(i, j, 78)) * cell, y = (j + hash(i, j, 79)) * cell, r = 2 + 3 * hash(i, j, 80);
      ctx.beginPath(); ctx.moveTo(x, y - r * 1.6); ctx.lineTo(x + r * 0.5, y); ctx.lineTo(x, y + r * 1.6); ctx.lineTo(x - r * 0.5, y); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function drawTrail(ctx) {
    ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = '#ffffff';
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i];
      if (a.life <= 0) continue;
      ctx.globalAlpha = clamp(b.life / 0.75, 0, 1) * 0.6; ctx.lineWidth = 3 + 3 * (b.life / 0.75);
      ctx.beginPath(); ctx.moveTo(a.x1, a.y1); ctx.lineTo(b.x1, b.y1); ctx.moveTo(a.x2, a.y2); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    }
    ctx.restore();
  }
  function drawPuffs(ctx) {
    for (const p of puffs) {
      const k = p.life / p.max;
      ctx.globalAlpha = clamp(k * 0.75, 0, 1);
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + (1 - k) * 1.3), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawStar(ctx, s, t) {
    const b = Math.sin(t * 4 + s.ph) * 3;
    ctx.save(); ctx.globalAlpha = 0.3; cel.circle(ctx, s.x, s.y + b, 24, '#fff3a6', { line: 0, depth: 0 }); ctx.restore();
    cel.star(ctx, s.x, s.y + b, 18, 8, 5, '#ffd23f', { line: 4, depth: 4, shade: '#e8a800' }, -Math.PI / 2 + Math.sin(t * 2 + s.ph) * 0.3);
    cel.gloss(ctx, s.x - 4, s.y + b - 6, 4, 2, 0.8);
  }
  function drawCoin(ctx, c, t) {
    const b = Math.sin(t * 3 + c.ph) * 4, sq = Math.abs(Math.cos(t * 3 + c.ph));
    ctx.save(); ctx.globalAlpha = 0.35; cel.circle(ctx, c.x, c.y + b, 30, '#fff09a', { line: 0, depth: 0 }); ctx.restore();
    cel.ellipse(ctx, c.x, c.y + b, 18 * (0.35 + 0.65 * sq), 18, 0, '#ffd23f', { line: 4, depth: 4, shade: '#e0a400' });
    if (sq > 0.5) cel.text(ctx, '$', c.x, c.y + b + 1, 20 * sq, '#fff7c2', { line: 3 });
  }
  function drawMissile(ctx, m, t) {
    const K = m.K, Ln = K.len;
    ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.a); ctx.scale(SC, SC);
    const low = m.fz <= 0 && m.fuel < 1.8;
    if (m.fz <= 0 && !(low && Math.sin(t * 38) > 0.2)) {
      const f = 11 + Math.random() * 9;
      cel.poly(ctx, [[-Ln / 2, -5], [-Ln / 2 - f, 0], [-Ln / 2, 5]], '#ff9f1c', { line: 3, depth: 0 });
      cel.poly(ctx, [[-Ln / 2, -2.5], [-Ln / 2 - f * 0.55, 0], [-Ln / 2, 2.5]], '#fff3a6', { line: 0, depth: 0 });
    }
    cel.poly(ctx, [[-Ln / 2 + 1, -5], [-Ln / 2 - 5, -14], [-Ln / 2 + 13, -5]], K.fin, { line: 3, depth: 2 });
    cel.poly(ctx, [[-Ln / 2 + 1, 5], [-Ln / 2 - 5, 14], [-Ln / 2 + 13, 5]], K.fin, { line: 3, depth: 2 });
    cel.rect(ctx, -Ln / 2, -6.5, Ln - 9, 13, K.body, { line: 3.5, depth: 3 }, 5);
    ctx.fillStyle = K.nose; ctx.fillRect(-Ln / 2 + 6, -4.5, 5, 9);
    cel.poly(ctx, [[Ln / 2 - 10, -6.5], [Ln / 2 + 6, 0], [Ln / 2 - 10, 6.5]], K.nose, { line: 3.5, depth: 2 });
    // angry little eye
    const ex = Ln / 2 - 17;
    cel.circle(ctx, ex, 0, 4.2, '#ffffff', { line: 2, depth: 0 });
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ex + 1.6, 0, 1.9, 0, TAU); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ex - 4, -5.5); ctx.lineTo(ex + 4, -3); ctx.moveTo(ex - 4, 5.5); ctx.lineTo(ex + 4, 3); ctx.stroke();
    ctx.restore();
    if (m.fz > 0 && Math.sin(t * 30) > 0) cel.text(ctx, '!', m.x, m.y - 24, 18, '#ff5a5a', { line: 3 });
  }
  function drawPlane(ctx, t) {
    const boosting = boostT > 0, ws = 1 - 0.38 * Math.abs(pl.roll);
    if (pl.inv > 0 && Math.sin(t * 30) < 0) ctx.globalAlpha = 0.45;
    ctx.save(); ctx.translate(pl.x, pl.y); ctx.rotate(pl.a); ctx.scale(SC, SC);
    if (boosting) {
      const f = 18 + Math.random() * 14;
      cel.poly(ctx, [[-28, -6], [-28 - f, 0], [-28, 6]], '#ff9f1c', { line: 3, depth: 0 });
      cel.poly(ctx, [[-28, -3], [-28 - f * 0.6, 0], [-28, 3]], '#fff3a6', { line: 0, depth: 0 });
    }
    cel.rect(ctx, -29, -14 * ws, 11, 28 * ws, '#ffd23f', { line: 3.5, depth: 2, shade: '#e0a400' }, 4);   // tail plane
    cel.rect(ctx, -9, -36 * ws, 20, 72 * ws, '#ffd23f', { line: 4, depth: 4, shade: '#e0a400' }, 7);      // main wing
    ctx.fillStyle = '#ff4d5e';
    ctx.fillRect(-7, -33 * ws, 16, 8 * ws); ctx.fillRect(-7, 25 * ws, 16, 8 * ws);                        // red wingtips
    if (Math.abs(pl.roll) > 0.05) {   // the low wing in a bank goes into shadow
      ctx.save(); ctx.globalAlpha = 0.28 * Math.abs(pl.roll); ctx.fillStyle = INK;
      if (pl.roll > 0) ctx.fillRect(-9, -36 * ws, 20, 34 * ws); else ctx.fillRect(-9, 2 * ws, 20, 34 * ws);
      ctx.restore();
    }
    cel.ellipse(ctx, 0, 0, 29, 8.5, 0, '#ff4d5e', { line: 4, depth: 3 });                                // fuselage
    cel.poly(ctx, [[-30, 0], [-17, -3], [-17, 3]], '#c22c3d', { line: 3, depth: 0 });                      // fin
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-24, 0); ctx.stroke();
    cel.circle(ctx, 4, 0, 6.5, '#6ec9ff', { line: 3, depth: 2 });                                         // cockpit
    cel.gloss(ctx, 2.5, -2, 2.5, 1.4, 0.9);
    // scarf
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-2, 1); ctx.quadraticCurveTo(-10, 4 + Math.sin(t * 18) * 3, -16, 2 + Math.sin(t * 18 + 1) * 4); ctx.stroke();
    cel.circle(ctx, 28, 0, 4.5, '#ffffff', { line: 3, depth: 0 });                                        // nose cap
    ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = '#e8f4ff';
    ctx.beginPath(); ctx.ellipse(31, 0, 2.6, 17, 0, 0, TAU); ctx.fill(); ctx.restore();                   // propeller blur
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5; const pa = t * 40;
    ctx.beginPath(); ctx.moveTo(31, Math.sin(pa) * 16); ctx.lineTo(31, -Math.sin(pa) * 16); ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  function drawBoom(ctx, b) {
    const k = b.t / b.max, e = 1 - Math.pow(1 - k, 3);
    ctx.save();
    ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 7 * (1 - k) + 1;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (0.6 + 1.5 * e), 0, TAU); ctx.stroke();
    ctx.restore();
    const r = b.r * (0.55 + 0.6 * e) * (1 - k * k);
    if (r > 1) {
      cel.circle(ctx, b.x, b.y, r, '#ff7a2f', { line: 4, depth: r * 0.3, shade: '#d9411e' });
      cel.circle(ctx, b.x - r * 0.12, b.y - r * 0.12, r * 0.62, '#ffd23f', { line: 0, depth: 0 });
      if (k < 0.35) cel.circle(ctx, b.x - r * 0.18, b.y - r * 0.18, r * 0.32, '#ffffff', { line: 0, depth: 0 });
    }
  }
  function drawDecoy(ctx, f, t) {
    const r = 9 + Math.sin(t * 30) * 2;
    ctx.save(); ctx.globalAlpha = 0.35; cel.circle(ctx, f.x, f.y, r * 3, '#fff3a6', { line: 0, depth: 0 }); ctx.restore();
    cel.star(ctx, f.x, f.y, r * 1.6, r * 0.7, 6, '#ffffff', { line: 3, depth: 0 }, t * 6);
  }

  function edgePoint(a, inset) {
    const d = edgeDist(a) - inset;
    return { x: clamp(W / 2 + Math.cos(a) * d, 40, W - 40), y: clamp(H / 2 + Math.sin(a) * d, 92, H - 40) };
  }
  function drawWarnings(ctx, t) {
    for (const w of warns) {
      const p = edgePoint(w.ang, 44), blink = Math.sin(t * 22) > -0.2;
      const col = KINDS[w.kind].nose;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(w.ang);
      cel.poly(ctx, [[30, 0], [12, -16], [12, 16]], col, { line: 4, depth: 3 });
      ctx.restore();
      const k = 1 - w.t / w.max;
      cel.circle(ctx, p.x, p.y, 21 + k * 4, blink ? '#ffffff' : '#ffe0e0', { line: 4, depth: 3, shade: '#ffc2c2' });
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(p.x, p.y, 28, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke(); ctx.restore();
      cel.text(ctx, '!', p.x, p.y + 1, 28, col, { line: 4 });
    }
    // missiles in flight but off the screen: small arrows on the edge
    for (const m of missiles) {
      const X = sx(m.x), Y = sy(m.y);
      if (X > -10 && X < W + 10 && Y > -10 && Y < H + 10) continue;
      const a = Math.atan2(Y - H / 2, X - W / 2), p = edgePoint(a, 22);
      const near = clamp(1 - (Math.hypot(X - W / 2, Y - H / 2) - 500) / 900, 0.25, 1);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a); ctx.globalAlpha = 0.5 + 0.5 * near; const s = 0.6 + 0.5 * near;
      cel.poly(ctx, [[14 * s, 0], [-8 * s, -11 * s], [-8 * s, 11 * s]], m.K.nose, { line: 3, depth: 0 });
      ctx.restore();
    }
  }
  function drawBoostButton(ctx, t) {
    const ready = boostCd <= 0 && pl.alive, k = ready ? 1 : 1 - boostCd / boostCdMax;
    const r = BTN.r * (ready ? 1 + Math.sin(t * 6) * 0.04 : 1);
    ctx.save(); ctx.globalAlpha = ready ? 0.95 : 0.7;
    cel.circle(ctx, BTN.x, BTN.y, r, ready ? '#ff9f1c' : '#8f86ad', { line: 5, depth: 7 });
    if (!ready) {
      ctx.fillStyle = 'rgba(255,159,28,0.75)';
      ctx.beginPath(); ctx.moveTo(BTN.x, BTN.y); ctx.arc(BTN.x, BTN.y, r - 5, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.closePath(); ctx.fill();
    }
    cel.poly(ctx, [[BTN.x + 6, BTN.y - 30], [BTN.x - 16, BTN.y + 4], [BTN.x - 1, BTN.y + 4], [BTN.x - 7, BTN.y + 28], [BTN.x + 17, BTN.y - 8], [BTN.x + 2, BTN.y - 8]], '#fff7c2', { line: 4, depth: 3 });
    ctx.restore();
    cel.text(ctx, A.t(L.boost), BTN.x, BTN.y - r - 16, 20, ready ? '#ffd23f' : '#d8d2f0', { line: 4 });
  }
  function drawHud(ctx, t, api) {
    const s = Math.floor(T), clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    cel.rect(ctx, W / 2 - 62, 16, 124, 46, '#ffffff', { line: 4, depth: 5 }, 23);
    cel.text(ctx, clock, W / 2, 40, 30, '#2d6cdf');
    for (let i = 0; i < flareMax; i++) {
      const x = W - 40 - i * 46, on = i < flares;
      ctx.save(); ctx.globalAlpha = on ? 1 : 0.35;
      cel.circle(ctx, x, 40, 18, on ? '#ff8ad8' : '#8f86ad', { line: 4, depth: 4 });
      cel.star(ctx, x, 40, 11, 5, 6, '#fff7c2', { line: 2.5, depth: 0 }, t * (on ? 2 : 0));
      ctx.restore();
    }
    if (combo >= 2 && comboT > 0) {
      const z = 1 + Math.max(0, comboT - 2.9);   // pops in, then settles
      cel.text(ctx, api.t(L.combo(combo)), W / 2, 92, 34 * z, '#ff8ad8');
      cel.rect(ctx, W / 2 - 70, 112, 140 * comboT / 3.2, 8, '#ff8ad8', { line: 2, depth: 0 }, 4);
    }
    if (banner) {
      ctx.save(); ctx.globalAlpha = clamp(banner.t * 2, 0, 1);
      cel.text(ctx, api.t(banner.text), W / 2, 150, 40, banner.color);
      ctx.restore();
    }
    drawBoostButton(ctx, t);
    if (joy && ctrl === 'touch') {
      ctx.save(); ctx.globalAlpha = 0.35;
      cel.circle(ctx, joy.ax, joy.ay, 70, '#ffffff', { line: 4, depth: 0 });
      ctx.globalAlpha = 0.7;
      const dx = joy.x - joy.ax, dy = joy.y - joy.ay, d = Math.hypot(dx, dy), m = Math.min(d, 70) / (d || 1);
      cel.circle(ctx, joy.ax + dx * m, joy.ay + dy * m, 26, '#ffd23f', { line: 4, depth: 4 });
      ctx.restore();
    }
    if (hintT > 0 && pl.alive) {
      ctx.save(); ctx.globalAlpha = clamp(hintT, 0, 1);
      cel.text(ctx, api.t(ctrl === 'mouse' ? L.hintMouse : L.hintTouch), W / 2, H - 92, 28, '#ffffff');
      cel.text(ctx, api.t(L.hint2), W / 2, H - 54, 24, '#ffd23f');
      ctx.restore();
    }
  }

  function idle(dt) {   // the menu: the plane loops lazily across the sky
    pl.a += 0.55 * dt; pl.roll += (0.55 - pl.roll) * Math.min(1, dt * 3);
    pl.x += Math.cos(pl.a) * SPEED * dt; pl.y += Math.sin(pl.a) * SPEED * dt;
    pushTrail(); followCam(dt);
  }
  function stepVisuals(dt) {
    for (const b of booms) b.t += dt;
    booms = booms.filter(b => b.t < b.max);
    for (const p of puffs) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    puffs = puffs.filter(p => p.life > 0);
    if (puffs.length > 900) puffs.splice(0, puffs.length - 900);
    for (const q of trail) q.life -= dt;
    while (trail.length && trail[0].life <= 0) trail.shift();
    for (const q of pops) { q.t -= dt; q.y -= 46 * dt; }
    pops = pops.filter(q => q.t > 0);
  }

  function draw(ctx, api) {
    const now = performance.now();
    let rdt = lastDraw ? Math.min(0.05, (now - lastDraw) / 1000) : 0;
    lastDraw = now;
    if (api.state === 'paused') rdt = 0;
    const t = api.state === 'playing' ? api.time : now / 1000;
    if (api.state === 'menu') idle(rdt);
    if (api.state === 'over') {
      stepMissiles(rdt, api, false); followCam(rdt);
      shake = Math.max(0, shake - rdt * 40); flash = Math.max(0, flash - rdt * 1.6);
    }
    stepVisuals(rdt);

    drawSky(ctx);
    ctx.save();
    const shx = shake > 0.5 ? rand(-shake, shake) : 0, shy = shake > 0.5 ? rand(-shake, shake) : 0;
    ctx.translate(Math.round(W / 2 - cam.x + shx), Math.round(H / 2 - cam.y + shy));
    drawMotes(ctx);
    drawTrail(ctx);
    drawPuffs(ctx);
    for (const s of stars) if (onScreen(s.x, s.y, 40)) drawStar(ctx, s, t);
    for (const c of coins) if (onScreen(c.x, c.y, 40)) drawCoin(ctx, c, t);
    for (const f of decoys) drawDecoy(ctx, f, t);
    for (const m of missiles) if (onScreen(m.x, m.y, 60)) drawMissile(ctx, m, t);
    if (pl.alive) drawPlane(ctx, t);
    for (const b of booms) drawBoom(ctx, b);
    cel.particles(ctx, sparks, rdt);
    for (const q of pops) { ctx.save(); ctx.globalAlpha = clamp(q.t / q.max * 2, 0, 1); cel.text(ctx, q.text, q.x, q.y, q.size, q.color); ctx.restore(); }
    ctx.restore();
    // a few near clouds drift over the action for depth
    cloudLayer(ctx, 1.35, 900, 0.9, 1.25, 41, 0.22, '#ffffff', 0.38);
    if (flash > 0) { ctx.save(); ctx.globalAlpha = Math.min(0.6, flash); ctx.fillStyle = '#fff8e6'; ctx.fillRect(0, 0, W, H); ctx.restore(); }

    if (api.state === 'menu') return;
    drawWarnings(ctx, t);
    drawHud(ctx, t, api);
    if (!pl.alive) {
      cel.text(ctx, api.t(L.shot), W / 2, H / 2 - 40, 64, '#ff5a6e');
      cel.text(ctx, api.t(L.shotBy), W / 2, H / 2 + 14, 28, '#ffffff');
    }
  }

  AG.create({
    id: 'missile',
    title: { en: 'Missile Dodger', tr: 'Füze Atlatmaca' },
    help: {
      en: 'Fly a tiny stunt plane through an endless sky while homing missiles chase you.\nMissiles are faster than you but turn wider: loop tight so they overshoot, and lure them into each other for combo explosions. Out of fuel, they fizzle.\nGrab stars and gold coins, boost away when it gets tight, and stay in the air as long as you can!',
      tr: 'Sonsuz gökyüzünde minik bir akrobasi uçağıyla uç, güdümlü füzeler peşinde.\nFüzeler senden hızlı ama daha geniş döner: keskin dön ki ıskalasınlar, onları birbirine çarptırıp kombo patlamaları yarat. Yakıtı biten füzeler söner.\nYıldızları ve altınları topla, sıkışınca turboyla kaç ve havada olabildiğince uzun kal!'
    },
    controls: {
      en: 'Drag anywhere: the plane turns the way you drag · Tap (or the BOOST button) to boost · Mouse: point to steer, click to boost · Arrows / A-D steer, Space boosts',
      tr: 'Herhangi bir yerde sürükle: uçak sürüklediğin yöne döner · Turbo için dokun (ya da TURBO düğmesine) · Fare: yön için imleci göster, turbo için tıkla · Oklar / A-D yön verir, Boşluk turbo'
    },
    ambient: ['wind-howling-night', 0.1],
    coinRate: 0.012, mastery: 8000,
    upgrades: [
      { id: 'wings', icon: '🛩️', max: 5, cost: 25, name: { en: 'Stunt Wings', tr: 'Akrobasi Kanatları' }, desc: { en: 'Turn 12% tighter per level', tr: 'Seviye başına %12 daha keskin dönüş' } },
      { id: 'boost', icon: '🔥', max: 4, cost: 40, name: { en: 'Afterburner', tr: 'Art Yakıcı' }, desc: { en: 'Boost recharges 18% faster and lasts longer per level', tr: 'Seviye başına turbo %18 daha hızlı dolar ve daha uzun sürer' } },
      { id: 'magnet', icon: '🧲', max: 4, cost: 30, name: { en: 'Star Magnet', tr: 'Yıldız Mıknatısı' }, desc: { en: 'Pull stars and coins in from further away, +15% star points per level', tr: 'Seviye başına yıldızları ve altınları daha uzaktan çek, +%15 yıldız puanı' } },
      { id: 'flare', icon: '🎆', max: 2, cost: 80, grow: 2.2, name: { en: 'Decoy Flare', tr: 'Yem Fişeği' }, desc: { en: 'Each level: one flare per run that takes a hit for you and lures nearby missiles away', tr: 'Her seviye: turda bir kez darbeyi senin yerine alan ve yakındaki füzeleri çeken bir fişek' } }
    ],
    init, reset, update, draw, down, move, up, keyDown
  });
})();
