/* Coconut Kickoff / Hindistan Cevizi Şutu
   One tap stops the swinging kick gauge and Gogo the beach goat boots a coconut down a sunny beach.
   Mid-air, tap while the coconut is over a friendly turtle or crab to bounce off it (a few taps per kick).
   Seagulls give it a lift, umbrellas and swim rings bounce it, sandcastles slow it and tide pools swallow it.
   A run is three kicks: their distances add up, plus style points. */
(function () {
  'use strict';
  const { W, H, cel, rand, clamp, lerp, pick } = AG;
  const SX = 300, GYS = 500, R = 17, G = 980, KICKS = 3;
  const TEE_Y = -R - 8;
  const A0 = 20 * Math.PI / 180, A1 = 70 * Math.PI / 180;     // the gauge's lowest and highest kick angle
  const V0 = 1000, REACH = 84, PERF = 24, FRICT = 380;
  const SWEEP = [0.95, 0.78, 0.64];                          // seconds per gauge sweep on kick 1, 2, 3
  const KICK_COL = ['#ff5a8a', '#4d96ff', '#ff9f1c'];
  const UMB = [['#ff4d6d', '#ffffff'], ['#22c3c3', '#fff3c4'], ['#ffb703', '#ff5a8a'], ['#7b5cff', '#ffffff']];
  const RING = ['#ff5fa2', '#38c9ff', '#ffb703', '#7ed957'];
  const BEST_KEY = 'ag-coconut-bestkick';

  const T = {
    tapKick: { en: 'TAP to kick!', tr: 'Şut için DOKUN!' },
    clickKick: { en: 'CLICK to kick!', tr: 'Şut için TIKLA!' },
    aimHint: { en: 'Stop the arrow in the green ★ zone', tr: 'Oku yeşil ★ bölgesinde durdur' },
    kick: { en: 'KICK', tr: 'ŞUT' },
    lastKick: { en: 'LAST KICK!', tr: 'SON ŞUT!' },
    perfectKick: { en: 'PERFECT KICK!', tr: 'MÜKEMMEL ŞUT!' },
    niceKick: { en: 'Nice kick!', tr: 'Güzel şut!' },
    weakKick: { en: 'Wobbly kick...', tr: 'Zayıf şut...' },
    bounce: { en: 'BOUNCE!', tr: 'SEKTİ!' },
    perfectBounce: { en: 'PERFECT BOUNCE!', tr: 'MÜKEMMEL SEKME!' },
    boing: { en: 'boing!', tr: 'boing!' },
    hop: { en: 'hop!', tr: 'hop!' },
    miss: { en: 'MISS!', tr: 'ISKA!' },
    noTaps: { en: 'No taps left', tr: 'Dokunma hakkın bitti' },
    tap: { en: 'TAP!', tr: 'DOKUN!' },
    click: { en: 'CLICK!', tr: 'TIKLA!' },
    hintTouch: { en: 'Tap when the coconut is over a turtle or crab!', tr: 'Hindistan cevizi kaplumbağa ya da yengecin üstündeyken dokun!' },
    hintMouse: { en: 'Click when the coconut is over a turtle or crab!', tr: 'Hindistan cevizi kaplumbağa ya da yengecin üstündeyken tıkla!' },
    gull: { en: 'SEAGULL TAXI!', tr: 'MARTI TAKSİ!' },
    umbrella: { en: 'UMBRELLA BOING!', tr: 'ŞEMSİYE ZIPLATTI!' },
    ring: { en: 'SPROING!', tr: 'HOPLA!' },
    castle: { en: 'SANDCASTLE!', tr: 'KUM KALESİ!' },
    splash: { en: 'SPLASH!', tr: 'CUMBUL!' },
    lucky: { en: 'LUCKY BOUNCE!', tr: 'ŞANSLI SEKME!' },
    stopped: { en: 'Stopped', tr: 'Durdu' },
    record: { en: 'NEW RECORD KICK!', tr: 'YENİ REKOR ŞUT!' },
    total: { en: 'TOTAL', tr: 'TOPLAM' },
    style: { en: 'Style', tr: 'Stil' },
    taps: { en: 'TAPS', tr: 'DOKUNMA' },
    best: { en: 'BEST', tr: 'REKOR' },
    combo: { en: 'COMBO', tr: 'KOMBO' },
    tapSkip: { en: 'Tap to skip', tr: 'Geçmek için dokun' }
  };

  let A;
  let sweetW = 0.12, tapsMax = 2, shellK = 1, pickR = 36, savesMax = 0;
  let kick, phase, phaseT, gaugeT, u, sweetC, power, perfectKick, kicks, markers, sumDist, bonus, savesLeft, tapsLeft;
  let c, goat, feats, gulls, parts, pops, trail, trailT, banner, shake, flash, hitStop, camX, z, nextX, nextGull;
  let coinAcc, combo, stopT, stats, bestKick, recordShown, rewindFrom, noTapT, flyT, finalShown;
  let fxB = 0, sndB = 0, windLoop, seenTap = false;
  // touch wording: the shell's pointer type starts as 'mouse', so phones use the coarse-pointer query until the first tap
  const coarse = (() => { try { return matchMedia('(pointer: coarse)').matches; } catch (_) { return false; } })();
  const isTouch = api => seenTap ? api.pointer.type !== 'mouse' : coarse || api.pointer.type !== 'mouse';

  const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const tri = t => 1 - Math.abs((t % 2) - 1);
  const ease = k => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  const scr = (x, y) => [SX + (x - camX) * z, GYS + y * z];
  const curDist = () => (phase === 'fly' || phase === 'run') && c ? Math.max(0, Math.floor(c.x / 10)) : 0;
  const snd = (n, o) => { if (sndB-- > 0) A.sfx(n, o); };
  const fxp = (id, x, y, size, o) => { if (fxB-- > 0) { const p = scr(x, y); A.fx(id, p[0], p[1], size * (0.5 + 0.5 * z), o); } };
  function pop(x, y, text, color, size) { const p = { x, y, text, color: color || '#ffffff', size: size || 26, t: 1.1 }; pops.push(p); return p; }
  function say(text, color, dur) { banner = { text, color: color || '#ffd23f', t: dur || 1.4, dur: dur || 1.4 }; }
  function addC(v) {
    coinAcc += v * shellK;
    const n = Math.floor(coinAcc);
    if (n > 0) { coinAcc -= n; A.addCoins(n); }
  }
  function burst(x, y, n, cols, o) {
    o = o || {};
    for (let i = 0; i < n; i++) {
      const a = o.up ? rand(-Math.PI * 0.95, -Math.PI * 0.05) : rand(0, Math.PI * 2), s = rand(o.min || 60, o.max || 260), life = rand(0.35, o.life || 0.8);
      parts.push({ x, y, vx: Math.cos(a) * s + (o.vx || 0), vy: Math.sin(a) * s, life, max: life, r: rand(o.rmin || 3, o.rmax || 7), col: pick(cols), g: o.g == null ? 500 : o.g });
    }
  }

  /* ---------- the beach: features generated ahead of the coconut, fresh for every kick ---------- */
  function shellArc(x, n, base, h) {
    for (let i = 0; i < n; i++) {
      const k = n > 1 ? i / (n - 1) : 0.5;
      feats.push({ t: 'shell', x: x + i * 42, y: -(base + h * Math.sin(Math.PI * k)), got: false, gold: Math.random() < 0.07, ph: rand(0, 6) });
    }
    return n * 42;
  }
  function shellRow(x, n) {
    for (let i = 0; i < n; i++) feats.push({ t: 'shell', x: x + i * 38, y: -13, got: false, gold: Math.random() < 0.05, ph: rand(0, 6), ground: true });
    return n * 38;
  }
  function critter(x, crab) {
    const w = crab ? 62 : 72, h = crab ? 34 : 38;
    feats.push({ t: crab ? 'crab' : 'turtle', x: x + 40 + w / 2, hx: x + 40 + w / 2, w, h, dir: Math.random() < 0.5 ? -1 : 1,
      sp: crab ? 36 : 14, sq: 0, cd: 0, wait: rand(0, 2), happy: 0, ph: rand(0, 6) });
    return w + 80;
  }
  function addFeature(type, x, d) {
    if (type === 'critter') return critter(x, Math.random() < 0.45);
    if (type === 'umb') { const col = pick(UMB); feats.push({ t: 'umb', x: x + 65, w: 130, h: 150 + rand(-12, 14), c1: col[0], c2: col[1], wob: 0, cd: 0 }); return 130; }
    if (type === 'ring') { feats.push({ t: 'ring', x: x + 38, w: 76, col: pick(RING), wob: 0, cd: 0, tilt: rand(-0.15, 0.15) }); return 76; }
    if (type === 'castle') { feats.push({ t: 'castle', x: x + 40, w: 80, h: 64, hit: false, flag: pick(KICK_COL) }); return 80; }
    if (type === 'pool') { const w = rand(120, 170) + Math.min(110, d * 0.2); feats.push({ t: 'pool', x: x + w / 2, x0: x, x1: x + w, ph: rand(0, 6) }); return w; }
    if (Math.random() < 0.55) return shellArc(x, Math.floor(rand(4, 8)), rand(70, 230), rand(30, 90));
    return shellRow(x, Math.floor(rand(3, 6)));
  }
  let lastType = '';
  function pickType(d) {
    const w = {
      critter: 0.3 - Math.min(0.08, d / 5000),
      umb: 0.09, ring: 0.07,
      castle: 0.1 + Math.min(0.12, d / 2500) + 0.03 * kick,
      pool: d < 60 || lastType === 'pool' ? 0 : 0.07 + Math.min(0.1, d / 3000) + 0.02 * kick,
      shells: 0.22
    };
    let sum = 0; for (const k in w) sum += w[k];
    let r = Math.random() * sum;
    for (const k in w) { r -= w[k]; if (r <= 0) return k; }
    return 'shells';
  }
  function gen(limit) {
    while (nextX < limit) {
      const d = nextX / 10, type = pickType(d);
      const w = addFeature(type, nextX, d);
      lastType = type;
      nextX += w + rand(140, 280) + Math.min(160, d * 0.15);
    }
    while (nextGull < limit) {
      gulls.push({ x: nextGull, y: -rand(210, 360), vx: rand(-30, 30), ph: rand(0, 6), used: false, flee: 0 });
      nextGull += rand(800, 1500);
    }
  }

  function setupKick() {
    c = { x: 0, y: TEE_Y, vx: 0, vy: 0, ang: 0, ground: false, dive: null, carry: null, sq: 0 };
    goat = { x: -78, pose: 'idle', t: 0 };
    feats = []; gulls = []; trail = []; trailT = 0; lastType = '';
    tapsLeft = tapsMax; combo = 0; stopT = 0; flyT = 0; recordShown = false; noTapT = 0;
    gaugeT = rand(0, 0.3); u = 0; power = 1; perfectKick = false;
    sweetC = rand(0.36, 0.6);
    // a friendly opening: shells on the climb, a turtle for weak kicks and a crab near a good landing
    shellArc(360, 6, 230, 50);
    critter(560 + rand(-60, 60), false);
    critter(1130 + rand(-80, 80), true);
    nextX = 1420; nextGull = 1150 + rand(0, 300);
    gen(2800);
  }

  /* ---------- run setup (Rule 2: every upgrade is read here) ---------- */
  function init(api) {
    A = api;
    windLoop = api.loop('wind-howling-night', 0.1);
    api.debug = () => ({ phase, kick, u, sweetC, sweetW, c, tapsLeft, tapsMax, savesLeft, savesMax, feats, gulls, kicks, sumDist, bonus, z, camX, stats, shellK, pickR, reach: REACH, perf: PERF });
  }

  function reset(api) {
    sweetW = 0.12 * (1 + 0.3 * api.lvl('sweet'));
    tapsMax = 2 + api.lvl('taps');
    const sl = api.lvl('shells'); shellK = 1 + 0.3 * sl; pickR = R + 20 + 6 * sl;
    savesMax = api.lvl('rescue');
    kick = 0; kicks = []; markers = []; sumDist = 0; bonus = 0; savesLeft = savesMax; coinAcc = 0;
    parts = []; pops = []; banner = null; shake = 0; flash = 0; hitStop = 0; camX = 60; z = 1; phase = 'aim'; phaseT = 0; finalShown = false;
    stats = { bounces: 0, perfects: 0, gulls: 0, shells: 0, saves: 0, perfectKicks: 0 };
    try { bestKick = +(localStorage.getItem(BEST_KEY) || 0) || 0; } catch (_) { bestKick = 0; }
    setupKick();
  }

  /* ---------- input (Rule 4: one tap does everything; Space is only a shortcut) ---------- */
  function down(x, y, api) {
    seenTap = true;
    if (api.time < 0.15) return;                       // the tap that started the run
    if (phase === 'aim') startKick();
    else if (phase === 'fly') tapBounce();
    else if (phase === 'done' && phaseT > 0.5) phaseT = Math.max(phaseT, 1.5);
    else if (phase === 'rewind') phaseT = Math.max(phaseT, 0.8);
  }
  function keyDown(code, api) { if (code === 'Space' || code === 'Enter' || code === 'ArrowUp' || code === 'ArrowDown') down(0, 0, api); }

  function startKick() {
    const du = Math.abs(u - sweetC), half = sweetW / 2;
    perfectKick = du <= half;
    power = perfectKick ? 1.1 : clamp(1 - (du - half) * 1.5, 0.42, 1);
    phase = 'run'; phaseT = 0; goat.pose = 'run';
    A.sfx('sfx-ui-click-soft', { vol: 0.5 });
    A.sfx('footsteps-stone', { vol: 0.3, max: 350, rate: 1.6 });
  }

  function launch() {
    const a = lerp(A0, A1, u), v = V0 * power;
    c.vx = v * Math.cos(a); c.vy = -v * Math.sin(a); c.sq = 0.4;
    phase = 'fly'; phaseT = 0; flyT = 0; goat.pose = 'kick'; goat.t = 0;
    shake = Math.max(shake, perfectKick ? 0.3 : 0.15); hitStop = perfectKick ? 0.06 : 0.03;
    A.sfx('punch-hit', { vol: 0.65 });
    A.sfx('trailer-swoosh', { vol: 0.45, max: 900 });
    fxp('cfxr-lines-poof', 0, TEE_Y, 170);
    burst(0, -6, 12, ['#ffe3a8', '#f2c98a', '#ffffff'], { up: true, max: 260, g: 900 });
    if (perfectKick) {
      stats.perfectKicks++; bonus += 20; addC(1); flash = 0.18;
      say(T.perfectKick, '#7dff8a', 1.3);
      A.sfx('crystal-ping-1', { vol: 0.55 });
      A.sfx('magic-wand-glitter', { vol: 0.4, max: 900 });
      fxp('cfxr3-hit-light-a-air', 10, TEE_Y, 230);
    } else if (power > 0.8) pop(60, -120, A.t(T.niceKick), '#ffffff', 28);
    else pop(60, -120, A.t(T.weakKick), '#ffd6e8', 26);
  }

  function nearestCritter(range) {
    let best = null, bd = range;
    for (const f of feats) {
      if (f.t !== 'turtle' && f.t !== 'crab') continue;
      const d = Math.abs(f.x - c.x);
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }

  function tapBounce() {
    if (c.carry || c.dive || hitStop > 0.02) return;
    if (tapsLeft <= 0) {
      if (noTapT <= 0) { pop(c.x, c.y - 60, A.t(T.noTaps), '#ffd6e8', 22); noTapT = 0.9; A.sfx('sfx-ui-click-soft', { vol: 0.35 }); }
      return;
    }
    tapsLeft--;
    const f = nearestCritter(REACH);
    if (f) {
      c.dive = { f, perfect: Math.abs(f.x - c.x) <= PERF, sp: Math.max(500, Math.hypot(c.vx, c.vy)), vx0: c.vx };
      c.ground = false;
      A.sfx('trailer-woosh-quick', { vol: 0.5, max: 600 });
    } else {
      combo = 0;
      c.vy = Math.max(c.vy, 0) + 170;
      pop(c.x, c.y - 56, A.t(T.miss), '#ff9fb0', 26);
      A.sfx('sfx-wood-thud-error', { vol: 0.3, max: 400 });
      burst(c.x, c.y, 6, ['#ffffff', '#d9c2a0'], { max: 120, g: 0 });
    }
  }

  /* ---------- hits and their juice ---------- */
  function critterBounce(f, dv) {
    c.dive = null; combo++;
    const p = dv.perfect;
    c.vy = -(p ? 770 : 630);
    c.vx = p ? Math.max(dv.vx0, 540) + 60 : Math.max(dv.vx0 * 0.92, 430);
    c.y = -f.h - R; c.ground = false; c.sq = 0.5;
    f.sq = 1; f.happy = 1.2; f.cd = 0.5;
    stats.bounces++;
    const sb = (p ? 15 : 6) + (combo > 1 ? 4 * (combo - 1) : 0);
    bonus += sb; addC(p ? 1 : 0.4);
    hitStop = p ? 0.08 : 0.05; shake = Math.max(shake, p ? 0.3 : 0.18);
    snd('arrow-whoosh-twang', { vol: 0.55, max: 700, rate: f.t === 'crab' ? 1.25 : 1 });
    snd('punch-hit', { vol: 0.3, max: 300, rate: 1.4 });
    burst(f.x, -f.h, 14, f.t === 'crab' ? ['#ff6b4a', '#ffffff', '#ffd23f'] : ['#3fbf6a', '#ffffff', '#ffd23f'], { up: true, max: 320, g: 800 });
    if (p) {
      stats.perfects++; flash = 0.14;
      say(T.perfectBounce, '#7dff8a', 1.2);
      snd('magic-chimes', { vol: 0.4, max: 900 });
      fxp('cfxr3-hit-magical-stars-rainbow', f.x, -f.h, 260);
      fxp('cfxr2-pickup-heart', f.x, -f.h - 40, 120);
    } else {
      pop(f.x, -f.h - 50, A.t(T.bounce), '#ffffff', 30);
      fxp('cfxr3-hit-misc-a', f.x, -f.h, 160);
    }
    if (combo > 1) pop(f.x + 50, -f.h - 100, `${A.t(T.combo)} ×${combo}`, '#ffd23f', 26);
  }

  function softBounce(f, top) {
    c.y = top - R; c.vy = -Math.max(330, c.vy * 0.55); c.vx += 30; c.sq = 0.35;
    f.sq = 0.7; f.cd = 0.5; f.happy = 0.8; bonus += 3; stats.bounces++;
    pop(f.x, top - 40, A.t(T.boing), '#ffffff', 22);
    snd('arrow-whoosh-twang', { vol: 0.35, max: 500, rate: 1.4 });
    burst(f.x, top, 8, ['#ffffff', '#ffe3a8'], { up: true, max: 200 });
  }

  function hopOver(f) {
    c.y = -f.h - R; c.vy = -300; c.vx = Math.max(c.vx, 90); c.ground = false;
    f.cd = 0.6; f.happy = 0.6; f.sq = 0.4;
    pop(f.x, -f.h - 36, A.t(T.hop), '#ffffff', 20);
    snd('sfx-ui-click-soft', { vol: 0.35, rate: 1.4 });
  }

  function umbBounce(f) {
    const top = -f.h;
    c.y = top - R; c.vy = -Math.max(500, c.vy * 0.85); c.vx += 40; c.sq = 0.4;
    f.wob = 1; f.cd = 0.3; bonus += 4;
    pop(f.x, top - 50, A.t(T.umbrella), '#ffffff', 26);
    snd('arrow-whoosh-twang', { vol: 0.5, max: 600, rate: 1.35 });
    fxp('cfxr-lines-poof', f.x, top, 150);
    burst(f.x, top, 10, [f.c1, f.c2, '#ffffff'], { up: true, max: 260 });
  }

  function ringBounce(f) {
    c.vy = -Math.max(560, Math.abs(c.vy) * 0.85); c.vx = Math.max(c.vx, 240) + 60; c.ground = false; c.sq = 0.4;
    f.wob = 1; f.cd = 0.6; bonus += 4;
    pop(f.x, -110, A.t(T.ring), '#7df9ff', 28);
    snd('potion-bubbles', { vol: 0.5, max: 450, rate: 1.4 });
    snd('arrow-whoosh-twang', { vol: 0.35, max: 500, rate: 1.6 });
    fxp('cfxr4-bubbles-hit', f.x, -38, 150);
  }

  function smashCastle(f) {
    f.hit = true;
    c.vx *= 0.5; c.vy = c.vy > 0 ? -Math.abs(c.vy) * 0.3 - 90 : c.vy * 0.5; bonus += 2;
    shake = Math.max(shake, 0.22); hitStop = 0.04;
    snd('sfx-shovel-dig', { vol: 0.55, max: 600 });
    snd('heavy-impacts', { vol: 0.3, max: 500, rate: 1.3 });
    fxp('cfxr2-ground-hit-alt-debris-lit', f.x, -20, 200);
    burst(f.x, -30, 22, ['#e9c27a', '#f7dca0', '#c79a52'], { up: true, max: 380, g: 1000, rmax: 9 });
    if (c.vx < 170 && savesLeft > 0) luckySave('castle');
    else pop(f.x, -110, A.t(T.castle), '#ffe3a8', 26);
  }

  function grabShell(f) {
    f.got = true; stats.shells++;
    addC(f.gold ? 5 : 1);
    bonus += f.gold ? 5 : 1;
    snd(f.gold ? 'rpg-item-jingle' : 'item-pickup', { vol: f.gold ? 0.45 : 0.4, max: f.gold ? 1200 : 0, rate: f.gold ? 1 : 1 + Math.min(0.6, (stats.shells % 8) * 0.07) });
    if (f.gold) { fxp('cfxr4-shiny-treasure-content', f.x, f.y, 150); pop(f.x, f.y - 30, '+5', '#ffd23f', 24); }
    else fxp('cfxr2-pickup-magic-star', f.x, f.y, 90);
    burst(f.x, f.y, 6, f.gold ? ['#ffd23f', '#ffffff'] : ['#ffb3c1', '#ffffff', '#ffd23f'], { max: 160, g: 200 });
  }

  function startCarry(g) {
    g.used = true; c.carry = { g, t: 0.9 }; c.dive = null; stats.gulls++; bonus += 10;
    pop(g.x, g.y - 60, A.t(T.gull), '#ffffff', 30);
    snd('crow-1', { vol: 0.4, max: 700, rate: 1.5 });
    snd('trailer-woosh', { vol: 0.35, max: 700 });
    fxp('cfxr-smoke-poof', g.x, g.y, 120);
    burst(g.x, g.y, 8, ['#ffffff', '#c9d3e0'], { max: 180, g: 120 });
  }

  function luckySave(kind) {
    savesLeft--; stats.saves++;
    c.y = -R - 4; c.vy = -620; c.vx = Math.max(c.vx, 420) + 80; c.ground = false; c.dive = null; c.sq = 0.5;
    flash = 0.25; shake = Math.max(shake, 0.25); hitStop = 0.08;
    say(T.lucky, '#ff5a5a', 1.4);
    pop(c.x, -130, '🛟', '#ffffff', 40);
    A.sfx('sfx-heal', { vol: 0.55 });
    A.sfx('trailer-sparkle-flourish', { vol: 0.45, max: 1400 });
    if (kind === 'pool') { A.sfx('splash-3', { vol: 0.45 }); fxp('cfxr-water-splash-small', c.x, 0, 200); }
    fxp('cfxr3-hit-magical-stars-rainbow', c.x, c.y, 280);
    burst(c.x, c.y, 18, ['#ff5a5a', '#ffffff', '#ffd23f'], { max: 300, g: 300 });
  }

  function splash(f) {
    if (savesLeft > 0) return luckySave('pool');
    c.vx = 0; c.vy = 0; c.y = -4; c.sinking = 1;
    A.sfx('splash-3', { vol: 0.6 });
    fxp('cfxr-water-splash', c.x, 0, 220);
    burst(c.x, 0, 18, ['#8ee6ff', '#ffffff', '#38b6e8'], { up: true, max: 360, g: 900 });
    pop(c.x, -120, A.t(T.splash), '#8ee6ff', 34);
    kickDone();
  }

  function kickDone() {
    phase = 'done'; phaseT = 0; c.dive = null;
    const d = Math.max(0, Math.floor(c.x / 10));
    kicks.push(d); sumDist += d;
    markers.push({ x: c.x, n: kick + 1, d, t: 0 });
    A.sfx('crystal-ping-1', { vol: 0.4, rate: 0.8 + 0.15 * kick });
    A.sfx('sfx-shovel-dig', { vol: 0.3, max: 400 });
    fxp('cfxr2-pickup-magic-stars', c.x, -80, 150);
    if (d > bestKick && d >= 30) {
      bestKick = d;
      try { localStorage.setItem(BEST_KEY, String(d)); } catch (_) { /* storage full */ }
      say(T.record, '#ffd23f', 1.6);
      A.sfx('rpg-item-jingle', { vol: 0.45, max: 1500 });
      fxp('cfxr4-shiny-treasure-content', c.x, -60, 200);
    }
  }

  /* ---------- physics ---------- */
  function step(h) {
    if (c.carry) {
      const g = c.carry.g;
      c.carry.t -= h;
      g.x += 460 * h; g.y += (-300 - g.y) * Math.min(1, h * 2.5);
      c.x = g.x; c.y = g.y + 34; c.vx = 420; c.vy = 0; c.ang += h * 5;
      if (c.carry.t <= 0) { c.carry = null; c.vy = -60; g.flee = 1; snd('crow-1', { vol: 0.25, max: 500, rate: 1.7 }); }
      return;
    }
    if (c.dive) {
      const f = c.dive.f, tx = f.x, ty = -f.h - R;
      const dx = tx - c.x, dy = ty - c.y, dd = Math.hypot(dx, dy);
      c.dive.sp = Math.min(1800, c.dive.sp + 5600 * h);
      const mv = c.dive.sp * h;
      if (dd <= mv + 1) { c.x = tx; c.y = ty; critterBounce(f, c.dive); return; }
      c.vx = dx / dd * c.dive.sp; c.vy = dy / dd * c.dive.sp;
      c.x += c.vx * h; c.y += c.vy * h; c.ang += h * 14;
      return;
    }
    const prevB = c.y + R;
    c.vy += G * h;
    c.x += c.vx * h; c.y += c.vy * h; c.ang += c.vx * h / R;
    const b = c.y + R;
    for (const g of gulls) {
      if (g.used || g.flee) continue;
      if (Math.abs(g.x - c.x) < 60 && Math.hypot(g.x - c.x, g.y - c.y) < R + 30) { startCarry(g); return; }
    }
    for (const f of feats) {
      if (Math.abs(f.x - c.x) > 160) continue;
      if (f.t === 'shell') { if (!f.got && Math.hypot(f.x - c.x, f.y - c.y) < pickR) grabShell(f); continue; }
      if (f.t === 'turtle' || f.t === 'crab') {
        if (f.cd > 0 || Math.abs(c.x - f.x) > f.w / 2 + R * 0.5) continue;
        const top = -f.h;
        if (c.vy > 0 && prevB <= top + 5 && b >= top) softBounce(f, top);
        else if (b > top + 5) hopOver(f);
        continue;
      }
      if (f.t === 'umb') {
        if (f.cd <= 0 && c.vy > 0 && Math.abs(c.x - f.x) < f.w / 2 && prevB <= -f.h + 6 && b >= -f.h) umbBounce(f);
        continue;
      }
      if (f.t === 'ring') {
        if (f.cd <= 0 && Math.abs(c.x - f.x) < 38 + R * 0.6 && c.y > -76 - R && c.y < 0) ringBounce(f);
        continue;
      }
      if (f.t === 'castle') {
        if (!f.hit && Math.abs(c.x - f.x) < f.w / 2 + R * 0.7 && b > -f.h) { smashCastle(f); return; }
        continue;
      }
    }
    if (b >= 0) {
      const pool = feats.find(f => f.t === 'pool' && c.x > f.x0 + R * 0.6 && c.x < f.x1 - R * 0.6);
      if (pool) { c.y = -R; splash(pool); return; }
      c.y = -R;
      if (c.vy > 170) {
        const imp = c.vy;
        c.vy = -imp * 0.42; c.vx *= 0.74; c.ground = false; c.sq = clamp(imp / 2200, 0.1, 0.4);
        if (imp > 320) {
          snd('sfx-shovel-dig', { vol: clamp(imp / 2400, 0.12, 0.4), max: 350, rate: 1.3 });
          burst(c.x, 0, 8, ['#ffe3a8', '#f2c98a', '#ffffff'], { up: true, max: 200, g: 900 });
          if (imp > 650) fxp('cfxr2-ground-hit', c.x, 0, 150);
        }
      } else { c.vy = 0; c.ground = true; c.vx = Math.max(0, c.vx - FRICT * h); }
    } else c.ground = false;
  }

  function camera(dt) {
    if (phase === 'rewind') return;
    let tx = 60, zT = 1;
    if (phase !== 'aim' && phase !== 'run') {
      const ahead = phase === 'fly' ? clamp(c.vx * 0.1, 0, 130) : 0;
      tx = Math.max(60, c.x + ahead / z);
      zT = clamp(400 / Math.max(400, -c.y + 120), 0.55, 1);
    }
    z += (zT - z) * Math.min(1, dt * 3);
    camX += (tx - camX) * Math.min(1, dt * 7);
    const sx = SX + (c.x - camX) * z;
    if (sx > 760) camX = c.x - (760 - SX) / z;
  }

  function update(dt, api) {
    fxB = 5; sndB = 7;
    shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt); noTapT = Math.max(0, noTapT - dt);
    c.sq *= Math.pow(0.002, dt);
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    for (let i = pops.length - 1; i >= 0; i--) { pops[i].t -= dt; if (pops[i].t <= 0) pops.splice(i, 1); }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y > 0 && p.vy > 0) { p.y = 0; p.vy *= -0.3; p.vx *= 0.6; }
      if (p.life <= 0) parts.splice(i, 1);
    }
    for (const m of markers) m.t += dt;
    for (const f of feats) {
      if (f.cd > 0) f.cd -= dt;
      if (f.sq > 0) f.sq = Math.max(0, f.sq - dt * 2.5);
      if (f.wob > 0) f.wob = Math.max(0, f.wob - dt * 1.6);
      if (f.happy > 0) f.happy -= dt;
      if (f.t === 'turtle' || f.t === 'crab') {
        if (f.wait > 0) f.wait -= dt;
        else {
          f.x += f.dir * f.sp * dt;
          if (Math.abs(f.x - f.hx) > 40) { f.x = f.hx + Math.sign(f.x - f.hx) * 40; f.dir *= -1; f.wait = rand(0.6, 2.2); }
          else if (Math.random() < dt * 0.25) f.wait = rand(0.5, 1.5);
        }
      }
    }
    for (const g of gulls) {
      if (g.flee) { g.x += 260 * dt; g.y -= 220 * dt; g.flee += dt; }
      else if (!(c.carry && c.carry.g === g)) { g.x += g.vx * dt; g.y += Math.sin(api.time * 1.5 + g.ph) * 12 * dt; }
    }
    const sp = Math.hypot(c.vx, c.vy);
    windLoop.set(phase === 'fly' && sp > 520, clamp(sp / 6000, 0.04, 0.25));
    goat.t += dt;

    if (phase === 'aim') {
      gaugeT += dt;
      u = tri(gaugeT / SWEEP[kick]);
      c.x = 0; c.y = TEE_Y;
    } else if (phase === 'run') {
      phaseT += dt;
      goat.x = lerp(-130, -52, clamp(phaseT / 0.3, 0, 1));
      if (phaseT >= 0.3) launch();
    } else if (phase === 'fly') {
      if (hitStop > 0) { hitStop -= dt; camera(dt); setScore(api); return; }
      flyT += dt;
      const n = clamp(Math.ceil(Math.max(sp, c.dive ? c.dive.sp : 0) * dt / 10), 1, 16);
      for (let i = 0; i < n && phase === 'fly'; i++) step(dt / n);
      trailT -= dt;
      if (trailT <= 0 && !c.ground) { trailT = 0.03; trail.push({ x: c.x, y: c.y }); if (trail.length > 26) trail.shift(); }
      else if (c.ground && trail.length && Math.random() < 0.3) trail.shift();
      if (phase === 'fly') {
        if (c.ground && c.vx < 12 && !c.dive && !c.carry) stopT += dt; else stopT = 0;
        if (stopT > 0.3) {
          pop(c.x, -90, A.t(T.stopped), '#ffffff', 24);
          A.sfx('sfx-wood-thud-error', { vol: 0.25, max: 400 });
          fxp('cfxr3-hit-misc-f-smoke-only', c.x, -10, 120);
          kickDone();
        }
      }
      gen(c.x + 2600);
      if (feats.length > 70) feats = feats.filter(f => f.x > camX - 1600);
      if (gulls.length > 12) gulls = gulls.filter(g => g.x > camX - 1600 && g.y > -900);
    } else if (phase === 'done') {
      phaseT += dt;
      if (c.sinking) c.sinking = Math.max(0, c.sinking - dt * 0.8);
      if (trail.length) trail.shift();
      if (phaseT >= 1.9) {
        if (kick < KICKS - 1) {
          kick++; phase = 'rewind'; phaseT = 0; rewindFrom = camX;
          setupKick();
          A.sfx('trailer-woosh-quick', { vol: 0.4, max: 700 });
          say(kick === KICKS - 1 ? T.lastKick : { en: `${T.kick.en} ${kick + 1}`, tr: `${T.kick.tr} ${kick + 1}` }, '#ffffff', 1.3);
        } else {
          phase = 'final'; phaseT = 0;
          A.sfx('trailer-sparkle-flourish', { vol: 0.45, max: 1500 });
          A.sfx('sfx-coin-bag', { vol: 0.4 });
          fxp('cfxr4-falling-stars', camX, -300, 700, { hold: 1800 });
        }
      }
    } else if (phase === 'rewind') {
      phaseT += dt;
      const k = clamp(phaseT / 1, 0, 1);
      camX = lerp(rewindFrom, 60, ease(k)); z += (1 - z) * Math.min(1, dt * 5);
      if (k >= 1) { phase = 'aim'; phaseT = 0; camX = 60; z = 1; }
    } else if (phase === 'final') {
      phaseT += dt;
      if (phaseT >= 2.6) { setScore(api); api.end(); return; }
    }
    camera(dt);
    setScore(api);
  }
  function setScore(api) { api.setScore(sumDist + curDist() + bonus); }

  /* ---------- drawing: the sunny beach ---------- */
  function drawBack(ctx, t) {
    cel.sky(ctx, '#38b8ff', '#d4f3ff');
    // sun with turning rays
    ctx.save(); ctx.translate(820, 96); ctx.rotate(t * 0.15);
    ctx.fillStyle = 'rgba(255,240,150,0.45)';
    for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(0, -60); ctx.lineTo(14, -102); ctx.lineTo(-14, -102); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    cel.circle(ctx, 820, 96, 50, '#ffe14d', { line: 5, depth: 10, shade: '#ffb703' });
    cel.gloss(ctx, 802, 78, 14, 8, 0.7);
    for (let i = 0; i < 6; i++) {
      const x = ((i * 340 - camX * 0.04 - t * 8) % 2040 + 2040) % 2040 - 200;
      cel.cloud(ctx, x, 60 + hash(i + 3) * 110, 0.5 + hash(i + 9) * 0.35, '#ffffff');
    }
    // the sea, with a distant island and a sailboat
    const HZ = 300;
    const g = ctx.createLinearGradient(0, HZ, 0, 430);
    g.addColorStop(0, '#1586c9'); g.addColorStop(1, '#45d3ea');
    ctx.fillStyle = g; ctx.fillRect(0, HZ, W, 140);
    const ix = ((640 - camX * 0.03) % 1500 + 1500) % 1500 - 260;
    cel.ellipse(ctx, ix, HZ + 2, 120, 26, 0, '#ffd88f', { line: 4, depth: 0 });
    cel.ellipse(ctx, ix - 20, HZ - 8, 70, 22, 0, '#57c46b', { line: 4, depth: 6 });
    ctx.fillStyle = '#1586c9'; ctx.fillRect(ix - 130, HZ + 2, 260, 30);
    ctx.save(); ctx.strokeStyle = AG.INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, HZ); ctx.lineTo(W, HZ); ctx.stroke(); ctx.restore();
    const bx = ((300 - camX * 0.06 + t * 10) % 1700 + 1700) % 1700 - 200, by = HZ + 22 + Math.sin(t * 1.4) * 2;
    cel.poly(ctx, [[bx - 30, by], [bx + 30, by], [bx + 20, by + 12], [bx - 22, by + 12]], '#ffffff', { line: 3.5, depth: 3 });
    cel.poly(ctx, [[bx - 2, by - 4], [bx - 2, by - 50], [bx + 26, by - 6]], '#ff5a8a', { line: 3.5, depth: 4 });
    // wave crests scrolling at sea parallax
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    for (let row = 0; row < 4; row++) {
      const y = HZ + 22 + row * 28, par = 0.08 + row * 0.06, sp = 80 - row * 10;
      const off = ((camX * par + t * (14 + row * 6)) % sp + sp) % sp;
      for (let x = -sp + (row % 2) * sp / 2 - off; x < W + sp; x += sp) {
        ctx.beginPath(); ctx.arc(x, y + Math.sin(t * 2 + x * 0.02) * 2, 12 + row * 2, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      }
    }
    ctx.restore();
    // shoreline: foam that rolls in and out over the wet sand
    const sw = Math.sin(t * 0.9) * 6;
    const wavy = y => { ctx.moveTo(-20, y); for (let x = 0; x <= W + 60; x += 40) { const o = Math.sin((x + camX * 0.2) * 0.05 + t * 2) * 4; ctx.quadraticCurveTo(x - 20, y + 8 + o, x, y); } };
    ctx.save();
    ctx.beginPath(); wavy(420 + sw); ctx.lineTo(W + 60, 460); ctx.lineTo(-20, 460); ctx.closePath();
    ctx.fillStyle = '#f2c98a'; ctx.fill();
    ctx.beginPath(); wavy(418 + sw); ctx.lineWidth = 12; ctx.strokeStyle = '#ffffff'; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); wavy(424 + sw); ctx.lineWidth = 3.5; ctx.strokeStyle = AG.INK; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 14; i++) { const x = ((i * 83 - camX * 0.2) % (W + 80) + W + 80) % (W + 80) - 40; ctx.beginPath(); ctx.arc(x, 408 + sw + Math.sin(t * 3 + i) * 2, 3 + (i % 3), 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = '#ffe3a8'; ctx.fillRect(0, 452, W, GYS - 452);
    ctx.save(); ctx.strokeStyle = AG.INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 452); ctx.lineTo(W, 452); ctx.stroke(); ctx.restore();
    // back palms and beach huts
    const par = 0.42, sp2 = 360, off = camX * par;
    for (let i = Math.floor((off - 200) / sp2); i <= Math.ceil((off + W + 200) / sp2); i++) {
      const x = i * sp2 - off + hash(i) * 120;
      if (hash(i + 77) < 0.18) drawHut(ctx, x, 470, hash(i + 5));
      else drawPalm(ctx, x, 474, 0.62 + hash(i + 3) * 0.25, (hash(i + 9) - 0.5) * 0.5, t + i);
    }
  }

  function drawPalm(ctx, x, y, s, lean, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const segs = 7, hgt = 230;
    let px = 0, py = 0;
    const pts = [];
    for (let k = 0; k <= segs; k++) { const f = k / segs; pts.push([lean * hgt * f * f + Math.sin(t * 0.8) * 4 * f, -hgt * f]); }
    for (let k = 0; k < segs; k++) {
      const a = pts[k], b = pts[k + 1], w = 17 - k * 1.2;
      cel.poly(ctx, [[a[0] - w, a[1]], [a[0] + w, a[1]], [b[0] + w * 0.92, b[1] - 3], [b[0] - w * 0.92, b[1] - 3]], k % 2 ? '#b77a3f' : '#c98b4c', { line: 4, depth: 5 });
    }
    [px, py] = pts[segs];
    const sway = Math.sin(t * 1.2) * 0.06;
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i - 2.5) * 0.55 + sway, len = 110 - Math.abs(i - 2.5) * 6;
      const ex = px + Math.cos(a) * len, ey = py + Math.sin(a) * len * 0.55 + 34;
      const mx = px + Math.cos(a) * len * 0.5, my = py + Math.sin(a) * len * 0.5 - 18;
      cel.shape(ctx, cc => { cc.moveTo(px, py); cc.quadraticCurveTo(mx - 12, my - 10, ex, ey); cc.quadraticCurveTo(mx + 12, my + 16, px, py + 6); cc.closePath(); }, i % 2 ? '#3fbf5a' : '#57d36b', { line: 4, depth: 6, shade: '#2b8f43' });
    }
    cel.circle(ctx, px - 10, py + 10, 11, '#7a4a22', { line: 3.5, depth: 3 });
    cel.circle(ctx, px + 9, py + 12, 11, '#8b5a2b', { line: 3.5, depth: 3 });
    ctx.restore();
  }

  function drawHut(ctx, x, y, h) {
    cel.rect(ctx, x - 50, y - 70, 100, 70, '#ffcf7a', { line: 4, depth: 6 }, 4);
    cel.rect(ctx, x - 16, y - 46, 32, 46, '#8b5a2b', { line: 4, depth: 4 }, 3);
    cel.poly(ctx, [[x - 68, y - 66], [x, y - 120], [x + 68, y - 66]], h < 0.5 ? '#ff7a5a' : '#38c9c9', { line: 4, depth: 6 });
    cel.rect(ctx, x + 22, y - 58, 20, 18, '#8ee6ff', { line: 3, depth: 0 }, 3);
  }

  function drawGround(ctx, t) {
    ctx.fillStyle = '#ffd88f'; ctx.fillRect(0, GYS, W, H - GYS);
    ctx.save(); ctx.strokeStyle = AG.INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, GYS); ctx.lineTo(W, GYS); ctx.stroke(); ctx.restore();
    // sand speckles and pebbles, fixed to the world
    const x0 = camX - SX / z, x1 = camX + (W - SX) / z;
    ctx.save();
    for (let i = Math.floor(x0 / 46); i <= Math.ceil(x1 / 46); i++) {
      const wx = i * 46 + hash(i) * 30, sy = GYS + 12 + hash(i + 13) * 40;
      const sx = SX + (wx - camX) * z;
      ctx.fillStyle = hash(i + 5) < 0.5 ? '#e8bd6c' : '#fff0c8';
      ctx.beginPath(); ctx.ellipse(sx, sy, 3 + hash(i + 2) * 3, 2, 0, 0, Math.PI * 2); ctx.fill();
      if (hash(i + 31) < 0.05) cel.star(ctx, sx, sy + 4, 9 * z + 3, 4 * z + 1, 5, '#ff8a5a', { line: 2.5, depth: 0 }, hash(i) * 3);
    }
    ctx.restore();
    // the measuring tape along the bottom: every 5 m a tick, labels every 50 m (100 m zoomed out)
    const ty = 560;
    cel.rect(ctx, -10, ty, W + 20, 30, '#ffd23f', { line: 4, depth: 0 }, 4);
    ctx.save(); ctx.strokeStyle = AG.INK; ctx.lineCap = 'round';
    const lab = z < 0.75 ? 100 : 50;
    for (let m = Math.max(0, Math.floor(x0 / 50) * 5); m * 10 <= x1 + 50; m += 5) {
      const sx = SX + (m * 10 - camX) * z;
      if (sx < -20 || sx > W + 20) continue;
      const big = m % 10 === 0;
      ctx.lineWidth = big ? 3 : 2;
      ctx.beginPath(); ctx.moveTo(sx, ty); ctx.lineTo(sx, ty + (big ? 12 : 7)); ctx.stroke();
      if (m % lab === 0) cel.text(ctx, `${m}`, sx, ty + 20, 14, '#ffffff', { line: 3 });
    }
    ctx.restore();
    for (const mk of markers) {
      const sx = SX + (mk.x - camX) * z;
      if (sx < -20 || sx > W + 20) continue;
      cel.poly(ctx, [[sx - 9, ty - 4], [sx + 9, ty - 4], [sx, ty + 12]], KICK_COL[mk.n - 1], { line: 3, depth: 0 });
    }
    if (bestKick > 0) {
      const sx = SX + (bestKick * 10 - camX) * z;
      if (sx > -20 && sx < W + 20) cel.star(ctx, sx, ty + 4, 10, 5, 5, '#ffffff', { line: 3, depth: 0 });
    }
  }

  function drawPool(ctx, f, t) {
    const cx = (f.x0 + f.x1) / 2, rx = (f.x1 - f.x0) / 2;
    cel.ellipse(ctx, cx, 6, rx + 8, 17, 0, '#e8bd6c', { line: 4, depth: 0 });
    cel.ellipse(ctx, cx, 6, rx, 13, 0, '#2aa8e0', { line: 4, depth: 0 });
    ctx.save(); ctx.beginPath(); ctx.ellipse(cx, 6, rx, 13, 0, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#8ee6ff';
    ctx.beginPath(); ctx.ellipse(cx - rx * 0.2 + Math.sin(t * 1.5 + f.ph) * 8, 2, rx * 0.5, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    cel.circle(ctx, f.x0 + 6, 0, 8, '#a8a29a', { line: 3, depth: 3 });
    cel.circle(ctx, f.x1 - 4, -2, 10, '#bdb6ad', { line: 3, depth: 3 });
    cel.star(ctx, cx + rx * 0.4, 6, 9, 4, 5, '#ff7a5a', { line: 2.5, depth: 2 }, f.ph);
  }

  function drawCastle(ctx, f) {
    const x = f.x;
    if (f.hit) {
      cel.ellipse(ctx, x, -6, 40, 14, 0, '#e9c27a', { line: 4, depth: 4, shade: '#c79a52' });
      cel.rect(ctx, x - 14, -24, 16, 16, '#e9c27a', { line: 3, depth: 3 }, 3);
      return;
    }
    const col = '#e9c27a', o = { line: 4, depth: 6, shade: '#c79a52' };
    cel.rect(ctx, x - 30, -44, 60, 44, col, o, 3);
    for (const tx of [x - 40, x + 18]) {
      cel.rect(ctx, tx, -64, 22, 64, col, o, 3);
      for (let k = 0; k < 2; k++) cel.rect(ctx, tx + k * 12, -72, 10, 9, col, { line: 3, depth: 0 }, 2);
    }
    for (let k = 0; k < 3; k++) cel.rect(ctx, x - 22 + k * 16, -52, 12, 9, col, { line: 3, depth: 0 }, 2);
    cel.shape(ctx, cc => { cc.moveTo(x - 9, 0); cc.lineTo(x - 9, -16); cc.arc(x, -16, 9, Math.PI, 0); cc.lineTo(x + 9, 0); cc.closePath(); }, '#7a4f26', { line: 3.5, depth: 0 });
    cel.line(ctx, x + 29, -72, x + 29, -96, '#ffffff', 2);
    cel.poly(ctx, [[x + 30, -96], [x + 50, -90], [x + 30, -84]], f.flag, { line: 3, depth: 0 });
  }

  function drawUmb(ctx, f, t) {
    const x = f.x, top = -f.h, wob = f.wob * Math.sin(f.wob * 22) * 0.18;
    cel.line(ctx, x, 0, x, top + 10, '#ffffff', 5);
    ctx.save(); ctx.translate(x, top + 32); ctx.scale(1 + wob * 0.6, 1 - wob);
    const r = f.w / 2, path = cc => { cc.moveTo(-r, 0); cc.ellipse(0, 0, r, 32, 0, Math.PI, Math.PI * 2); for (let k = 4; k >= 0; k--) cc.quadraticCurveTo(-r + (k + 0.5) * r / 2.5, 10, -r + k * r / 2.5, 0); cc.closePath(); };
    cel.shape(ctx, path, f.c1, { line: 0, depth: 7 });
    ctx.save(); ctx.beginPath(); path(ctx); ctx.clip();
    ctx.fillStyle = f.c2;
    for (let k = 0; k < 5; k += 2) { ctx.beginPath(); ctx.moveTo(0, -32); ctx.lineTo(-r + k * r / 2.5, 6); ctx.lineTo(-r + (k + 1) * r / 2.5, 6); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    ctx.beginPath(); path(ctx); ctx.lineWidth = 4.5; ctx.strokeStyle = AG.INK; ctx.lineJoin = 'round'; ctx.stroke();
    cel.circle(ctx, 0, -33, 5, '#ffffff', { line: 3, depth: 0 });
    ctx.restore();
  }

  function drawRing(ctx, f, t) {
    const wob = f.wob * Math.sin(f.wob * 20) * 0.2;
    ctx.save(); ctx.translate(f.x, -36); ctx.rotate(f.tilt + wob * 0.5); ctx.scale(1 + wob, 1 - wob);
    const ro = 38, ri = 17;
    const path = cc => { cc.moveTo(ro, 0); cc.arc(0, 0, ro, 0, Math.PI * 2); cc.closePath(); cc.moveTo(ri, 0); cc.arc(0, 0, ri, 0, Math.PI * 2, true); cc.closePath(); };
    cel.shape(ctx, path, f.col, { line: 0, depth: 7 });
    ctx.save(); ctx.beginPath(); path(ctx); ctx.clip();
    ctx.fillStyle = '#ffffff';
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, ro + 2, a, a + 0.45); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    ctx.beginPath(); path(ctx); ctx.lineWidth = 4.5; ctx.strokeStyle = AG.INK; ctx.stroke();
    cel.gloss(ctx, -18, -20, 9, 4, 0.7);
    ctx.restore();
  }

  function drawTurtle(ctx, f, t) {
    const sq = f.sq, walk = f.wait > 0 ? 0 : Math.sin(t * 8 + f.ph);
    ctx.save(); ctx.translate(f.x, 0); ctx.scale(f.dir * (1 + sq * 0.25), 1 - sq * 0.35);
    const o = { line: 3.5, depth: 3 };
    cel.ellipse(ctx, -26, -6 + walk * 2, 11, 6, 0.3, '#7fd36a', o);
    cel.ellipse(ctx, 22, -6 - walk * 2, 11, 6, -0.3, '#7fd36a', o);
    const look = f.happy > 0 ? 0.25 : 0;
    cel.circle(ctx, 38, -18 - look * 6, 12, '#8be07a', o);
    cel.circle(ctx, 42, -22 - look * 6, 4.5, '#ffffff', { line: 2.5, depth: 0 });
    cel.circle(ctx, 43, -22 - look * 6, 2.2, AG.INK, { line: 0, depth: 0 });
    ctx.save(); ctx.strokeStyle = AG.INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(40, -16 - look * 6, 5, 0.2, f.happy > 0 ? 2.9 : 1.6); ctx.stroke(); ctx.restore();
    cel.rect(ctx, -36, -14, 72, 9, '#f2d16b', { line: 3.5, depth: 0 }, 4);
    const shell = cc => { cc.moveTo(-34, -12); cc.ellipse(0, -12, 34, 28, 0, Math.PI, Math.PI * 2); cc.closePath(); };
    cel.shape(ctx, shell, '#2f9e5a', { line: 4, depth: 6, shade: '#1f7a42' });
    ctx.save(); ctx.beginPath(); shell(ctx); ctx.clip();
    ctx.strokeStyle = '#a5e88a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-10, -12); ctx.lineTo(-6, -30); ctx.lineTo(8, -30); ctx.lineTo(12, -12); ctx.moveTo(-6, -30); ctx.lineTo(-18, -38); ctx.moveTo(8, -30); ctx.lineTo(18, -38); ctx.moveTo(-10, -12); ctx.lineTo(-24, -22); ctx.moveTo(12, -12); ctx.lineTo(26, -22); ctx.stroke();
    ctx.restore();
    cel.gloss(ctx, -12, -30, 8, 4, 0.5);
    ctx.restore();
  }

  function drawCrab(ctx, f, t, ready) {
    const sq = f.sq, walk = f.wait > 0 ? 0 : Math.sin(t * 14 + f.ph);
    ctx.save(); ctx.translate(f.x, 0); ctx.scale(1 + sq * 0.25, 1 - sq * 0.35);
    ctx.save(); ctx.strokeStyle = AG.INK; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      const lx = s * (12 + k * 7), w = (k % 2 ? walk : -walk) * 3;
      ctx.beginPath(); ctx.moveTo(lx, -14); ctx.lineTo(lx + s * 10, -8 + w); ctx.lineTo(lx + s * 12, 0); ctx.stroke();
    }
    ctx.restore();
    const up = ready || f.happy > 0 ? 12 : 0, clap = f.happy > 0 ? Math.abs(Math.sin(t * 16)) * 0.5 : 0;
    for (const s of [-1, 1]) {
      cel.line(ctx, s * 18, -20, s * 30, -30 - up, '#ff6b4a', 4);
      ctx.save(); ctx.translate(s * 34, -38 - up); ctx.scale(s, 1); ctx.rotate(-clap);
      cel.shape(ctx, cc => { cc.moveTo(-10, 6); cc.quadraticCurveTo(-14, -12, 2, -14); cc.lineTo(4, -4); cc.lineTo(12, -8); cc.quadraticCurveTo(12, 8, -10, 6); cc.closePath(); }, '#ff7a55', { line: 3.5, depth: 3 });
      ctx.restore();
    }
    cel.ellipse(ctx, 0, -18, 28, 15, 0, '#ff6b4a', { line: 4, depth: 5, shade: '#d9472b' });
    for (const s of [-1, 1]) {
      cel.line(ctx, s * 7, -28, s * 9, -40, '#ff6b4a', 3);
      cel.circle(ctx, s * 9, -44, 6, '#ffffff', { line: 3, depth: 0 });
      cel.circle(ctx, s * 9 + 1, -44, 2.6, AG.INK, { line: 0, depth: 0 });
    }
    ctx.save(); ctx.strokeStyle = AG.INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, -17, 6, 0.3, Math.PI - 0.3); ctx.stroke(); ctx.restore();
    cel.gloss(ctx, -10, -24, 7, 3, 0.5);
    ctx.restore();
  }

  function drawGull(ctx, g, t) {
    const flap = Math.sin(t * 11 + g.ph);
    ctx.save(); ctx.translate(g.x, g.y);
    cel.poly(ctx, [[-20, -2], [-34, -8], [-32, 4]], '#ffffff', { line: 3, depth: 0 });
    cel.poly(ctx, [[-6, -4], [8, -4], [-2, -4 - 30 * flap], [-18, -6 - 24 * flap]], '#c9d3e0', { line: 3.5, depth: 3 });
    cel.ellipse(ctx, 0, 0, 22, 11, 0, '#ffffff', { line: 4, depth: 4, shade: '#dbe3ee' });
    cel.circle(ctx, 18, -8, 10, '#ffffff', { line: 3.5, depth: 2 });
    cel.poly(ctx, [[25, -10], [38, -6], [25, -4]], '#ffb703', { line: 3, depth: 0 });
    cel.circle(ctx, 20, -11, 2.4, AG.INK, { line: 0, depth: 0 });
    cel.poly(ctx, [[2, -2], [16, -2], [8, -2 - 26 * flap], [-6, -4 - 20 * flap]], '#e4ebf3', { line: 3.5, depth: 3 });
    if (!g.used) { cel.line(ctx, -2, 9, -2, 16, '#ffb703', 2); cel.line(ctx, 6, 9, 6, 16, '#ffb703', 2); }
    ctx.restore();
  }

  function drawShell(ctx, f, t) {
    const y = f.y + (f.ground ? 0 : Math.sin(t * 3 + f.ph) * 5);
    ctx.save(); ctx.translate(f.x, y); ctx.rotate(Math.sin(t * 2 + f.ph) * 0.2);
    const s = f.gold ? 1.25 : 1;
    ctx.scale(s, s);
    if (f.gold) { ctx.save(); ctx.globalAlpha = 0.35 + Math.sin(t * 6 + f.ph) * 0.15; cel.circle(ctx, 0, -2, 20, '#fff3a0', { line: 0, depth: 0 }); ctx.restore(); }
    const col = f.gold ? '#ffd23f' : '#ffb3c1';
    cel.shape(ctx, cc => { cc.moveTo(0, 9); cc.lineTo(-13, -2); cc.quadraticCurveTo(-12, -14, 0, -14); cc.quadraticCurveTo(12, -14, 13, -2); cc.closePath(); }, col, { line: 3, depth: 3, shade: f.gold ? '#e0a400' : '#f0899d' });
    ctx.save(); ctx.strokeStyle = f.gold ? '#fff3a0' : '#fff0f3'; ctx.lineWidth = 2;
    ctx.beginPath(); for (const a of [-0.8, -0.3, 0.2, 0.7]) { ctx.moveTo(0, 7); ctx.lineTo(Math.sin(a) * 12, -11 + Math.abs(a) * 4); } ctx.stroke(); ctx.restore();
    cel.rect(ctx, -5, 6, 10, 5, col, { line: 2.5, depth: 0 }, 2);
    ctx.restore();
  }

  function drawGoat(ctx, t) {
    const pose = goat.pose, gx = goat.x;
    let jump = 0, kickA = 0, legA = 0, frontUp = 0;
    if (pose === 'idle') { jump = Math.abs(Math.sin(t * 3)) * 2; kickA = Math.sin(t * 3) * 0.1; }
    else if (pose === 'run') { legA = Math.sin(goat.t * 30) * 0.7; kickA = -0.6; jump = Math.abs(Math.sin(goat.t * 30)) * 4; }
    else if (pose === 'kick') {
      kickA = goat.t < 0.25 ? lerp(-0.6, 1.5, goat.t / 0.25) : lerp(1.5, 0.2, clamp((goat.t - 0.25) / 0.5, 0, 1));
      if (goat.t > 0.75) { jump = Math.abs(Math.sin(goat.t * 9)) * 14; frontUp = 1; kickA = 0.2; }
    }
    ctx.save(); ctx.translate(gx, -jump);
    const o = { line: 4, depth: 4 };
    const leg = (hx, a) => {
      ctx.save(); ctx.translate(hx, -44); ctx.rotate(-a);
      cel.rect(ctx, -5, 0, 10, 38, '#f7f1e3', o, 4);
      cel.rect(ctx, -6, 34, 12, 8, '#4a3a5a', { line: 3, depth: 0 }, 2);
      cel.ellipse(ctx, 2, 44, 11, 3.5, 0, '#ff5fa2', { line: 2.5, depth: 0 });
      ctx.restore();
    };
    leg(-22, -legA * 0.8); leg(16, legA * 0.8 - frontUp * 0.4);
    cel.poly(ctx, [[-34, -66], [-48, -80], [-40, -62]], '#efe2cc', { line: 3.5, depth: 0 });
    cel.ellipse(ctx, 0, -56, 37, 22, 0, '#f7f1e3', { line: 4.5, depth: 7, shade: '#d9cdb5' });
    cel.rect(ctx, -30, -66, 26, 22, '#3a86ff', { line: 3.5, depth: 3 }, 6);
    for (let k = 0; k < 2; k++) cel.circle(ctx, -24 + k * 12, -56, 3, '#ffd23f', { line: 0, depth: 0 });
    leg(-10, legA * 0.8 + 0.05); leg(22, kickA - frontUp * 0.6);
    cel.ellipse(ctx, 26, -76, 11, 17, 0.4, '#f7f1e3', { line: 4, depth: 4, shade: '#d9cdb5' });
    cel.shape(ctx, cc => { cc.moveTo(32, -112); cc.quadraticCurveTo(14, -128, 6, -112); cc.quadraticCurveTo(18, -118, 26, -104); cc.closePath(); }, '#a8743a', { line: 3.5, depth: 0 });
    cel.ellipse(ctx, 24, -96, 12, 5, 0.6, '#efe2cc', { line: 3.5, depth: 0 });
    cel.ellipse(ctx, 40, -94, 19, 15, 0.15, '#f7f1e3', { line: 4, depth: 5, shade: '#d9cdb5' });
    cel.ellipse(ctx, 55, -87, 11, 9, 0.2, '#efe2cc', { line: 3.5, depth: 0 });
    cel.circle(ctx, 60, -89, 2, AG.INK, { line: 0, depth: 0 });
    cel.poly(ctx, [[46, -80], [52, -78], [47, -64]], '#efe2cc', { line: 3, depth: 0 });
    ctx.save(); ctx.strokeStyle = AG.INK; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(52, -84, 6, 0.4, pose === 'kick' ? 2.6 : 1.8); ctx.stroke(); ctx.restore();
    cel.circle(ctx, 44, -98, 6, '#ffffff', { line: 3, depth: 0 });
    cel.circle(ctx, 46, -98, 3, AG.INK, { line: 0, depth: 0 });
    cel.rect(ctx, 25, -110, 30, 8, '#ff4d6d', { line: 3, depth: 0 }, 3);
    cel.poly(ctx, [[25, -108], [14, -102], [16, -112]], '#ff4d6d', { line: 3, depth: 0 });
    ctx.restore();
  }

  function drawCoconut(ctx, x, y, r, ang, sq) {
    ctx.save(); ctx.translate(x, y);
    if (sq) ctx.scale(1 + sq * 0.3, 1 - sq * 0.3);
    ctx.rotate(ang);
    cel.circle(ctx, 0, 0, r, '#8b5a2b', { line: 4, depth: 6, shade: '#5e3a18' });
    ctx.save(); ctx.strokeStyle = '#b07a43'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let k = 0; k < 7; k++) { const a = k * 0.9; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.35, Math.sin(a) * r * 0.35); ctx.lineTo(Math.cos(a + 0.3) * r * 0.8, Math.sin(a + 0.3) * r * 0.8); ctx.stroke(); }
    ctx.restore();
    for (const a of [-0.5, 0.5, Math.PI / 2 + 0.05]) cel.circle(ctx, Math.cos(a - 1.2) * r * 0.42, Math.sin(a - 1.2) * r * 0.42, r * 0.15, '#3a2210', { line: 0, depth: 0 });
    ctx.restore();
    cel.gloss(ctx, x - r * 0.35, y - r * 0.4, r * 0.28, r * 0.15, 0.55);
  }

  function drawMarker(ctx, mk, t) {
    const x = mk.x, rise = clamp(mk.t / 0.35, 0, 1), hgt = 120 * rise, col = KICK_COL[mk.n - 1];
    cel.line(ctx, x, 0, x, -hgt, '#ffffff', 4);
    if (rise < 1) return;
    const wv = Math.sin(t * 5 + mk.n) * 4;
    cel.poly(ctx, [[x + 2, -hgt], [x + 92, -hgt + 14 + wv], [x + 2, -hgt + 36]], col, { line: 4, depth: 4 });
    cel.circle(ctx, x, -hgt - 4, 12, '#ffffff', { line: 3.5, depth: 2 });
    cel.text(ctx, `${mk.n}`, x, -hgt - 4, 16, col, { line: 3 });
    cel.text(ctx, `${mk.d} m`, x + 42, -hgt + 16 + wv * 0.4, 18, '#ffffff', { line: 3.5 });
  }

  function drawBestFlag(ctx, t) {
    if (bestKick <= 0 || markers.some(m => Math.abs(m.x - bestKick * 10) < 110)) return;
    const x = bestKick * 10, wv = Math.sin(t * 4) * 4;
    cel.line(ctx, x, 0, x, -170, '#fff7d6', 4);
    cel.poly(ctx, [[x + 2, -170], [x + 80, -156 + wv], [x + 2, -140]], '#ffd23f', { line: 4, depth: 4 });
    cel.text(ctx, A.t(T.best), x + 34, -155 + wv * 0.4, 16, '#ff5a8a', { line: 3.5 });
    cel.circle(ctx, x, -174, 7, '#ff5a8a', { line: 3, depth: 2 });
  }

  function drawGauge(ctx, t) {
    const [tx, ty] = scr(0, TEE_Y), rr = 170;
    ctx.save();
    const ri = 46, sector = (u0, u1) => cc => { const a0 = -lerp(A0, A1, u0), a1 = -lerp(A0, A1, u1); cc.moveTo(tx + Math.cos(a0) * ri, ty + Math.sin(a0) * ri); cc.arc(tx, ty, rr, a0, a1, true); cc.arc(tx, ty, ri, a1, a0, false); cc.closePath(); };
    ctx.globalAlpha = 0.92;
    cel.shape(ctx, sector(0, 1), '#3a2550', { line: 0, depth: 0 });
    const N = 24;
    for (let i = 0; i < N; i++) {
      const um = (i + 0.5) / N, du = Math.abs(um - sweetC), half = sweetW / 2;
      const pw = du <= half ? 1.1 : clamp(1 - (du - half) * 1.5, 0.42, 1);
      const col = du <= half ? '#5de27a' : pw > 0.85 ? '#ffd23f' : pw > 0.65 ? '#ff9f1c' : '#ff5a5a';
      ctx.beginPath(); sector(i / N, (i + 1) / N)(ctx); ctx.fillStyle = col; ctx.fill();
    }
    ctx.globalAlpha = 1;
    const s0 = clamp(sweetC - sweetW / 2, 0, 1), s1 = clamp(sweetC + sweetW / 2, 0, 1);
    ctx.beginPath(); sector(s0, s1)(ctx); ctx.lineWidth = 4; ctx.strokeStyle = '#ffffff'; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath(); sector(0, 1)(ctx); ctx.lineWidth = 5; ctx.strokeStyle = AG.INK; ctx.stroke();
    const am = lerp(A0, A1, sweetC);
    cel.star(ctx, tx + Math.cos(am) * (rr + 18), ty - Math.sin(am) * (rr + 18), 15, 7, 5, '#5de27a', { line: 3.5, depth: 3 }, t * 2);
    const an = lerp(A0, A1, u), nx = tx + Math.cos(an) * (rr + 6), ny = ty - Math.sin(an) * (rr + 6);
    cel.line(ctx, tx + Math.cos(an) * 46, ty - Math.sin(an) * 46, nx, ny, '#ffffff', 7);
    const hx = Math.cos(an), hy = -Math.sin(an), px = -hy, py = hx;
    cel.poly(ctx, [[nx + hx * 16, ny + hy * 16], [nx + px * 12, ny + py * 12], [nx - px * 12, ny - py * 12]], '#ffffff', { line: 4, depth: 0 });
    ctx.restore();
  }

  function draw(ctx, api) {
    const t = api.time;
    const sh = shake > 0 ? shake * 22 : 0;
    ctx.save();
    if (sh) ctx.translate(rand(-sh, sh), rand(-sh, sh));
    drawBack(ctx, t);
    drawGround(ctx, t);

    // world layer (x right, y up is negative, the sand at y = 0)
    ctx.save();
    ctx.translate(SX, GYS); ctx.scale(z, z); ctx.translate(-camX, 0);
    const vx0 = camX - SX / z - 120, vx1 = camX + (W - SX) / z + 120;
    const vis = f => f.x > vx0 && f.x < vx1;
    for (const f of feats) if (f.t === 'pool' && f.x1 > vx0 && f.x0 < vx1) drawPool(ctx, f, t);
    for (let m = Math.max(100, Math.ceil(vx0 / 1000) * 100); m * 10 < vx1; m += 100) {
      cel.line(ctx, m * 10, 0, m * 10, -46, '#a5682a', 5);
      cel.rect(ctx, m * 10 - 34, -74, 68, 30, '#c98b4c', { line: 4, depth: 4 }, 6);
      cel.text(ctx, `${m} m`, m * 10, -59, 17, '#ffffff', { line: 3.5 });
    }
    drawBestFlag(ctx, t);
    for (const mk of markers) if (mk.x > vx0 && mk.x < vx1 + 100) drawMarker(ctx, mk, t);
    // tee mound + kicker
    if (vx0 < 200) {
      cel.ellipse(ctx, 0, -2, 30, 10, 0, '#f2c98a', { line: 4, depth: 3 });
      drawGoat(ctx, t);
    }
    const target = phase === 'fly' && !c.dive && !c.carry && tapsLeft > 0 ? nearestCritter(REACH) : null;
    for (const f of feats) {
      if (!vis(f) || f.t === 'pool' || f.t === 'shell') continue;
      if (f.t === 'castle') drawCastle(ctx, f);
      else if (f.t === 'umb') drawUmb(ctx, f, t);
      else if (f.t === 'ring') drawRing(ctx, f, t);
      else if (f.t === 'turtle' || f.t === 'crab') {
        if (f === target) {
          const perf = Math.abs(f.x - c.x) <= PERF, pul = 1 + Math.sin(t * 18) * 0.08;
          ctx.save(); ctx.globalAlpha = 0.85;
          cel.ellipse(ctx, f.x, -4, (f.w / 2 + 16) * pul, 12 * pul, 0, perf ? '#7dff8a' : '#ffffff', { line: 4, depth: 0 });
          ctx.restore();
          ctx.save(); ctx.setLineDash([6, 10]); ctx.lineWidth = 4; ctx.strokeStyle = perf ? '#7dff8a' : '#ffffff'; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(c.x, c.y + R + 6); ctx.lineTo(f.x, -f.h - 8); ctx.stroke(); ctx.restore();
        }
        if (f.t === 'turtle') drawTurtle(ctx, f, t); else drawCrab(ctx, f, t, f === target);
        if (f === target) cel.text(ctx, A.t(isTouch(api) ? T.tap : T.click), f.x, -f.h - 44 + Math.sin(t * 12) * 3, 22, Math.abs(f.x - c.x) <= PERF ? '#7dff8a' : '#ffd23f', { line: 4 });
      }
    }
    for (const f of feats) if (f.t === 'shell' && !f.got && vis(f)) drawShell(ctx, f, t);
    // trail and coconut
    for (let i = 0; i < trail.length; i++) {
      const p = trail[i], k = i / trail.length;
      ctx.save(); ctx.globalAlpha = k * 0.65;
      cel.circle(ctx, p.x, p.y, 3 + 9 * k, c.dive ? '#7dff8a' : c.carry ? '#ffffff' : '#ffe3a8', { line: 2, depth: 0 });
      ctx.restore();
    }
    if (phase === 'fly' && Math.hypot(c.vx, c.vy) > 750) {
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      const a = Math.atan2(c.vy, c.vx);
      for (let k = -1; k <= 1; k++) {
        const ox = -Math.sin(a) * k * 12, oy = Math.cos(a) * k * 12;
        ctx.beginPath(); ctx.moveTo(c.x + ox - Math.cos(a) * 30, c.y + oy - Math.sin(a) * 30); ctx.lineTo(c.x + ox - Math.cos(a) * 62, c.y + oy - Math.sin(a) * 62); ctx.stroke();
      }
      ctx.restore();
    }
    if (c.sinking) { ctx.save(); ctx.globalAlpha = c.sinking; drawCoconut(ctx, c.x, c.y + (1 - c.sinking) * 20, R, c.ang, 0); ctx.restore(); }
    else drawCoconut(ctx, c.x, c.y, R, c.ang, c.sq);
    for (const g of gulls) if (vis(g)) drawGull(ctx, g, t);
    for (const p of parts) {
      ctx.save(); ctx.globalAlpha = clamp(p.life / p.max * 1.5, 0, 1);
      cel.circle(ctx, p.x, p.y, Math.max(0.6, p.r * p.life / p.max), p.col, { line: 2.5, depth: 0 });
      ctx.restore();
    }
    ctx.restore();

    if (phase === 'aim' || phase === 'run') drawGauge(ctx, t);

    // popups (screen space, anchored to the world)
    for (const p of pops) {
      const q = scr(p.x, p.y), k = p.t / 1.1;
      ctx.save(); ctx.globalAlpha = clamp(p.t * 2.5, 0, 1);
      const sc = k > 0.85 ? 1 + (k - 0.85) * 2 : 1;
      ctx.translate(clamp(q[0], 120, W - 120), clamp(q[1] - (1 - k) * 40, 130, H - 70)); ctx.scale(sc, sc);
      cel.text(ctx, p.text, 0, 0, p.size, p.color);
      ctx.restore();
    }
    ctx.restore();
    if (flash > 0) { ctx.save(); ctx.globalAlpha = flash * 2; ctx.fillStyle = '#fffbe6'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (api.state === 'menu') return;
    drawHud(ctx, api);
  }

  function drawHud(ctx, api) {
    const t = api.time, touch = isTouch(api);
    // the three kick slots on the right
    for (let i = 0; i < KICKS; i++) {
      const x = W - 16 - (KICKS - i) * 102, cur = i === kick && phase !== 'final', done = i < kicks.length;
      const bob = cur ? Math.sin(t * 5) * 2 : 0;
      cel.rect(ctx, x, 14 + bob, 96, 46, done ? '#ffffff' : cur ? '#fff3c4' : '#e6dcf5', { line: 4, depth: 5 }, 16);
      cel.circle(ctx, x + 20, 37 + bob, 13, KICK_COL[i], { line: 3.5, depth: 3 });
      cel.text(ctx, `${i + 1}`, x + 20, 38 + bob, 17, '#ffffff', { line: 3 });
      const label = done ? `${kicks[i]}` : cur && phase === 'fly' ? `${curDist()}` : '–';
      cel.text(ctx, label, x + 60, 38 + bob, 22, done ? KICK_COL[i] : '#8f85a8', { line: 3.5 });
    }
    // bounce taps (little turtle shells) and lucky bounces (life rings)
    const rx = W - 24;
    let x = rx;
    for (let i = tapsMax - 1; i >= 0; i--) {
      const on = i < tapsLeft;
      ctx.save(); ctx.globalAlpha = on ? 1 : 0.4;
      cel.shape(ctx, cc => { cc.moveTo(x - 15, 86); cc.ellipse(x, 86, 15, 13, 0, Math.PI, Math.PI * 2); cc.closePath(); }, on ? '#2f9e5a' : '#8f85a8', { line: 3.5, depth: on ? 3 : 0 });
      cel.rect(ctx, x - 16, 84, 32, 6, on ? '#f2d16b' : '#b8b0c8', { line: 3, depth: 0 }, 3);
      ctx.restore();
      x -= 36;
    }
    cel.text(ctx, api.t(T.taps), x + 12, 82, 16, '#ffffff', { align: 'right', line: 4 });
    for (let i = 0; i < savesMax; i++) {
      const sx = rx - i * 38, on = i < savesLeft;
      ctx.save(); ctx.globalAlpha = on ? 1 : 0.35;
      cel.shape(ctx, cc => { cc.moveTo(sx + 15, 124); cc.arc(sx, 124, 15, 0, Math.PI * 2); cc.closePath(); cc.moveTo(sx + 7, 124); cc.arc(sx, 124, 7, 0, Math.PI * 2, true); cc.closePath(); }, '#ff5a5a', { line: 3.5, depth: 3 });
      ctx.save(); ctx.fillStyle = '#ffffff';
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; ctx.beginPath(); ctx.arc(sx, 124, 13, a, a + 0.5); ctx.arc(sx, 124, 9, a + 0.5, a, true); ctx.closePath(); ctx.fill(); }
      ctx.restore(); ctx.restore();
    }
    // current kick's distance
    if (phase === 'fly' || phase === 'done') {
      const m = phase === 'fly' ? curDist() : kicks[kicks.length - 1] || 0;
      cel.rect(ctx, W / 2 - 80, 74, 160, 46, '#ffffff', { line: 4, depth: 5, shade: '#cfefff' }, 23);
      cel.text(ctx, `${m} m`, W / 2, 98, 30, '#2fa8e8');
    }
    if (phase === 'aim' || phase === 'run') {
      const bob = Math.sin(t * 4) * 5;
      cel.text(ctx, api.t(touch ? T.tapKick : T.clickKick), W / 2 + 150, 170 + bob, 40, '#ffd23f');
      cel.text(ctx, api.t(T.aimHint), W / 2 + 150, 214 + bob * 0.5, 22, '#ffffff', { line: 4 });
    } else if (phase === 'fly' && kick === 0 && stats.bounces === 0 && tapsLeft === tapsMax && flyT > 0.4 && flyT < 5) {
      cel.text(ctx, api.t(touch ? T.hintTouch : T.hintMouse), W / 2, 160 + Math.sin(t * 6) * 3, 26, '#7df9ff', { line: 5 });
    } else if (phase === 'done' && phaseT > 0.6 && kick < KICKS - 1) {
      cel.text(ctx, api.t(T.tapSkip), W / 2, 500 + 30, 18, '#ffffff', { line: 4 });
    }
    if (phase === 'final') {
      const k = clamp(phaseT / 0.4, 0, 1), sc = 0.6 + 0.4 * ease(k);
      ctx.save(); ctx.translate(W / 2, 250); ctx.scale(sc, sc);
      cel.rect(ctx, -230, -90, 460, 180, '#ffffff', { line: 5, depth: 8, shade: '#cfefff' }, 30);
      cel.text(ctx, `${api.t(T.total)}: ${sumDist} m`, 0, -40, 44, '#2fa8e8');
      cel.text(ctx, kicks.map(d => `${d}`).join(' + '), 0, 8, 26, '#8f85a8', { line: 4 });
      cel.text(ctx, `${api.t(T.style)} +${bonus}`, 0, 52, 30, '#ff9f1c');
      ctx.restore();
    }
    if (banner) {
      const k = banner.t / banner.dur, sc = k > 0.85 ? 1 + (k - 0.85) * 3 : 1;
      ctx.save(); ctx.globalAlpha = clamp(banner.t * 3, 0, 1); ctx.translate(W / 2, 272); ctx.scale(sc, sc);
      cel.text(ctx, api.t(banner.text), 0, 0, 50, banner.color);
      ctx.restore();
    }
  }

  AG.create({
    id: 'coconut',
    title: { en: 'Coconut Kickoff', tr: 'Hindistan Cevizi Şutu' },
    help: {
      en: 'Time a single tap to boot a coconut across a sunny beach: Gogo the beach goat kicks when you stop the swinging arrow, hardest in the green ★ zone.\nMid-air, tap while the coconut is over a friendly turtle or crab to bounce off it (dead centre = PERFECT BOUNCE). Seagulls give it a lift, umbrellas and swim rings bounce it, sandcastles slow it and tide pools swallow it.\nYou get three kicks: their distances add up, plus style points. Grab shells for coins!',
      tr: 'Tek bir dokunuşla zamanlamayı tuttur ve hindistan cevizini güneşli kumsalda uçur: sallanan oku durdurduğunda kumsal keçisi Gogo şutu çeker, en sert şut yeşil ★ bölgesinde.\nHavadayken hindistan cevizi dost bir kaplumbağa ya da yengecin üstündeyken dokun ve ondan sek (tam ortası MÜKEMMEL SEKME). Martılar onu taşır, şemsiyeler ve deniz simitleri zıplatır, kum kaleleri yavaşlatır, gölcükler ise yutar.\nÜç şut hakkın var: mesafeler ve stil puanları toplanır. Altın için deniz kabuklarını topla!'
    },
    controls: {
      en: 'Tap or click anywhere to stop the arrow and kick · Tap again mid-air when the coconut is over a turtle or crab to bounce · Space works too',
      tr: 'Oku durdurup şut çekmek için herhangi bir yere dokun ya da tıkla · Havadayken hindistan cevizi kaplumbağa ya da yengecin üstündeyken yeniden dokunarak sek · Boşluk tuşu da çalışır'
    },
    ambient: ['birds-1', 0.1],
    coinRate: 0.03, mastery: 4000,
    upgrades: [
      { id: 'sweet', icon: '🎯', max: 4, cost: 30, name: { en: 'Sweet Spot', tr: 'Tatlı Nokta' }, desc: { en: '+30% wider green ★ kick zone per level', tr: 'Seviye başına %30 daha geniş yeşil ★ şut bölgesi' } },
      { id: 'taps', icon: '🐢', max: 3, cost: 45, grow: 1.9, name: { en: 'Extra Bounces', tr: 'Ekstra Sekme' }, desc: { en: '+1 mid-air bounce tap per kick', tr: 'Her şutta +1 havada sekme hakkı' } },
      { id: 'shells', icon: '🐚', max: 4, cost: 35, name: { en: 'Shell Collector', tr: 'Kabuk Koleksiyoncusu' }, desc: { en: '+30% shell coins and a wider grab per level', tr: 'Seviye başına +%30 kabuk altını ve daha geniş toplama alanı' } },
      { id: 'rescue', icon: '🛟', max: 2, cost: 80, grow: 2.2, name: { en: 'Lucky Bounce', tr: 'Şanslı Sekme' }, desc: { en: 'Once per level each run, saves the coconut from a tide pool or a sandcastle dead stop', tr: 'Seviye başına her turda bir kez hindistan cevizini gölcükten ya da kum kalesinde durmaktan kurtarır' } }
    ],
    init, reset, update, draw, down, keyDown
  });
})();
