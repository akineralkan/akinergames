/* Sneaky Thief / Sinsi Hırsız
   Side-on museum corridors that scroll. Hold anywhere (touch, mouse button or Space) to tiptoe right, let go to
   freeze (the thief crouches). Guards doze (Zzz), wake with a "!" and a flashlight warm-up, then sweep warm cones;
   statues, curtains and display cases hide you while you stand still behind them. Moving inside a beam = caught;
   freezing in the open inside a beam fills the alarm meter. Cameras swing on a timer, lasers blink, patrols walk.
   Every hazard is a pure function of its own clock, so its future is readable (and testable). */
(function () {
  const { W, H, cel, rand, clamp, pick } = AG;
  const INK = AG.INK, TAU = Math.PI * 2;
  const FLOOR = 470, CEIL = 92, CAMY = CEIL + 28, ANCHOR = 300;
  const TALL = 98, LOW = 66, HALF = 12, YAWN = 0.55, BASE_SPEED = 150;
  const mod = (a, b) => ((a % b) + b) % b;
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
  const ease = u => u * u * (3 - 2 * u);
  const lerp = (a, b, t) => a + (b - a) * t;

  const THEMES = [
    { wall: '#5a3a78', panel: '#6a4689', wains: '#3e2856', ceil: '#2a1a3c', trim: '#e0b052', floor: '#7a4a2a', floor2: '#683e22' },
    { wall: '#245766', panel: '#2d6a7b', wains: '#183e49', ceil: '#122a33', trim: '#e6bd5e', floor: '#5f4a3c', floor2: '#503d31' },
    { wall: '#6a2a3c', panel: '#7d344a', wains: '#481a29', ceil: '#2e1018', trim: '#e8b95c', floor: '#45395a', floor2: '#392f4c' },
    { wall: '#2c3a6e', panel: '#364684', wains: '#1e284d', ceil: '#141a35', trim: '#dcb260', floor: '#74502e', floor2: '#614226' },
    { wall: '#34573b', panel: '#3e6846', wains: '#243e2a', ceil: '#15261a', trim: '#e0b458', floor: '#5c4430', floor2: '#4c3828' }
  ];
  const GEMS = ['#3fd8ff', '#ff5fa8', '#5de2a5', '#b98cff', '#ff6b4d'];
  const COVER_W = { statue: 100, curtain: 124, case: 132 };
  const LOOT = { gem: { pts: 25, coins: 1 }, painting: { pts: 50, coins: 2 }, bust: { pts: 90, coins: 3 } };

  const L = {
    hall: { en: 'CORRIDOR', tr: 'KORİDOR' },
    clear: { en: 'CORRIDOR CLEAR!', tr: 'KORİDOR TAMAM!' },
    ghost: { en: 'GHOST BONUS!', tr: 'HAYALET BONUSU!' },
    sharper: { en: 'Guards get sharper...', tr: 'Bekçiler daha dikkatli...' },
    alarm: { en: 'ALARM', tr: 'ALARM' },
    spotted: { en: 'SPOTTED!', tr: 'GÖRÜLDÜN!' },
    laser: { en: 'LASER TRIPPED!', tr: 'LAZERE TAKILDIN!' },
    bump: { en: 'BUMPED A GUARD!', tr: 'BEKÇİYE ÇARPTIN!' },
    alarmFull: { en: 'ALARM RAISED!', tr: 'ALARM ÇALDI!' },
    caughtSub: { en: 'The museum lights flick on...', tr: 'Müzenin ışıkları yandı...' },
    smoke: { en: 'SMOKE BOMB!', tr: 'SİS BOMBASI!' },
    smokeSub: { en: 'Poof! The guards are dazed, run!', tr: 'Puf! Bekçiler sersemledi, kaç!' },
    phew: { en: 'PHEW!', tr: 'OH BE!' },
    near: { en: 'HUH?', tr: 'HA?' },
    hidden: { en: 'HIDDEN', tr: 'GİZLİ' },
    exit: { en: 'EXIT', tr: 'ÇIKIŞ' },
    start: { en: 'IN!', tr: 'GİRİŞ' },
    hintTouch: { en: 'HOLD anywhere to tiptoe · LET GO to freeze', tr: 'Yürümek için BASILI TUT · Donmak için BIRAK' },
    hintMouse: { en: 'HOLD the mouse or Space to tiptoe · LET GO to freeze', tr: 'Yürümek için fareyi ya da Boşluğu BASILI TUT · Donmak için BIRAK' },
    hintCover: { en: 'Freeze behind statues, curtains and cases to hide', tr: 'Saklanmak için heykel, perde ve vitrin arkasında don' },
    guard: { en: 'Beam on? Freeze behind cover until he dozes off!', tr: 'Fener yandı mı? Uyuklayana kadar siperin arkasında don!' },
    back: { en: 'This guard watches the way ahead!', tr: 'Bu bekçi önündeki yolu gözlüyor!' },
    cam: { en: 'Cameras swing on a timer: slip through the gap!', tr: 'Kameralar belli aralıkla döner: boşluktan sıvış!' },
    laserTip: { en: 'Lasers blink: cross while they are off!', tr: 'Lazerler yanıp söner: kapalıyken geç!' },
    patrol: { en: 'Patrols walk back and forth: sneak behind them!', tr: 'Devriyeler gidip gelir: arkalarından sız!' },
    open: { en: 'Frozen in the light: the alarm is filling!', tr: 'Işıkta duruyorsun: alarm doluyor!' }
  };

  let A, stepLoop, beatLoop;
  const tipsSeen = new Set();
  // upgrades (read in reset)
  let speed, grace, alarmK, bagLvl, smoke, smokeMax;
  // run state
  let T, thief, cam, hz, covers, loot, corrs, ci, nextX, built, alarm, susp, phewOn, phewCd, openT;
  let caught, invul, shake, flash, pops, parts, puffs, banner, tip, startHint, needRelease, maxX, startX, bonus, smokeT;
  let lastDraw = 0, renderT = 0;

  function init(api) {
    A = api;
    stepLoop = api.loop('footsteps-stone', 0.12);
    beatLoop = api.loop('heartbeat', 0.3);
  }

  /* ---------------- corridor generation ---------------- */
  function addCover(x, kind) {
    kind = kind || pick(['statue', 'curtain', 'case']);
    covers.push({ x, kind, w: COVER_W[kind] });
  }
  function station(kind, x, k, f) {
    if (kind === 'guard' || kind === 'back') {
      const dir = kind === 'guard' ? -1 : 1;
      const gx = dir < 0 ? x + 420 : x + 90;
      const h = { type: 'guard', x: gx, dir, t: 0, stun: 0,
        sleep: Math.max(1.8, rand(2.7, 3.6) - 0.18 * (k - 1)), warn: Math.max(0.7, 1.0 - 0.05 * (k - 1)),
        awake: Math.min(4.2, rand(2.1, 2.8) * (1 + 0.08 * (k - 1))), om: 2.5 * Math.sqrt(f) };
      h.off = k === 1 && !hz.length ? 0 : rand(0, h.sleep + h.warn + h.awake + YAWN);
      hz.push(h);
      addCover(gx + (dir < 0 ? -rand(180, 235) : rand(180, 235)));
      return dir < 0 ? gx + 80 : gx + 450;
    }
    if (kind === 'cam') {
      const cx = x + 300;
      const h = { type: 'cam', x: cx, t: 0, stun: 0, amp: 0.52,
        hold: Math.max(0.95, 1.6 - 0.08 * (k - 1)), swing: Math.max(0.5, 0.85 - 0.04 * (k - 1)) };
      h.off = rand(0, 2 * h.hold + 2 * h.swing);
      hz.push(h);
      addCover(cx + rand(15, 60));
      return cx + 360;
    }
    if (kind === 'laser' || kind === 'laser2') {
      const n = kind === 'laser2' ? 2 : 1;
      const on = rand(1.2, 1.6) * (1 + 0.05 * (k - 1)), offT = Math.max(1.15, rand(1.6, 2.0) - 0.06 * (k - 1));
      const off0 = rand(0, on + offT);
      for (let i = 0; i < n; i++) hz.push({ type: 'laser', x: x + 120 + i * 120, t: 0, stun: 0, on, offT, warn: 0.45, off: off0 + i * 0.55 });
      return x + 120 + (n - 1) * 120 + 120;
    }
    if (kind === 'patrol') {
      const a = x + 340, b = a + rand(280, 330);
      const h = { type: 'patrol', x: a, a, b, t: 0, stun: 0, spd: 55 * (1 + 0.08 * (k - 1)), pause: 0.8 };
      h.off = rand(0, 2 * (b - a) / h.spd + 2 * h.pause);
      hz.push(h);
      addCover((a + b) / 2 + rand(-30, 30));
      return b + 370;
    }
    return x;
  }
  function plan(k) {
    const pool = ['guard'];
    if (k >= 2) pool.push('cam');
    if (k >= 3) pool.push('laser', 'back');
    if (k >= 4) pool.push('patrol');
    if (k >= 5) pool.push('laser2', 'patrol', 'back');
    const n = Math.min(8, 2 + k), out = [];
    const fresh = { 1: 'guard', 2: 'cam', 3: 'laser', 4: 'patrol', 5: 'laser2' }[k];
    if (fresh) out.push(fresh);
    if (k === 3) out.push('back');
    while (out.length < n) {
      const p = pick(pool);
      if (p === out[out.length - 1] && p !== 'guard') continue;
      out.push(p);
    }
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }
  function buildCorridor() {
    const k = ++built, f = Math.min(1.7, 1 + 0.1 * (k - 1));
    const x0 = nextX;
    let x = x0 + (k === 1 ? 340 : 380);
    const kinds = plan(k);
    for (const kind of kinds) x = station(kind, x, k, f) + rand(120, 200);
    const x1 = x + 140;
    nextX = x1;
    // loot: in the gaps, away from guards, lasers and cover
    const busy = [];
    for (const c of covers) if (c.x > x0 && c.x < x1) busy.push([c.x - c.w / 2 - 26, c.x + c.w / 2 + 26]);
    for (const h of hz) {
      if (h.type === 'patrol') { if (h.a > x0 && h.a < x1) busy.push([h.a - 30, h.a + 30], [h.b - 30, h.b + 30]); }
      else if (h.x > x0 && h.x < x1) busy.push([h.x - 46, h.x + 46]);
    }
    const n = 3 + Math.floor(k / 2) + bagLvl;
    for (let i = 0, tries = 0; i < n && tries < 200; tries++) {
      const lx = rand(x0 + 230, x1 - 150);
      if (busy.some(b => lx > b[0] && lx < b[1])) continue;
      const r = Math.random(), kind = r < 0.48 - 0.03 * k ? 'gem' : r < 0.8 - 0.02 * k ? 'painting' : 'bust';
      loot.push({ x: lx, kind, taken: false, fly: -1, col: pick(GEMS), art: Math.floor(rand(0, 3)), tw: rand(0, 6) });
      busy.push([lx - 70, lx + 70]);
      i++;
    }
    corrs.push({ k, x0, x1, n: kinds.length, theme: THEMES[(k - 1) % THEMES.length], t0: 0, clean: true,
      par: (x1 - x0) / BASE_SPEED * 2.2 + kinds.length * 2.5 });
  }

  function reset(api) {
    // Rule 2: every upgrade read once per run
    speed = BASE_SPEED * (1 + 0.1 * api.lvl('tiptoe'));
    grace = 0.15 + 0.07 * api.lvl('shoes');
    alarmK = 1 - 0.1 * api.lvl('shoes');
    bagLvl = api.lvl('bag');
    smokeMax = smoke = api.lvl('smoke');
    T = 0; hz = []; covers = []; loot = []; corrs = []; ci = 0; nextX = 0; built = 0;
    buildCorridor(); buildCorridor();
    thief = { x: ANCHOR, v: 0, crouch: 1, step: 0, look: 0, loot: 0, moving: false, hidden: false, danger: 0, sack: 0 };
    cam = 0; startX = maxX = thief.x;
    alarm = 0; susp = 0; phewOn = false; phewCd = 0; openT = 0; bonus = 0; smokeT = 0;
    caught = null; invul = 0; shake = 0; flash = 0; pops = []; parts = []; puffs = []; banner = null; tip = null;
    startHint = 5; needRelease = true;
    api.debug = () => ({ thief, T, alarm, susp, smoke, caught, invul, covers, hz, loot, corrs, ci, speed, grace,
      threat, coverAt, hState, corridor: corrs[ci] && corrs[ci].k,
      skip: () => { thief.x = corrs[ci].x1 + 40; } });   // tests: jump to the next corridor
  }

  /* ---------------- hazards: each a pure function of its clock ---------------- */
  function hState(h, la) {
    la = la || 0;
    const stunned = h.stun > la, t = h.t + Math.max(0, la - h.stun);
    if (h.type === 'guard') {
      const P = h.sleep + h.warn + h.awake + YAWN, u = mod(t + h.off, P);
      let ph, q = 0;
      if (stunned) ph = 'stun';
      else if (u < h.sleep) { ph = 'sleep'; q = u; }
      else if (u < h.sleep + h.warn) { ph = 'warn'; q = (u - h.sleep) / h.warn; }
      else if (u < h.sleep + h.warn + h.awake) { ph = 'awake'; q = u - h.sleep - h.warn; }
      else { ph = 'yawn'; q = (u - h.sleep - h.warn - h.awake) / YAWN; }
      const dep = ph === 'awake' ? 0.86 - 0.33 * (1 - Math.cos(h.om * q)) : 0.86;
      return { ph, q, x: h.x, dir: h.dir, dep,
        cone: { ox: h.x + h.dir * 30, oy: FLOOR - 80, ang: h.dir > 0 ? dep : Math.PI - dep, hs: 0.2, len: 400, live: ph === 'awake' } };
    }
    if (h.type === 'patrol') {
      const walk = (h.b - h.a) / h.spd, P = 2 * walk + 2 * h.pause, u = mod(t + h.off, P);
      let x, dir, moving = false;
      if (u < walk) { x = h.a + u * h.spd; dir = 1; moving = true; }
      else if (u < walk + h.pause) { x = h.b; dir = u - walk < h.pause * 0.5 ? 1 : -1; }
      else if (u < 2 * walk + h.pause) { x = h.b - (u - walk - h.pause) * h.spd; dir = -1; moving = true; }
      else { x = h.a; dir = u - 2 * walk - h.pause < h.pause * 0.5 ? -1 : 1; }
      const dep = 0.3 + 0.13 * Math.sin(t * 2.1 + h.off);
      return { ph: stunned ? 'stun' : 'awake', x, dir, moving, walkT: t, dep,
        cone: { ox: x + dir * 30, oy: FLOOR - 80, ang: dir > 0 ? dep : Math.PI - dep, hs: 0.18, len: 330, live: !stunned } };
    }
    if (h.type === 'cam') {
      const P = 2 * h.hold + 2 * h.swing, u = mod(t + h.off, P);
      let s, ph = 'hold', q = 0;
      if (u < h.hold) { s = -1; q = u / h.hold; }
      else if (u < h.hold + h.swing) { s = -1 + 2 * ease((u - h.hold) / h.swing); ph = 'swing'; }
      else if (u < 2 * h.hold + h.swing) { s = 1; q = (u - h.hold - h.swing) / h.hold; }
      else { s = 1 - 2 * ease((u - 2 * h.hold - h.swing) / h.swing); ph = 'swing'; }
      if (stunned) ph = 'stun';
      return { ph, q, s, cone: { ox: h.x, oy: CAMY, ang: Math.PI / 2 - s * h.amp, hs: 0.17, len: 440, live: !stunned } };
    }
    // laser
    const P = h.offT + h.on, u = mod(t + h.off, P);
    return { ph: stunned ? 'stun' : u < h.offT - h.warn ? 'off' : u < h.offT ? 'warn' : 'on', x: h.x, q: u };
  }
  function inCone(c, px, py) {
    const dx = px - c.ox, dy = py - c.oy, r = Math.hypot(dx, dy);
    if (r > c.len || r < 1) return false;
    return Math.abs(wrapA(Math.atan2(dy, dx) - c.ang)) < c.hs;
  }
  function body(x, low) {
    const h = low ? LOW : TALL;
    return [[x, FLOOR - 8], [x, FLOOR - h * 0.5], [x, FLOOR - h + 6], [x - HALF, FLOOR - h * 0.55], [x + HALF, FLOOR - h * 0.55]];
  }
  function coverAt(x) { return covers.find(c => Math.abs(x - c.x) < c.w / 2 - 10) || null; }
  // what would catch a thief at x (frozen or moving) la seconds from now
  function threat(x, frozen, la) {
    const hid = frozen && !!coverAt(x), pts = body(x, frozen);
    let beam = null;
    for (const h of hz) {
      const hx = h.type === 'patrol' ? (h.a + h.b) / 2 : h.x;
      if (Math.abs(hx - x) > 760) continue;
      const s = hState(h, la);
      if (h.type === 'laser') { if (s.ph === 'on' && Math.abs(h.x - x) < HALF + 4) return { kind: 'laser', h }; continue; }
      if (h.type === 'patrol' && !hid && s.ph !== 'stun' && Math.abs(s.x - x) < 30) return { kind: 'bump', h };
      if (!beam && s.cone.live && pts.some(p => inCone(s.cone, p[0], p[1]))) beam = { kind: 'beam', h, hid };
    }
    return beam;
  }
  const sx = x => x - cam;
  const onScreen = (x, m) => x - cam > -(m || 60) && x - cam < W + (m || 60);

  /* ---------------- feedback helpers ---------------- */
  function pop(x, y, text, color, size, life) { pops.push({ x, y, text, color: color || '#fff', size: size || 28, t: life || 0.9, max: life || 0.9 }); }
  function showBanner(text, sub, color) { banner = { text, sub, color: color || '#ffd23f', t: 1.8, max: 1.8 }; }
  function showTip(key) {
    if (tipsSeen.has(key)) return;
    tipsSeen.add(key);
    tip = { text: L[key], t: 4, max: 4 };
  }

  function caughtBy(kind, h, api) {
    if (smoke > 0) {   // second chance: the smoke bomb
      smoke--; invul = 2.6; smokeT = 1.2; susp = 0; alarm = Math.min(alarm, 35);
      corrs[ci].clean = false;
      for (const o of hz) if (onScreen(o.type === 'patrol' ? o.a : o.x, 420) || (o.type === 'patrol' && onScreen(o.b, 420))) o.stun = 2.6;
      const X = sx(thief.x), Y = FLOOR - 50;
      api.fx('cfxr-smoke-poof', X, Y, 300);
      api.fx('cfxr3-hit-misc-f-smoke', X, Y - 20, 260, { delay: 80 });
      api.fx('cfxr2-expression-stun-loop', X + 120, FLOOR - 150, 120, { hold: 1600, delay: 120 });
      api.sfx('trailer-swoosh', { vol: 0.6 });
      api.sfx('magic-spell-cast', { vol: 0.45, max: 1200 });
      for (let i = 0; i < 26; i++) {
        const a = rand(0, TAU), s = rand(40, 220);
        puffs.push({ x: thief.x + rand(-20, 20), y: FLOOR - rand(10, 90), vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.5 - 30, r: rand(16, 34), life: rand(0.9, 1.6), max: 1.6 });
      }
      showBanner(L.smoke, L.smokeSub, '#cfd3ff');
      shake = 8; flash = 0.25;
      return;
    }
    caught = { kind, h, t: 1.6, max: 1.6 };
    thief.v = 0;
    shake = 16; flash = 0.55;
    api.sfx('trailer-hit-horns', { vol: 0.55, max: 1600 });
    api.sfx('film-town-bell', { vol: 0.5, max: 1800 });
    api.fx('cfxr3-hit-misc-a', sx(thief.x), FLOOR - 70, 170);
    api.fx('cfxr2-hit-screen-distortion', W / 2, H / 2, 700);
    cel.burst(parts, thief.x, FLOOR - 70, 14, ['#ffffff', '#ff5a6e', '#ffd23f'], { max: 240 });
  }

  /* ---------------- update ---------------- */
  function update(dt, api) {
    T += dt;
    stepFx(dt);
    if (caught) {
      caught.t -= dt;
      stepLoop.set(false); beatLoop.set(true, 0.45);
      if (caught.t <= 0) api.end();
      return;
    }
    for (const h of hz) {
      if (h.stun > 0) h.stun = Math.max(0, h.stun - dt); else h.t += dt;
    }
    // input: hold = tiptoe; a fresh press is needed after the start tap
    const want = api.held() || api.keys.has('ArrowRight') || api.keys.has('KeyD');
    if (needRelease && !want) needRelease = false;
    const go = want && !needRelease;
    thief.v = go ? Math.min(speed, thief.v + 1100 * dt) : Math.max(0, thief.v - 2800 * dt);
    thief.x += thief.v * dt;
    thief.moving = thief.v > 10;
    thief.crouch = clamp(thief.crouch + (thief.moving ? -9 : 12) * dt, 0, 1);
    thief.step += thief.v * dt * 0.075;
    thief.look += dt;
    if (thief.v > 0) startHint = Math.min(startHint, 1.2);
    startHint = Math.max(0, startHint - dt * (thief.moving ? 1 : 0.25));
    cam = thief.x - ANCHOR;
    stepLoop.set(thief.moving, 0.12);

    // hazard events: sounds when a phase starts on screen, tips the first time a kind shows up
    for (const h of hz) {
      const hx = h.type === 'patrol' ? h.a : h.x;
      if (!onScreen(hx, 40)) { h.last = null; continue; }
      const s = hState(h, 0);
      if (sx(hx) < W - 80) showTip(h.type === 'guard' ? (h.dir < 0 ? 'guard' : 'back') : h.type === 'cam' ? 'cam' : h.type === 'laser' ? 'laserTip' : 'patrol');
      if (h.last && h.last !== s.ph) {
        if (h.type === 'guard' && s.ph === 'warn') api.sfx('ui-ping', { vol: 0.45 });
        if (h.type === 'guard' && s.ph === 'awake') api.sfx('sfx-ui-click', { vol: 0.4 });
        if (h.type === 'laser' && s.ph === 'on') api.sfx('magic-shimmer-glass', { vol: 0.18, max: 350, rate: 1.4 });
        if (h.type === 'cam' && s.ph === 'swing') api.sfx('door-squeak-wood', { vol: 0.08, max: 380, rate: 2 });
      }
      h.last = s.ph;
    }

    // detection
    thief.danger = Math.max(0, thief.danger - dt * 3);
    const frozen = !thief.moving;
    thief.hidden = frozen && !!coverAt(thief.x);
    let movingInBeam = false, openInBeam = false;
    if (invul > 0) invul = Math.max(0, invul - dt);
    else {
      const th = threat(thief.x, frozen, 0);
      if (th && th.kind !== 'beam') return caughtBy(th.kind, th.h, api);
      if (th) {
        if (th.hid) phewOn = true;
        else if (!frozen) movingInBeam = true;
        else openInBeam = true;
      }
    }
    if (movingInBeam) {
      susp += dt; thief.danger = 1;
      if (susp >= grace) return caughtBy('beam', null, api);
    } else {
      if (susp > 0.04) {   // a near spot: you froze just in time
        alarm += 10 * alarmK; corrs[ci].clean = false;
        pop(thief.x, FLOOR - 128, A.t(L.near), '#ffb36b', 26);
        api.sfx('sfx-wood-thud-error', { vol: 0.25, rate: 1.4 });
      }
      susp = 0;
    }
    if (openInBeam) {
      alarm += 40 * alarmK * dt; openT += dt; thief.danger = 1; corrs[ci].clean = false;
      if (openT > 0.25) showTip('open');
    } else alarm = Math.max(0, alarm - 2.5 * dt);
    if (alarm >= 100) { alarm = 100; return caughtBy('alarm', null, api); }
    beatLoop.set(alarm > 45 || openInBeam || movingInBeam, 0.18 + alarm / 250);
    phewCd = Math.max(0, phewCd - dt);
    if (phewOn && !(thief.hidden && threat(thief.x, true, 0))) {
      phewOn = false;
      if (phewCd <= 0) {
        phewCd = 1.2; bonus += 15;
        pop(thief.x, FLOOR - 112, `${A.t(L.phew)} +15`, '#9dffcf', 26);
        api.sfx('sfx-bush-rustle', { vol: 0.25, max: 500 });
      }
    }

    // loot
    for (const it of loot) {
      if (it.taken || Math.abs(it.x - thief.x) > 26) continue;
      it.taken = true; it.fly = 0;
      const base = LOOT[it.kind], pts = Math.round(base.pts * (1 + 0.2 * bagLvl)), coins = Math.round(base.coins * (1 + 0.25 * bagLvl));
      bonus += pts; api.addCoins(coins); thief.loot++; thief.sack = 0.4;
      const Y = it.kind === 'painting' ? 236 : it.kind === 'bust' ? FLOOR - 100 : FLOOR - 64;
      pop(it.x, Y - 40, `+${pts}`, '#ffd23f', it.kind === 'bust' ? 36 : 30);
      api.sfx(it.kind === 'gem' ? 'crystal-ping-1' : it.kind === 'painting' ? 'sfx-scroll-unroll' : 'rpg-item-jingle', { vol: 0.5, max: 900 });
      api.sfx('item-pickup', { vol: 0.35 });
      api.fx(it.kind === 'bust' ? 'cfxr3-hit-magical-stars-rainbow' : it.kind === 'painting' ? 'cfxr4-shiny-treasure-content' : 'cfxr2-pickup-magic-star', sx(it.x), Y, it.kind === 'bust' ? 200 : 130);
      cel.burst(parts, it.x, Y, 10, it.kind === 'gem' ? [it.col, '#ffffff'] : ['#ffd23f', '#ffffff'], { max: 200 });
    }

    // corridor exit
    const c = corrs[ci];
    if (thief.x > c.x1 + 30) {
      const tb = clamp(Math.round((c.par - (T - c.t0)) * 3), 0, 150);
      let pts = 100 * c.k + tb, sub = `+${pts}`;
      api.addCoins(2);
      if (c.clean) { pts += 100; api.addCoins(2); sub += ` · ${A.t(L.ghost)} +100`; }
      bonus += pts;
      showBanner(L.clear, { en: sub, tr: sub }, '#5de2a5');
      api.sfx('magic-chimes', { vol: 0.5, max: 1600 });
      api.sfx('door-squeak-wood', { vol: 0.25, max: 700 });
      api.fx('cfxr2-pickup-magic-stars', sx(c.x1), FLOOR - 200, 220);
      api.fx('cfxr4-falling-stars', W / 2, 140, 700, { hold: 1400 });
      ci++;
      corrs[ci].t0 = T; corrs[ci].clean = true;
      buildCorridor();
      setTimeout(() => { if (A.state === 'playing' && banner && banner.text === L.clear) showBanner({ en: `${L.hall.en} ${corrs[ci].k}`, tr: `${L.hall.tr} ${corrs[ci].k}` }, L.sharper, '#ffd23f'); }, 1700);
    }

    // score: distance + bonuses
    maxX = Math.max(maxX, thief.x);
    api.setScore(Math.floor((maxX - startX) / 10) + bonus);

    // forget what is far behind
    const cut = cam - 1400;
    hz = hz.filter(h => (h.type === 'patrol' ? h.b : h.x) > cut);
    covers = covers.filter(o => o.x > cut);
    loot = loot.filter(o => o.x > cut);
  }

  function stepFx(dt) {
    shake = Math.max(0, shake - dt * 40);
    flash = Math.max(0, flash - dt * 1.5);
    smokeT = Math.max(0, smokeT - dt);
    thief.sack = Math.max(0, thief.sack - dt);
    for (const q of pops) { q.t -= dt; q.y -= 40 * dt; }
    pops = pops.filter(q => q.t > 0);
    for (const p of puffs) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.pow(0.2, dt); p.vy *= Math.pow(0.2, dt); }
    puffs = puffs.filter(p => p.life > 0);
    for (const it of loot) if (it.fly >= 0 && it.fly < 1) it.fly = Math.min(1, it.fly + dt / 0.5);
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    if (tip) { tip.t -= dt; if (tip.t <= 0) tip = null; }
  }

  /* ---------------- drawing: props ---------------- */
  function limb(ctx, pts, color, w) {
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = INK; ctx.lineWidth = w + 7; ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
    ctx.restore();
  }
  function glow(ctx, x, y, r, rgb, a) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
  }

  function drawCorridorBack(ctx, c, t) {
    const a = Math.max(c.x0, cam - 20), b = Math.min(c.x1, cam + W + 20);
    if (b <= a) return;
    const th = c.theme;
    ctx.fillStyle = th.ceil; ctx.fillRect(a, 0, b - a, CEIL);
    ctx.fillStyle = th.wall; ctx.fillRect(a, CEIL, b - a, FLOOR - 90 - CEIL);
    ctx.fillStyle = th.wains; ctx.fillRect(a, FLOOR - 90, b - a, 90);
    // wainscot panels
    ctx.save(); ctx.beginPath(); ctx.rect(a, 0, b - a, H); ctx.clip();
    for (let px = c.x0 + 40 + Math.floor((a - c.x0 - 40) / 180) * 180; px < b + 180; px += 180) {
      ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 4; ctx.strokeRect(px + 14, FLOOR - 74, 150, 56);
      ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 2; ctx.strokeRect(px + 18, FLOOR - 70, 142, 48);
    }
    // pilasters + sconces
    for (let px = c.x0 + 180 + Math.floor((a - c.x0 - 180) / 360) * 360; px < b + 360; px += 360) {
      if (px < c.x0 + 60 || px > c.x1 - 100) continue;
      cel.rect(ctx, px - 18, CEIL + 4, 36, FLOOR - 94 - CEIL, th.panel, { line: 4, depth: 7 }, 3);
      cel.rect(ctx, px - 24, CEIL + 2, 48, 14, th.trim, { line: 4, depth: 4 }, 3);
      cel.rect(ctx, px - 24, FLOOR - 104, 48, 14, th.trim, { line: 4, depth: 4 }, 3);
      const sx2 = px + 180;
      if (sx2 < c.x1 - 120) {
        glow(ctx, sx2, 196, 150, '255,190,110', 0.16 + 0.02 * Math.sin(t * 7 + px));
        cel.rect(ctx, sx2 - 7, 196, 14, 30, th.trim, { line: 3, depth: 3 }, 4);
        cel.poly(ctx, [[sx2 - 13, 196], [sx2 + 13, 196], [sx2 + 8, 182], [sx2 - 8, 182]], '#fff0c2', { line: 3, depth: 0 });
        cel.circle(ctx, sx2, 176, 6 + Math.sin(t * 11 + px) * 0.8, '#ffb347', { line: 2.5, depth: 0 });
      }
    }
    // crown molding + skirting
    ctx.restore();
    ctx.fillStyle = th.trim; ctx.fillRect(a, CEIL - 12, b - a, 12);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(a, CEIL - 4, b - a, 4);
    ctx.fillStyle = INK; ctx.fillRect(a, CEIL - 14, b - a, 3); ctx.fillRect(a, CEIL, b - a, 3);
    ctx.fillStyle = th.trim; ctx.fillRect(a, FLOOR - 92, b - a, 6);
    ctx.fillStyle = INK; ctx.fillRect(a, FLOOR - 94, b - a, 3); ctx.fillRect(a, FLOOR - 86, b - a, 3);
    // floor: planks with a polished shine
    ctx.fillStyle = th.floor; ctx.fillRect(a, FLOOR, b - a, H - FLOOR);
    ctx.fillStyle = th.floor2;
    for (let row = 0; row < 4; row++) {
      const y = FLOOR + 12 + row * 32, offs = row % 2 ? 60 : 0;
      ctx.fillRect(a, y, b - a, 3);
      for (let px = c.x0 + offs + Math.floor((a - c.x0 - offs) / 120) * 120; px < b; px += 120) if (px > a) ctx.fillRect(px, y, 3, 32);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(a, FLOOR + 4, b - a, 7);
    ctx.fillStyle = INK; ctx.fillRect(a, FLOOR - 2, b - a, 5);
    // corridor plaque near the entrance
    if (c.x0 + 150 > a - 80 && c.x0 + 150 < b + 80) {
      const px = c.x0 + 150;
      cel.rect(ctx, px - 56, 132, 112, 40, th.trim, { line: 4, depth: 5 }, 6);
      cel.text(ctx, `${A.t(L.hall)} ${c.k}`, px, 153, 18, '#3a2450', { line: 0 });
    }
    if (c.k === 1 && cam < 300) {   // the rope the thief came down
      cel.line(ctx, 200, -10, 200, FLOOR - 150, '#c9955a', 5);
      cel.circle(ctx, 200, FLOOR - 150, 7, '#c9955a', { line: 4, depth: 3 });
      cel.rect(ctx, 170, 0, 60, 10, '#9aa3c0', { line: 3, depth: 0 });
    }
  }
  function drawDoor(ctx, x, k, t) {
    if (!onScreen(x, 140)) return;
    glow(ctx, x, FLOOR - 150, 190, '120,255,170', 0.12);
    cel.shape(ctx, c => { c.moveTo(x - 82, FLOOR); c.lineTo(x - 82, FLOOR - 220); c.arc(x, FLOOR - 220, 82, Math.PI, 0); c.lineTo(x + 82, FLOOR); c.closePath(); }, '#cbb89a', { line: 5, depth: 8 });
    cel.shape(ctx, c => { c.moveTo(x - 60, FLOOR); c.lineTo(x - 60, FLOOR - 216); c.arc(x, FLOOR - 216, 60, Math.PI, 0); c.lineTo(x + 60, FLOOR); c.closePath(); }, '#1a1030', { line: 4, depth: 0 });
    const nt = THEMES[k % THEMES.length];
    ctx.save(); ctx.beginPath(); ctx.moveTo(x - 56, FLOOR); ctx.lineTo(x - 56, FLOOR - 214); ctx.arc(x, FLOOR - 214, 56, Math.PI, 0); ctx.lineTo(x + 56, FLOOR); ctx.clip();
    ctx.fillStyle = nt.wall; ctx.globalAlpha = 0.45; ctx.fillRect(x - 60, FLOOR - 280, 120, 200);
    ctx.fillStyle = nt.floor; ctx.fillRect(x - 60, FLOOR - 40, 120, 40); ctx.restore();
    cel.rect(ctx, x - 50, FLOOR - 352, 100, 34, '#2fbf71', { line: 4, depth: 5 }, 7);
    cel.text(ctx, A.t(L.exit), x, FLOOR - 334, 22, '#ffffff', { line: 4 });
    cel.poly(ctx, [[x + 30, FLOOR - 350 + 40], [x + 44, FLOOR - 350 + 50], [x + 30, FLOOR - 350 + 60]], '#5de2a5', { line: 3, depth: 0 });
    glow(ctx, x, FLOOR - 334, 70, '90,255,150', 0.25 + 0.08 * Math.sin(t * 4));
  }

  function drawCover(ctx, o, t) {
    const x = o.x;
    if (o.kind === 'statue') {
      cel.rect(ctx, x - 42, FLOOR - 72, 84, 72, '#d9d4ea', { line: 5, depth: 9, shade: '#a9a1c9' }, 3);
      cel.rect(ctx, x - 48, FLOOR - 80, 96, 13, '#efecf8', { line: 4, depth: 4, shade: '#bdb6d9' }, 3);
      cel.rect(ctx, x - 48, FLOOR - 12, 96, 12, '#efecf8', { line: 4, depth: 4, shade: '#bdb6d9' }, 3);
      const M = '#eeeaf8', MS = '#b9b2d8';
      limb(ctx, [[x - 9, FLOOR - 112], [x - 14, FLOOR - 96], [x - 12, FLOOR - 81]], M, 11);
      limb(ctx, [[x + 9, FLOOR - 112], [x + 16, FLOOR - 98], [x + 18, FLOOR - 81]], M, 11);
      cel.ellipse(ctx, x, FLOOR - 134, 24, 30, 0, M, { line: 4, depth: 8, shade: MS });
      cel.poly(ctx, [[x - 24, FLOOR - 140], [x + 22, FLOOR - 118], [x + 18, FLOOR - 102], [x - 22, FLOOR - 108]], '#e2ddf2', { line: 3.5, depth: 4, shade: MS });
      limb(ctx, [[x + 18, FLOOR - 152], [x + 34, FLOOR - 170], [x + 30, FLOOR - 196]], M, 10);
      cel.circle(ctx, x + 30, FLOOR - 199, 8, M, { line: 3.5, depth: 3, shade: MS });
      limb(ctx, [[x - 18, FLOOR - 152], [x - 30, FLOOR - 136], [x - 18, FLOOR - 122]], M, 10);
      cel.circle(ctx, x + 2, FLOOR - 178, 17, M, { line: 4, depth: 6, shade: MS });
      for (let i = 0; i < 5; i++) cel.circle(ctx, x - 12 + i * 6, FLOOR - 192 + Math.abs(i - 2) * 2, 5, M, { line: 3, depth: 0 });
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x + 5, FLOOR - 180); ctx.lineTo(x + 10, FLOOR - 180); ctx.moveTo(x - 6, FLOOR - 180); ctx.lineTo(x - 1, FLOOR - 180); ctx.stroke(); ctx.restore();
    } else if (o.kind === 'curtain') {
      const top = FLOOR - 262;
      cel.shape(ctx, c => {
        c.moveTo(x - 60, top); c.lineTo(x + 60, top); c.lineTo(x + 62, FLOOR - 6);
        for (let i = 0; i < 4; i++) { const a0 = x + 62 - i * 31; c.quadraticCurveTo(a0 - 15, FLOOR + 6, a0 - 31, FLOOR - 6); }
        c.closePath();
      }, '#c23b55', { line: 5, depth: 10, shade: '#8f243b' });
      ctx.save(); ctx.strokeStyle = 'rgba(80,10,30,0.55)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      for (let i = 1; i < 4; i++) { const fx = x - 60 + i * 30; ctx.beginPath(); ctx.moveTo(fx, top + 10); ctx.quadraticCurveTo(fx + 4, FLOOR - 140, fx - 1, FLOOR - 14); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(255,160,180,0.35)'; ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) { const fx = x - 50 + i * 30; ctx.beginPath(); ctx.moveTo(fx, top + 14); ctx.lineTo(fx, FLOOR - 30); ctx.stroke(); }
      ctx.restore();
      cel.rect(ctx, x - 74, top - 10, 148, 12, '#e0b052', { line: 4, depth: 4 }, 6);
      cel.circle(ctx, x - 76, top - 4, 9, '#e0b052', { line: 4, depth: 3 });
      cel.circle(ctx, x + 76, top - 4, 9, '#e0b052', { line: 4, depth: 3 });
      cel.rect(ctx, x - 64, FLOOR - 150, 128, 9, '#e0b052', { line: 3.5, depth: 3 }, 4);
      cel.circle(ctx, x + 56, FLOOR - 130, 7, '#e0b052', { line: 3, depth: 2 });
    } else {
      cel.rect(ctx, x - 62, FLOOR - 74, 124, 74, '#8a5a34', { line: 5, depth: 9, shade: '#5f3c21' }, 4);
      cel.rect(ctx, x - 48, FLOOR - 62, 96, 44, '#9b6a40', { line: 3, depth: 0 }, 3);
      cel.rect(ctx, x - 66, FLOOR - 80, 132, 10, '#b07a46', { line: 4, depth: 3 }, 3);
      // glass top with a vase inside
      ctx.save(); ctx.fillStyle = 'rgba(170,225,255,0.22)'; ctx.fillRect(x - 56, FLOOR - 132, 112, 52); ctx.restore();
      cel.ellipse(ctx, x, FLOOR - 100, 15, 18, 0, '#e08a3c', { line: 3.5, depth: 5 });
      cel.rect(ctx, x - 7, FLOOR - 128, 14, 12, '#e08a3c', { line: 3, depth: 2 }, 2);
      ctx.fillStyle = INK; ctx.fillRect(x - 14, FLOOR - 103, 28, 4);
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.strokeRect(x - 56, FLOOR - 132, 112, 52);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 46, FLOOR - 88); ctx.lineTo(x - 26, FLOOR - 124); ctx.moveTo(x - 34, FLOOR - 88); ctx.lineTo(x - 22, FLOOR - 108); ctx.stroke(); ctx.restore();
      cel.rect(ctx, x - 60, FLOOR - 138, 120, 8, '#b07a46', { line: 4, depth: 2 }, 3);
    }
    // hint: standing in the cover's shadow shows where to freeze
    if (Math.abs(thief.x - x) < o.w / 2 - 10 && A.state === 'playing') {
      const hid = thief.hidden;
      ctx.save(); ctx.globalAlpha = hid ? 0.95 : 0.55 + 0.3 * Math.sin(t * 8);
      cel.rect(ctx, x - 44, FLOOR + 14, 88, 26, hid ? '#5de2a5' : '#ffffff', { line: 3, depth: 0 }, 13);
      cel.text(ctx, A.t(L.hidden), x, FLOOR + 28, 16, hid ? '#1a4a33' : '#3a2450', { line: 0 });
      ctx.restore();
    }
  }

  function drawLoot(ctx, it, t) {
    const x = it.x;
    if (it.kind === 'painting') {
      const y = 236;
      if (!it.taken) glow(ctx, x, y, 90, '255,220,150', 0.14);
      cel.rect(ctx, x - 6, y - 50, 12, 8, '#b08a3a', { line: 3, depth: 0 }, 2);
      cel.rect(ctx, x - 42, y - 34, 84, 68, '#e0b04a', { line: 5, depth: 6, shade: '#b07f22' }, 4);
      if (it.taken) {
        cel.rect(ctx, x - 32, y - 24, 64, 48, '#2a2240', { line: 3, depth: 0 });
        ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.strokeRect(x - 26, y - 18, 52, 36); ctx.restore();
      } else drawArt(ctx, x, y, it.art);
    } else if (it.kind === 'gem') {
      cel.rect(ctx, x - 10, FLOOR - 46, 20, 46, '#d9d4ea', { line: 4, depth: 5, shade: '#a9a1c9' }, 2);
      cel.rect(ctx, x - 16, FLOOR - 50, 32, 8, '#efecf8', { line: 3.5, depth: 0 }, 3);
      cel.ellipse(ctx, x, FLOOR - 55, 15, 6, 0, '#c23b55', { line: 3.5, depth: 2 });
      if (!it.taken) drawGem(ctx, x, FLOOR - 66 + Math.sin(t * 3 + it.tw) * 2, it.col, 1, t + it.tw);
    } else {
      cel.rect(ctx, x - 20, FLOOR - 76, 40, 76, '#d9d4ea', { line: 4, depth: 6, shade: '#a9a1c9' }, 2);
      cel.rect(ctx, x - 26, FLOOR - 82, 52, 10, '#efecf8', { line: 3.5, depth: 3 }, 3);
      if (!it.taken) drawBust(ctx, x, FLOOR - 82, 1, t + it.tw);
    }
    if (it.fly >= 0 && it.fly < 1) {   // flies into the sack
      const k = ease(it.fly), y0 = it.kind === 'painting' ? 236 : it.kind === 'bust' ? FLOOR - 100 : FLOOR - 66;
      const fx = lerp(x, thief.x - 16, k), fy = lerp(y0, FLOOR - 80, k) - Math.sin(k * Math.PI) * 70, s = 1 - 0.65 * k;
      ctx.save(); ctx.globalAlpha = 1 - k * 0.4;
      if (it.kind === 'gem') drawGem(ctx, fx, fy, it.col, s, t);
      else if (it.kind === 'bust') drawBust(ctx, fx, fy + 20 * s, s, t);
      else { ctx.translate(fx, fy); ctx.scale(s * 0.8, s * 0.8); ctx.rotate(k * 3); cel.rect(ctx, -42, -34, 84, 68, '#e0b04a', { line: 5, depth: 6 }, 4); drawArt(ctx, 0, 0, it.art); }
      ctx.restore();
    }
  }
  function drawGem(ctx, x, y, col, s, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    cel.poly(ctx, [[-13, -4], [-7, -12], [7, -12], [13, -4], [0, 13]], col, { line: 3.5, depth: 5 });
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-13, -4); ctx.lineTo(13, -4); ctx.moveTo(-4, -12); ctx.lineTo(-6, -4); ctx.lineTo(0, 12); ctx.stroke();
    const tw = Math.max(0, Math.sin(t * 2.5));
    if (tw > 0.3) cel.star(ctx, 9, -12, 7 * tw, 2.5, 4, '#ffffff', { line: 0, depth: 0 });
    ctx.restore();
  }
  function drawBust(ctx, x, y, s, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const G = '#ffcf3f', GS = '#d99a14';
    cel.ellipse(ctx, 0, -10, 24, 12, 0, G, { line: 4, depth: 5, shade: GS });
    cel.rect(ctx, -6, -24, 12, 12, G, { line: 3.5, depth: 3, shade: GS });
    cel.circle(ctx, 0, -38, 15, G, { line: 4, depth: 6, shade: GS });
    cel.poly(ctx, [[12, -40], [18, -34], [12, -32]], G, { line: 3, depth: 0 });
    for (let i = 0; i < 4; i++) cel.ellipse(ctx, -12 + i * 7, -51 + Math.abs(i - 1.5) * 1.5, 5, 3, -0.4, '#5de2a5', { line: 2.5, depth: 0 });
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(2, -40); ctx.lineTo(8, -40); ctx.stroke();
    cel.gloss(ctx, -6, -44, 5, 3, 0.7);
    const tw = Math.max(0, Math.sin(t * 2 + 1));
    if (tw > 0.35) cel.star(ctx, -14, -46, 8 * tw, 3, 4, '#fffbe0', { line: 0, depth: 0 });
    ctx.restore();
  }
  function drawArt(ctx, x, y, art) {
    ctx.save(); ctx.beginPath(); ctx.rect(x - 32, y - 24, 64, 48); ctx.clip();
    if (art === 0) {   // hills at sunset
      ctx.fillStyle = '#ff9f6b'; ctx.fillRect(x - 32, y - 24, 64, 48);
      cel.circle(ctx, x + 12, y - 4, 10, '#ffd23f', { line: 2.5, depth: 0 });
      cel.ellipse(ctx, x - 14, y + 26, 34, 20, 0, '#5fbf5a', { line: 2.5, depth: 0 });
      cel.ellipse(ctx, x + 22, y + 30, 30, 18, 0, '#3e9a48', { line: 2.5, depth: 0 });
    } else if (art === 1) {   // a noble cat
      ctx.fillStyle = '#6b4c9a'; ctx.fillRect(x - 32, y - 24, 64, 48);
      cel.poly(ctx, [[x - 14, y - 6], [x - 10, y - 20], [x - 3, y - 9]], '#ff9f45', { line: 2.5, depth: 0 });
      cel.poly(ctx, [[x + 14, y - 6], [x + 10, y - 20], [x + 3, y - 9]], '#ff9f45', { line: 2.5, depth: 0 });
      cel.circle(ctx, x, y + 2, 14, '#ff9f45', { line: 2.5, depth: 3 });
      cel.rect(ctx, x - 18, y + 16, 36, 12, '#c23b55', { line: 2.5, depth: 0 }, 4);
      ctx.fillStyle = INK; ctx.fillRect(x - 7, y - 1, 3, 4); ctx.fillRect(x + 4, y - 1, 3, 4);
    } else {   // a bold modern piece
      ctx.fillStyle = '#f4f1ff'; ctx.fillRect(x - 32, y - 24, 64, 48);
      cel.rect(ctx, x - 28, y - 20, 26, 22, '#ff4d5e', { line: 2.5, depth: 0 });
      cel.rect(ctx, x + 2, y - 20, 26, 12, '#ffd23f', { line: 2.5, depth: 0 });
      cel.rect(ctx, x + 2, y - 4, 26, 24, '#2d6cdf', { line: 2.5, depth: 0 });
      cel.circle(ctx, x - 14, y + 12, 8, '#5de2a5', { line: 2.5, depth: 0 });
    }
    ctx.restore();
  }

  /* ---------------- drawing: characters ---------------- */
  function drawThief(ctx, t) {
    const c = thief.crouch, mv = clamp(thief.v / BASE_SPEED, 0, 1.3), ph = thief.step;
    const cK = caught ? 1 - caught.t / caught.max : 0;
    const jump = caught ? Math.max(0, Math.sin(Math.min(1, cK * 2.2) * Math.PI)) * 34 : 0;
    ctx.save(); ctx.translate(thief.x, FLOOR - jump);
    if (invul > 0 && Math.sin(t * 28) > 0.35) ctx.globalAlpha = 0.45;
    ctx.save(); ctx.globalAlpha *= 0.38; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(0, 3 + jump, 26, 6, 0, 0, TAU); ctx.fill(); ctx.restore();
    const bob = mv * Math.abs(Math.sin(ph)) * 4;
    const hipY = -(lerp(42, 22, c) + bob);
    const lean = caught ? -0.1 : lerp(0.08 + 0.16 * Math.min(1, mv), 0.14, c);
    // legs
    for (const s of [1, -1]) {
      const p2 = ph + (s > 0 ? 0 : Math.PI);
      const fx = Math.sin(p2) * 15 * Math.min(1, mv) + (s * (3 + 7 * c));
      const fy = -Math.max(0, Math.cos(p2)) * 12 * Math.min(1, mv);
      const hx = s * 3, kx = (hx + fx) / 2 + 7 + 9 * c, ky = (hipY + fy) / 2 - 3 * c;
      limb(ctx, [[hx, hipY], [kx, ky], [fx, fy - 5]], s > 0 ? '#3d3a5e' : '#2b2840', 8);
      cel.ellipse(ctx, fx + 4, fy - 4, 9, 5, mv > 0.2 ? -0.35 : 0, '#1d1a2e', { line: 3, depth: 0 });
    }
    ctx.translate(0, hipY); ctx.rotate(lean);
    // sack over the back shoulder
    const sr = 12 + Math.min(10, thief.loot * 0.8) + thief.sack * 6;
    cel.circle(ctx, -19, -30 + Math.sin(ph) * 1.5, sr, '#b98049', { line: 4, depth: 6, shade: '#8a5a2e' });
    cel.rect(ctx, -26, -24 - sr * 0.3, 10, 9, '#d9a066', { line: 2.5, depth: 0 }, 2);
    limb(ctx, [[-4, -24], [-12, -34], [-15, -40 - sr * 0.4]], '#2b2840', 6);
    cel.circle(ctx, -15, -41 - sr * 0.4, 5.5, '#ffffff', { line: 3, depth: 0 });
    // striped shirt
    ctx.save(); ctx.lineJoin = 'round';
    ctx.beginPath(); cel.rr(ctx, -13, -32, 27, 34, 11); ctx.save(); ctx.clip();
    ctx.fillStyle = '#f4f1ff'; ctx.fillRect(-15, -34, 31, 38);
    ctx.fillStyle = '#2b2840'; for (let y = -30; y < 4; y += 9) ctx.fillRect(-15, y, 31, 4.5);
    ctx.beginPath(); ctx.rect(-100, -100, 200, 200); cel.rr(ctx, -18, -37, 27, 34, 11); ctx.fillStyle = 'rgba(30,16,70,0.3)'; ctx.fill('evenodd');
    ctx.restore();
    ctx.beginPath(); cel.rr(ctx, -13, -32, 27, 34, 11); ctx.lineWidth = 4.5; ctx.strokeStyle = INK; ctx.stroke(); ctx.restore();
    // head
    const hx = 5, hy = -45;
    cel.circle(ctx, hx, hy, 15, '#ffcf9e', { line: 4.5, depth: 5, shade: '#e8a878' });
    cel.shape(ctx, k => { k.moveTo(hx - 16, hy - 3); k.arc(hx, hy - 3, 16, Math.PI, TAU); k.closePath(); }, '#2b2840', { line: 4, depth: 3 });
    cel.rect(ctx, hx - 17, hy - 7, 34, 7, '#4a4672', { line: 3.5, depth: 0 }, 3);
    cel.circle(ctx, hx - 4, hy - 21, 5, '#ff5a6e', { line: 3, depth: 0 });
    // mask with its knot tails
    const flap = Math.sin(t * 10) * 3 * Math.min(1, mv + 0.2);
    cel.poly(ctx, [[hx - 14, hy + 1], [hx - 26, hy - 2 + flap], [hx - 24, hy + 5 + flap]], '#1d1a2e', { line: 2.5, depth: 0 });
    cel.rect(ctx, hx - 15, hy, 32, 10, '#1d1a2e', { line: 3, depth: 0 }, 5);
    const look = caught ? 0 : thief.moving ? 1.5 : Math.sin(thief.look * 2.4) * 2;
    for (const ex of [hx + 2, hx + 10]) {
      cel.ellipse(ctx, ex, hy + 5, caught ? 4.4 : 3.6, caught ? 4.4 : 3.2, 0, '#ffffff', { line: 0, depth: 0 });
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ex + look * 0.6, hy + 5, 1.8, 0, TAU); ctx.fill();
    }
    cel.circle(ctx, hx + 16, hy + 9, 3.6, '#ffb486', { line: 2.5, depth: 0 });
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath();
    if (caught || thief.danger > 0.3) ctx.arc(hx + 7, hy + 14, 2.6, 0, TAU);
    else ctx.arc(hx + 6, hy + 10, 5, 0.3, Math.PI - 0.6);
    ctx.stroke();
    if (thief.danger > 0.3 || caught) cel.ellipse(ctx, hx - 15, hy - 2, 3, 5, 0, '#8fd8ff', { line: 2, depth: 0 });
    // front arm: sneaking hands, a "shh" when frozen, both up when caught
    if (caught) {
      limb(ctx, [[4, -26], [16, -42], [18, -62]], '#2b2840', 6); cel.circle(ctx, 18, -64, 5.5, '#ffffff', { line: 3, depth: 0 });
    } else if (c > 0.5) {
      limb(ctx, [[5, -24], [15, -22], [15, -38]], '#2b2840', 6); cel.circle(ctx, 16, -39, 5.5, '#ffffff', { line: 3, depth: 0 });
    } else {
      const sw = Math.sin(ph) * 4;
      limb(ctx, [[5, -24], [17, -14 + sw], [24, -24 + sw]], '#2b2840', 6); cel.circle(ctx, 25, -25 + sw, 5.5, '#ffffff', { line: 3, depth: 0 });
    }
    ctx.restore();
    // suspicion meter over the head while a beam is on you
    if (!caught && (susp > 0 || thief.danger > 0.2)) {
      const k = susp > 0 ? susp / grace : 0;
      const y = FLOOR - 140;
      cel.circle(ctx, thief.x, y, 15, '#ffffff', { line: 3.5, depth: 3 });
      if (k > 0) { ctx.save(); ctx.fillStyle = '#ff5a6e'; ctx.beginPath(); ctx.moveTo(thief.x, y); ctx.arc(thief.x, y, 11, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.fill(); ctx.restore(); }
      cel.text(ctx, k > 0 ? '!' : '?', thief.x, y + 1, 20, k > 0 ? '#ffffff' : '#ff9f1c', { line: 3.5 });
    }
  }

  function drawGuard(ctx, x, dir, s, t, alert) {
    const ph = s.ph, sleepy = ph === 'sleep' || ph === 'yawn' || ph === 'stun';
    const breathe = ph === 'sleep' ? Math.sin(t * 2.2 + x) * 1.5 : 0;
    ctx.save(); ctx.translate(x, FLOOR); ctx.scale(dir, 1);
    ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(0, 3, 30, 7, 0, 0, TAU); ctx.fill(); ctx.restore();
    // legs
    const wk = s.moving ? Math.sin(s.walkT * 7) : 0;
    for (const side of [-1, 1]) {
      const fx = side * 7 + wk * side * 10;
      limb(ctx, [[side * 8, -44], [side * 8 + wk * side * 5, -22], [fx, -5]], side > 0 ? '#2a3a6e' : '#22305c', 11);
      cel.ellipse(ctx, fx + 5, -4, 11, 6, 0, '#1d1a2e', { line: 3, depth: 0 });
    }
    // back arm
    limb(ctx, [[-12, -82], [-18, -64], [-14, -50]], '#3557a6', 9);
    // body
    cel.ellipse(ctx, 2, -70, 26 + breathe * 0.5, 31 + breathe, 0, '#4064b8', { line: 5, depth: 8, shade: '#2c4a90' });
    cel.rect(ctx, -23, -52, 49, 8, '#1d1a2e', { line: 3, depth: 0 }, 3);
    cel.rect(ctx, 6, -54, 10, 11, '#ffd23f', { line: 2.5, depth: 0 }, 2);
    cel.star(ctx, 14, -82, 6.5, 3, 5, '#ffd23f', { line: 2.5, depth: 0 });
    // head
    const hd = sleepy ? 0.28 : ph === 'warn' ? -0.08 : 0, hx = 8 + (sleepy ? 4 : 0), hy = -110 + (sleepy ? 6 : 0) + breathe;
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(hd);
    cel.circle(ctx, 0, 0, 17, '#f1c09a', { line: 4.5, depth: 5, shade: '#d99c74' });
    cel.ellipse(ctx, 12, 8, 10, 5, 0.1, '#6b3f22', { line: 3, depth: 0 });
    cel.circle(ctx, 16, 2, 5, '#f0a882', { line: 3, depth: 0 });
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.fillStyle = INK;
    if (ph === 'sleep' || ph === 'yawn') {
      ctx.beginPath(); ctx.arc(4, -3, 3.5, 0.2, Math.PI - 0.2); ctx.moveTo(15, -3); ctx.arc(12, -3, 3.5, 0.2, Math.PI - 0.2); ctx.stroke();
    } else if (ph === 'stun') {
      for (const ex of [4, 12]) { ctx.beginPath(); for (let a = 0; a < 9; a += 0.4) ctx.lineTo(ex + Math.cos(a + t * 8) * a * 0.45, -3 + Math.sin(a + t * 8) * a * 0.45); ctx.stroke(); }
    } else if (ph === 'warn' || alert) {
      for (const ex of [4, 13]) { cel.circle(ctx, ex, -4, 5, '#ffffff', { line: 2.5, depth: 0 }); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ex + 1.5, -4, 1.8, 0, TAU); ctx.fill(); }
    } else {
      ctx.beginPath(); ctx.arc(5, -4, 2.6, 0, TAU); ctx.arc(13, -4, 2.6, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(1, -10); ctx.lineTo(8, -9); ctx.moveTo(10, -9); ctx.lineTo(17, -10); ctx.stroke();
    }
    // cap
    cel.shape(ctx, k => { k.moveTo(-17, -6); k.quadraticCurveTo(-16, -26, 2, -26); k.quadraticCurveTo(18, -26, 17, -8); k.closePath(); }, '#26386e', { line: 4, depth: 4 });
    cel.ellipse(ctx, 17, -7, 11, 4, 0.1, '#1d1a2e', { line: 3, depth: 0 });
    cel.circle(ctx, 6, -18, 4, '#ffd23f', { line: 2.5, depth: 0 });
    ctx.restore();
    // front arm + flashlight, aimed along the beam
    const aim = sleepy ? 1.25 : ph === 'warn' ? 0.86 : s.dep;
    const shx = 12, shy = -84, hx2 = shx + Math.cos(aim) * 18 + 4, hy2 = shy + Math.sin(aim) * 10 + 6;
    limb(ctx, [[shx, shy], [hx2, hy2]], '#3557a6', 9);
    ctx.save(); ctx.translate(hx2, hy2); ctx.rotate(aim);
    cel.rect(ctx, -4, -5, 22, 10, '#cfd3e6', { line: 3.5, depth: 3 }, 3);
    cel.rect(ctx, 14, -7, 9, 14, '#8f96b5', { line: 3.5, depth: 2 }, 2);
    const lit = ph === 'awake' || (ph === 'warn' && Math.random() < 0.5);
    cel.rect(ctx, 21, -5, 3, 10, lit ? '#fff3a6' : '#5a607d', { line: 2, depth: 0 });
    ctx.restore();
    cel.circle(ctx, hx2, hy2, 6, '#f1c09a', { line: 3, depth: 0 });
    ctx.restore();
    // floating marks (unmirrored)
    if (ph === 'sleep') {
      for (let i = 0; i < 3; i++) {
        const u = mod(t * 0.6 + i / 3, 1);
        ctx.save(); ctx.globalAlpha = Math.sin(u * Math.PI);
        cel.text(ctx, 'z', x + dir * (14 + u * 26) + Math.sin(u * 6) * 4, FLOOR - 128 - u * 46, 16 + u * 14, '#cfe6ff', { line: 4 });
        ctx.restore();
      }
    } else if (ph === 'warn') {
      const bx = x + dir * 8, by = FLOOR - 160 - Math.abs(Math.sin(t * 9)) * 6, z = 0.8 + 0.25 * Math.min(1, s.q * 4);
      ctx.save(); ctx.translate(bx, by); ctx.scale(z, z);
      cel.circle(ctx, 0, 0, 20, '#ffffff', { line: 4, depth: 4 });
      cel.poly(ctx, [[-6, 16], [6, 16], [-dir * 4, 28]], '#ffffff', { line: 0, depth: 0 });
      cel.text(ctx, '!', 0, 2, 30, '#ff9f1c', { line: 4 });
      ctx.restore();
    } else if (ph === 'stun') {
      for (let i = 0; i < 3; i++) { const a = t * 5 + i * TAU / 3; cel.star(ctx, x + dir * 10 + Math.cos(a) * 22, FLOOR - 140 + Math.sin(a) * 6, 8, 3.5, 5, '#ffd23f', { line: 2.5, depth: 0 }); }
    } else if (ph === 'yawn') {
      ctx.save(); ctx.globalAlpha = 1 - s.q;
      cel.text(ctx, '~', x + dir * 30, FLOOR - 128, 26, '#cfe6ff', { line: 4 });
      ctx.restore();
    }
    if (alert) cel.text(ctx, '!!', x + dir * 8, FLOOR - 166 - Math.abs(Math.sin(t * 12)) * 8, 40, '#ff5a6e', { line: 6 });
  }

  function drawCamera(ctx, h, s, t) {
    const x = h.x;
    cel.rect(ctx, x - 16, CEIL - 6, 32, 10, '#6f7592', { line: 3.5, depth: 0 }, 3);
    limb(ctx, [[x, CEIL], [x, CAMY - 6]], '#8f96b5', 6);
    ctx.save(); ctx.translate(x, CAMY); ctx.rotate(s.cone.ang);
    cel.rect(ctx, -10, -12, 42, 24, '#d5d9ea', { line: 4, depth: 5, shade: '#9aa0bd' }, 6);
    cel.rect(ctx, 30, -9, 8, 18, '#6f7592', { line: 3, depth: 0 }, 2);
    cel.circle(ctx, 38, 0, 7, '#2b2840', { line: 3, depth: 0 });
    cel.gloss(ctx, 36, -3, 2.5, 1.5, 0.8);
    ctx.restore();
    const blink = s.ph === 'stun' ? false : s.ph === 'hold' && s.q > 0.7 ? Math.sin(t * 30) > 0 : Math.sin(t * 6) > 0;
    cel.circle(ctx, x, CEIL + 4, 5, blink ? '#ff3b5c' : '#5a2030', { line: 2.5, depth: 0 });
    if (blink) glow(ctx, x, CEIL + 4, 18, '255,60,90', 0.5);
    if (s.ph === 'stun') for (let i = 0; i < 2; i++) { const a = t * 5 + i * Math.PI; cel.star(ctx, x + Math.cos(a) * 24, CAMY + 26 + Math.sin(a) * 5, 7, 3, 5, '#ffd23f', { line: 2.5, depth: 0 }); }
  }
  function drawLaser(ctx, h, s, t) {
    const x = h.x;
    if (s.ph === 'on' || s.ph === 'warn') {
      const a = s.ph === 'on' ? 1 : (Math.sin(t * 40) > 0 ? 0.45 : 0.12);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(255,60,90,0.35)'; ctx.fillRect(x - 9, CEIL + 10, 18, FLOOR - CEIL - 20);
      ctx.restore();
      ctx.save(); ctx.globalAlpha = a;
      ctx.fillStyle = '#ff3b5c'; ctx.fillRect(x - 3, CEIL + 10, 6, FLOOR - CEIL - 20);
      ctx.fillStyle = '#ffe0e6'; ctx.fillRect(x - 1, CEIL + 10, 2, FLOOR - CEIL - 20);
      ctx.restore();
    } else {
      ctx.save(); ctx.strokeStyle = 'rgba(255,90,120,0.18)'; ctx.lineWidth = 2; ctx.setLineDash([4, 10]);
      ctx.beginPath(); ctx.moveTo(x, CEIL + 12); ctx.lineTo(x, FLOOR - 12); ctx.stroke(); ctx.restore();
    }
    const lit = s.ph === 'on' ? '#ff3b5c' : s.ph === 'warn' ? (Math.sin(t * 40) > 0 ? '#ff3b5c' : '#ffb3c0') : '#5a2030';
    cel.rect(ctx, x - 13, CEIL - 4, 26, 16, '#5a5f7a', { line: 3.5, depth: 3 }, 3);
    cel.circle(ctx, x, CEIL + 12, 5, lit, { line: 2.5, depth: 0 });
    cel.rect(ctx, x - 14, FLOOR - 14, 28, 14, '#5a5f7a', { line: 3.5, depth: 3 }, 3);
    cel.circle(ctx, x, FLOOR - 14, 5, lit, { line: 2.5, depth: 0 });
    if (s.ph === 'on') { glow(ctx, x, CEIL + 12, 22, '255,60,90', 0.6); glow(ctx, x, FLOOR - 14, 22, '255,60,90', 0.6); }
  }
  function drawCone(ctx, c, rgb, a) {
    if (a <= 0.01) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(c.ox - c.len - 20, 0, c.len * 2 + 40, FLOOR + 2); ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(${rgb},${0.2 * a})`;
    ctx.beginPath(); ctx.moveTo(c.ox, c.oy); ctx.arc(c.ox, c.oy, c.len, c.ang - c.hs, c.ang + c.hs); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(${rgb},${0.17 * a})`;
    ctx.beginPath(); ctx.moveTo(c.ox, c.oy); ctx.arc(c.ox, c.oy, c.len * 0.92, c.ang - c.hs * 0.5, c.ang + c.hs * 0.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = `rgba(${rgb},${0.55 * a})`; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(c.ox, c.oy); ctx.lineTo(c.ox + Math.cos(c.ang - c.hs) * c.len, c.oy + Math.sin(c.ang - c.hs) * c.len);
    ctx.moveTo(c.ox, c.oy); ctx.lineTo(c.ox + Math.cos(c.ang + c.hs) * c.len, c.oy + Math.sin(c.ang + c.hs) * c.len); ctx.stroke();
    ctx.restore();
    // pool of light where the beam meets the floor
    const sn = Math.sin(c.ang);
    if (sn > 0.08) {
      const d = (FLOOR - c.oy) / sn;
      if (d < c.len) {
        const fx = c.ox + Math.cos(c.ang) * d, rx = Math.min(140, 16 + d * Math.tan(c.hs) * 1.3 / sn);
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(${rgb},${0.28 * a})`;
        ctx.beginPath(); ctx.ellipse(fx, FLOOR + 8, rx, 10, 0, 0, TAU); ctx.fill(); ctx.restore();
      }
    }
  }

  /* ---------------- draw ---------------- */
  function draw(ctx, api) {
    const now = performance.now();
    let rdt = lastDraw ? Math.min(0.05, (now - lastDraw) / 1000) : 0;
    lastDraw = now;
    if (api.state === 'paused') rdt = 0;
    renderT += rdt;
    const t = renderT;
    if (api.state !== 'playing') stepFx(rdt);
    cel.sky(ctx, '#1a1030', '#120a24');
    ctx.save();
    const shx = shake > 0.5 ? rand(-shake, shake) : 0, shy = shake > 0.5 ? rand(-shake, shake) : 0;
    ctx.translate(Math.round(-cam + shx), Math.round(shy));
    for (const c of corrs) drawCorridorBack(ctx, c, t);
    for (const c of corrs) drawDoor(ctx, c.x1, c.k, t);
    const states = new Map();
    for (const h of hz) states.set(h, hState(h, 0));
    for (const it of loot) if (onScreen(it.x, 80) && it.kind === 'painting') drawLoot(ctx, it, t);
    for (const h of hz) if (h.type === 'laser' && onScreen(h.x)) drawLaser(ctx, h, states.get(h), t);
    for (const it of loot) if (onScreen(it.x, 80) && it.kind !== 'painting') drawLoot(ctx, it, t);
    const alertH = caught && caught.h;
    for (const h of hz) {
      if (h.type !== 'guard' && h.type !== 'patrol') continue;
      const s = states.get(h);
      if (!onScreen(s.x, 80)) continue;
      drawGuard(ctx, s.x, s.dir, s, t, alertH === h || (caught && caught.kind !== 'laser' && onScreen(s.x, 0) && Math.abs(s.x - thief.x) < 500));
    }
    drawThief(ctx, t);
    for (const o of covers) if (onScreen(o.x, 90)) drawCover(ctx, o, t);
    // beams over everything in the corridor
    for (const h of hz) {
      const s = states.get(h);
      if (h.type === 'laser' || !s.cone) continue;
      if (!onScreen(s.cone.ox, s.cone.len)) continue;
      if (h.type === 'cam') { if (s.ph !== 'stun') drawCone(ctx, s.cone, '255,110,130', 1); }
      else if (s.ph === 'awake') drawCone(ctx, s.cone, '255,214,120', h.type === 'patrol' ? 0.9 : 1);
      else if (s.ph === 'warn') drawCone(ctx, s.cone, '255,214,120', s.q * (Math.random() < 0.6 ? 0.55 : 0.15));
      else if (s.ph === 'yawn') drawCone(ctx, s.cone, '255,214,120', (1 - s.q) * 0.5);
    }
    if (thief.danger > 0.3 && !thief.hidden) glow(ctx, thief.x, FLOOR - 50, 70, '255,90,110', 0.25 * thief.danger);
    for (const h of hz) if (h.type === 'cam' && onScreen(h.x)) drawCamera(ctx, h, states.get(h), t);
    for (const p of puffs) {
      ctx.save(); ctx.globalAlpha = clamp(p.life / p.max * 1.4, 0, 0.9);
      cel.circle(ctx, p.x, p.y, p.r * (1.3 - 0.3 * p.life / p.max), '#d8d4ea', { line: 3, depth: 5, shade: '#a6a0c4' });
      ctx.restore();
    }
    cel.particles(ctx, parts, rdt || 1 / 60);
    for (const q of pops) { ctx.save(); ctx.globalAlpha = clamp(q.t / q.max * 2, 0, 1); cel.text(ctx, q.text, q.x, q.y, q.size, q.color); ctx.restore(); }
    ctx.restore();

    // moody vignette
    const g = ctx.createRadialGradient(W / 2, H / 2, 220, W / 2, H / 2, 640);
    g.addColorStop(0, 'rgba(10,4,26,0)'); g.addColorStop(1, 'rgba(10,4,26,0.6)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // alarm glow on the edges
    const red = caught ? 0.35 + 0.3 * Math.sin(t * 14) : alarm > 55 ? (alarm - 55) / 45 * (0.25 + 0.12 * Math.sin(t * 8)) : 0;
    if (red > 0.01) {
      const rg = ctx.createRadialGradient(W / 2, H / 2, 260, W / 2, H / 2, 620);
      rg.addColorStop(0, 'rgba(255,40,70,0)'); rg.addColorStop(1, `rgba(255,40,70,${red})`);
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    }
    if (flash > 0) { ctx.save(); ctx.globalAlpha = Math.min(0.5, flash); ctx.fillStyle = caught ? '#ffd6dc' : '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (api.state === 'menu') return;
    drawHud(ctx, t, api);
  }

  function drawHud(ctx, t, api) {
    // alarm meter
    const ax = W - 250, ay = 18;
    cel.rect(ctx, ax, ay, 232, 44, '#ffffff', { line: 4, depth: 5 }, 22);
    const bell = alarm > 70 ? Math.sin(t * 30) * 0.3 : 0;
    ctx.save(); ctx.translate(ax + 24, ay + 22); ctx.rotate(bell);
    cel.shape(ctx, k => { k.moveTo(-11, 8); k.quadraticCurveTo(-11, -12, 0, -12); k.quadraticCurveTo(11, -12, 11, 8); k.closePath(); }, '#ffd23f', { line: 3.5, depth: 3 });
    cel.circle(ctx, 0, 11, 3.5, '#ffd23f', { line: 2.5, depth: 0 });
    ctx.restore();
    cel.rect(ctx, ax + 44, ay + 12, 172, 20, '#2b2050', { line: 3.5, depth: 0 }, 10);
    if (alarm > 0.5) cel.rect(ctx, ax + 47, ay + 15, 166 * alarm / 100, 14, alarm > 70 ? '#ff4d5e' : alarm > 40 ? '#ff9f1c' : '#ffd23f', { line: 0, depth: 4 }, 7);
    cel.text(ctx, A.t(L.alarm), ax + 130, ay + 23, 16, '#ffffff', { line: 3.5 });
    // smoke bombs
    for (let i = 0; i < smokeMax; i++) {
      const x = W - 38 - i * 44, on = i < smoke;
      ctx.save(); ctx.globalAlpha = on ? 1 : 0.35;
      cel.circle(ctx, x, 88, 16, on ? '#6f7592' : '#8f86ad', { line: 4, depth: 4 });
      cel.rect(ctx, x - 4, 67, 8, 7, '#cfd3e6', { line: 2.5, depth: 0 }, 2);
      limb(ctx, [[x + 2, 67], [x + 8, 60]], '#c9955a', 2);
      if (on) cel.star(ctx, x + 9, 59, 5 + Math.sin(t * 12) * 1.5, 2, 5, '#ffd23f', { line: 0, depth: 0 });
      ctx.restore();
    }
    // corridor label
    const c = corrs[ci], label = `${A.t(L.hall)} ${c.k}`;
    ctx.save(); ctx.font = `22px ${AG.FONT}`; const lw = ctx.measureText(label).width + 34; ctx.restore();
    cel.rect(ctx, ax - 12 - lw, ay + 4, lw, 38, '#3a2450', { line: 4, depth: 4 }, 19);
    cel.text(ctx, label, ax - 12 - lw / 2, ay + 23, 22, '#ffd23f', { line: 4 });
    // corridor progress along the bottom
    const px0 = 60, px1 = W - 60, py = H - 20, k = clamp((thief.x - c.x0) / (c.x1 - c.x0), 0, 1);
    cel.rect(ctx, px0, py - 6, px1 - px0, 12, 'rgba(20,10,40,0.75)', { line: 3, depth: 0 }, 6);
    cel.rect(ctx, px0 + 2, py - 4, Math.max(8, (px1 - px0 - 4) * k), 8, '#ffd23f', { line: 0, depth: 0 }, 4);
    for (const it of loot) if (!it.taken && it.x > c.x0 && it.x < c.x1) cel.circle(ctx, px0 + (px1 - px0) * (it.x - c.x0) / (c.x1 - c.x0), py, 4, '#3fd8ff', { line: 2, depth: 0 });
    cel.rect(ctx, px1 - 8, py - 15, 22, 28, '#2fbf71', { line: 3, depth: 0 }, 4);
    cel.circle(ctx, px0 + (px1 - px0) * k, py, 9, '#ffcf9e', { line: 3, depth: 0 });
    cel.rect(ctx, px0 + (px1 - px0) * k - 8, py - 3, 16, 5, '#1d1a2e', { line: 0, depth: 0 }, 2);
    // banner + tips
    if (banner) {
      const z = 1 + Math.max(0, banner.t - banner.max + 0.25) * 2;
      ctx.save(); ctx.globalAlpha = clamp(banner.t * 2, 0, 1);
      cel.text(ctx, api.t(banner.text), W / 2, 150, 46 * z, banner.color);
      if (banner.sub) cel.text(ctx, api.t(banner.sub), W / 2, 196, 26, '#ffffff');
      ctx.restore();
    }
    if (caught) {
      const kt = caught.kind === 'laser' ? L.laser : caught.kind === 'bump' ? L.bump : caught.kind === 'alarm' ? L.alarmFull : L.spotted;
      const z = 1 + Math.max(0, caught.t - caught.max + 0.3) * 2;
      cel.text(ctx, api.t(kt), W / 2, 170, 58 * z, '#ff5a6e');
      cel.text(ctx, api.t(L.caughtSub), W / 2, 222, 26, '#ffffff');
      return;
    }
    const hintY = H - 62;
    if (startHint > 0) {
      ctx.save(); ctx.globalAlpha = clamp(startHint, 0, 1);
      cel.text(ctx, api.t(api.pointer.type === 'mouse' ? L.hintMouse : L.hintTouch), W / 2, hintY - 34, 28, '#ffffff');
      cel.text(ctx, api.t(L.hintCover), W / 2, hintY + 2, 22, '#ffd23f');
      ctx.restore();
    } else if (tip) {
      ctx.save(); ctx.globalAlpha = clamp(tip.t * 2, 0, 1) * clamp((tip.max - tip.t) * 4, 0, 1);
      cel.text(ctx, api.t(tip.text), W / 2, hintY, 26, '#ffd23f');
      ctx.restore();
    }
  }

  AG.create({
    id: 'thief',
    title: { en: 'Sneaky Thief', tr: 'Sinsi Hırsız' },
    help: {
      en: 'Sneak through the museum at night and swipe gems, paintings and golden busts.\nHold to tiptoe, let go to freeze. Guards doze (Zzz), then wake with a "!" and sweep their flashlights: moving in a beam gets you caught. Freeze behind statues, curtains and display cases to hide; freezing in the open light fills the alarm.\nDodge cameras and blinking lasers and reach the EXIT of every corridor!',
      tr: 'Gece müzeye sız; mücevherleri, tabloları ve altın büstleri araklayıp kaç.\nParmak ucunda yürümek için basılı tut, donmak için bırak. Bekçiler uyuklar (Zzz), sonra bir "!" ile uyanıp fenerlerini gezdirir: ışıkta hareket edersen yakalanırsın. Saklanmak için heykellerin, perdelerin ve vitrinlerin arkasında don; açıkta ışığa yakalanırsan alarm dolar.\nKameralardan ve yanıp sönen lazerlerden sıyrıl, her koridorun ÇIKIŞ kapısına ulaş!'
    },
    controls: {
      en: 'Hold a finger anywhere, the mouse button or Space to tiptoe right · Let go to freeze (behind cover = hidden) · → / D also tiptoe',
      tr: 'Sağa parmak ucunda yürümek için ekranda herhangi bir yere basılı tut, fare tuşunu ya da Boşluğu basılı tut · Donmak için bırak (siper arkasında = gizli) · → / D ile de yürünür'
    },
    ambient: ['ominous-background', 0.1],
    coinRate: 0.008, mastery: 7000,
    upgrades: [
      { id: 'shoes', icon: '🥿', max: 5, cost: 30, name: { en: 'Quiet Shoes', tr: 'Sessiz Ayakkabı' }, desc: { en: 'Beams take longer to notice you moving, and the alarm fills 10% slower per level', tr: 'Seviye başına ışıklar hareketini daha geç fark eder ve alarm %10 daha yavaş dolar' } },
      { id: 'tiptoe', icon: '🩰', max: 5, cost: 25, name: { en: 'Swift Tiptoe', tr: 'Çevik Adımlar' }, desc: { en: '+10% tiptoe speed per level', tr: 'Seviye başına +%10 parmak ucu hızı' } },
      { id: 'bag', icon: '💰', max: 4, cost: 35, name: { en: 'Bigger Bag', tr: 'Büyük Çuval' }, desc: { en: '+1 loot per corridor and +20% loot value per level', tr: 'Seviye başına koridor başına +1 ganimet ve +%20 ganimet değeri' } },
      { id: 'smoke', icon: '💨', max: 2, cost: 80, grow: 2.2, name: { en: 'Smoke Bomb', tr: 'Sis Bombası' }, desc: { en: 'Each level: one smoke bomb per run that saves you when you are caught and dazes nearby guards', tr: 'Her seviye: turda bir kez yakalandığında seni kurtaran ve yakındaki bekçileri sersemleten bir sis bombası' } }
    ],
    init, reset, update, draw
  });
})();
