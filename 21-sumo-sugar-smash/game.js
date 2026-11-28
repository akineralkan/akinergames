/* Sumo Sugar Smash / Şeker Kıran Sumo
   A launcher distance game: stretch the giant elastic band, fling the cheerful sumo chef right through candy land,
   belly-slam to turn height into speed. The upgrades are the heart of it: each one makes the next launch go further. */
(function () {
  'use strict';
  const { W, H, cel, rand, clamp, lerp, pick } = AG;
  const GYS = 520, SX = 320;                       // ground screen y at zoom 1, screen x the camera keeps the sumo near
  const R = 30, G = 1000, BLOCK = 40, WALL_W = 46;
  const POST = { x: 230, y: -168 };                // the elastic's resting point (world: x right, y up is negative, ground y = 0)
  const ANG = 0.64, CA = Math.cos(ANG), SA = Math.sin(ANG);
  const PULL = 140, BASE_V = 640, MIN_M = 0.22, PERF = [0.82, 0.96], HALF = 0.7;
  const SKIN = '#ffcf9f', SKIN_SH = '#eaa271';
  const CANDY = ['#ff7eb6', '#7fe3d0', '#ffd166', '#b48cff', '#ff9f5a'];
  const JELLY = ['#ff4f7b', '#ff7a3d', '#62d06a', '#b06bff'];
  const GUM = ['#58d68d', '#ff5fa2', '#ffc93f', '#3fc7ff'];
  const BEAR = ['#ff5a6e', '#ffb43a', '#7ed957', '#ffd93b', '#b48cff', '#5fd0ff'];
  const BAND = ['#ff5fa2', '#ff8a3d', '#ff3b3b', '#b35cff', '#3fc7ff', '#3be37a', '#ffd23f'];
  const LOLLY = [['#ff5fa2', '#ffffff'], ['#7fe3d0', '#ff7eb6'], ['#ffd166', '#ff5a6e'], ['#b48cff', '#ffffff'], ['#ff9f5a', '#fff3c4']];
  const BEST_KEY = 'ag-sumo-bestm';

  const T = {
    hold: { en: 'HOLD to stretch the band!', tr: 'Bandı germek için BASILI TUT!' },
    holdTouch: { en: 'Hold your finger anywhere', tr: 'Parmağını herhangi bir yere basılı tut' },
    holdMouse: { en: 'Hold the mouse button or Space', tr: 'Fare tuşunu ya da Boşluğu basılı tut' },
    letGo: { en: 'Let go in the ★ zone!', tr: '★ bölgesinde bırak!' },
    tooWeak: { en: 'Hold a little longer!', tr: 'Biraz daha uzun basılı tut!' },
    power: { en: 'POWER', tr: 'GÜÇ' },
    perfect: { en: 'PERFECT LAUNCH!', tr: 'MÜKEMMEL ATIŞ!' },
    good: { en: 'Nice launch!', tr: 'Güzel atış!' },
    tapSlam: { en: 'TAP for a BELLY SLAM!', tr: 'GÖBEK DALIŞI için DOKUN!' },
    clickSlam: { en: 'CLICK for a BELLY SLAM!', tr: 'GÖBEK DALIŞI için TIKLA!' },
    slam: { en: 'BELLY SLAM!', tr: 'GÖBEK DALIŞI!' },
    hop: { en: 'BELLY HOP!', tr: 'GÖBEK SIÇRAYIŞI!' },
    mega: { en: 'MEGA BOUNCE!', tr: 'SÜPER ZIPLAMA!' },
    boing: { en: 'BOING!', tr: 'BOİNG!' },
    spring: { en: 'SPROING!', tr: 'HOPLA!' },
    smash: { en: 'SMASH!', tr: 'ŞANGIR!' },
    choco: { en: 'Sticky chocolate!', tr: 'Yapış yapış çikolata!' },
    noSlams: { en: 'No slams left', tr: 'Dalış hakkı kalmadı' },
    slams: { en: 'SLAMS', tr: 'DALIŞ' },
    rice: { en: 'ROCKET RICE CAKE!', tr: 'ROKET PİRİNÇ KEKİ!' },
    stopped: { en: 'STOPPED!', tr: 'DURDU!' },
    best: { en: 'BEST', tr: 'REKOR' },
    newBest: { en: 'NEW RECORD!', tr: 'YENİ REKOR!' },
    walls: { en: 'walls', tr: 'duvar' },
    bears: { en: 'bears', tr: 'ayıcık' },
    bounces: { en: 'bounces', tr: 'zıplama' }
  };

  let A;
  let elasticL = 0, elasticK = 1, slamMax = 2, slamPow = 1, candyK = 1, jellyL = 0, jellyK = 1, riceMax = 0;
  let s, phase, pullT, meter, feats, decor, nextX, nextDecor, lastType, debris, fx, pops, trail, trailT;
  let slamsLeft, riceLeft, coinAcc, bonus, maxX, stallT, stopT, hitStop, shake, flash, banner, bandWob;
  let camX, z, shiftY, fxB, sndB, lastMile, stats, hintT, flyT, bearChain, bearChainT, chainPop, coinChain, coinChainT;
  let bestM = 0, runT, noSlamT, lastTurn, recordShown, perfectLaunch;
  let windLoop, fireLoop;

  const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  // hex in, hex out (AG.mixHex returns rgb(), which cel's shading cannot darken)
  const hx = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, t) => { const x = hx(a), y = hx(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * clamp(t, 0, 1)).toString(16).padStart(2, '0')).join(''); };
  const tri = t => 1 - Math.abs(((t / HALF) % 2) - 1);
  const dist = () => Math.max(0, Math.floor((maxX - POST.x) / 10));
  const scr = (x, y) => [SX + (x - camX) * z, GYS + shiftY + y * z];
  const snd = (n, o) => { if (sndB-- > 0) A.sfx(n, o); };
  const fxp = (id, x, y, size, o) => { if (fxB-- > 0) { const p = scr(x, y); A.fx(id, p[0], p[1], size * (0.45 + 0.55 * z), o); } };
  function pop(x, y, text, color, size) { const p = { x, y, text, color: color || '#ffffff', size: size || 26, t: 1.1 }; pops.push(p); return p; }
  function say(text, color, dur) { banner = { text, color: color || '#ffd23f', t: dur || 1.4, dur: dur || 1.4 }; }
  function addC(v) {
    coinAcc += v * candyK;
    const n = Math.floor(coinAcc);
    if (n > 0) { coinAcc -= n; A.addCoins(n); }
  }

  /* ---------- the world: candy features generated ahead of the sumo ---------- */
  function coinArc(x, n, h, base) {
    for (let i = 0; i < n; i++) {
      const k = n > 1 ? i / (n - 1) : 0.5;
      feats.push({ t: 'coin', x: x + i * 40, y: -(base + h * Math.sin(Math.PI * k)), got: false, ph: rand(0, 6) });
    }
    return n * 40;
  }
  function addFeature(type, x, d) {
    if (type === 'wall') {
      const n = clamp(1 + Math.floor(rand(0, 1.6 + d / 220)), 1, 7);
      const dark = d > 250 && Math.random() < clamp((d - 250) / 1500, 0, 0.45);
      feats.push({ t: 'wall', x, w: WALL_W, n, dark, hit: false, cols: Array.from({ length: n }, () => pick(CANDY)) });
      return WALL_W;
    }
    if (type === 'jelly') {
      const w = 110 + 8 * jellyL;
      feats.push({ t: 'jelly', x: x + w / 2, w, h: 52, wob: 0, cd: 0, col: pick(JELLY) });
      if (Math.random() < 0.45) coinArc(x + w / 2 + 60, 5, rand(80, 160), rand(220, 320));
      return w;
    }
    if (type === 'gum') {
      feats.push({ t: 'gum', x: x + 28, w: 56, h: 56, comp: 0, cd: 0, col: pick(GUM) });
      return 56;
    }
    if (type === 'bears') {
      const n = clamp(3 + Math.floor(rand(0, 2 + d / 350)), 3, 11);
      for (let i = 0; i < n; i++) feats.push({ t: 'bear', x: x + 16 + i * 34, y: -24, hit: false, col: pick(BEAR), ph: rand(0, 6) });
      return n * 34;
    }
    if (type === 'choco') {
      const w = rand(150, 230) + Math.min(280, d * 0.1);
      feats.push({ t: 'choco', x: x, x1: x + w });
      return w;
    }
    return coinArc(x, Math.floor(rand(5, 9)), rand(40, 200), rand(30, Math.min(260, 110 + d * 0.4)));
  }
  function pickType(d) {
    const jw = 1 + 0.35 * jellyL;
    const w = {
      wall: 0.27 + Math.min(0.12, d / 4000),
      jelly: 0.11 * jw * (d < 1500 ? 1 : 0.85),
      gum: 0.06 * jw,
      bears: 0.17,
      choco: d < 50 || lastType === 'choco' ? 0 : 0.07 + Math.min(0.08, d / 4000),
      coins: 0.18 * (d < 1000 ? 1 : 0.65)
    };
    let sum = 0; for (const k in w) sum += w[k];
    let r = Math.random() * sum;
    for (const k in w) { r -= w[k]; if (r <= 0) return k; }
    return 'coins';
  }
  function gen(limit) {
    while (nextX < limit) {
      const d = (nextX - POST.x) / 10;
      const type = pickType(d);
      const w = addFeature(type, nextX, d);
      lastType = type;
      nextX += w + rand(230, 420) + Math.min(420, d * 0.07);
    }
    while (nextDecor < limit) {
      const c = pick(LOLLY);
      decor.push({ x: nextDecor, h: rand(70, 140), r: rand(20, 32), c1: c[0], c2: c[1], sw: rand(0, 6) });
      nextDecor += rand(260, 700);
    }
  }
  const chocoAt = x => feats.some(f => f.t === 'choco' && x > f.x && x < f.x1);

  /* ---------- run setup (Rule 2: every upgrade is read here) ---------- */
  function init(api) {
    A = api;
    windLoop = api.loop('wind-howling-night', 0.1);
    fireLoop = api.loop('fire-crackling-short', 0.4);
    api.debug = () => ({ phase, s, meter, slamsLeft, riceLeft, slamMax, riceMax, dist: dist(), bonus, stats, feats, z, camX, elasticK, candyK, jellyK });
  }

  function reset(api) {
    elasticL = api.lvl('elastic'); elasticK = 1 + 0.15 * elasticL;
    const sl = api.lvl('slams'); slamMax = 1 + sl; slamPow = 1 + 0.1 * sl;
    candyK = 1 + 0.3 * api.lvl('candy');
    jellyL = api.lvl('jelly'); jellyK = 1 + 0.15 * jellyL;
    riceMax = api.lvl('rice');
    s = { x: POST.x, y: POST.y, vx: 0, vy: 0, ang: 0, w: 0, slam: false, ground: false, sq: 0, thrust: 0, inChoco: false, face: 'happy' };
    phase = 'ready'; pullT = 0; meter = 0; lastTurn = 0;
    feats = []; decor = []; debris = []; fx = []; pops = []; trail = []; trailT = 0; lastType = '';
    slamsLeft = slamMax; riceLeft = riceMax; coinAcc = 0; bonus = 0; maxX = POST.x; stallT = 0; stopT = 0;
    hitStop = 0; shake = 0; flash = 0; banner = null; bandWob = 0; camX = SX; z = 1; shiftY = 0;
    lastMile = 0; stats = { walls: 0, bears: 0, bounces: 0, slams: 0 }; hintT = 0; flyT = 0; runT = 0; noSlamT = 0;
    bearChain = 0; bearChainT = 0; chainPop = null; coinChain = 0; coinChainT = 0; recordShown = false; perfectLaunch = false;
    try { bestM = +(localStorage.getItem(BEST_KEY) || 0) || 0; } catch (_) { bestM = 0; }
    // a friendly opening: a coin arc and a jelly pudding, then the candy land is random
    coinArc(430, 8, 36, 44);
    feats.push({ t: 'jelly', x: 1010, w: 110 + 8 * jellyL, h: 52, wob: 0, cd: 0, col: JELLY[0] });
    nextX = 1250; nextDecor = 420;
    gen(POST.x + 3000);
  }

  /* ---------- input (Rule 4: one hold / tap gesture, keyboard is only a shortcut) ---------- */
  function down(x, y, api) {
    if (api.time < 0.08) return;                       // the tap that started the run
    if (phase === 'ready') {
      phase = 'pull'; pullT = 0; lastTurn = 0; s.face = 'strain';
      api.sfx('door-squeak-wood', { vol: 0.35, max: 600, rate: 0.8 });
    } else if (phase === 'fly') slam();
  }
  function up() { if (phase === 'pull') release(); }
  function keyDown(code, api) { if (code === 'Space' || code === 'ArrowDown' || code === 'Enter') down(0, 0, api); }
  function keyUp(code) { if (code === 'Space' || code === 'ArrowDown' || code === 'Enter') up(); }

  function pulledPos() { const k = PULL * meter; return { x: POST.x - CA * k, y: POST.y + SA * k }; }

  function release() {
    if (meter < MIN_M) {
      phase = 'ready'; meter = 0; s.face = 'happy'; bandWob = 0.5;
      pop(POST.x + 60, POST.y - 70, A.t(T.tooWeak), '#ffffff', 26);
      A.sfx('sfx-wood-thud-error', { vol: 0.35, max: 500 });
      return;
    }
    perfectLaunch = meter >= PERF[0] && meter <= PERF[1];
    const power = (0.25 + 0.75 * meter) * (perfectLaunch ? 1.15 : 1);
    const v = BASE_V * elasticK * power;
    const p = pulledPos();
    s.x = p.x; s.y = p.y; s.vx = v * CA; s.vy = -v * SA; s.w = 6; s.face = 'happy';
    phase = 'fly'; flyT = 0; bandWob = 1;
    A.sfx('bow-release-1', { vol: 0.7 });
    A.sfx('trailer-taiko', { vol: 0.45, max: 1200 });
    A.sfx('trailer-woosh', { vol: 0.45, max: 900 });
    fxp('cfxr-lines-poof', POST.x, POST.y, 200);
    cel.burst(fx, p.x, p.y, 14, ['#ffffff', BAND[elasticL] || '#ff5fa2'], { max: 240 });
    if (perfectLaunch) {
      say(T.perfect, '#ffd23f', 1.3); bonus += 10; addC(2); flash = 0.2;
      A.sfx('crystal-ping-1', { vol: 0.55 });
      A.sfx('magic-wand-glitter', { vol: 0.4, max: 900 });
      fxp('cfxr3-hit-light-a-air', p.x, p.y, 220);
    } else if (meter > 0.6) pop(p.x + 40, p.y - 50, A.t(T.good), '#ffffff', 26);
  }

  function slam() {
    if (slamsLeft <= 0) {
      if (noSlamT <= 0) { pop(s.x, s.y - 60, A.t(T.noSlams), '#ffd6e8', 22); noSlamT = 1; A.sfx('sfx-ui-click-soft', { vol: 0.4 }); }
      return;
    }
    slamsLeft--; stats.slams++;
    if (s.y < -R - 8) {
      s.slam = true; s.vy = Math.max(s.vy, 0) + 950; s.vx += 30; s.w = 0; s.face = 'slam';
      A.sfx('trailer-swoosh', { vol: 0.5, max: 700 });
      cel.burst(fx, s.x, s.y - 20, 8, ['#ffffff', '#ffe4f2'], { max: 160 });
    } else {
      s.vy = -640; s.vx += 160 * slamPow; s.y = -R - 1; s.ground = false; s.sq = -0.25; s.face = 'slam';
      pop(s.x, s.y - 60, A.t(T.hop), '#7df9ff', 26);
      A.sfx('trailer-woosh-quick', { vol: 0.5, max: 600 });
      cel.burst(fx, s.x, 0, 10, ['#ffffff', '#f2b872'], { max: 220, g: 600 });
    }
  }

  /* ---------- collisions and their juice ---------- */
  function slamLand(impact) {
    s.slam = false; s.face = 'happy';
    let gain = 0.3 * impact * slamPow;
    if (s.inChoco) gain *= 0.6;
    s.vx += gain; s.vy = -0.3 * impact; s.sq = 0.45;
    stats.bounces++;
    shake = Math.max(shake, 0.32); hitStop = 0.05;
    snd('heavy-impacts', { vol: 0.6, max: 800 });
    snd('trailer-boom-impact', { vol: 0.3, max: 900 });
    fxp('cfxr2-ground-hit-contrast', s.x, 0, 240);
    cel.burst(fx, s.x, -4, 18, ['#ffffff', '#f2b872', '#ff7eb6', '#ffd166'], { max: 360, g: 900 });
    pop(s.x, s.y - 70, `${A.t(T.slam)} +${Math.round(gain / 10)}`, '#ffd23f', 30);
  }

  function groundHit(impact) {
    if (s.slam) return slamLand(impact);
    if (impact > 280) {
      s.vy = -impact * (s.inChoco ? 0.18 : 0.46);
      s.vx *= s.inChoco ? 0.82 : 0.95;
      s.sq = clamp(impact / 2400, 0.08, 0.35);
      if (impact > 420) {
        snd('heavy-impacts', { vol: clamp(impact / 3000, 0.12, 0.4), max: 400, rate: 1.2 });
        cel.burst(fx, s.x, -2, 8, s.inChoco ? ['#6b3a1f', '#8a4f2a'] : ['#ffffff', '#f2b872'], { max: 200, g: 800 });
      }
    } else s.vy = 0;
  }

  function smashWall(f) {
    f.hit = true; stats.walls++;
    let slow = 1 - (f.dark ? 0.06 : 0.034) * f.n;
    if (s.slam) slow = 1 - (1 - slow) * 0.3;
    s.vx *= slow; s.vy *= 0.85;
    for (let i = 0; i < f.n; i++) {
      const cx = f.x + f.w / 2, cy = -BLOCK * (i + 0.5);
      for (let k = 0; k < 4; k++) {
        debris.push({ kind: 'shard', x: cx + rand(-14, 14), y: cy + rand(-12, 12), vx: s.vx * rand(0.3, 0.95) + rand(-90, 140), vy: rand(-560, -80) - i * 30,
          rot: rand(0, 6), vr: rand(-12, 12), w: rand(10, 20), h: rand(8, 15), col: f.dark ? '#7a4524' : f.cols[i], life: rand(1.3, 2.1) });
      }
    }
    bonus += 3 * f.n; addC((f.dark ? 0.8 : 0.4) * f.n);
    hitStop = Math.max(hitStop, 0.03 + 0.006 * f.n); shake = Math.max(shake, 0.1 + 0.03 * f.n);
    snd('magic-shimmer-glass', { vol: 0.45, max: 700, rate: rand(0.95, 1.25) });
    snd('punch-hit', { vol: 0.5, max: 500 });
    fxp(f.dark ? 'cfxr2-debris-wood-hit-lit' : 'cfxr2-debris-hit-lit', f.x + f.w / 2, -BLOCK * f.n * 0.5, 160 + 18 * f.n);
    fxp('cfxr3-hit-misc-a', f.x, s.y, 150);
    pop(f.x + f.w / 2, -BLOCK * f.n - 30, f.n >= 4 ? `${A.t(T.smash)} ×${f.n}` : A.t(T.smash), f.dark ? '#ffcf9f' : '#ffffff', 24 + Math.min(12, f.n * 2));
  }

  function bouncePad(f, top) {
    const gum = f.t === 'gum', impact = Math.max(0, s.vy);
    s.y = top - R; f.cd = 0.3; stats.bounces++;
    if (gum) f.comp = 1; else f.wob = 1;
    if (s.slam) {
      s.slam = false; s.face = 'happy';
      s.vy = -Math.min(2100, ((gum ? 820 : 720) + 0.55 * impact) * jellyK);
      s.vx += (gum ? 300 : 200) * jellyK * slamPow;
      bonus += 10; addC(1); hitStop = 0.07; flash = 0.15; shake = Math.max(shake, 0.25);
      say(T.mega, '#7df9ff', 1.2);
      snd('magic-wand-glitter', { vol: 0.5, max: 900 });
      snd('arrow-whoosh-twang', { vol: 0.5, max: 700 });
      fxp('cfxr3-hit-magical-stars-rainbow', f.x, top, 280);
    } else if (gum) {
      s.vy = -Math.max(560, impact * 0.7) * jellyK; s.vx += 120 * jellyK;
      pop(f.x, top - 60, A.t(T.spring), '#ffffff', 28);
      snd('arrow-whoosh-twang', { vol: 0.5, max: 700, rate: 1.15 });
      fxp('cfxr-lines-poof', f.x, top, 140);
    } else {
      s.vy = -Math.max(380, impact * 0.75) * jellyK; s.vx += 20;
      pop(f.x, top - 60, A.t(T.boing), '#ffffff', 28);
      snd('potion-bubbles', { vol: 0.5, max: 450, rate: 1.4 });
      fxp('cfxr4-bubbles-hit', f.x, top, 150);
    }
    s.sq = -0.3;
    cel.burst(fx, f.x, top, 12, [f.col, '#ffffff'], { max: 260, g: 700 });
  }

  function hitBear(f) {
    f.hit = true; stats.bears++;
    debris.push({ kind: 'bear', x: f.x, y: f.y, vx: s.vx * 0.6 + rand(80, 260), vy: rand(-780, -380), rot: 0, vr: rand(-14, 14), col: f.col, life: 2.4 });
    s.vx += 22; bonus += 2; addC(0.3);
    snd('punch-hit', { vol: 0.28, max: 300, rate: rand(1.3, 1.8) });
    cel.burst(fx, f.x, f.y, 6, [f.col, '#ffffff'], { max: 200, g: 500 });
    bearChain++; bearChainT = 0.8;
    if (bearChain >= 3) {
      const text = { en: `BOWLING ×${bearChain}!`, tr: `DEVİRME ×${bearChain}!` };
      if (chainPop && chainPop.t > 0) { chainPop.text = A.t(text); chainPop.t = 1.1; chainPop.x = f.x; }
      else chainPop = pop(f.x, -110, A.t(text), '#ffd23f', 28);
      if (bearChain % 4 === 0) fxp('cfxr3-hit-misc-b', f.x, f.y, 150);
    }
  }

  function grabCoin(f) {
    f.got = true; addC(1);
    coinChain++; coinChainT = 0.6;
    snd('item-pickup', { vol: 0.4, rate: 1 + Math.min(0.8, coinChain * 0.07) });
    if (coinChain % 3 === 1) fxp('cfxr2-pickup-magic-star', f.x, f.y, 110);
    cel.burst(fx, f.x, f.y, 6, ['#ffd23f', '#ffffff', '#ff7eb6'], { max: 160 });
  }

  function riceBlast() {
    riceLeft--; stallT = 0;
    s.vx = 600 * elasticK; s.vy = -560; s.thrust = 0.5; s.y = -R - 1; s.ground = false; s.face = 'slam';
    slamsLeft = Math.min(slamMax, slamsLeft + 1);
    say(T.rice, '#ffffff', 1.6);
    pop(s.x, s.y - 80, A.t({ en: '+1 slam', tr: '+1 dalış' }), '#7df9ff', 24);
    flash = 0.3; shake = Math.max(shake, 0.35);
    A.sfx('trailer-whoosh-epic', { vol: 0.55, max: 1600 });
    A.sfx('magic-smite', { vol: 0.4, max: 1000 });
    fxp('cfxr3-fire-explosion-b', s.x - 30, s.y + 10, 260);
    fxp('cfxr-lines-poof', s.x, s.y, 220);
    cel.burst(fx, s.x - 20, s.y, 20, ['#ffd23f', '#ff7a2f', '#ffffff'], { max: 320 });
  }

  /* ---------- physics ---------- */
  function step(h) {
    if (s.thrust > 0) { s.thrust -= h; s.vx += 700 * h; s.vy -= 800 * h; }
    s.vy += G * h;
    const drag = 0.02 * s.vx + 0.00005 * s.vx * s.vx;
    s.vx = Math.max(0, s.vx - drag * h);
    s.vy = clamp(s.vy, -2200, 2800);
    s.x += s.vx * h; s.y += s.vy * h;
    const wasChoco = s.inChoco;
    s.inChoco = chocoAt(s.x);
    if (s.y >= -R) { const impact = s.vy; s.y = -R; groundHit(impact); }
    s.ground = s.y >= -R - 0.5 && Math.abs(s.vy) < 1;
    if (s.inChoco && !wasChoco && s.y > -R - 20) {
      snd('splash-3', { vol: 0.45, max: 700 });
      cel.burst(fx, s.x, -4, 14, ['#6b3a1f', '#8a4f2a', '#c07a45'], { max: 280, g: 900 });
      pop(s.x, -90, A.t(T.choco), '#ffcf9f', 24);
    }
    if (s.ground) {
      const fk = 1 + Math.max(0, runT - 120) * 0.05;     // safety: very long runs always end
      const dec = (s.inChoco ? 700 + 0.5 * s.vx : 180 + 0.14 * s.vx) * fk;
      s.vx = Math.max(0, s.vx - dec * h);
      s.w = s.vx / R;
      if (s.inChoco && Math.random() < h * 30) fx.push({ x: s.x + rand(-20, 20), y: -2, vx: rand(-40, 40), vy: rand(-200, -60), life: 0.4, max: 0.4, r: rand(3, 6), color: '#6b3a1f', g: 900 });
    }
    if (s.ground) s.ang += s.w * h;                     // rolls along the ground
    else if (!s.slam) {                                 // in the air he leans into the flight path, so he stays readable
      const want = clamp(Math.atan2(s.vy, Math.max(60, s.vx)), -0.9, 0.9) * 0.55;
      const base = Math.round((s.ang - want) / (Math.PI * 2)) * Math.PI * 2 + want;
      s.ang = lerp(s.ang, base, Math.min(1, h * 5));
    }
    if (s.slam) s.ang = lerp(s.ang, Math.round((s.ang - Math.PI / 2) / (Math.PI * 2)) * Math.PI * 2 + Math.PI / 2, Math.min(1, h * 14));
    // features
    for (const f of feats) {
      if (f.t === 'choco') continue;
      if (f.x > s.x + 120 || f.x < s.x - 140) continue;
      if (f.t === 'wall') {
        if (f.hit) continue;
        const top = -BLOCK * f.n, nx = clamp(s.x, f.x, f.x + f.w), ny = clamp(s.y, top, 0);
        if ((s.x - nx) * (s.x - nx) + (s.y - ny) * (s.y - ny) < R * R) smashWall(f);
      } else if (f.t === 'jelly' || f.t === 'gum') {
        if (f.cd > 0) continue;
        const hw = f.w / 2, dx = s.x - f.x;
        if (Math.abs(dx) > hw + R * 0.6) continue;
        const k = clamp(dx / hw, -1, 1);
        const top = -f.h * Math.sqrt(Math.max(0, 1 - k * k * 0.85));
        if (s.y + R > top && s.vy > -60) bouncePad(f, top);
      } else if (f.t === 'bear') {
        if (!f.hit && Math.hypot(s.x - f.x, s.y - f.y) < R + 17) hitBear(f);
      } else if (f.t === 'coin') {
        if (!f.got && Math.hypot(s.x - f.x, s.y - f.y) < R + 18) grabCoin(f);
      }
    }
  }

  function camera(dt) {
    const lookY = Math.min(s.y, -R);
    const zT = clamp(360 / Math.max(360, -lookY + 60), 0.5, 1);
    z += (zT - z) * Math.min(1, dt * 3);
    const ahead = phase === 'fly' ? clamp(s.vx * 0.09, 0, 240) / z : 0;
    const camT = Math.max(SX, s.x + ahead);
    camX += (camT - camX) * Math.min(1, dt * 7);
    const sx = SX + (s.x - camX) * z;
    if (sx > 720) camX = s.x - (720 - SX) / z;
    if (sx < 110 && phase === 'fly') camX = s.x - (110 - SX) / z;
    const need = Math.max(0, 110 - (GYS + s.y * z));
    shiftY += (need - shiftY) * Math.min(1, dt * 6);
  }

  function update(dt, api) {
    runT += dt; hintT += dt; fxB = 5; sndB = 7;
    shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt); noSlamT = Math.max(0, noSlamT - dt);
    bandWob = Math.max(0, bandWob - dt * 1.6); s.sq *= Math.pow(0.0015, dt);
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    for (let i = pops.length - 1; i >= 0; i--) { pops[i].t -= dt; if (pops[i].t <= 0) pops.splice(i, 1); }
    if (bearChainT > 0) { bearChainT -= dt; if (bearChainT <= 0) bearChain = 0; }
    if (coinChainT > 0) { coinChainT -= dt; if (coinChainT <= 0) coinChain = 0; }
    for (const f of feats) {
      if (f.cd > 0) f.cd -= dt;
      if (f.wob > 0) f.wob = Math.max(0, f.wob - dt * 1.8);
      if (f.comp > 0) f.comp = Math.max(0, f.comp - dt * 3);
    }
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.life -= dt; d.vy += G * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt;
      if (d.y > -6 && d.vy > 0) { d.y = -6; d.vy *= -0.35; d.vx *= 0.7; d.vr *= 0.6; }
      if (d.life <= 0) debris.splice(i, 1);
    }
    windLoop.set(phase === 'fly' && Math.hypot(s.vx, s.vy) > 500, clamp(Math.hypot(s.vx, s.vy) / 6000, 0.04, 0.3));
    fireLoop.set(s.thrust > 0, 0.4);

    if (phase === 'ready') { s.x = POST.x; s.y = POST.y; s.ang *= 0.9; camera(dt); return; }
    if (phase === 'pull') {
      if (!api.held()) { release(); camera(dt); return; }
      pullT += dt; meter = tri(pullT);
      const turn = Math.floor(pullT / HALF);
      if (turn > lastTurn) { lastTurn = turn; api.sfx('door-squeak-wood', { vol: 0.25, max: 450, rate: turn % 2 ? 1.25 : 0.85 }); }
      const p = pulledPos(); s.x = p.x; s.y = p.y; s.ang = -0.25 * meter;
      camera(dt); return;
    }
    if (hitStop > 0) { hitStop -= dt; camera(dt); return; }

    flyT += dt;
    const sp = Math.hypot(s.vx, s.vy);
    const n = clamp(Math.ceil(sp * dt / 10), 1, 14);
    for (let i = 0; i < n; i++) step(dt / n);
    s.sq = clamp(s.sq, -0.4, 0.5);

    trailT -= dt;
    if (trailT <= 0 && phase === 'fly' && !s.ground) { trailT = 0.035; trail.push({ x: s.x, y: s.y }); if (trail.length > 36) trail.shift(); }
    else if (s.ground && trail.length && Math.random() < 0.2) trail.shift();
    maxX = Math.max(maxX, s.x);
    const m = dist();
    api.setScore(Math.round(m / (1 + m / 1200)) + bonus);   // distance points taper off on very long runs
    const mile = Math.floor(m / 100);
    if (mile > lastMile) {
      lastMile = mile;
      if (mile % 5 === 0) { say({ en: `${mile * 100} m!`, tr: `${mile * 100} m!` }, '#ffffff', 1.2); api.sfx('trailer-sparkle-flourish', { vol: 0.4, max: 1200 }); addC(2); }
      else { pop(s.x + 60, s.y - 90, `${mile * 100} m`, '#ffffff', 24); api.sfx('ui-ping', { vol: 0.35 }); }
    }
    if (!recordShown && bestM >= 50 && m > bestM) {
      recordShown = true; pop(s.x, s.y - 110, A.t(T.newBest), '#ffd23f', 32);
      api.sfx('rpg-item-jingle', { vol: 0.45, max: 1500 });
      fxp('cfxr4-shiny-treasure-content', s.x, s.y, 200);
    }
    gen(s.x + 3200);
    if (feats.length > 60) feats = feats.filter(f => (f.t === 'choco' ? f.x1 : f.x) > camX - 1800);
    if (decor.length > 20) decor = decor.filter(d => d.x > camX - 2000);

    if (phase === 'fly') {
      if (s.ground && !s.slam && s.vx < 28 && s.thrust <= 0) stallT += dt; else stallT = 0;
      if (stallT > 0.35) {
        if (riceLeft > 0) riceBlast();
        else {
          phase = 'stopping'; stopT = 1.6; s.face = 'dizzy'; s.vx = 0;
          say(T.stopped, '#ffffff', 1.6);
          api.sfx('sfx-wood-thud-error', { vol: 0.35, max: 600 });
          fxp('cfxr3-hit-misc-f-smoke-only', s.x, -10, 150);
        }
      }
    } else if (phase === 'stopping') {
      stopT -= dt;
      if (stopT <= 0) {
        phase = 'done';
        if (m > bestM) { bestM = m; try { localStorage.setItem(BEST_KEY, String(m)); } catch (_) { /* storage full */ } }
        api.end();
      }
    }
    camera(dt);
  }

  /* ---------- drawing ---------- */
  function sky(ctx, m) {
    const t1 = clamp(m / 1200, 0, 1), t2 = clamp((m - 1200) / 1800, 0, 1);
    const top = mix(mix('#7fd0ff', '#ff9a8b', t1), '#4b3a9e', t2);
    const bot = mix(mix('#ffe1f0', '#ffd59e', t1), '#ff9ad5', t2);
    cel.sky(ctx, top, bot);
    if (t2 > 0) {
      ctx.save(); ctx.globalAlpha = t2;
      for (let i = 0; i < 40; i++) {
        const x = (hash(i) * 1400 - camX * 0.02) % 1000, y = hash(i + 40) * 300;
        cel.star(ctx, (x + 1000) % 1000 - 20, y, 4 + hash(i + 80) * 4, 2, 4, '#fff7c2', { line: 0, depth: 0 });
      }
      ctx.restore();
    }
    // a lemon-drop sun
    const sy = 110 + t2 * 120;
    cel.circle(ctx, 810, sy, 48, mix('#fff27a', '#ffb3e6', t2), { line: 5, depth: 10 });
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(810, sy, 30, -2.6, -1.2); ctx.stroke(); ctx.restore();
    // cotton-candy clouds
    for (let i = 0; i < 6; i++) {
      const x = ((i * 330 - camX * 0.05 - A.time * 6) % 1980 + 1980) % 1980 - 200;
      cel.cloud(ctx, x, 70 + hash(i + 3) * 120 + shiftY * 0.2, 0.55 + hash(i + 9) * 0.4, i % 2 ? '#ffd6f0' : '#e3f1ff');
    }
  }

  function hillRow(ctx, par, spacing, rmin, rmax, base, col, icing, seed, lolly) {
    const off = camX * par;
    const i0 = Math.floor((off - 300) / spacing), i1 = Math.ceil((off + W + 300) / spacing);
    const hs = [];
    for (let i = i0; i <= i1; i++) {
      const r = lerp(rmin, rmax, hash(i * 7.3 + seed));
      hs.push({ x: i * spacing - off + hash(i + seed) * 70 - 35, y: base + r * 0.45, r, i });
    }
    ctx.save();
    ctx.beginPath(); for (const h of hs) cel.circlePath(ctx, h.x, h.y, h.r);
    ctx.lineWidth = 8; ctx.strokeStyle = cel.INK; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.fillStyle = col; ctx.fill();
    for (const h of hs) {
      ctx.save();
      ctx.beginPath(); cel.circlePath(ctx, h.x, h.y, h.r); ctx.clip();
      ctx.beginPath(); ctx.rect(h.x - h.r - 20, h.y - h.r - 20, h.r * 2 + 40, h.r * 2 + 40); cel.circlePath(ctx, h.x - h.r * 0.12, h.y - h.r * 0.12, h.r);
      ctx.fillStyle = AG.shade(col, 0.82); ctx.fill('evenodd');
      // icing cap with drips
      const top = h.y - h.r, y0 = top + h.r * 0.34;
      ctx.beginPath(); ctx.moveTo(h.x - h.r - 4, top - 6); ctx.lineTo(h.x + h.r + 4, top - 6);
      for (let x = h.x + h.r; x >= h.x - h.r; x -= 14) {
        const dr = hash(Math.round(x * 0.07) + h.i * 13 + seed) > 0.7 ? 18 : 4;
        ctx.lineTo(x, y0 + dr + Math.sin(x * 0.2) * 3);
      }
      ctx.closePath(); ctx.fillStyle = icing; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(26,16,48,0.5)'; ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    if (lolly) for (const h of hs) {
      if (hash(h.i * 3.1 + seed) < 0.55) continue;
      const lx = h.x + (hash(h.i + 5) - 0.5) * h.r * 0.6, ly = h.y - h.r + 6;
      const c = LOLLY[Math.floor(hash(h.i * 1.7) * LOLLY.length)];
      cel.line(ctx, lx, ly, lx, ly - 50, '#fff7ea', 5);
      lollipopHead(ctx, lx, ly - 58, 16, c[0], c[1], 4);
    }
  }

  function lollipopHead(ctx, x, y, r, c1, c2, line) {
    cel.circle(ctx, x, y, r, c1, { line, depth: Math.max(3, r * 0.2) });
    ctx.save(); ctx.strokeStyle = c2; ctx.lineWidth = Math.max(3, r * 0.2); ctx.lineCap = 'round'; ctx.beginPath();
    for (let a = 0; a < Math.PI * 4; a += 0.25) { const rr = r * 0.82 * a / (Math.PI * 4); const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; a ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.stroke(); ctx.restore();
    cel.gloss(ctx, x - r * 0.4, y - r * 0.45, r * 0.3, r * 0.15, 0.6);
  }

  function stripes(ctx, path, color, gap, alpha, x0, y0, x1, y1) {
    ctx.save(); ctx.beginPath(); path(ctx); ctx.clip();
    ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = gap * 0.42; ctx.lineCap = 'butt';
    ctx.beginPath();
    const hgt = y1 - y0;
    for (let k = x0 - hgt; k < x1; k += gap) { ctx.moveTo(k, y1); ctx.lineTo(k + hgt, y0); }
    ctx.stroke(); ctx.restore();
  }

  function drawGround(ctx, x0, x1) {
    ctx.fillStyle = '#f2b872'; ctx.fillRect(x0, 0, x1 - x0, 700);
    ctx.fillStyle = '#e39a52'; ctx.fillRect(x0, 70, x1 - x0, 700);
    ctx.fillStyle = '#ff5f8f'; ctx.fillRect(x0, 50, x1 - x0, 12);
    ctx.fillStyle = '#fff1f6'; ctx.fillRect(x0, 62, x1 - x0, 6);
    ctx.save(); ctx.strokeStyle = 'rgba(26,16,48,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x0, 50); ctx.lineTo(x1, 50); ctx.moveTo(x0, 70); ctx.lineTo(x1, 70); ctx.stroke(); ctx.restore();
    // sprinkles
    const SPR = ['#ff5fa2', '#3fc7ff', '#ffd23f', '#7ed957', '#b48cff', '#ffffff'];
    for (let i = Math.floor(x0 / 38); i <= Math.ceil(x1 / 38); i++) {
      const h1 = hash(i), h2 = hash(i + 0.37), h3 = hash(i + 0.71);
      ctx.save(); ctx.translate(i * 38 + h1 * 30, 26 + h2 * 18 + (h3 > 0.5 ? 60 : 0)); ctx.rotate(h3 * 6);
      ctx.fillStyle = SPR[Math.floor(h1 * SPR.length)]; ctx.beginPath(); cel.rr(ctx, -6, -2, 12, 4, 2); ctx.fill();
      ctx.restore();
    }
    // frosting top with drips
    ctx.save(); ctx.beginPath(); ctx.moveTo(x0, -6); ctx.lineTo(x1, -6);
    for (let x = Math.ceil(x1 / 8) * 8; x >= Math.floor(x0 / 8) * 8; x -= 8) {
      const cell = Math.floor(x / 40), fr = (x - cell * 40) / 40;
      const dr = hash(cell * 1.3) > 0.72 ? Math.pow(Math.sin(Math.PI * fr), 1.6) * (12 + hash(cell * 2.1) * 10) : 0;
      ctx.lineTo(x, 9 + Math.sin(x * 0.045) * 3 + dr);
    }
    ctx.closePath(); ctx.fillStyle = '#fffaf2'; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = cel.INK; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
  }

  function drawChoco(ctx, f, t) {
    const x0 = f.x, x1 = f.x1;
    ctx.save(); ctx.beginPath(); ctx.moveTo(x0, 2);
    for (let x = x0; x <= x1; x += 12) ctx.lineTo(x, -1 + Math.sin(x * 0.05 + t * 3) * 3);
    ctx.lineTo(x1, 2); ctx.lineTo(x1 - 8, 40); ctx.lineTo(x0 + 8, 40); ctx.closePath();
    ctx.fillStyle = '#6b3a1f'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = cel.INK; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = '#a5643a'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath();
    for (let x = x0 + 20; x < x1 - 30; x += 46) { const o = Math.sin(t * 2 + x) * 8; ctx.moveTo(x + o, 10); ctx.quadraticCurveTo(x + 12 + o, 5, x + 24 + o, 10); }
    ctx.stroke(); ctx.restore();
  }

  function drawPost(ctx, x, dark) {
    cel.rect(ctx, x - 28, -26, 56, 28, '#7a4524', { line: 5, depth: 5 }, 7);
    const path = c => cel.rr(c, x - 11, POST.y, 22, -POST.y - 22, 10);
    cel.shape(ctx, path, dark ? '#e9e2f5' : '#ffffff', { line: 0, depth: 5 });
    stripes(ctx, path, '#ff3b5c', 18, 1, x - 11, POST.y, x + 11, -22);
    ctx.save(); ctx.beginPath(); path(ctx); ctx.lineWidth = 5; ctx.strokeStyle = cel.INK; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
    cel.circle(ctx, x, POST.y, 15, dark ? '#d24a8a' : '#ff5fa2', { line: 5, depth: 5 });
    cel.gloss(ctx, x - 5, POST.y - 6, 5, 3, 0.7);
  }

  function band(ctx, ax, ay, bx, by, w, col) {
    const mx = (ax + bx) / 2, my = (ay + by) / 2 + Math.sin(A.time * 42) * bandWob * 26;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [c, lw] of [[cel.INK, w + 7], [col, w]]) {
      ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(2, w * 0.25); ctx.beginPath(); ctx.moveTo(ax, ay - w * 0.2); ctx.quadraticCurveTo(mx, my - w * 0.2, bx, by - w * 0.2); ctx.stroke();
    ctx.restore();
  }

  function bandTarget() {
    if (phase === 'ready' || phase === 'pull') return { x: s.x - CA * R * 0.75, y: s.y + SA * R * 0.75 };
    return { x: POST.x - 4, y: POST.y + 4 };
  }

  function drawWall(ctx, f) {
    for (let i = 0; i < f.n; i++) {
      const y0 = -BLOCK * (i + 1), col = f.dark ? '#7a4524' : f.cols[i];
      const path = c => cel.rr(c, f.x, y0, f.w, BLOCK, 8);
      cel.shape(ctx, path, col, { line: 4, depth: 5 });
      if (f.dark) {
        ctx.save(); ctx.strokeStyle = '#5a3018'; ctx.lineWidth = 3; ctx.beginPath();
        ctx.moveTo(f.x + f.w / 2, y0 + 6); ctx.lineTo(f.x + f.w / 2, y0 + BLOCK - 6); ctx.moveTo(f.x + 6, y0 + BLOCK / 2); ctx.lineTo(f.x + f.w - 6, y0 + BLOCK / 2); ctx.stroke(); ctx.restore();
      } else stripes(ctx, path, '#ffffff', 16, 0.5, f.x, y0, f.x + f.w, y0 + BLOCK);
      ctx.save(); ctx.beginPath(); path(ctx); ctx.lineWidth = 4; ctx.strokeStyle = cel.INK; ctx.stroke(); ctx.restore();
      cel.gloss(ctx, f.x + 12, y0 + 10, 7, 3, 0.55);
    }
  }

  function drawJelly(ctx, f, t) {
    const k = Math.sin(t * 28) * f.wob, hh = f.h * (1 - 0.3 * k), hw = f.w / 2 * (1 + 0.15 * k);
    cel.ellipse(ctx, f.x, -2, hw + 14, 8, 0, '#ffffff', { line: 4, depth: 3 });
    const path = c => { c.moveTo(f.x - hw, -4); c.bezierCurveTo(f.x - hw * 0.92, -hh * 1.32, f.x + hw * 0.92, -hh * 1.32, f.x + hw, -4); c.closePath(); };
    cel.shape(ctx, path, f.col, { line: 0, depth: 9 });
    // caramel top
    ctx.save(); ctx.beginPath(); path(ctx); ctx.clip();
    ctx.beginPath(); ctx.moveTo(f.x - hw, -hh * 1.4);
    ctx.lineTo(f.x + hw, -hh * 1.4);
    for (let x = f.x + hw; x >= f.x - hw; x -= 10) ctx.lineTo(x, -hh * 0.72 + (Math.floor(x / 10) % 3 === 0 ? 10 : 0));
    ctx.closePath(); ctx.fillStyle = '#a8541c'; ctx.fill(); ctx.restore();
    ctx.save(); ctx.beginPath(); path(ctx); ctx.lineWidth = 5; ctx.strokeStyle = cel.INK; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
    cel.gloss(ctx, f.x - hw * 0.45, -hh * 0.45, hw * 0.16, hh * 0.12, 0.55);
    cel.circle(ctx, f.x, -hh - 4, 10, '#ffffff', { line: 4, depth: 3 });
    ctx.save(); ctx.strokeStyle = cel.INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(f.x + 2, -hh - 18); ctx.quadraticCurveTo(f.x + 6, -hh - 30, f.x + 14, -hh - 32); ctx.stroke(); ctx.restore();
    cel.circle(ctx, f.x + 2, -hh - 14, 7, '#e8203a', { line: 3, depth: 3 });
  }

  function drawGum(ctx, f) {
    const c = f.comp, top = -20 * (1 - 0.6 * c);
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const zig = () => { ctx.beginPath(); ctx.moveTo(f.x - 14, 0); for (let i = 1; i <= 5; i++) ctx.lineTo(f.x + (i % 2 ? 14 : -14), top * i / 5); };
    zig(); ctx.strokeStyle = cel.INK; ctx.lineWidth = 9; ctx.stroke();
    zig(); ctx.strokeStyle = '#cfd6e6'; ctx.lineWidth = 4; ctx.stroke();
    ctx.restore();
    const dome = cc => { cc.moveTo(f.x - 26, top); cc.bezierCurveTo(f.x - 26, top - 46, f.x + 26, top - 46, f.x + 26, top); cc.closePath(); };
    cel.shape(ctx, dome, f.col, { line: 5, depth: 7 });
    for (let i = 0; i < 6; i++) cel.circle(ctx, f.x - 14 + hash(i * 3.3 + f.x) * 28, top - 6 - hash(i * 7.1 + f.x) * 24, 2.2, '#ffffff', { line: 0, depth: 0 });
    cel.gloss(ctx, f.x - 10, top - 22, 6, 3, 0.6);
  }

  function drawBear(ctx, x, y, col, t, panic, rot) {
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(1.2, 1.2);
    const wav = panic ? Math.sin(t * 22) * 0.4 : 0;
    const light = mix(col, '#ffffff', 0.4);
    cel.ellipse(ctx, -11, panic ? -10 : 0, 5, 8, panic ? -2.6 + wav : 0.5, col, { line: 3, depth: 2 });
    cel.ellipse(ctx, 11, panic ? -10 : 0, 5, 8, panic ? 2.6 - wav : -0.5, col, { line: 3, depth: 2 });
    cel.ellipse(ctx, -6, 14, 6, 5, 0, col, { line: 3, depth: 2 });
    cel.ellipse(ctx, 6, 14, 6, 5, 0, col, { line: 3, depth: 2 });
    cel.ellipse(ctx, 0, 3, 11, 12, 0, col, { line: 3.5, depth: 4 });
    cel.ellipse(ctx, 1, 5, 6, 7, 0, light, { line: 0, depth: 0 });
    cel.circle(ctx, -7, -22, 4.5, col, { line: 3, depth: 0 });
    cel.circle(ctx, 7, -22, 4.5, col, { line: 3, depth: 0 });
    cel.circle(ctx, 0, -13, 10, col, { line: 3.5, depth: 4 });
    cel.ellipse(ctx, 2, -10, 4.5, 3.2, 0, light, { line: 2, depth: 0 });
    ctx.fillStyle = cel.INK;
    ctx.beginPath(); ctx.arc(-3.5, -15, 1.9, 0, 7); ctx.arc(5.5, -15, 1.9, 0, 7); ctx.fill();
    if (panic) { ctx.beginPath(); ctx.arc(2, -6.5, 2.2, 0, 7); ctx.fill(); }
    cel.gloss(ctx, -4, -18, 3, 1.6, 0.7);
    ctx.restore();
  }

  function drawCoin(ctx, f, t) {
    const sw = Math.abs(Math.cos(t * 4 + f.ph));
    ctx.save(); ctx.translate(f.x, f.y + Math.sin(t * 3 + f.ph) * 4); ctx.scale(Math.max(0.18, sw), 1);
    cel.circle(ctx, 0, 0, 14, '#ffd23f', { line: 4, depth: 4, shade: '#e0a400' });
    if (sw > 0.4) cel.star(ctx, 0, 0, 7, 3.2, 5, '#ff7eb6', { line: 2, depth: 0 });
    ctx.restore();
  }

  function drawRiceCake(ctx, x, y) {
    cel.ellipse(ctx, x, y, 12, 9, 0, '#fffdf5', { line: 3.5, depth: 3, shade: '#e8e0cf' });
    cel.rect(ctx, x - 3, y - 9, 6, 18, '#2f5d3a', { line: 2.5, depth: 0 }, 1);
    cel.rect(ctx, x - 16, y + 5, 7, 7, '#9aa3b8', { line: 2.5, depth: 0 }, 2);   // the little rocket nozzle
  }

  function drawSumo(ctx, t) {
    const { x, y } = s;
    const hgt = Math.max(0, -y - R);
    ctx.save(); ctx.globalAlpha = clamp(0.32 - hgt / 1600, 0.06, 0.32); ctx.fillStyle = '#5a2a40';
    ctx.beginPath(); ctx.ellipse(x, 3, R * clamp(1.1 - hgt / 900, 0.35, 1.1), 7, 0, 0, 7); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(x, y);
    // rocket rice cakes strapped on his back (the second-chance upgrade, visible)
    if (s.thrust > 0) {
      const fl = 30 + Math.random() * 22;
      cel.poly(ctx, [[-R - 14, -6], [-R - 14 - fl, 8], [-R - 14, 20]], '#ff9f1c', { line: 4, depth: 3 });
      cel.poly(ctx, [[-R - 14, 0], [-R - 14 - fl * 0.55, 8], [-R - 14, 14]], '#ffe45c', { line: 0, depth: 0 });
      drawRiceCake(ctx, -R - 4, 7);
    }
    for (let i = 0; i < riceLeft; i++) drawRiceCake(ctx, -R + 2 - i * 6, -10 + i * 20);
    const sq = s.sq;
    ctx.scale(1 + sq * 0.5, 1 - sq * 0.4);
    ctx.rotate(s.ang);
    const sk = { line: 4, depth: 3, shade: SKIN_SH };
    cel.ellipse(ctx, -13, R - 3, 10, 7, 0, SKIN, sk);
    cel.ellipse(ctx, 13, R - 3, 10, 7, 0, SKIN, sk);
    const armUp = s.face === 'slam' || phase === 'stopping' ? -1 : 0;
    cel.ellipse(ctx, -R + 1, armUp ? -10 : 4, 9, 13, armUp ? -0.9 : 0.4, SKIN, sk);
    cel.circle(ctx, 0, 0, R, SKIN, { line: 5, depth: 7, shade: SKIN_SH });
    cel.circle(ctx, 7, 7, 16, '#ffe2c6', { line: 0, depth: 0 });
    // mawashi belt
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R - 2.5, 0, 7); ctx.clip();
    ctx.fillStyle = '#3651c9'; ctx.fillRect(-R, 13, 2 * R, 11);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(-R, 16, 2 * R, 3);
    ctx.fillStyle = '#3651c9'; ctx.fillRect(-6, 13, 12, 17);
    ctx.restore();
    ctx.save(); ctx.strokeStyle = cel.INK; ctx.lineWidth = 3; ctx.beginPath();
    for (const yy of [13, 24]) { const hw = Math.sqrt(R * R - yy * yy) - 1; ctx.moveTo(-hw, yy); ctx.lineTo(hw, yy); }
    ctx.stroke(); ctx.restore();
    cel.circle(ctx, 9, 6, 1.8, '#d98a5a', { line: 0, depth: 0 });
    // face (looks forward, to the right)
    ctx.save(); ctx.strokeStyle = cel.INK; ctx.fillStyle = cel.INK; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.globalAlpha = 0.55; ctx.fillStyle = '#ff7f9e';
    ctx.beginPath(); ctx.ellipse(4, -2, 5, 3.2, 0, 0, 7); ctx.ellipse(25, -3, 4, 3, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = cel.INK;
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(4, -18); ctx.lineTo(11, -19); ctx.moveTo(17, -19); ctx.lineTo(23, -17); ctx.stroke();   // bold brows
    ctx.lineWidth = 3;
    if (s.face === 'strain') {
      ctx.beginPath(); ctx.moveTo(5, -13); ctx.lineTo(10, -10); ctx.lineTo(5, -8); ctx.moveTo(22, -13); ctx.lineTo(17, -10); ctx.lineTo(22, -8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, 3); ctx.lineTo(20, 3); ctx.stroke();
    } else if (s.face === 'slam') {
      ctx.beginPath(); ctx.arc(8, -11, 3, 0, 7); ctx.arc(19, -11, 3, 0, 7); ctx.fill();
      ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.ellipse(14, 4, 5, 6, 0, 0, 7); ctx.fill(); ctx.stroke();
    } else if (s.face === 'dizzy') {
      for (const ex of [8, 19]) { ctx.beginPath(); ctx.moveTo(ex - 3, -14); ctx.lineTo(ex + 3, -8); ctx.moveTo(ex + 3, -14); ctx.lineTo(ex - 3, -8); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(14, 6, 4, Math.PI, 0); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(8, -9, 3.6, Math.PI * 1.1, Math.PI * 1.9); ctx.moveTo(22.4, -10.2); ctx.arc(19, -9, 3.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(7, 0); ctx.quadraticCurveTo(14, 12, 22, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    // chef hat
    cel.rect(ctx, -16, -R - 6, 32, 12, '#ffffff', { line: 4, depth: 3, shade: '#dfe3ee' }, 4);
    ctx.save();
    const puffs = [[-11, -R - 13, 10], [0, -R - 20, 12], [11, -R - 13, 10]];
    ctx.beginPath(); for (const p of puffs) cel.circlePath(ctx, p[0], p[1], p[2]);
    ctx.lineWidth = 8; ctx.strokeStyle = cel.INK; ctx.stroke(); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.fillStyle = '#dfe3ee'; ctx.beginPath(); ctx.ellipse(7, -R - 9, 8, 3.5, 0, 0, 7); ctx.fill();
    ctx.restore();
    cel.ellipse(ctx, R - 3, armUp ? -10 : 6, 9, 13, armUp ? 0.9 : -0.4, SKIN, sk);
    ctx.restore();
    if (s.slam) {
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath();
      for (let i = -1; i <= 1; i++) { ctx.moveTo(x + i * 16, y - R - 12 - Math.random() * 10); ctx.lineTo(x + i * 16, y - R - 60 - Math.random() * 20); }
      ctx.stroke(); ctx.restore();
    }
    if (phase === 'stopping') for (let i = 0; i < 3; i++) {
      const a = t * 3 + i * 2.1;
      cel.star(ctx, x + Math.cos(a) * 30, y - R - 22 + Math.sin(a) * 8, 8, 3.5, 5, '#ffd23f', { line: 2.5, depth: 0 });
    }
  }

  function drawSign(ctx, m) {
    const x = POST.x + m * 10;
    cel.line(ctx, x, -2, x, -58, '#b4733a', 6);
    cel.rect(ctx, x - 36, -94, 72, 36, '#ffffff', { line: 4, depth: 4, shade: '#ffd6e8' }, 10);
    cel.text(ctx, `${m} m`, x, -76, 20, '#ff5fa2', { line: 4 });
  }

  function drawBest(ctx) {
    if (bestM < 20) return;
    const x = POST.x + bestM * 10;
    cel.line(ctx, x, 0, x, -170, '#ffffff', 6);
    const wv = Math.sin(A.time * 5) * 4;
    cel.poly(ctx, [[x + 3, -168], [x + 82, -152 + wv], [x + 3, -128]], '#ffd23f', { line: 4, depth: 4 });
    cel.text(ctx, A.t(T.best), x + 36, -150 + wv * 0.4, 17, '#ff5fa2', { line: 3.5 });
    cel.circle(ctx, x, -172, 7, '#ff5fa2', { line: 3, depth: 2 });
  }

  function draw(ctx, api) {
    const t = api.time, m = dist();
    const sh = shake > 0 ? shake * 26 : 0;
    ctx.save();
    if (sh) ctx.translate(rand(-sh, sh), rand(-sh, sh));
    sky(ctx, m);
    const gy = GYS + shiftY;
    hillRow(ctx, 0.12, 300, 150, 230, gy - 40, '#c7a3ff', '#ffffff', 11, false);
    hillRow(ctx, 0.32, 240, 90, 150, gy - 5, '#8fe3b8', '#fff0f7', 37, true);

    // world layer
    ctx.save();
    ctx.translate(SX, gy); ctx.scale(z, z); ctx.translate(-camX, 0);
    const vx0 = camX - SX / z - 80, vx1 = camX + (W - SX) / z + 80;
    drawGround(ctx, vx0, vx1);
    for (const f of feats) if (f.t === 'choco' && f.x1 > vx0 && f.x < vx1) drawChoco(ctx, f, t);
    for (const d of decor) if (d.x > vx0 - 60 && d.x < vx1 + 60) {
      const sw = Math.sin(t * 1.5 + d.sw) * 0.04;
      ctx.save(); ctx.translate(d.x, 0); ctx.rotate(sw);
      cel.line(ctx, 0, 0, 0, -d.h, '#fff7ea', 8);
      lollipopHead(ctx, 0, -d.h - d.r + 4, d.r, d.c1, d.c2, 5);
      ctx.restore();
    }
    const step = z < 0.6 ? 100 : 50;
    for (let mm = Math.max(step, Math.ceil(((vx0 - POST.x) / 10) / step) * step); POST.x + mm * 10 < vx1; mm += step) drawSign(ctx, mm);
    drawBest(ctx);
    drawPost(ctx, POST.x + 14, true);
    const bt = bandTarget(), bw = 9 + elasticL * 1.6, bc = BAND[elasticL] || BAND[0];
    band(ctx, POST.x + 14, POST.y, bt.x, bt.y, bw, AG.shade(bc, 0.8));
    for (const f of feats) {
      if (f.t === 'choco') continue;
      if (f.x < vx0 - 80 || f.x > vx1 + 80) continue;
      if (f.t === 'wall') { if (!f.hit) drawWall(ctx, f); }
      else if (f.t === 'jelly') drawJelly(ctx, f, t);
      else if (f.t === 'gum') drawGum(ctx, f);
      else if (f.t === 'bear') { if (!f.hit) drawBear(ctx, f.x, f.y + Math.abs(Math.sin(t * 6 + f.ph)) * -3, f.col, t, f.x - s.x < 420 && f.x > s.x - 40 && phase === 'fly', 0); }
      else if (f.t === 'coin') { if (!f.got) drawCoin(ctx, f, t); }
    }
    for (let i = 0; i < trail.length; i++) {
      const p = trail[i];
      ctx.save(); ctx.globalAlpha = (i / trail.length) * 0.7;
      cel.circle(ctx, p.x, p.y, 3 + 4 * i / trail.length, '#ffffff', { line: 2, depth: 0 }); ctx.restore();
    }
    band(ctx, POST.x - 14, POST.y, bt.x, bt.y, bw, bc);
    drawSumo(ctx, t);
    drawPost(ctx, POST.x - 14, false);
    for (const d of debris) {
      ctx.save(); ctx.globalAlpha = clamp(d.life / 0.4, 0, 1);
      if (d.kind === 'bear') drawBear(ctx, d.x, d.y, d.col, t, true, d.rot);
      else { ctx.translate(d.x, d.y); ctx.rotate(d.rot); cel.rect(ctx, -d.w / 2, -d.h / 2, d.w, d.h, d.col, { line: 3, depth: 3 }, 3); }
      ctx.restore();
    }
    cel.particles(ctx, fx, 1 / 60);
    ctx.restore();

    // popups (screen space, anchored to the world)
    for (const p of pops) {
      const q = scr(p.x, p.y), k = p.t / 1.1;
      ctx.save(); ctx.globalAlpha = clamp(p.t * 2.5, 0, 1);
      const sc = k > 0.85 ? 1 + (k - 0.85) * 2 : 1;
      ctx.translate(clamp(q[0], 120, W - 120), clamp(q[1] - (1 - k) * 40, 110, H - 40)); ctx.scale(sc, sc);
      cel.text(ctx, p.text, 0, 0, p.size, p.color);
      ctx.restore();
    }
    ctx.restore();
    if (flash > 0) { ctx.save(); ctx.globalAlpha = flash * 2.2; ctx.fillStyle = '#fff7e0'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (api.state === 'menu') return;
    drawHud(ctx, api, m);
  }

  function drawHud(ctx, api, m) {
    const t = api.time, touch = api.pointer.type !== 'mouse';
    // distance
    cel.rect(ctx, W / 2 - 88, 14, 176, 50, '#ffffff', { line: 4, depth: 5, shade: '#ffd6e8' }, 25);
    cel.text(ctx, `${m} m`, W / 2, 40, 32, '#ff5fa2');
    if (phase === 'fly') cel.text(ctx, `${Math.round(s.vx / 10)} m/s`, W / 2, 80, 20, '#ffffff', { line: 4 });
    // belly slams (and rocket rice cakes) on the right
    for (let i = 0; i < slamMax; i++) {
      const x = W - 32 - i * 34, on = i < slamsLeft;
      cel.star(ctx, x, 39, 15, 8, 7, on ? '#ff9f1c' : '#8f85a8', { line: 3.5, depth: on ? 3 : 0 }, -Math.PI / 2 + (on ? Math.sin(t * 3 + i) * 0.15 : 0));
      if (on) cel.circle(ctx, x, 39, 4, '#fff3c4', { line: 0, depth: 0 });
    }
    cel.text(ctx, api.t(T.slams), W - 32 - slamMax * 34 + 8, 40, 17, '#ffffff', { align: 'right', line: 4 });
    for (let i = 0; i < riceMax; i++) {
      ctx.save(); ctx.globalAlpha = i < riceLeft ? 1 : 0.35;
      drawRiceCake(ctx, W - 34 - i * 40, 82);
      ctx.restore();
    }
    // power meter + hints while aiming
    if (phase === 'ready' || phase === 'pull') {
      const mx = 36, my = 140, mw = 44, mh = 300;
      cel.rect(ctx, mx, my, mw, mh, '#3a2550', { line: 5, depth: 0 }, 16);
      const zy0 = my + mh - mh * PERF[1], zy1 = my + mh - mh * PERF[0];
      cel.rect(ctx, mx + 4, zy0, mw - 8, zy1 - zy0, '#ffd23f', { line: 0, depth: 0 }, 6);
      cel.star(ctx, mx + mw + 20, (zy0 + zy1) / 2, 14, 6, 5, '#ffd23f', { line: 3, depth: 3 });
      if (meter > 0) {
        const fh = (mh - 10) * meter;
        const col = meter >= PERF[0] && meter <= PERF[1] ? '#5de2a5' : mix('#7df9ff', '#ff5fa2', meter);
        ctx.save(); ctx.globalAlpha = 0.85; cel.rect(ctx, mx + 7, my + mh - 5 - fh, mw - 14, fh, col, { line: 0, depth: 4 }, 10); ctx.restore();
      }
      const py = my + mh - 5 - (mh - 10) * meter;
      cel.poly(ctx, [[mx - 16, py - 11], [mx - 2, py], [mx - 16, py + 11]], '#ffffff', { line: 3.5, depth: 0 });
      cel.text(ctx, api.t(T.power), mx + mw / 2, my - 22, 20, '#ffffff', { line: 4 });
      const bob = Math.sin(t * 4) * 5;
      if (phase === 'ready') {
        cel.text(ctx, api.t(T.hold), W / 2 + 60, 170 + bob, 34, '#ffd23f');
        cel.text(ctx, api.t(touch ? T.holdTouch : T.holdMouse), W / 2 + 60, 214 + bob * 0.5, 22, '#ffffff', { line: 4 });
      } else cel.text(ctx, api.t(T.letGo), W / 2 + 60, 170 + bob, 32, '#ffffff');
    } else if (phase === 'fly' && stats.slams === 0 && slamsLeft > 0 && flyT > 0.5 && flyT < 4.5 && s.y < -R - 30) {
      cel.text(ctx, api.t(touch ? T.tapSlam : T.clickSlam), W / 2, 150 + Math.sin(t * 6) * 4, 32, '#7df9ff');
    }
    if (phase === 'stopping' || phase === 'done') {
      const line = `${stats.walls} ${api.t(T.walls)} · ${stats.bears} ${api.t(T.bears)} · ${stats.bounces} ${api.t(T.bounces)}`;
      cel.text(ctx, line, W / 2, 300, 24, '#ffffff', { line: 5 });
    }
    if (banner) {
      const k = banner.t / banner.dur, sc = k > 0.85 ? 1 + (k - 0.85) * 3 : 1;
      ctx.save(); ctx.globalAlpha = clamp(banner.t * 3, 0, 1); ctx.translate(W / 2, 236); ctx.scale(sc, sc);
      cel.text(ctx, api.t(banner.text), 0, 0, 50, banner.color);
      ctx.restore();
    }
  }

  AG.create({
    id: 'sumo',
    title: { en: 'Sumo Sugar Smash', tr: 'Şeker Kıran Sumo' },
    help: {
      en: 'Hold to stretch the giant elastic band and let go when the power meter is in the gold ★ zone.\nThe sumo chef flies right: smash candy walls for coins, bounce on jelly puddings and gumdrop springs, bowl through gummy bears and mind the sticky chocolate rivers.\nTap mid-air for a BELLY SLAM that turns height into speed (slam onto a jelly for a MEGA BOUNCE). The run ends when he stops rolling, so spend your coins on wild upgrades and go further!',
      tr: 'Dev lastik bandı germek için basılı tut, güç göstergesi altın renkli ★ bölgesindeyken bırak.\nSumo aşçı sağa uçar: altın için şeker duvarları parçala, jöle pudinglerde ve jelibon yaylarda zıpla, ayıcık jelibonları devir, yapışkan çikolata nehirlerine dikkat et.\nHavadayken dokunarak yüksekliği hıza çeviren GÖBEK DALIŞI yap (jöleye dalarsan SÜPER ZIPLAMA). Yuvarlanması durunca tur biter; altınlarını çılgın geliştirmelere harca ve daha uzağa git!'
    },
    controls: {
      en: 'Hold anywhere to stretch the band, release in the ★ zone · Tap mid-air to belly slam (tap on the ground to hop) · Space works too',
      tr: 'Bandı germek için herhangi bir yere basılı tut, ★ bölgesinde bırak · Havadayken göbek dalışı için dokun (yerdeyken dokununca sıçrar) · Boşluk tuşu da çalışır'
    },
    ambient: ['birds-1', 0.1],
    coinRate: 0.12, mastery: 2500,
    upgrades: [
      { id: 'elastic', icon: '🏹', max: 6, cost: 25, grow: 1.8, name: { en: 'Mega Elastic', tr: 'Mega Lastik' }, desc: { en: '+15% launch power per level: a thicker, brighter band', tr: 'Seviye başına +%15 fırlatma gücü: daha kalın, daha parlak bir bant' } },
      { id: 'slams', icon: '💥', max: 5, cost: 35, grow: 1.8, name: { en: 'Belly Slams', tr: 'Göbek Dalışları' }, desc: { en: '+1 belly slam per run and +10% slam push per level', tr: 'Seviye başına turda +1 göbek dalışı ve +%10 dalış itişi' } },
      { id: 'candy', icon: '🍬', max: 5, cost: 30, grow: 1.8, name: { en: 'Sweet Tooth', tr: 'Tatlı Düşkünü' }, desc: { en: '+30% coins from candy coins, walls and gummy bears per level', tr: 'Seviye başına şeker altınlardan, duvarlardan ve ayıcıklardan +%30 altın' } },
      { id: 'jelly', icon: '🍮', max: 4, cost: 40, grow: 1.8, name: { en: 'Bouncy Jelly', tr: 'Zıp Zıp Jöle' }, desc: { en: '+15% bounce from jelly and gumdrops per level, and more of them', tr: 'Seviye başına jöle ve jelibonlardan +%15 zıplama, üstelik daha sık çıkarlar' } },
      { id: 'rice', icon: '🚀', max: 2, cost: 80, grow: 2.2, name: { en: 'Rocket Rice Cake', tr: 'Roket Pirinç Keki' }, desc: { en: 'Stalled? A rocket rice cake blasts you off again, once per level each run', tr: 'Durdun mu? Roketli pirinç keki seni yeniden fırlatır; her turda seviye başına bir kez' } }
    ],
    init, reset, update, draw, down, up, keyDown, keyUp
  });
})();
