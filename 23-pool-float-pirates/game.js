/* Pool Float Pirates / Havuz Korsanları
   Turn-based backyard pool battles: drag back to lob water balloons, beach balls and squirt shots at rival kids
   on floaties. Fill a floatie's wobble meter and its rider tips into the water. */
(function () {
  'use strict';
  const { W, H, cel, rand, clamp, lerp } = AG;
  const INK = cel.INK;
  const POOL_L = 58, POOL_R = 902, DECK = 384, WATER = 400, FLOOR = 560, FENCE_TOP = 150;
  const G = 900, VMAX = 1000, MAX_PULL = 170, STEP = 1 / 120;
  const PLAYER_X = 172;
  const TRAY = { x: 14, y: 516, w: 76, h: 72, gap: 8 };
  const AMMO = ['balloon', 'ball', 'squirt'];
  const WIND_K = { balloon: 1, ball: 1.6, drop: 0 };
  const ease = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2;
  const sgn = v => (v < 0 ? -1 : 1);

  const KINDS = {
    duck: { rx: 58, seat: 24, s: 1 },
    flamingo: { rx: 50, seat: 18, s: 1, grip: 55, ammo: ['balloon'], name: { en: 'Fifi', tr: 'Fifi' },
      kid: { skin: '#f1b98a', shirt: '#ff7ab8', hair: '#ffd166', hat: 'sun', eye: 'shades' } },
    donut: { rx: 54, seat: 16, s: 1, grip: 65, ammo: ['balloon', 'balloon', 'ball'], name: { en: 'Dex', tr: 'Dex' },
      kid: { skin: '#c98a5a', shirt: '#4cc9f0', hair: '#2b1a12', hat: 'cap', eye: 'normal' } },
    shark: { rx: 62, seat: 20, s: 1, grip: 75, ammo: ['balloon', 'balloon', 'ball'], name: { en: 'Finn', tr: 'Finn' },
      kid: { skin: '#ffd9b3', shirt: '#80ed99', hair: '#e8590c', hat: 'goggles', eye: 'normal' } },
    croc: { rx: 70, seat: 18, s: 1, grip: 85, ammo: ['balloon', 'ball'], name: { en: 'Coco', tr: 'Coco' },
      kid: { skin: '#8d5a3b', shirt: '#b388ff', hair: '#1a1030', hat: 'bucket', eye: 'normal' } },
    whale: { rx: 104, seat: 42, s: 1.2, grip: 125, ammo: ['volley'], boss: true, name: { en: 'Captain Cannonball', tr: 'Kaptan Gülle' },
      kid: { skin: '#f5c49a', shirt: '#264653', hair: '#3b2416', hat: 'tricorn', eye: 'normal', stache: true } }
  };
  const PLAYER_KID = { skin: '#ffcf9e', shirt: '#ff5a5f', stripe: '#ffffff', hair: '#6b3b1f', hat: 'paper', eye: 'patch' };
  // every float and rider is drawn and hit-tested 1.3x the size it is authored at
  const SC = 1.3;
  for (const k in KINDS) { const K = KINDS[k]; K.rx *= SC; K.seat *= SC; K.s *= SC; }
  const STYLE = {
    direct: [30, { en: 'DIRECT HIT!', tr: 'TAM İSABET!' }, '#ffd23f'],
    double: [60, { en: 'DOUBLE KNOCK!', tr: 'ÇİFTE DARBE!' }, '#ff9f1c'],
    bank: [80, { en: 'BANK SHOT!', tr: 'SEKTİRME!' }, '#7df9ff']
  };

  let A, actors, player, shots, emitters, coins, ripples, fx, pops, banner, clouds, coinsFly;
  let phase = 'intro', phaseT = 0, wave = 1, wind = 0, turn = 0, queue = [], cur = null, settleT = 0;
  let shake = 0, flash = 0, aiming = false, dragS = { x: 0, y: 0 }, pull = { x: 0, y: 0 }, kb = null, creak = 0;
  let sel = 'balloon', ammo, spares = 0, saves = 0, shotHits = new Set(), clock = 0, hintT = 0, saveT = 0, acc = 0;
  let previewT = 0.3, gripMax = 100, splashK = 1, bounty = 0, stats, announced = false, sndBudget = 4;

  const rivalK = () => 1 + 0.06 * (wave - 1);
  const rivalsLeft = () => actors.filter(a => a.side === 'rival' && a.state === 'ok').length;

  /* ---------- water surface: two gentle waves plus splash ripples ---------- */
  function surf(x) {
    let y = WATER + Math.sin(x * 0.028 + clock * 2.1) * 3 + Math.sin(x * 0.067 - clock * 1.5) * 2;
    for (const r of ripples) {
      const d = Math.abs(x - r.x), front = 40 + 380 * r.t;
      if (d < front) y += r.amp * Math.exp(-r.t * 2.4) * Math.sin(d * 0.09 - r.t * 12) * Math.exp(-d / (60 + 240 * r.t));
    }
    return y;
  }
  function ripple(x, amp) { ripples.push({ x, t: 0, amp }); if (ripples.length > 8) ripples.shift(); }

  function pop(x, y, text, color, size) { pops.push({ x: clamp(x, 90, W - 90), y: clamp(y, 100, H - 60), text, color: color || '#ffffff', size: size || 24, t: 1.2 }); }
  function say(text, color, dur) { banner = { text, color: color || '#ffd23f', t: dur || 1.4, dur: dur || 1.4 }; }
  function setPhase(p) { phase = p; phaseT = 0; settleT = 0; }
  function snd(name, o) { if (sndBudget-- > 0) A.sfx(name, o); }

  function mkActor(kind, x, side) {
    const K = KINDS[kind];
    return { kind, K, side, x, home: x, vx: 0, tilt: 0, tiltV: 0, wob: 0, grip: K.grip || 100, state: 'ok', f: side === 'player' ? 1 : -1,
      s: K.s, ph: rand(0, 6), hitT: 0, tipT: 0, tipDir: 1, kidX: 0, kidY: 0, kidVx: 0, kidVy: 0, kidIn: false, outT: 0,
      arm: side === 'player' ? -0.5 : -Math.PI + 0.5, throwT: 0, first: true, plan: null, acc: 0, accT: 0,
      look: side === 'player' ? PLAYER_KID : K.kid };
  }
  const hipOf = a => ({ x: a.x - a.f * 4 * a.s, y: surf(a.x) - a.K.seat });
  function shoulderOf(a) { const h = hipOf(a); return { x: h.x + a.f * 6 * a.s, y: h.y - 34 * a.s }; }
  function launchFrom(a, ang) { const s = shoulderOf(a); return { x: s.x + Math.cos(ang) * 24 * a.s, y: s.y + Math.sin(ang) * 24 * a.s }; }
  function topOf(a) { return surf(a.x) - a.K.seat - 76 * a.s; }

  function hitTest(a, x, y, r) {
    const wl = surf(a.x), s = a.s;
    // the float: an ellipse on the water line
    const ex = (x - a.x) / (a.K.rx + r), ey = (y - (wl - 6 * s)) / (24 * s + r);
    if (ex * ex + ey * ey <= 1) return true;
    // the kid: a capsule from the hips to the top of the head
    const hx = a.x - a.f * 4 * s, y0 = wl - a.K.seat, y1 = wl - a.K.seat - 72 * s;
    const cy = clamp(y, y1, y0);
    return Math.hypot(x - hx, y - cy) <= 18 * s + r;
  }
  function boxDist(a, x, y) {
    const wl = surf(a.x), top = wl - a.K.seat - 76 * a.s;
    const dx = Math.max(0, Math.abs(x - a.x) - a.K.rx * 0.8);
    const dy = Math.max(0, top - y, y - wl);
    return Math.hypot(dx, dy);
  }

  /* ---------- run setup ---------- */
  function init(api) {
    A = api;
    clouds = Array.from({ length: 4 }, (_, i) => ({ x: 120 + i * 260 + rand(-40, 40), y: rand(70, 150), s: rand(0.45, 0.75), v: rand(6, 14) }));
    api.peek = () => ({
      phase, wave, wind, G, VMAX, MAX_PULL, STEP, WK: WIND_K, sel, turn, spares, saves, previewT,
      ammo: { balloon: ammo.balloon, ball: ammo.ball, squirt: 99 },
      shoulder: shoulderOf(player), arm: 24 * player.s,
      player: { x: player.x, wob: player.wob, grip: player.grip, state: player.state },
      rivals: actors.filter(a => a.side === 'rival' && a.state === 'ok').map(a => ({ x: a.x, y: surf(a.x) - a.K.seat - 30 * a.s, wob: a.wob, grip: a.grip, kind: a.kind })),
      coins: coins.map(c => ({ x: c.x, y: coinY(c) })), shots: shots.length + emitters.length, soaked: stats.soaked, styles: stats.styles, taken: Math.round(stats.taken), hits: stats.hits
    });
    api.jumpWave = n => { if (api.state === 'playing') startWave(n); };   // test hook: skip to a wave
  }

  function reset(api) {
    previewT = 0.3 + 0.15 * api.lvl('scope');
    gripMax = Math.round(120 * (1 + 0.2 * api.lvl('grip')));
    bounty = api.lvl('bounty'); splashK = 1 + 0.12 * bounty;
    spares = api.lvl('spare'); saves = 0;
    shots = []; emitters = []; coins = []; ripples = []; fx = []; pops = []; coinsFly = []; banner = null;
    shake = 0; flash = 0; aiming = false; kb = null; pull = { x: 0, y: 0 }; sel = 'balloon'; saveT = 0; acc = 0;
    ammo = { balloon: 3, ball: 1, squirt: Infinity };
    player = mkActor('duck', PLAYER_X, 'player'); player.grip = gripMax;
    actors = [player];
    turn = 0; wind = 0; queue = []; cur = null; shotHits = new Set(); hintT = 0;
    stats = { soaked: 0, styles: 0, shots: 0, taken: 0, hits: 0 };
    startWave(1);
  }

  const pickFrom = a => a[Math.floor(Math.random() * a.length)];
  function startWave(n) {
    wave = n;
    actors = actors.filter(a => a === player);
    const boss = n % 3 === 0;
    const pool = n < 2 ? ['flamingo'] : n < 4 ? ['flamingo', 'donut', 'shark'] : ['flamingo', 'donut', 'shark', 'croc'];
    let list;
    if (n === 1) list = [['flamingo', 720]];
    else if (boss) list = n >= 6 ? [[pickFrom(pool), 530], ['whale', 770]] : [['whale', 740]];
    else {
      const cnt = n === 2 || n === 4 ? 2 : 3;
      const homes = cnt === 2 ? [600, 800] : [530, 680, 822];
      const bag = pool.slice().sort(() => Math.random() - 0.5);
      list = homes.map((h, i) => [bag[i % bag.length], h]);
    }
    const scale = 1 + 0.12 * (n - 1);
    for (const [k, h] of list) { const a = mkActor(k, h, 'rival'); a.grip = Math.round(KINDS[k].grip * scale); actors.push(a); }
    if (n > 1) {
      ammo.balloon = Math.min(9, ammo.balloon + 2); ammo.ball = Math.min(4, ammo.ball + 1);
      pop(150, 490, { en: '+2 balloons  +1 beach ball', tr: '+2 balon  +1 plaj topu' }, '#ffffff', 22);
    }
    spawnCoin(); if (boss) spawnCoin();
    setPhase('intro'); announced = false;
  }

  function spawnCoin() {
    if (coins.length >= 3) return;
    for (let i = 0; i < 20; i++) {
      const x = rand(290, 870);
      if (actors.every(a => Math.abs(a.home - x) > a.K.rx + 30) && coins.every(c => Math.abs(c.x - x) > 60)) { coins.push({ x, ph: rand(0, 6), t: 0 }); return; }
    }
  }
  const coinY = c => surf(c.x) - 14 + Math.sin(clock * 2.3 + c.ph) * 2;
  function collectCoin(c) {
    coins.splice(coins.indexOf(c), 1);
    A.addCoins(1); A.addScore(15);
    A.sfx('item-pickup', { vol: 0.5, rate: 1.2 });
    A.fx('cfxr2-pickup-magic-star', c.x, coinY(c) - 10, 110);
    pop(c.x, coinY(c) - 40, { en: '+1 coin', tr: '+1 altın' }, '#ffd23f', 24);
    coinsFly.push({ sx: c.x, sy: coinY(c), t: 0 });
  }
  function flyCoins(n, x, y) { for (let i = 0; i < Math.min(n, 6); i++) coinsFly.push({ sx: x + rand(-20, 20), sy: y + rand(-10, 10), t: -i * 0.08 }); }

  /* ---------- turns ---------- */
  function playerTurn() {
    turn++;
    const lim = Math.min(1, 0.3 + 0.1 * wave);
    wind = Math.round(rand(-1, 1) * lim * 200);
    if (Math.abs(wind) < 14) wind = 0;
    if (turn > 1 && Math.random() < 0.3) spawnCoin();
    if (ammo[sel] <= 0) sel = ammo.balloon > 0 ? 'balloon' : 'squirt';
    shotHits = new Set(); kb = null;
    setPhase('aim');
    say({ en: 'YOUR TURN!', tr: 'SIRA SENDE!' }, '#ffd23f', 0.9);
    if (wind) A.sfx('trailer-woosh', { vol: 0.18, max: 700, rate: 0.8 });
  }

  function afterPlayerShot() {
    const hitR = [...shotHits].filter(a => a.side === 'rival').length;
    if (hitR >= 2) style('double', W / 2, 200);
    if (!rivalsLeft()) return waveClear();
    queue = actors.filter(a => a.side === 'rival' && a.state === 'ok').sort((a, b) => a.x - b.x);
    nextRival();
  }
  function nextRival() {
    if (phase === 'lost') return;
    if (!rivalsLeft()) return waveClear();
    cur = null;
    while (queue.length) { const a = queue.shift(); if (a.state === 'ok') { cur = a; break; } }
    if (!cur) return playerTurn();
    cur.plan = planShot(cur);
    setPhase('raim');
    const nm = cur.K.name;
    say({ en: `${nm.en.toUpperCase()}'S TURN`, tr: `SIRA: ${nm.tr.toLocaleUpperCase('tr-TR')}` }, cur.K.boss ? '#ff6b6b' : '#ffffff', 0.85);
  }
  function waveClear() {
    setPhase('clear');
    const bonus = 50 * wave;
    A.addScore(bonus);
    say({ en: `WAVE ${wave} CLEAR! +${bonus}`, tr: `${wave}. DALGA TAMAM! +${bonus}` }, '#80ed99', 1.9);
    A.sfx('rpg-item-jingle', { vol: 0.5 });
    A.fx('cfxr3-hit-magical-stars-rainbow', W / 2, 230, 420);
    if (player.wob > 0) {
      player.wob = Math.max(0, player.wob - player.grip * 0.5);
      pop(player.x, topOf(player) - 30, { en: 'Dried off!', tr: 'Kurulandın!' }, '#7df9ff', 22);
    }
  }

  /* rival AI: aim at the player through the wind with a brute-force arc search, then add a human error
     that shrinks every wave (and is bigger on each rival's first throw of a wave) */
  function simMiss(x, y, vx, vy, ax, tx, ty) {
    let best = 1e9;
    for (let i = 0; i < 360; i++) {
      vx += ax * STEP; vy += G * STEP; x += vx * STEP; y += vy * STEP;
      const d = Math.hypot(x - tx, y - ty); if (d < best) best = d;
      if (y > WATER + 10 || x < -60 || x > W + 60) break;
    }
    return best;
  }
  function planShot(a) {
    let kind = pickFrom(a.K.ammo);
    if (kind === 'volley' && a.volleyed) kind = 'balloon';   // the captain's double shot comes every other turn
    a.volleyed = kind === 'volley';
    if (kind === 'ball' && wave < 2) kind = 'balloon';
    const simKind = kind === 'ball' ? 'ball' : 'balloon';
    // the rival picks a landing spot near the player: the miss distance shrinks every wave
    const crowd = 1 + 0.1 * (rivalsLeft() - 1);
    const sigma = Math.max(24, 165 - 14 * (wave - 1)) * (a.first ? 1.35 : 1) * (a.K.boss ? 1.15 : 1) * crowd;
    const aims = [];
    for (let n = kind === 'volley' ? 2 : 1; n > 0; n--) {
      const tx = player.x + gauss() * sigma, ty = surf(player.x) - player.K.seat - 30 * player.s;
      let best = null;
      for (const e of [rand(0.5, 0.75), rand(0.85, 1.12)]) {
        const ang = -Math.PI + e;
        for (let k = 0.2; k <= 1.0001; k += 0.0125) {
          const p = launchFrom(a, ang), v = VMAX * k;
          const m = simMiss(p.x, p.y, Math.cos(ang) * v, Math.sin(ang) * v, wind * WIND_K[simKind], tx, ty);
          if (!best || m < best.m) best = { m, ang, k };
        }
      }
      aims.push({ ang: best.ang + gauss() * 0.01, k: clamp(best.k, 0.12, 1) });
    }
    return { kind, ang: aims[0].ang, k: aims[0].k, aims };
  }
  function rivalFire(a) {
    const p = a.plan;
    for (const q of p.aims) fire(a, p.kind === 'volley' ? 'balloon' : p.kind, q.ang, q.k);
    a.first = false;
    setPhase('rfly');
  }

  /* ---------- shooting ---------- */
  function fire(owner, kind, ang, k) {
    const p = launchFrom(owner, ang);
    owner.throwT = 0.3; owner.arm = ang;
    if (kind === 'squirt') {
      emitters.push({ owner, ang, n: 12, t: 0.03, range: 260 + 560 * k, fxDone: false });
      A.sfx('potion-bubbles', { vol: 0.45, rate: 1.7, max: 650 });
      A.fx('cfxr-water-splash-smaller', p.x, p.y, 60);
      return;
    }
    const v = VMAX * k;
    const mk = a2 => shots.push({ kind: kind === 'ball' ? 'ball' : 'balloon', owner, x: p.x, y: p.y, vx: Math.cos(a2) * v, vy: Math.sin(a2) * v,
      r: kind === 'ball' ? 16 : owner.K.boss ? 14 : 12, age: 0, bounces: 0, bank: false, hit: new Set(), spin: 0 });
    mk(ang);
    A.sfx(kind === 'ball' ? 'sfx-fishing-cast' : 'bow-release-1', { vol: 0.5, rate: kind === 'ball' ? 1.2 : 1.35 });
    A.sfx('trailer-woosh-quick', { vol: 0.25, max: 600 });
    A.fx('cfxr-lines-poof', p.x, p.y, 90);
  }

  function aimVec() {
    if (kb) return { ang: kb.ang, k: kb.k, len: kb.k * MAX_PULL };
    const len = Math.hypot(pull.x, pull.y);
    let ang = Math.atan2(-pull.y, -pull.x);
    if (ang > 0.45) ang = 0.45; else if (ang < -1.5) ang = -1.5;
    return { ang, k: clamp(len / MAX_PULL, 0, 1), len };
  }
  function playerFire(ang, k) {
    if (phase !== 'aim') return;
    if (ammo[sel] <= 0) sel = 'squirt';
    if (sel !== 'squirt') ammo[sel]--;
    stats.shots++;
    shotHits = new Set();
    fire(player, sel, ang, k);
    aiming = false; kb = null;
    setPhase('fly');
  }

  /* ---------- damage, tipping, the spare floatie ---------- */
  function damage(a, amt, push, src) {
    if (a.state !== 'ok' || !(amt > 0)) return;
    a.wob += amt; a.vx += push; a.hitT = 0.35;
    a.tiltV += sgn(push || -a.f) * (0.8 + amt * 0.07);
    a.acc += amt; a.accT = 0.22;
    if (src === 'player' && a.side === 'rival') { A.addScore(Math.round(amt)); shotHits.add(a); }
    if (a === player && src === 'rival') { stats.taken += amt; stats.hits++; }
    if (a === player && amt >= 4) { snd('sfx-player-hurt', { vol: 0.3, rate: 1.35, max: 600 }); shake = Math.max(shake, 0.22); }
    if (a.wob >= a.grip) {
      if (a === player && spares > 0) saveMe();
      else { a.wob = a.grip; startTip(a, sgn(push || -a.f)); }
    }
  }
  function startTip(a, dir) {
    a.state = 'tip'; a.tipT = 0; a.tipDir = dir;
    const h = hipOf(a);
    a.kidX = h.x; a.kidY = h.y - 30 * a.s; a.kidVx = dir * 150; a.kidVy = -400; a.kidIn = false;
    A.sfx('trailer-woosh-quick', { vol: 0.4 });
    A.fx('cfxr2-hit', a.x, topOf(a) + 30, 120);
    if (a.side === 'rival') {
      stats.soaked++;
      const pts = a.K.boss ? 300 + 50 * wave : 100 + 20 * wave;
      A.addScore(pts);
      pop(a.x, topOf(a) - 34, { en: `SOAKED! +${pts}`, tr: `SIRILSIKLAM! +${pts}` }, '#7df9ff', 30);
      const c = bounty + (a.K.boss ? 2 : 0);
      if (c) { A.addCoins(c); flyCoins(c, a.x, topOf(a)); A.sfx('sfx-coin-bag', { vol: 0.45 }); }
      shake = Math.max(shake, 0.3);
    } else {
      setPhase('lost'); queue = []; aiming = false;
      say({ en: 'SPLASH! YOU FELL IN!', tr: 'CUMBUL! SUYA DÜŞTÜN!' }, '#ff6b6b', 2.2);
      shake = 0.5;
    }
  }
  function saveMe() {
    spares--; saves++;
    player.wob = Math.round(player.grip * 0.45);
    saveT = 1.6; flash = 0.3; shake = Math.max(shake, 0.3);
    say({ en: 'SPARE FLOATIE!', tr: 'YEDEK SİMİT!' }, '#7df9ff', 1.5);
    A.sfx('sfx-shield-block', { vol: 0.6 }); A.sfx('sfx-heal', { vol: 0.5 });
    A.fx('cfxr3-hit-magical-stars-rainbow', player.x, topOf(player) + 20, 280);
    A.fx('cfxr2-pickup-heart', player.x, topOf(player) - 20, 120, { delay: 200 });
  }
  function style(kind, x, y) {
    const S = STYLE[kind];
    A.addScore(S[0]); stats.styles++;
    pop(x, y, { en: `${S[1].en} +${S[0]}`, tr: `${S[1].tr} +${S[0]}` }, S[2], 30);
    A.sfx('crystal-ping-1', { vol: 0.45, rate: kind === 'bank' ? 1.3 : 1.1 });
    A.fx('cfxr2-pickup-magic-stars', x, y + 20, 150);
  }

  function popBalloon(s, direct) {
    const mine = s.owner === player;
    const R = mine ? 84 * splashK : s.owner.K.boss ? 70 : 58;
    const base = mine ? 30 * splashK : 15 * rivalK(), dirB = mine ? 16 * splashK : 10 * rivalK();
    const src = mine ? 'player' : 'rival';
    for (const a of actors) {
      if (a.state !== 'ok') continue;
      const d = a === direct ? 0 : boxDist(a, s.x, s.y), f = clamp(1 - d / R, 0, 1);
      if (f <= 0) continue;
      let amt = base * (mine ? f : f * f) + (a === direct ? dirB : 0);
      if (a === s.owner) amt *= 0.5; else if (a.side === s.owner.side) amt *= 0.45;
      const dx = a.x - s.x;
      damage(a, amt, (Math.abs(dx) < 4 ? -a.f : sgn(dx)) * 230 * f * (mine ? splashK : 1), src);
    }
    if (mine && direct && direct.side === 'rival') style('direct', direct.x, topOf(direct) - 70);
    if (mine) for (const c of coins.slice()) if (Math.hypot(c.x - s.x, coinY(c) - s.y) < R * 0.7) collectCoin(c);
    const onWater = s.x > POOL_L && s.x < POOL_R && s.y > WATER - 40;
    if (onWater) ripple(s.x, 7);
    cel.burst(fx, s.x, s.y, 16, ['#bff0ff', '#7fdcff', '#ffffff'], { min: 120, max: 380, g: 900, rmax: 7 });
    A.fx('cfxr-water-splash', s.x, s.y - 10, 190);
    snd('splash-3', { vol: 0.55, rate: rand(0.95, 1.15), max: 900 });
    shake = Math.max(shake, 0.14);
  }
  function ballHit(s, a) {
    s.hit.add(a);
    const mine = s.owner === player, wl = surf(a.x), cx = a.x, cy = wl - a.K.seat - 20 * a.s;
    const vx0 = s.vx, vy0 = s.vy, speed = Math.hypot(vx0, vy0);
    let nx = s.x - cx, ny = s.y - cy; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    const dot = s.vx * nx + s.vy * ny;
    if (dot < 0) { s.vx -= 2 * dot * nx; s.vy -= 2 * dot * ny; }
    s.vx *= 0.6; s.vy *= 0.6;
    let amt = (mine ? 14 + speed * 0.012 : 10 + speed * 0.008) * (mine ? splashK : rivalK());
    if (a === s.owner) amt *= 0.5; else if (a.side === s.owner.side) amt *= 0.45;
    damage(a, amt, vx0 * 0.45 + sgn(vx0) * 60, mine ? 'player' : 'rival');
    if (mine && s.bank && a.side === 'rival') style('bank', a.x, topOf(a) - 70);
    A.fx('cfxr2-hit', s.x, s.y, 120);
    snd('punch-hit', { vol: 0.5, rate: 1.25 });
    shake = Math.max(shake, 0.2);
  }

  /* ---------- physics (fixed steps) ---------- */
  function stepShot(s, h) {
    s.age += h;
    if (s.kind === 'drop') s.vy += 160 * h; else { s.vy += G * h; s.vx += wind * WIND_K[s.kind] * h; }
    s.x += s.vx * h; s.y += s.vy * h;
    if (s.kind === 'ball') s.spin += s.vx * h * 0.03;
    if (s.owner === player) for (const c of coins.slice()) if (Math.hypot(c.x - s.x, coinY(c) - s.y) < 26 + s.r) collectCoin(c);
    for (const a of actors) {
      if (a.state !== 'ok' || s.hit.has(a)) continue;
      if (a === s.owner && (s.age < 0.45 || s.kind === 'drop')) continue;
      if (!hitTest(a, s.x, s.y, s.r)) continue;
      if (s.kind === 'balloon') { popBalloon(s, a); return false; }
      if (s.kind === 'drop') {
        const mine = s.owner === player;
        let amt = 1.5 * (mine ? splashK : rivalK());
        if (a.side === s.owner.side) amt *= 0.4;
        damage(a, amt, sgn(s.vx) * 18, mine ? 'player' : 'rival');
        if (!s.em.fxDone) { s.em.fxDone = true; A.fx('cfxr-water-splash-small', s.x, s.y, 90); snd('splash-3', { vol: 0.3, rate: 1.5, max: 400 }); }
        return false;
      }
      ballHit(s, a);
    }
    // fence posts at both edges of the yard
    if ((s.x < 14 + s.r || s.x > W - 14 - s.r) && s.y > FENCE_TOP) {
      if (s.kind === 'ball') {
        s.x = clamp(s.x, 14 + s.r, W - 14 - s.r); s.vx = -s.vx * 0.7; s.bank = true;
        snd('sfx-wood-thud-error', { vol: 0.3, rate: 1.4, max: 300 });
      } else if (s.kind === 'balloon') { popBalloon(s, null); return false; }
      else return false;
    }
    const onDeck = s.x < POOL_L || s.x > POOL_R, floor = onDeck ? DECK : surf(s.x);
    if (s.y + s.r * 0.5 >= floor) {
      if (s.kind === 'balloon') { popBalloon(s, null); return false; }
      if (s.kind === 'drop') {
        if (!onDeck && Math.random() < 0.3) ripple(s.x, 2);
        if (!s.em.fxDone && !onDeck) { s.em.fxDone = true; A.fx('cfxr-water-splash-smaller', s.x, floor, 60); }
        return false;
      }
      if (s.vy > 0) {
        s.y = floor - s.r * 0.5;
        s.vy = -s.vy * (onDeck ? 0.62 : 0.5); s.vx *= onDeck ? 0.9 : 0.8; s.bounces++;
        if (onDeck) { s.bank = true; snd('sfx-wood-thud-error', { vol: 0.25, rate: 1.5, max: 300 }); }
        else { ripple(s.x, 5); A.fx('cfxr-water-splash-smaller', s.x, floor, 80); snd('splash-3', { vol: 0.3, rate: 1.4, max: 500 }); }
        if (!onDeck && (s.bounces >= 4 || Math.abs(s.vy) < 110)) {
          A.fx('cfxr4-bubbles-hit', s.x, floor + 10, 90); return false;
        }
        if (onDeck && s.bounces >= 6) { A.fx('cfxr-smoke-poof', s.x, s.y, 70); return false; }
      }
    }
    if (s.x < -80 || s.x > W + 80) return false;
    if (s.kind === 'drop' ? s.age > s.life : s.age > 7) return false;
    return true;
  }

  function physics(h) {
    for (const e of emitters) {
      e.t += h;
      while (e.t >= 0.028 && e.n > 0) {
        e.t -= 0.028; e.n--;
        const p = launchFrom(e.owner, e.ang);
        shots.push({ kind: 'drop', owner: e.owner, em: e, x: p.x, y: p.y, vx: Math.cos(e.ang) * 950, vy: Math.sin(e.ang) * 950, r: 6, age: 0, life: e.range / 950, hit: new Set() });
      }
    }
    emitters = emitters.filter(e => e.n > 0);
    for (let i = shots.length - 1; i >= 0; i--) if (!stepShot(shots[i], h)) shots.splice(i, 1);

    const ok = actors.filter(a => a.state === 'ok');
    for (const a of ok) {
      if (phase === 'intro' && a.side === 'rival') continue;
      a.vx += (a.home - a.x) * 0.9 * h;
      a.vx *= Math.pow(0.08, h);
      a.x += a.vx * h;
      const lo = POOL_L + a.K.rx * 0.9, hi = POOL_R - a.K.rx * 0.9;
      if (a.x < lo || a.x > hi) {
        a.x = clamp(a.x, lo, hi);
        if (Math.abs(a.vx) > 140) {
          const bump = Math.min(12, 3 + Math.abs(a.vx) * 0.02);
          ripple(a.x, 5); snd('heavy-impacts', { vol: 0.25, rate: 1.5, max: 400 });
          pop(a.x, topOf(a) - 40, { en: 'WALL BUMP!', tr: 'DUVARA ÇARPTI!' }, '#ffffff', 20);
          damage(a, bump, 0, shotHits.has(a) && phase === 'fly' ? 'player' : 'env');
        }
        a.vx = -a.vx * 0.4;
      }
    }
    // floats bump into each other: equal-ish masses, a hard bump wobbles both
    for (let i = 0; i < ok.length; i++) for (let j = i + 1; j < ok.length; j++) {
      const a = ok[i], b = ok[j];
      if (a.state !== 'ok' || b.state !== 'ok') continue;
      const dx = b.x - a.x, minD = (a.K.rx + b.K.rx) * 0.85;
      if (Math.abs(dx) >= minD) continue;
      const o = (minD - Math.abs(dx)) / 2, sd = sgn(dx);
      a.x -= o * sd; b.x += o * sd;
      const rel = (a.vx - b.vx) * sd;
      if (rel <= 0) continue;
      const ma = a.K.rx, mb = b.K.rx, e = 0.6, va = a.vx, vb = b.vx;
      a.vx = (ma * va + mb * vb - mb * e * (va - vb)) / (ma + mb);
      b.vx = (ma * va + mb * vb + ma * e * (va - vb)) / (ma + mb);
      if (rel > 110) {
        const d = Math.min(16, (rel - 110) * 0.05 + 4);
        const credit = phase === 'fly' && (shotHits.has(a) || shotHits.has(b)) ? 'player' : 'env';
        pop((a.x + b.x) / 2, Math.min(topOf(a), topOf(b)) - 40, { en: 'BUMP!', tr: 'TOS!' }, '#ffd23f', 24);
        A.fx('cfxr-impact-contrast', (a.x + b.x) / 2, surf(a.x) - 30, 110);
        snd('punch-hit', { vol: 0.4, rate: 0.9 });
        ripple((a.x + b.x) / 2, 6);
        damage(a, d, 0, credit); damage(b, d, 0, credit);
      }
    }
    for (const a of actors) {
      a.tiltV += (-a.tilt * 55 - a.tiltV * 5) * h;
      a.tilt += a.tiltV * h;
      a.tilt = clamp(a.tilt, -0.6, 0.6);
      if (a.state === 'tip' || a.state === 'out') {
        a.tipT += h;
        a.x += a.vx * h; a.vx *= Math.pow(0.2, h);
        if (!a.kidIn) {
          a.kidVy += G * h; a.kidX += a.kidVx * h; a.kidY += a.kidVy * h;
          if (a.kidVy > 0 && a.kidY > surf(a.kidX) - 10) {
            a.kidIn = true; a.kidY = surf(a.kidX);
            ripple(a.kidX, 10);
            A.fx('cfxr-water-splash', a.kidX, a.kidY - 20, 240);
            A.fx('cfxr-water-ripples', a.kidX, a.kidY + 4, 220);
            cel.burst(fx, a.kidX, a.kidY, 22, ['#bff0ff', '#7fdcff', '#ffffff'], { min: 150, max: 420, g: 900, rmax: 8 });
            A.sfx('splash-3', { vol: 0.7 });
            if (a !== player) A.sfx('cave-water-drips', { vol: 0.25, max: 700 });
          }
        } else {
          a.kidY = surf(a.kidX);
          if (a !== player) a.kidX += 70 * h;
        }
        if (a.state === 'tip' && a.kidIn && a.tipT > 0.9) { a.state = 'out'; a.outT = 0; }
        if (a.state === 'out') a.outT += h;
      }
    }
    actors = actors.filter(a => !(a.state === 'out' && a.outT > 2.6 && a !== player));
  }

  /* ---------- update ---------- */
  function keyboardAim(dt, api) {
    if (phase !== 'aim' || aiming) return;
    const ks = api.keys;
    const da = (ks.has('ArrowUp') ? -1 : 0) + (ks.has('ArrowDown') ? 1 : 0), dk = (ks.has('ArrowRight') ? 1 : 0) - (ks.has('ArrowLeft') ? 1 : 0);
    if (!da && !dk) return;
    if (!kb) kb = { ang: -0.75, k: 0.6 };
    kb.ang = clamp(kb.ang + da * 1.1 * dt, -1.5, 0.45);
    kb.k = clamp(kb.k + dk * 0.6 * dt, 0.1, 1);
  }

  function update(dt, api) {
    sndBudget = 4;
    clock += dt; hintT += dt; phaseT += dt;
    shake = Math.max(0, shake - dt * 2.2); flash = Math.max(0, flash - dt); saveT = Math.max(0, saveT - dt);
    if (aiming && !api.pointer.down) aiming = false;   // paused or lost focus mid-drag
    keyboardAim(dt, api);
    acc = Math.min(acc + dt, 0.1);
    while (acc >= STEP) { acc -= STEP; physics(STEP); }
    visuals(dt);
    if (phase === 'intro') {
      const e = ease(phaseT / 1.2);
      for (const a of actors) if (a.side === 'rival') { a.x = a.home + (1 - e) * 460; a.vx = 0; }
      if (!announced) {
        announced = true;
        if (wave % 3 === 0) {
          say({ en: 'BOSS: CAPTAIN CANNONBALL!', tr: 'KAPTAN GÜLLE GELİYOR!' }, '#ff6b6b', 1.6);
          A.sfx('film-fanfare-trumpets', { vol: 0.4, max: 1800 });
        } else say({ en: `WAVE ${wave}`, tr: `DALGA ${wave}` }, '#ffffff', 1.4);
        A.sfx('trailer-taiko', { vol: 0.32, max: 1300 });
      }
      if (phaseT >= 1.5) playerTurn();
    } else if (phase === 'fly' || phase === 'rfly') {
      settleT = busy() ? 0 : settleT + dt;
      if (settleT > 0.35 || phaseT > 8) { if (phase === 'fly') afterPlayerShot(); else nextRival(); }
    } else if (phase === 'raim') {
      if (!cur || cur.state !== 'ok') nextRival();
      else if (phaseT >= 0.95) rivalFire(cur);
    } else if (phase === 'clear') {
      if (phaseT >= 2) startWave(wave + 1);
    } else if (phase === 'lost') {
      if (phaseT >= 2.4) api.end();
    }
  }
  function busy() {
    if (shots.length || emitters.length) return true;
    for (const a of actors) { if (a.state === 'tip') return true; if (a.state === 'ok' && Math.abs(a.vx) > 35) return true; }
    return false;
  }

  function visuals(dt) {
    for (const c of clouds) { c.x += c.v * dt; if (c.x > W + 120) c.x = -120; }
    for (const r of ripples) r.t += dt;
    ripples = ripples.filter(r => r.t < 2.2);
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    for (let i = pops.length - 1; i >= 0; i--) { pops[i].t -= dt; if (pops[i].t <= 0) pops.splice(i, 1); }
    for (let i = coinsFly.length - 1; i >= 0; i--) {
      const c = coinsFly[i]; c.t += dt * 1.6;
      if (c.t >= 1) { coinsFly.splice(i, 1); snd('item-pickup', { vol: 0.25, rate: rand(1.2, 1.5), max: 300 }); }
    }
    for (const a of actors) {
      a.throwT = Math.max(0, a.throwT - dt); a.hitT = Math.max(0, a.hitT - dt);
      if (a.accT > 0) {
        a.accT -= dt;
        if (a.accT <= 0 && a.acc >= 1) {
          pop(a.x + rand(-14, 14), topOf(a) - 46, `-${Math.round(a.acc)}`, a === player ? '#ff6b6b' : '#7df9ff', a.acc >= 20 ? 30 : 24);
          a.acc = 0;
        }
      }
      let want;
      if (a === player) want = phase === 'aim' && (aiming || kb) ? aimVec().ang : -0.5;
      else want = phase === 'raim' && a === cur && a.plan ? a.plan.ang - (1 - ease(phaseT / 0.7)) * 0.9 : -Math.PI + 0.5;
      if (a.throwT <= 0) a.arm = lerp(a.arm, want, Math.min(1, dt * 12));
    }
  }

  /* ---------- input: drag back anywhere, release to lob; tap the ammo buttons ---------- */
  function traySlot(x, y) {
    if (y < TRAY.y - 6 || y > TRAY.y + TRAY.h + 6) return -1;
    for (let i = 0; i < 3; i++) { const bx = TRAY.x + i * (TRAY.w + TRAY.gap); if (x >= bx - 4 && x <= bx + TRAY.w + 4) return i; }
    return -1;
  }
  function choose(kind) {
    if (ammo[kind] <= 0) {
      A.sfx('sfx-wood-thud-error', { vol: 0.4 });
      pop(150, 480, kind === 'ball' ? { en: 'No beach balls left!', tr: 'Plaj topu kalmadı!' } : { en: 'No water balloons left!', tr: 'Su balonu kalmadı!' }, '#ff6b6b', 22);
      return;
    }
    if (sel !== kind) { sel = kind; A.sfx('sfx-ui-click-soft', { vol: 0.5 }); }
  }
  function down(x, y, api) {
    if (api.time < 0.15) return;
    const slot = traySlot(x, y);
    if (slot >= 0) { if (!aiming) choose(AMMO[slot]); return; }
    if (phase !== 'aim') return;
    aiming = true; kb = null; dragS = { x, y }; pull = { x: 0, y: 0 }; creak = 0;
    A.sfx('door-squeak-wood', { vol: 0.22, rate: 1.5, max: 400 });
  }
  function move(x, y, api) {
    if (!aiming) return;
    let dx = x - dragS.x, dy = y - dragS.y;
    const l = Math.hypot(dx, dy);
    if (l > MAX_PULL) { dx *= MAX_PULL / l; dy *= MAX_PULL / l; }
    pull = { x: dx, y: dy };
    const step = Math.floor(Math.min(l, MAX_PULL) / MAX_PULL * 4);
    if (step > creak) { creak = step; api.sfx('door-squeak-wood', { vol: 0.14, rate: 1.3 + step * 0.15, max: 250 }); }
  }
  function up(x, y, api) {
    if (!aiming) return;
    aiming = false;
    const v = aimVec();
    if (v.len < 16) { pull = { x: 0, y: 0 }; return; }
    playerFire(v.ang, v.k);
  }
  function keyDown(code) {
    const k = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[code];
    if (k != null && !aiming) choose(AMMO[k]);
    if (code === 'Space' && phase === 'aim' && !aiming) { if (!kb) kb = { ang: -0.75, k: 0.6 }; else playerFire(kb.ang, kb.k); }
  }

  /* ---------- drawing ---------- */
  function tube(ctx, pts, color, w) {
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [c, lw] of [[INK, w + 8], [color, w]]) {
      ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    }
    ctx.restore();
  }
  function eye(ctx, x, y, r) {
    cel.circle(ctx, x, y, r, INK, { line: 0, depth: 0 });
    cel.circle(ctx, x - r * 0.3, y - r * 0.35, r * 0.35, '#ffffff', { line: 0, depth: 0 });
  }

  function drawBackground(ctx) {
    cel.sky(ctx, '#4fc3ff', '#d4f6ff');
    // sun with turning rays
    ctx.save(); ctx.translate(620, 96); ctx.rotate(clock * 0.15);
    for (let i = 0; i < 10; i++) { ctx.rotate(Math.PI / 5); cel.poly(ctx, [[-8, -52], [8, -52], [0, -76]], '#ffe680', { line: 3, depth: 0 }); }
    ctx.restore();
    cel.circle(ctx, 620, 96, 42, '#ffe066', { line: 5, depth: 8, shade: '#ffc233' });
    cel.gloss(ctx, 606, 80, 12, 7, 0.6);
    for (const c of clouds) cel.cloud(ctx, c.x, c.y, c.s, '#ffffff');
    // house at the back left
    cel.rect(ctx, -12, 168, 168, 200, '#ffb4a2', { line: 5, depth: 8, shade: '#e8917c' });
    cel.poly(ctx, [[-24, 172], [78, 112], [176, 172]], '#e76f51', { line: 5, depth: 6, shade: '#c4553a' });
    cel.rect(ctx, 34, 206, 66, 56, '#bde8ff', { line: 5, depth: 0 }, 4);
    ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(67, 206); ctx.lineTo(67, 262); ctx.moveTo(34, 234); ctx.lineTo(100, 234); ctx.stroke(); ctx.restore();
    cel.gloss(ctx, 50, 220, 8, 4, 0.7);
    // wooden fence
    for (let x = 156, i = 0; x < W + 20; x += 34, i++) {
      cel.poly(ctx, [[x, 372], [x, 262], [x + 15, 246], [x + 30, 262], [x + 30, 372]], i % 2 ? '#e9c48a' : '#ddb67c', { line: 4, depth: 4, shade: '#c59b5f' });
    }
    cel.rect(ctx, 150, 286, W, 10, '#c59b5f', { line: 3, depth: 0 });
    cel.rect(ctx, 150, 334, W, 10, '#c59b5f', { line: 3, depth: 0 });
    // palm tree behind the fence on the right
    tube(ctx, [[858, 372], [850, 300], [858, 230], [876, 176]], '#b07a43', 14);
    for (const [ax, ay] of [[-70, 10], [-50, -34], [0, -46], [52, -26], [70, 16]]) {
      cel.shape(ctx, c => { c.moveTo(876, 176); c.quadraticCurveTo(876 + ax * 0.5, 176 + ay - 26, 876 + ax, 176 + ay); c.quadraticCurveTo(876 + ax * 0.6, 176 + ay * 0.4, 876, 176); c.closePath(); }, '#4fae4a', { line: 4, depth: 5, shade: '#3a8a3a' });
    }
    cel.circle(ctx, 868, 186, 8, '#8b5a2b', { line: 3, depth: 2 }); cel.circle(ctx, 884, 188, 8, '#8b5a2b', { line: 3, depth: 2 });
    // hedge in front of the fence
    for (let x = 170; x < W; x += 58) cel.circle(ctx, x, 356 + (x % 3) * 3, 26, '#5cc15a', { line: 4, depth: 6, shade: '#44a046' });
    // the far deck with an umbrella, a lounge chair and a ring
    cel.rect(ctx, POOL_L - 10, 360, POOL_R - POOL_L + 20, 44, '#f4e4c1', { line: 4, depth: 0 });
    tube(ctx, [[462, 368], [470, 250]], '#ffffff', 5);
    cel.shape(ctx, c => { c.moveTo(396, 262); c.quadraticCurveTo(470, 196, 548, 254); c.closePath(); }, '#ff5a5f', { line: 4, depth: 5, shade: '#d9434a' });
    cel.shape(ctx, c => { c.moveTo(446, 256); c.quadraticCurveTo(470, 205, 494, 254); c.closePath(); }, '#ffffff', { line: 3, depth: 0 });
    cel.poly(ctx, [[600, 366], [612, 344], [690, 344], [712, 318], [722, 326], [700, 352], [700, 366]], '#4cc9f0', { line: 4, depth: 4, shade: '#2fa8cf' });
    cel.ellipse(ctx, 330, 362, 26, 9, 0, '#ff9f1c', { line: 4, depth: 3 });
    cel.ellipse(ctx, 330, 362, 10, 3, 0, '#f4e4c1', { line: 2.5, depth: 0 });
  }

  function drawPoolBack(ctx) {
    // soil and the front decks
    cel.rect(ctx, -10, DECK, W + 20, H - DECK + 10, '#d8b27a', { line: 0, depth: 0 });
    ctx.save(); ctx.fillStyle = 'rgba(140,96,50,0.35)';
    for (let i = 0; i < 26; i++) { ctx.beginPath(); ctx.arc((i * 137) % W, FLOOR + 14 + (i * 53) % 26, 3 + (i % 3), 0, 7); ctx.fill(); }
    ctx.restore();
    cel.rect(ctx, -10, DECK, POOL_L + 10, 18, '#f1e3c6', { line: 4, depth: 4, shade: '#d8c59e' });
    cel.rect(ctx, POOL_R, DECK, W - POOL_R + 10, 18, '#f1e3c6', { line: 4, depth: 4, shade: '#d8c59e' });
    // pool liner tiles
    cel.rect(ctx, POOL_L, DECK - 4, POOL_R - POOL_L, FLOOR - DECK + 12, '#e8f7ff', { line: 5, depth: 0 });
    // water body
    const g = ctx.createLinearGradient(0, WATER, 0, FLOOR);
    g.addColorStop(0, '#5ad6ff'); g.addColorStop(1, '#1c8bd8');
    ctx.save(); ctx.beginPath(); ctx.moveTo(POOL_L, FLOOR + 6);
    for (let x = POOL_L; x <= POOL_R; x += 12) ctx.lineTo(x, surf(x));
    ctx.lineTo(POOL_R, surf(POOL_R)); ctx.lineTo(POOL_R, FLOOR + 6); ctx.closePath();
    ctx.fillStyle = g; ctx.fill(); ctx.clip();
    // tile grid and caustic light squiggles
    ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.lineWidth = 2;
    for (let x = POOL_L + 40; x < POOL_R; x += 40) { ctx.beginPath(); ctx.moveTo(x, WATER); ctx.lineTo(x, FLOOR + 6); ctx.stroke(); }
    for (let y = WATER + 36; y < FLOOR; y += 40) { ctx.beginPath(); ctx.moveTo(POOL_L, y); ctx.lineTo(POOL_R, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const cx = POOL_L + 40 + ((i * 89 + clock * 18) % (POOL_R - POOL_L - 60)), cy = WATER + 40 + (i * 47) % 100;
      ctx.beginPath(); ctx.moveTo(cx - 16, cy); ctx.quadraticCurveTo(cx - 6, cy - 8 + Math.sin(clock * 2 + i) * 4, cx + 4, cy); ctx.quadraticCurveTo(cx + 12, cy + 7, cx + 20, cy); ctx.stroke();
    }
    cel.rect(ctx, POOL_L + 160, FLOOR - 10, POOL_R - POOL_L - 320, 10, '#1667a8', { line: 0, depth: 0 });
    ctx.restore();
    // pool ladder
    tube(ctx, [[POOL_L + 16, DECK - 40], [POOL_L + 16, DECK - 52], [POOL_L + 30, DECK - 52], [POOL_L + 30, WATER + 70]], '#d6dde6', 5);
  }

  function drawWaterFront(ctx) {
    ctx.save();
    ctx.beginPath(); ctx.moveTo(POOL_L, surf(POOL_L));
    for (let x = POOL_L; x <= POOL_R; x += 12) ctx.lineTo(x, surf(x));
    ctx.lineTo(POOL_R, surf(POOL_R)); ctx.lineTo(POOL_R, WATER + 26);
    for (let x = POOL_R; x >= POOL_L; x -= 24) ctx.lineTo(x, surf(x) + 22);
    ctx.closePath(); ctx.fillStyle = 'rgba(90,214,255,0.62)'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(POOL_L, surf(POOL_L));
    for (let x = POOL_L; x <= POOL_R; x += 12) ctx.lineTo(x, surf(x));
    ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
    // cel highlight dashes just under the surface
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let x = POOL_L + 20; x < POOL_R - 30; x += 70) {
      const o = (clock * 30) % 70;
      ctx.beginPath(); ctx.moveTo(x + o * 0.2, surf(x) + 8); ctx.lineTo(x + 26 + o * 0.2, surf(x + 26) + 8); ctx.stroke();
    }
    ctx.restore();
  }

  function drawFloat(ctx, a) {
    const f = a.f;
    if (a.kind === 'duck') {
      cel.poly(ctx, [[-f * 46, -10], [-f * 74, -32], [-f * 60, -2]], '#ffd23f', { line: 4, depth: 4, shade: '#f0a800' });
      // pirate flag on the tail shows the wind too
      const dw = wind ? sgn(wind) : -f, fl = 22 + Math.abs(wind) * 0.06, wv = Math.sin(clock * 9) * 3;
      tube(ctx, [[-f * 40, -12], [-f * 40, -86]], '#8b5a2b', 3);
      cel.poly(ctx, [[-f * 40, -86], [-f * 40 + dw * fl, -82 + wv], [-f * 40 + dw * (fl - 2), -64 - wv], [-f * 40, -66]], '#26203a', { line: 3, depth: 0 });
      cel.circle(ctx, -f * 40 + dw * fl * 0.5, -75, 4, '#ffffff', { line: 0, depth: 0 });
      cel.ellipse(ctx, 0, -2, 58, 22, 0, '#ffd23f', { line: 5, depth: 7, shade: '#f0a800' });
      cel.ellipse(ctx, -f * 8, -8, 24, 9, -0.15 * f, '#ffe680', { line: 3, depth: 0 });
      cel.ellipse(ctx, f * 44, -26, 13, 24, 0.15 * f, '#ffd23f', { line: 4, depth: 4, shade: '#f0a800' });
      cel.circle(ctx, f * 48, -48, 18, '#ffd23f', { line: 4, depth: 5, shade: '#f0a800' });
      cel.ellipse(ctx, f * 68, -44, 13, 6, 0.1 * f, '#ff8c1a', { line: 3.5, depth: 3 });
      eye(ctx, f * 53, -53, 4.5);
      cel.gloss(ctx, -f * 26, -14, 12, 5, 0.6);
    } else if (a.kind === 'flamingo') {
      cel.poly(ctx, [[-f * 44, -8], [-f * 66, -24], [-f * 58, 0]], '#ff8fc7', { line: 4, depth: 3, shade: '#e0609f' });
      cel.ellipse(ctx, 0, -2, 50, 19, 0, '#ff8fc7', { line: 5, depth: 7, shade: '#e0609f' });
      cel.ellipse(ctx, 0, -8, 22, 6, 0, '#d9619f', { line: 3, depth: 0 });
      tube(ctx, [[f * 34, -8], [f * 48, -38], [f * 38, -64], [f * 46, -84]], '#ff8fc7', 12);
      cel.circle(ctx, f * 48, -88, 12, '#ff8fc7', { line: 4, depth: 4, shade: '#e0609f' });
      cel.poly(ctx, [[f * 56, -94], [f * 74, -84], [f * 56, -82]], '#ffffff', { line: 3, depth: 0 });
      cel.poly(ctx, [[f * 68, -87], [f * 74, -84], [f * 66, -82]], INK, { line: 2, depth: 0 });
      eye(ctx, f * 50, -92, 3.5);
      cel.gloss(ctx, -f * 22, -12, 10, 4, 0.6);
    } else if (a.kind === 'donut') {
      cel.ellipse(ctx, 0, -2, 54, 21, 0, '#f2c27b', { line: 5, depth: 7, shade: '#d39b4e' });
      cel.shape(ctx, c => {
        c.moveTo(-50, -6); c.bezierCurveTo(-48, -28, 48, -28, 50, -6);
        for (let i = 0; i <= 8; i++) { const x = 50 - i * 12.5; c.lineTo(x, -6 + (i % 2 ? 8 : 0)); }
        c.closePath();
      }, '#ff6fae', { line: 3.5, depth: 4, shade: '#e04f90' });
      const sp = ['#ffffff', '#ffd23f', '#4cc9f0', '#80ed99'];
      ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = 3.5;
      for (let i = 0; i < 9; i++) { ctx.strokeStyle = sp[i % 4]; const x = -40 + i * 10, y = -14 - (i % 3) * 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 4, y - 3); ctx.stroke(); }
      ctx.restore();
      cel.ellipse(ctx, 0, -12, 16, 5, 0, '#c47b36', { line: 3, depth: 0 });
    } else if (a.kind === 'shark') {
      cel.poly(ctx, [[-f * 54, -6], [-f * 82, -34], [-f * 72, -2], [-f * 84, 16]], '#7aa6c2', { line: 4, depth: 4, shade: '#5b88a6' });
      cel.ellipse(ctx, 0, -2, 62, 20, 0, '#7aa6c2', { line: 5, depth: 7, shade: '#5b88a6' });
      cel.ellipse(ctx, f * 10, 6, 44, 8, 0, '#e9f4ff', { line: 3, depth: 0 });
      cel.poly(ctx, [[-f * 14, -18], [f * 2, -56], [f * 16, -18]], '#7aa6c2', { line: 4, depth: 4, shade: '#5b88a6' });
      eye(ctx, f * 42, -8, 4.5);
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(f * 30, 6); ctx.quadraticCurveTo(f * 46, 10, f * 58, 2); ctx.stroke(); ctx.restore();
      for (let i = 0; i < 3; i++) cel.poly(ctx, [[f * (36 + i * 7), 7], [f * (39 + i * 7), 13], [f * (42 + i * 7), 7]], '#ffffff', { line: 2, depth: 0 });
    } else if (a.kind === 'croc') {
      cel.poly(ctx, [[-f * 62, -6], [-f * 92, -14], [-f * 64, 6]], '#59c06b', { line: 4, depth: 3, shade: '#3f9a50' });
      cel.ellipse(ctx, 0, -2, 70, 17, 0, '#59c06b', { line: 5, depth: 6, shade: '#3f9a50' });
      for (let i = -3; i <= 1; i++) cel.circle(ctx, f * i * 16, -16, 6, '#4aa85a', { line: 3, depth: 0 });
      cel.ellipse(ctx, f * 66, -2, 26, 9, 0, '#59c06b', { line: 4, depth: 3, shade: '#3f9a50' });
      for (let i = 0; i < 4; i++) cel.poly(ctx, [[f * (48 + i * 9), 4], [f * (52 + i * 9), 10], [f * (56 + i * 9), 4]], '#ffffff', { line: 2, depth: 0 });
      cel.circle(ctx, f * 40, -20, 9, '#e6ffd9', { line: 3.5, depth: 0 });
      eye(ctx, f * 42, -20, 4);
      cel.circle(ctx, f * 86, -6, 2.5, INK, { line: 0, depth: 0 });
    } else if (a.kind === 'whale') {
      cel.poly(ctx, [[-f * 92, -12], [-f * 128, -54], [-f * 112, -16], [-f * 136, -10]], '#4ea3ff', { line: 5, depth: 5, shade: '#2f7fd6' });
      cel.ellipse(ctx, 0, -10, 104, 36, 0, '#4ea3ff', { line: 5, depth: 9, shade: '#2f7fd6' });
      cel.ellipse(ctx, f * 14, 10, 80, 12, 0, '#d6ecff', { line: 3.5, depth: 0 });
      eye(ctx, f * 66, -18, 6);
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(f * 70, 0); ctx.quadraticCurveTo(f * 86, 6, f * 96, -6); ctx.stroke(); ctx.restore();
      cel.circle(ctx, -f * 34, -14, 15, '#26203a', { line: 4, depth: 0 });
      cel.circle(ctx, -f * 34, -17, 6, '#ffffff', { line: 0, depth: 0 });
      ctx.save(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-f * 42, -6); ctx.lineTo(-f * 26, -10); ctx.moveTo(-f * 42, -10); ctx.lineTo(-f * 26, -6); ctx.stroke(); ctx.restore();
      for (let i = 0; i < 4; i++) {
        const t = (clock * 1.4 + i / 4) % 1;
        cel.circle(ctx, f * (40 + Math.sin(i * 2) * 10), -48 - t * 36, 5 * (1 - t) + 2, '#bff0ff', { line: 2.5, depth: 0 });
      }
      cel.gloss(ctx, -f * 40, -32, 20, 7, 0.55);
    }
  }

  function holdItem(ctx, kind, x, y, s, ang) {
    if (kind === 'ball') drawBall(ctx, x, y, 10 * s, clock * 2);
    else if (kind === 'squirt') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      cel.rect(ctx, -6 * s, -6 * s, 26 * s, 10 * s, '#ff9f1c', { line: 3, depth: 3 }, 4 * s);
      cel.circle(ctx, 0, -10 * s, 7 * s, '#7fdcff', { line: 3, depth: 2 });
      ctx.restore();
    } else drawBalloon(ctx, x, y, 9 * s, '#4cc9f0');
  }
  function drawBall(ctx, x, y, r, spin) {
    const cols = ['#ff5a5f', '#ffffff', '#4cc9f0', '#ffd23f', '#ffffff', '#80ed99'];
    ctx.save(); ctx.translate(x, y);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, spin + i * Math.PI / 3, spin + (i + 1) * Math.PI / 3); ctx.closePath(); ctx.fillStyle = cols[i]; ctx.fill(); }
    ctx.restore();
    cel.circle(ctx, x, y, r * 0.25, '#ffffff', { line: 2, depth: 0 });
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke(); ctx.restore();
    cel.gloss(ctx, x - r * 0.35, y - r * 0.4, r * 0.3, r * 0.16, 0.8);
  }
  function drawBalloon(ctx, x, y, r, color) {
    cel.poly(ctx, [[x - 3, y + r * 0.9], [x + 3, y + r * 0.9], [x, y + r * 1.3]], color, { line: 2.5, depth: 0 });
    cel.ellipse(ctx, x, y, r, r * 1.08, 0, color, { line: 3.5, depth: 3 });
    cel.gloss(ctx, x - r * 0.35, y - r * 0.4, r * 0.3, r * 0.18, 0.85);
  }

  function drawKid(ctx, a, hx, hy, armAng) {
    const L = a.look, s = a.s, f = a.f, sk = L.skin;
    const frac = a.wob / a.grip;
    cel.line(ctx, hx, hy - 4 * s, hx + f * 22 * s, hy + 2 * s, sk, 7 * s);
    cel.circle(ctx, hx + f * 24 * s, hy + 2 * s, 5 * s, sk, { line: 3, depth: 0 });
    cel.line(ctx, hx - f * 6 * s, hy - 32 * s, hx - f * 18 * s, hy - 8 * s, sk, 6 * s);
    cel.rect(ctx, hx - 13 * s, hy - 40 * s, 26 * s, 40 * s, L.shirt, { line: 4, depth: 5 }, 10 * s);
    if (L.stripe) {
      ctx.save(); ctx.beginPath(); cel.rr(ctx, hx - 11 * s, hy - 38 * s, 22 * s, 36 * s, 9 * s); ctx.clip();
      ctx.fillStyle = L.stripe; for (let i = 0; i < 3; i++) ctx.fillRect(hx - 14 * s, hy - 32 * s + i * 11 * s, 28 * s, 4.5 * s);
      ctx.restore();
    }
    const yh = hy - 56 * s, r = 17 * s;
    // hair at the back of the head
    if (L.hat !== 'cap' && L.hat !== 'bucket') cel.circle(ctx, hx - f * 4 * s, yh - 4 * s, r, L.hair, { line: 4, depth: 0 });
    if (L.hat === 'sun') { cel.circle(ctx, hx - f * 18 * s, yh + 6 * s, 7 * s, L.hair, { line: 3, depth: 0 }); }
    cel.circle(ctx, hx, yh, r, sk, { line: 4, depth: 5 });
    // face
    const e1 = hx + f * 5 * s, e2 = hx + f * 12 * s, ey = yh - 2 * s;
    if (L.eye === 'shades') {
      cel.rect(ctx, Math.min(e1, e2) - 6 * s, ey - 5 * s, 19 * s, 9 * s, INK, { line: 2, depth: 0 }, 4 * s);
      cel.gloss(ctx, Math.min(e1, e2) - 1 * s, ey - 2 * s, 3 * s, 1.5 * s, 0.8);
    } else if (L.eye === 'patch') {
      eye(ctx, e1, ey, 3 * s);
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(e2, ey - 2 * s); ctx.lineTo(hx - f * 15 * s, yh - 9 * s); ctx.stroke(); ctx.restore();
      cel.ellipse(ctx, e2, ey, 6 * s, 5 * s, 0, '#26203a', { line: 2.5, depth: 0 });
      ctx.save(); ctx.strokeStyle = '#55507a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(e2 - 3 * s, ey - 1 * s); ctx.lineTo(e2 + 3 * s, ey + 1 * s); ctx.moveTo(e2 - 3 * s, ey + 2 * s); ctx.lineTo(e2 + 2 * s, ey - 2 * s); ctx.stroke(); ctx.restore();
    } else { eye(ctx, e1, ey, 3 * s); eye(ctx, e2, ey, 3 * s); }
    ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.beginPath();
    if (frac > 0.7 || a.hitT > 0) ctx.arc(hx + f * 9 * s, yh + 8 * s, 3 * s, 0, 7); else ctx.arc(hx + f * 9 * s, yh + 5 * s, 5 * s, 0.3, Math.PI - 0.3);
    ctx.stroke();
    if (L.stache) { ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(hx + f * 2 * s, yh + 4 * s); ctx.quadraticCurveTo(hx + f * 9 * s, yh + 1 * s, hx + f * 16 * s, yh + 4 * s); ctx.stroke(); }
    ctx.restore();
    cel.circle(ctx, hx + f * 13 * s, yh + 5 * s, 3 * s, '#ff9aa2', { line: 0, depth: 0 });
    // hats
    if (L.hat === 'paper') {
      cel.poly(ctx, [[hx - 22 * s, yh - 9 * s], [hx + 22 * s, yh - 9 * s], [hx + f * 3 * s, yh - 42 * s]], '#f4f1e6', { line: 4, depth: 4, shade: '#d8d2bf' });
      cel.rect(ctx, hx - 22 * s, yh - 13 * s, 44 * s, 6 * s, '#e6e0cc', { line: 3, depth: 0 }, 2);
      ctx.save(); ctx.strokeStyle = 'rgba(26,16,48,0.45)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(hx - 10 * s + i * 2 * s, yh - 18 * s - i * 5 * s); ctx.lineTo(hx + 10 * s - i * 3 * s, yh - 18 * s - i * 5 * s); ctx.stroke(); }
      ctx.restore();
      cel.circle(ctx, hx + f * 3 * s, yh - 28 * s, 3.5 * s, INK, { line: 0, depth: 0 });
    } else if (L.hat === 'sun') {
      cel.ellipse(ctx, hx, yh - 12 * s, 28 * s, 6 * s, 0, '#ff7ab8', { line: 4, depth: 3 });
      cel.shape(ctx, c => { c.moveTo(hx - 14 * s, yh - 13 * s); c.arc(hx, yh - 13 * s, 14 * s, Math.PI, 0); c.closePath(); }, '#ff7ab8', { line: 4, depth: 4 });
      cel.rect(ctx, hx - 14 * s, yh - 17 * s, 28 * s, 4 * s, '#ffffff', { line: 2.5, depth: 0 });
    } else if (L.hat === 'cap') {
      cel.shape(ctx, c => { c.moveTo(hx - 17 * s, yh - 6 * s); c.arc(hx, yh - 6 * s, 17 * s, Math.PI, 0); c.closePath(); }, '#ffd23f', { line: 4, depth: 4, shade: '#e0a400' });
      cel.ellipse(ctx, hx - f * 22 * s, yh - 7 * s, 11 * s, 4 * s, 0, '#ffd23f', { line: 3.5, depth: 0 });
    } else if (L.hat === 'goggles') {
      for (let i = 0; i < 4; i++) cel.poly(ctx, [[hx - 14 * s + i * 9 * s, yh - 12 * s], [hx - 10 * s + i * 9 * s, yh - 24 * s], [hx - 5 * s + i * 9 * s, yh - 13 * s]], L.hair, { line: 3, depth: 0 });
      cel.line(ctx, hx - 16 * s, yh - 10 * s, hx + 16 * s, yh - 10 * s, '#ff5a5f', 3 * s);
      cel.circle(ctx, hx + f * 4 * s, yh - 10 * s, 6 * s, '#7fdcff', { line: 3, depth: 0 });
      cel.circle(ctx, hx + f * 14 * s, yh - 10 * s, 5 * s, '#7fdcff', { line: 3, depth: 0 });
    } else if (L.hat === 'bucket') {
      cel.poly(ctx, [[hx - 25 * s, yh - 6 * s], [hx + 25 * s, yh - 6 * s], [hx + 15 * s, yh - 26 * s], [hx - 15 * s, yh - 26 * s]], '#ff9f1c', { line: 4, depth: 4, shade: '#d67d00' });
      cel.rect(ctx, hx - 16 * s, yh - 14 * s, 32 * s, 4 * s, '#ffffff', { line: 2, depth: 0 });
    } else if (L.hat === 'tricorn') {
      cel.poly(ctx, [[hx - 28 * s, yh - 8 * s], [hx + 28 * s, yh - 8 * s], [hx + 20 * s, yh - 30 * s], [hx, yh - 22 * s], [hx - 20 * s, yh - 30 * s]], '#e63946', { line: 4, depth: 4, shade: '#b8232f' });
      cel.circle(ctx, hx, yh - 17 * s, 5 * s, '#ffffff', { line: 2.5, depth: 0 });
      ctx.save(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(hx - 8 * s, yh - 9 * s); ctx.lineTo(hx + 8 * s, yh - 13 * s); ctx.moveTo(hx - 8 * s, yh - 13 * s); ctx.lineTo(hx + 8 * s, yh - 9 * s); ctx.stroke(); ctx.restore();
    }
    // dizzy stars when the meter is nearly full
    if (frac > 0.7 && a.state === 'ok') for (let i = 0; i < 3; i++) {
      const t = clock * 3 + i * 2.1;
      cel.star(ctx, hx + Math.cos(t) * 20 * s, yh - 30 * s + Math.sin(t) * 5 * s, 6, 2.6, 5, '#ffd23f', { line: 2, depth: 0 }, t);
    }
    // throwing arm with what it holds
    const shx = hx + f * 6 * s, shy = hy - 34 * s;
    const ex = shx + Math.cos(armAng) * 22 * s, ey2 = shy + Math.sin(armAng) * 22 * s;
    cel.line(ctx, shx, shy, ex, ey2, sk, 7 * s);
    let hold = null;
    if (a === player && phase === 'aim' && a.throwT <= 0) hold = sel;
    if (a !== player && phase === 'raim' && a === cur && a.plan) hold = a.plan.kind;
    if (hold) holdItem(ctx, hold, ex + Math.cos(armAng) * 6 * s, ey2 + Math.sin(armAng) * 6 * s, s, armAng);
    cel.circle(ctx, ex, ey2, 5 * s, sk, { line: 3, depth: 0 });
  }

  function drawActor(ctx, a) {
    const wl = surf(a.x);
    let rot = a.tilt + Math.sin(clock * 2.4 + a.ph) * (0.03 + 0.1 * (a.wob / a.grip));
    if (a.state !== 'ok') rot = a.tipDir * ease(a.tipT / 0.5) * 2.8;
    ctx.save();
    if (a.state === 'out') ctx.globalAlpha = clamp(1 - (a.outT - 1.4) / 1.2, 0, 1);
    ctx.translate(a.x, wl); ctx.rotate(rot);
    if (a.hitT > 0) { const k = 1 + a.hitT * 0.25; ctx.scale(k, 2 - k); }
    ctx.save(); ctx.scale(SC, SC); drawFloat(ctx, a); ctx.restore();
    if (a.state === 'ok') drawKid(ctx, a, -a.f * 4 * a.s, -a.K.seat, a.arm - rot);
    ctx.restore();
    if (a.state !== 'ok') {
      // the rider flies off, splashes in and swims away
      ctx.save();
      if (a.state === 'out') ctx.globalAlpha = clamp(1 - (a.outT - 1.4) / 1.2, 0, 1);
      if (!a.kidIn) {
        ctx.translate(a.kidX, a.kidY); ctx.rotate(a.tipT * 9 * a.tipDir);
        drawKid(ctx, a, 0, 30 * a.s, -Math.PI / 2);
      } else {
        const bob = Math.sin(clock * 6 + a.ph) * 2, s = a.s;
        cel.circle(ctx, a.kidX, a.kidY - 8 * s + bob, 17 * s, a.look.skin, { line: 4, depth: 5 });
        eye(ctx, a.kidX + 4 * s, a.kidY - 12 * s + bob, 3 * s); eye(ctx, a.kidX + 11 * s, a.kidY - 12 * s + bob, 3 * s);
        cel.line(ctx, a.kidX - 20 * s, a.kidY + 2, a.kidX - 30 * s, a.kidY - 14 * s + Math.sin(clock * 10) * 6, a.look.skin, 6 * s);
        cel.line(ctx, a.kidX + 20 * s, a.kidY + 2, a.kidX + 30 * s, a.kidY - 14 * s - Math.sin(clock * 10) * 6, a.look.skin, 6 * s);
      }
      ctx.restore();
    }
    // spare floatie dropping onto the duck
    if (a === player && saveT > 0) {
      const t = 1.6 - saveT, k = ease(t / 0.45), y = lerp(-40, wl - a.K.seat - 18, k) + (t > 0.45 ? Math.sin((t - 0.45) * 14) * 8 * Math.max(0, 1 - (t - 0.45)) : 0);
      ctx.save(); ctx.globalAlpha = clamp(saveT * 2, 0, 1);
      cel.ellipse(ctx, a.x, y, 60, 20, 0, '#ff5a5f', { line: 5, depth: 5, shade: '#d9434a' });
      for (const q of [-1, 1]) cel.ellipse(ctx, a.x + q * 40, y, 11, 16, 0, '#ffffff', { line: 3, depth: 0 });
      cel.ellipse(ctx, a.x, y - 2, 34, 9, 0, '#9fe7ff', { line: 3, depth: 0 });
      ctx.restore();
    }
  }

  function drawGrip(ctx, a, api) {
    if (a.state !== 'ok') return;
    const w = a.K.boss ? 110 : 74, x = a.x - w / 2, y = topOf(a) - 26 - (a.look.hat === 'tricorn' ? 10 : 0);
    const k = clamp(a.wob / a.grip, 0, 1);
    cel.rect(ctx, x, y, w, 14, '#1a1030', { line: 3, depth: 0 }, 7);
    if (k > 0.02) cel.rect(ctx, x + 2, y + 2, (w - 4) * k, 10, AG.mixHex('#5de2a5', '#ff4d5e', k), { line: 0, depth: 3 }, 5);
    if (a === player) cel.text(ctx, api.t({ en: 'YOU', tr: 'SEN' }), a.x, y - 14, 18, '#ffd23f', { line: 4 });
    else if (a.K.boss) cel.text(ctx, api.t(a.K.name), a.x, y - 14, 18, '#ff6b6b', { line: 4 });
  }

  function drawShot(ctx, s) {
    if (s.kind === 'ball') drawBall(ctx, s.x, s.y, s.r, s.spin);
    else if (s.kind === 'drop') cel.circle(ctx, s.x, s.y, s.r, '#bff0ff', { line: 2.5, depth: 0 });
    else drawBalloon(ctx, s.x, s.y, s.r, s.owner === player ? '#4cc9f0' : s.owner.K.boss ? '#b388ff' : '#ff5d8f');
  }

  function drawAim(ctx, api) {
    const v = aimVec();
    if (v.len < 4) return;
    const p = launchFrom(player, v.ang);
    ctx.save();
    if (sel === 'squirt') {
      const range = 260 + 560 * v.k, n = Math.floor(Math.min(range, 950 * previewT * 1.4) / 26);
      for (let i = 1; i <= n; i++) {
        const d = i * 26, t = d / 950;
        ctx.globalAlpha = 1 - i / (n + 4);
        cel.circle(ctx, p.x + Math.cos(v.ang) * d, p.y + Math.sin(v.ang) * d + 80 * t * t, i % 2 ? 4 : 5.5, i % 2 ? '#7fdcff' : '#ffffff', { line: 2.5, depth: 0 });
      }
    } else {
      const sp = VMAX * v.k, ax = wind * WIND_K[sel === 'ball' ? 'ball' : 'balloon'];
      let x = p.x, y = p.y, vx = Math.cos(v.ang) * sp, vy = Math.sin(v.ang) * sp;
      const n = Math.round(previewT / (STEP * 4));
      for (let i = 1; i <= n; i++) {
        for (let j = 0; j < 4; j++) { vx += ax * STEP; vy += G * STEP; x += vx * STEP; y += vy * STEP; }
        if (y > surf(x)) break;
        ctx.globalAlpha = 1 - i / (n + 3);
        cel.circle(ctx, x, y, i % 2 ? 4 : 5.5, i % 2 ? '#ffe14d' : '#ffffff', { line: 2.5, depth: 0 });
      }
    }
    ctx.restore();
    // the rubber band from where the drag started
    if (aiming) {
      const px = dragS.x + pull.x, py = dragS.y + pull.y;
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 4; ctx.setLineDash([8, 8]);
      ctx.beginPath(); ctx.moveTo(dragS.x, dragS.y); ctx.lineTo(px, py); ctx.stroke(); ctx.restore();
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(dragS.x, dragS.y, 14, 0, 7); ctx.stroke(); ctx.restore();
      cel.circle(ctx, px, py, 11, '#ffd23f', { line: 3.5, depth: 0 });
    }
    // power meter on the left deck
    cel.rect(ctx, 20, 218, 26, 124, '#2b2050', { line: 4, depth: 0 }, 10);
    const ph = 116 * v.k;
    if (ph > 2) cel.rect(ctx, 24, 338 - ph, 18, ph, AG.mixHex('#5de2a5', '#ff5a5a', v.k), { line: 0, depth: 4 }, 7);
    cel.text(ctx, `${Math.round(v.k * 100)}%`, 33, 204, 18, '#ffffff', { line: 4 });
  }

  function drawTray(ctx, api) {
    cel.rect(ctx, TRAY.x - 6, TRAY.y - 6, 3 * (TRAY.w + TRAY.gap) + 4, TRAY.h + 12, '#ffffff', { line: 4, depth: 5, shade: '#cfe8f5' }, 18);
    AMMO.forEach((k, i) => {
      const x = TRAY.x + i * (TRAY.w + TRAY.gap), y = TRAY.y, n = ammo[k], on = sel === k && n > 0;
      ctx.save(); if (!n) ctx.globalAlpha = 0.4;
      cel.rect(ctx, x, y, TRAY.w, TRAY.h, on ? '#ffd23f' : '#d6f1ff', { line: 4, depth: 4, shade: on ? '#e0a400' : '#a9d8ef' }, 14);
      const bob = on ? Math.sin(clock * 6) * 2 : 0, cx = x + TRAY.w / 2, cy = y + 30 + bob;
      if (k === 'balloon') drawBalloon(ctx, cx, cy, 15, '#4cc9f0');
      else if (k === 'ball') drawBall(ctx, cx, cy, 16, 0.4);
      else { holdItem(ctx, 'squirt', cx - 10, cy + 4, 1.3, -0.25); }
      cel.text(ctx, n === Infinity ? '∞' : `${n}`, x + TRAY.w - 14, y + TRAY.h - 13, 22, '#ffffff', { line: 5 });
      ctx.restore();
    });
    for (let i = 0; i < spares; i++) {
      const x = TRAY.x + 3 * (TRAY.w + TRAY.gap) + 30 + i * 46, y = TRAY.y + 36;
      cel.ellipse(ctx, x, y, 18, 18, 0, '#ff5a5f', { line: 4, depth: 4, shade: '#d9434a' });
      cel.circle(ctx, x, y, 7, '#e8f7ff', { line: 3, depth: 0 });
      for (const q of [-1, 1]) cel.rect(ctx, x + q * 13 - 3, y - 4, 6, 8, '#ffffff', { line: 2, depth: 0 }, 2);
    }
  }

  function drawWind(ctx, api) {
    const x0 = W - 204, w = 188;
    cel.rect(ctx, x0, 14, w, 50, '#ffffff', { line: 4, depth: 5 }, 22);
    cel.text(ctx, api.t({ en: 'WIND', tr: 'RÜZGAR' }), x0 + 50, 40, 20, '#4cc9f0', { line: 4 });
    const n = wind ? Math.ceil(Math.abs(wind) / 70) : 0, d = sgn(wind);
    if (!n) cel.text(ctx, api.t({ en: 'CALM', tr: 'DURGUN' }), x0 + 136, 40, 20, '#80ed99', { line: 4 });
    for (let i = 0; i < n; i++) {
      const cx = x0 + 136 + (i - (n - 1) / 2) * 22 + Math.sin(clock * 6) * 2 * d;
      cel.poly(ctx, [[cx - d * 8, 28], [cx + d * 8, 39], [cx - d * 8, 50], [cx - d * 2, 39]], '#ff9f1c', { line: 3, depth: 0 });
    }
    // windsock on the right deck
    const px = 932;
    tube(ctx, [[px, DECK], [px, 236]], '#ffffff', 4);
    const fl = 10 + Math.abs(wind) * 0.16, dw = wind ? d : 0, droop = wind ? 0 : 1;
    cel.poly(ctx, [[px, 238], [px + dw * fl + droop * 4, 246 + droop * 28 + Math.sin(clock * 8) * 2], [px + dw * fl * 0.9 + droop * 10, 258 + droop * 24], [px, 262]], '#ff5a5f', { line: 3.5, depth: 0 });
  }

  function draw(ctx, api) {
    if (!actors) return;
    if (api.state === 'menu') clock += 1 / 60;
    ctx.save();
    if (shake > 0) { const s = shake * 16; ctx.translate(rand(-s, s), rand(-s, s)); }
    drawBackground(ctx);
    drawPoolBack(ctx);
    drawWind(ctx, api);
    for (const c of coins) {
      const y = coinY(c);
      cel.ellipse(ctx, c.x, y + 10, 20, 7, 0, '#ff5a5f', { line: 3.5, depth: 3 });
      cel.circle(ctx, c.x, y - 6, 13, '#ffd23f', { line: 3.5, depth: 4, shade: '#e0a400' });
      cel.star(ctx, c.x, y - 6, 6, 2.6, 5, '#fff4b0', { line: 0, depth: 0 }, -Math.PI / 2);
      cel.gloss(ctx, c.x - 4, y - 11, 3, 2, 0.8);
    }
    for (const a of actors) if (a.state === 'out') drawActor(ctx, a);
    for (const a of actors) if (a.state !== 'out') drawActor(ctx, a);
    drawWaterFront(ctx);
    for (const s of shots) drawShot(ctx, s);
    cel.particles(ctx, fx, 1 / 60);
    if (api.state !== 'menu') for (const a of actors) drawGrip(ctx, a, api);
    if (phase === 'aim' && (aiming || kb) && api.state !== 'menu') drawAim(ctx, api);
    ctx.restore();
    if (flash > 0) { ctx.save(); ctx.globalAlpha = flash * 2; ctx.fillStyle = '#e8fbff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (api.state === 'menu') return;

    for (const s of shots) if (s.y < -s.r) {
      const x = clamp(s.x, 30, W - 30);
      cel.poly(ctx, [[x, 74], [x - 12, 94], [x + 12, 94]], '#ffffff', { line: 3, depth: 0 });
    }
    // wave pill
    const boss = wave % 3 === 0;
    cel.rect(ctx, W / 2 - 86, 14, 172, 46, '#ffffff', { line: 4, depth: 5 }, 22);
    cel.text(ctx, api.t(boss ? { en: `BOSS WAVE ${wave}`, tr: `BOSS DALGA ${wave}` } : { en: `WAVE ${wave}`, tr: `DALGA ${wave}` }), W / 2, 38, boss ? 22 : 26, boss ? '#ff6b6b' : '#2fa8cf');
    drawTray(ctx, api);
    // turn arrow
    const who = phase === 'aim' ? player : phase === 'raim' ? cur : null;
    if (who && who.state === 'ok') {
      const y = topOf(who) - 66 - (who.K.boss ? 6 : 0) + Math.sin(clock * 6) * 5;
      cel.poly(ctx, [[who.x - 12, y], [who.x + 12, y], [who.x, y + 16]], who === player ? '#ffd23f' : '#ff6b6b', { line: 3.5, depth: 0 });
    }
    for (const p of pops) {
      ctx.save(); ctx.globalAlpha = clamp(p.t * 2.5, 0, 1);
      cel.text(ctx, typeof p.text === 'string' ? p.text : api.t(p.text), p.x, p.y - (1.2 - p.t) * 40, p.size, p.color);
      ctx.restore();
    }
    // coins fly to the payout pill
    ctx.save(); ctx.font = `30px ${cel.FONT}`;
    const hx = 16 + ctx.measureText(`${api.ui('score')}: ${api.score}`).width + 40 + 10 + 24;
    ctx.restore();
    for (const c of coinsFly) {
      if (c.t < 0) continue;
      const t = ease(c.t), x = lerp(c.sx, hx, t), y = lerp(c.sy, 39, t) - Math.sin(t * Math.PI) * 110;
      cel.circle(ctx, x, y, 10, '#ffd23f', { line: 3, depth: 3, shade: '#e0a400' });
    }
    // first-turn hints
    if (phase === 'aim' && wave === 1 && turn === 1 && !aiming && !kb && !banner) {
      const k = (hintT % 1.6) / 1.2, t = ease(clamp(k, 0, 1));
      ctx.save(); ctx.globalAlpha = k > 1 ? 0 : 0.9;
      cel.circle(ctx, lerp(470, 380, t), lerp(250, 320, t), 15, '#ffffff', { line: 4, depth: 0 });
      ctx.restore();
      cel.text(ctx, api.t({ en: 'Drag back anywhere, then let go to lob!', tr: 'Herhangi bir yerden geri sürükle, fırlatmak için bırak!' }), W / 2, 178 + Math.sin(clock * 4) * 4, 28, '#ffffff');
      const touch = api.pointer.type !== 'mouse';
      cel.text(ctx, api.t(touch ? { en: 'Tap to switch ammo', tr: 'Cephane için dokun' } : { en: 'Click to switch ammo', tr: 'Cephane için tıkla' }), TRAY.x + 124, TRAY.y - 22, 18, '#ffffff', { line: 4 });
    }
    if (banner) {
      const k = banner.t / banner.dur, sc = k > 0.85 ? 1 + (k - 0.85) * 3 : 1;
      ctx.save(); ctx.globalAlpha = clamp(banner.t * 3, 0, 1); ctx.translate(W / 2, 178); ctx.scale(sc, sc);
      cel.text(ctx, api.t(banner.text), 0, 0, 44, banner.color);
      ctx.restore();
    }
  }

  AG.create({
    id: 'pool',
    title: { en: 'Pool Float Pirates', tr: 'Havuz Korsanları' },
    help: {
      en: 'Your marker-eyepatch pirate rides an inflatable duck in the backyard pool. Take turns with the rival kids: drag back to set angle and power, then let go to lob.\nWater balloons splash and push, beach balls bounce off the water and the yard fence for big knockback, and the squirt cannon fires straight and never runs out. Watch the wind flag!\nFill a floatie\'s wobble meter to tip its rider into the water. Clear wave after wave, beat Captain Cannonball, and don\'t fall in yourself!',
      tr: 'Keçeli kalemle göz bandı çizilmiş korsanın, arka bahçedeki havuzda şişme bir ördeğin üstünde. Rakip çocuklarla sırayla atış yap: açıyı ve gücü ayarlamak için geri sürükle, fırlatmak için bırak.\nSu balonları sıçrar ve iter, plaj topları sudan ve bahçe çitinden sekip sert savurur, fışkırtma topu dümdüz atar ve hiç bitmez. Rüzgâr bayrağına dikkat et!\nBir şişme yatağın sallanma göstergesini doldur, binicisi suya devrilsin. Dalga dalga temizle, Kaptan Gülle\'yi yen ve sakın kendin suya düşme!'
    },
    controls: {
      en: 'Drag back anywhere and release to lob (longer drag = more power) · Tap the ammo buttons to switch · Keys: 1-3 ammo, arrows aim, Space throws',
      tr: 'Fırlatmak için herhangi bir yerden geri sürükle ve bırak (uzun sürükleme = daha çok güç) · Cephane değiştirmek için düğmelere dokun · Tuşlar: 1-3 cephane, oklar nişan, Boşluk fırlatır'
    },
    ambient: ['birds-1', 0.1],
    coinRate: 0.012, mastery: 9000,
    upgrades: [
      { id: 'scope', icon: '🔭', max: 4, cost: 30, name: { en: 'Spyglass', tr: 'Dürbün' }, desc: { en: 'A longer aim preview arc per level', tr: 'Seviye başına daha uzun nişan yayı' } },
      { id: 'grip', icon: '🦆', max: 4, cost: 40, name: { en: 'Big Duck', tr: 'Koca Ördek' }, desc: { en: '+20% grip per level: take more hits before you tip', tr: 'Seviye başına +%20 tutuş: devrilmeden önce daha çok darbe al' } },
      { id: 'bounty', icon: '💰', max: 4, cost: 35, name: { en: 'Pirate Bounty', tr: 'Korsan Ödülü' }, desc: { en: '+1 coin per rival soaked and +12% splash power per level', tr: 'Seviye başına ıslatılan her rakip için +1 altın ve +%12 sıçrama gücü' } },
      { id: 'spare', icon: '🛟', max: 2, cost: 80, grow: 2.2, name: { en: 'Spare Floatie', tr: 'Yedek Simit' }, desc: { en: 'Catches you once when you tip, once per level each run', tr: 'Devrildiğinde seni bir kez yakalar; her turda seviye başına bir kez' } }
    ],
    init, reset, update, draw, down, move, up, keyDown
  });
})();
