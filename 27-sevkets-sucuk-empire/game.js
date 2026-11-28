/* Şevket's Sucuk Empire / Şevket Sucukları
   An incremental clicker with a run structure. A run is one market day: the sun crosses the sky (150 s, longer with
   upgrades). Tap the giant sucuk on Şevket's mangal for lira, buy producers (each one costs x1.15 more than the last)
   that earn lira every second, and catch golden sucuks for a x7 frenzy or a lucky windfall. The score is a log-scaled
   view of every lira earned that day, so exponential growth still pays a sane number of coins. */
(function () {
  const { W, H, cel, rand, clamp, lerp } = AG;
  const INK = AG.INK, TAU = Math.PI * 2;
  const SCENE_W = 562;                                     // the scene (left) and the shop panel (right)
  const PANEL = { x: 566, y: 6, w: 388, h: 588 };
  const HEAD = { x: 576, y: 14, w: 368, h: 100 };
  const ROW_X = 576, ROW_W = 368, ROW_Y = 124, ROW_H = 54, ROW_STEP = 58.5;
  const SUCUK = { x: 345, y: 428, rx: 136, ry: 52, th: 46 };
  const DAY = 150, EVENING = 45, ESC = 1.15, FRENZY = 7, FRENZY_T = 8;
  const START_PURSE = [0, 50, 150, 400, 1000, 2500];

  const PROD = [
    { id: 'grinder', cost: 15, lps: 2, name: { en: 'Spice Grinder', tr: 'Baharat Değirmeni' } },
    { id: 'apprentice', cost: 100, lps: 10, name: { en: 'Apprentice', tr: 'Çırak' } },
    { id: 'butcher', cost: 800, lps: 65, name: { en: 'Master Butcher', tr: 'Usta Kasap' } },
    { id: 'truck', cost: 7000, lps: 460, name: { en: 'Sucuk Truck', tr: 'Sucuk Kamyonu' } },
    { id: 'smokehouse', cost: 60000, lps: 3100, name: { en: 'Smokehouse', tr: 'Tütsühane' } },
    { id: 'factory', cost: 520000, lps: 21000, name: { en: 'Sucuk Factory', tr: 'Sucuk Fabrikası' } },
    { id: 'franchise', cost: 4.8e6, lps: 150000, name: { en: 'Worldwide Franchise', tr: 'Dünya Şubeleri' } },
    { id: 'station', cost: 4.6e7, lps: 1.15e6, name: { en: 'Sucuk Space Station', tr: 'Sucuk Uzay İstasyonu' } }
  ];

  const L = {
    perSec: { en: 'per second', tr: 'saniyede' },
    tapHint: { en: 'Tap the sucuk!', tr: 'Sucuğa dokun!' },
    buyHint: { en: 'Buy a grinder ▶', tr: 'Değirmen al ▶' },
    holdHint: { en: 'Hold a row to buy many', tr: 'Çok almak için satıra basılı tut' },
    combo: { en: 'COMBO x{n}', tr: 'KOMBO x{n}' },
    frenzy: { en: 'SUCUK FRENZY!', tr: 'SUCUK ÇILGINLIĞI!' },
    frenzySub: { en: 'Everything earns x7 for 8 seconds', tr: '8 saniye her şey x7 kazandırır' },
    lucky: { en: 'LUCKY SUCUK!', tr: 'ŞANSLI SUCUK!' },
    golden: { en: 'Golden sucuk: +1 coin', tr: 'Altın sucuk: +1 altın' },
    coin: { en: '+1 coin', tr: '+1 altın' },
    milestone: { en: '{n} lira earned!', tr: '{n} lira kazanıldı!' },
    newProd: { en: 'NEW: {n}!', tr: 'YENİ: {n}!' },
    wind: { en: 'SECOND WIND!', tr: 'İKİNCİ NEFES!' },
    windSub: { en: 'The evening crowd arrives: +{n} s', tr: 'Akşam kalabalığı geldi: +{n} sn' },
    closed: { en: 'MARKET CLOSED!', tr: 'PAZAR KAPANDI!' },
    closedSub: { en: 'Today you earned {n} lira', tr: 'Bugün {n} lira kazandın' },
    lastSec: { en: 'Sunset soon!', tr: 'Güneş batıyor!' },
    locked: { en: '???', tr: '???' },
    each: { en: '+{n}/s', tr: '+{n}/sn' },
    evening: { en: 'Evening', tr: 'Akşam' }
  };

  let A, fireLoop;
  let tapBase = 1, tapPct = 0.03, dayLen = DAY, disc = 1, evenings = 0, purse = 0;   // from the upgrades in reset()
  let bank, total, own, seen, timeLeft, phase, closeT, closeQuiet = 0, isEvening, eveLen;
  let combo, lastTap, frenzyT, gold, goldNext, nextMile, goldCount;
  let pops, slices, sparks, smoke, bubbles, shake, flash, squash, sevT, msg, rowFlash, rowShake, heldRow, holdT, holdTick;
  let truckT, tapCount, smokeT, tickSec, hintBuy;

  const t = o => A.t(o);
  const fill = (o, n) => t(o).replace('{n}', n);
  const SUF = { en: ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp'], tr: ['', ' Bin', ' Mn', ' Mr', ' Tn', ' Ktr', ' Knt', ' Skt', ' Spt'] };
  function big(n) {
    n = Math.max(0, n);
    const tr = A && A.lang === 'tr';
    if (n < 1000) {
      const d = Math.floor(n * 10) / 10;
      const s = n < 10 && d % 1 > 0 ? d.toFixed(1) : String(Math.floor(n));
      return tr ? s.replace('.', ',') : s;
    }
    const suf = SUF[tr ? 'tr' : 'en'];
    const e = Math.min(suf.length - 1, Math.floor(Math.log10(n) / 3));
    const v = n / Math.pow(10, e * 3);
    const s = v >= 100 ? String(Math.floor(v)) : v >= 10 ? (Math.floor(v * 10) / 10).toFixed(1) : (Math.floor(v * 100) / 100).toFixed(2);
    return (tr ? s.replace('.', ',') : s) + suf[e];
  }
  const scoreOf = tot => Math.floor(10 * Math.pow(Math.log10(1 + tot), 2));

  /* ---------- economy ---------- */
  const baseLps = () => own.reduce((s, n, i) => s + n * PROD[i].lps, 0);
  const fMul = () => (frenzyT > 0 ? FRENZY : 1);
  const comboMul = () => 1 + Math.min(combo, 60) * 0.025;
  const tapValue = () => (tapBase + baseLps() * tapPct) * comboMul() * fMul();
  const costOf = i => Math.ceil(PROD[i].cost * disc * Math.pow(ESC, own[i]));

  function earn(n) {
    bank += n; total += n;
    while (total >= nextMile) {
      A.addCoins(1);
      pops.push({ x: HEAD.x + HEAD.w / 2, y: HEAD.y + HEAD.h + 30, text: fill(L.milestone, big(nextMile)), sub: t(L.coin), life: 1.8, max: 1.8, size: 24, col: '#ffd23f' });
      A.sfx('crystal-ping-1', { vol: 0.45 });
      A.fx('cfxr2-pickup-magic-stars', HEAD.x + HEAD.w / 2, HEAD.y + 46, 160);
      nextMile *= 10;
    }
    for (let i = 0; i < PROD.length; i++) if (!seen[i] && total >= PROD[i].cost * disc * 0.4) seen[i] = true;
  }

  function init(api) {
    A = api;
    fireLoop = api.loop('fire-crackling-short', 0.18);
    api.debug = () => ({ bank, total, own: own.slice(), timeLeft, phase, isEvening, evenings, frenzyT, gold: gold && { x: gold.x, y: gold.y }, goldNext, combo, lps: baseLps() * fMul(), tap: tapValue(), cost: PROD.map((_, i) => costOf(i)), goldCount, rows: { x: ROW_X, y: ROW_Y, w: ROW_W, h: ROW_H, step: ROW_STEP } });
    api.debugSkip = s => { timeLeft = Math.min(timeLeft, s); };   // tests: fast-forward the sun
  }

  function reset(api) {
    // Rule 2: every upgrade is read here, once per run
    const knife = api.lvl('knife');
    tapBase = 1 + knife; tapPct = 0.03 + 0.03 * knife;
    dayLen = DAY + 20 * api.lvl('longday');
    const bulk = api.lvl('bulk');
    disc = 1 - 0.06 * bulk; purse = START_PURSE[bulk] || 0;
    evenings = api.lvl('second');
    bank = purse; total = 0; own = PROD.map(() => 0); seen = PROD.map((_, i) => i === 0);
    timeLeft = dayLen; phase = 'day'; closeT = 0; isEvening = false; eveLen = EVENING;
    combo = 0; lastTap = -9; frenzyT = 0; gold = null; goldNext = rand(12, 18); nextMile = 1000; goldCount = 0;
    pops = []; slices = []; sparks = []; smoke = []; bubbles = []; shake = 0; flash = 0; squash = 0; sevT = 0; msg = null;
    rowFlash = PROD.map(() => 0); rowShake = PROD.map(() => 0); heldRow = -1; holdT = 0; holdTick = 0;
    truckT = 0; tapCount = 0; smokeT = 0; tickSec = 99; hintBuy = false;
    if (purse) for (let i = 0; i < PROD.length; i++) if (PROD[i].cost * disc * 0.4 <= purse) seen[i] = true;
  }

  /* ---------- actions ---------- */
  function sucukPoint(u) {   // a point on the sucuk centreline, u in 0..1 (left end to right end)
    const a = Math.PI - Math.PI * u;
    return { x: SUCUK.x + Math.cos(a) * SUCUK.rx, y: SUCUK.y - Math.sin(a) * SUCUK.ry };
  }

  function tapSucuk(x, y) {
    if (phase === 'closing') return;
    const now = A.time;
    combo = now - lastTap < 0.5 ? combo + 1 : 1;
    lastTap = now; tapCount++;
    const v = tapValue();
    earn(v);
    squash = 1; sevT = 0.28;
    const p = sucukPoint(rand(0.12, 0.88));
    const n = frenzyT > 0 ? 3 : 1 + (combo > 15 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      slices.push({ x: p.x + rand(-10, 10), y: p.y - 10, vx: rand(-260, 260), vy: rand(-620, -420), rot: rand(0, TAU), vr: rand(-14, 14), life: 1.4, r: rand(13, 17) });
    }
    cel.burst(sparks, p.x, p.y - 14, 6, ['#ffd23f', '#fff3b0', '#ff9f1c'], { min: 80, max: 260, rmin: 2, rmax: 5, life: 0.55, g: 500, line: 2 });
    const fx = x < SCENE_W && y > 80 ? x : p.x, fy = x < SCENE_W && y > 80 ? y : p.y - 40;
    pops.push({ x: fx + rand(-14, 14), y: fy - 20, text: '+' + big(v), life: 0.9, max: 0.9, size: frenzyT > 0 ? 34 : 28, col: frenzyT > 0 ? '#ffd23f' : '#ffffff' });
    A.sfx('sfx-cooking-sizzle', { vol: 0.32, max: 280, rate: rand(0.92, 1.12), voices: 3 });
    if (tapCount % 6 === 0) A.fx('cfxr3-hit-fire-a-air', p.x, p.y - 10, 90);
    if (combo > 0 && combo % 25 === 0) {
      A.sfx('item-pickup', { vol: 0.5, rate: 1 + Math.min(0.6, combo / 150) });
      A.fx('cfxr2-pickup-magic-stars', SUCUK.x, SUCUK.y - 90, 150);
      pops.push({ x: SUCUK.x, y: SUCUK.y - 120, text: fill(L.combo, combo) + '!', life: 1.1, max: 1.1, size: 34, col: '#ff9f1c' });
      shake = Math.max(shake, 4);
    }
  }

  function buy(i, quiet) {
    if (phase === 'closing') return false;
    const c = costOf(i);
    if (bank < c) {
      if (!quiet) { rowShake[i] = 0.3; A.sfx('sfx-wood-thud-error', { vol: 0.35, max: 300 }); }
      return false;
    }
    bank -= c; own[i]++; seen[i] = true; rowFlash[i] = 1;
    if (i + 1 < PROD.length) seen[i + 1] = true;
    const ry = ROW_Y + i * ROW_STEP + ROW_H / 2;
    A.sfx('sfx-ui-click', { vol: quiet ? 0.25 : 0.4, voices: 3 });
    if (!quiet || own[i] % 5 === 0) A.sfx('item-pickup', { vol: 0.35, rate: 0.9 + i * 0.07, voices: 3 });
    A.fx('cfxr2-pickup-magic-star', ROW_X + 26, ry, 80);
    cel.burst(sparks, ROW_X + 26, ry, 6, ['#ffd23f', '#ffffff'], { min: 60, max: 180, rmin: 2, rmax: 5, life: 0.5 });
    if (own[i] === 1) {
      msg = { text: fill(L.newProd, t(PROD[i].name)), sub: fill(L.each, big(PROD[i].lps)), t: 1.8, max: 1.8, col: '#7ee0ff' };
      A.sfx('rpg-item-jingle', { vol: 0.4, max: 1400 });
      const s = spotOf(i);
      A.fx('cfxr-magic-poof', s.x, s.y, 150);
    }
    return true;
  }

  function catchGold() {
    const g = gold; gold = null; goldCount++;
    A.addCoins(1);
    A.sfx('trailer-sparkle-flourish', { vol: 0.5, max: 1800 });
    A.sfx('sfx-coin-bag', { vol: 0.45, max: 900 });
    A.fx('cfxr3-hit-magical-stars-rainbow', g.x, g.y, 240);
    A.fx('cfxr4-shiny-treasure-content', g.x, g.y, 180);
    cel.burst(sparks, g.x, g.y, 18, ['#ffd23f', '#fff3b0', '#ffffff', '#ff9f1c'], { min: 120, max: 360, rmin: 3, rmax: 7 });
    shake = Math.max(shake, 6); flash = 0.25;
    if (frenzyT <= 0 && (goldCount === 1 || Math.random() < 0.55)) {
      frenzyT = FRENZY_T;
      msg = { text: t(L.frenzy) + ' x7', sub: t(L.frenzySub), t: 2.2, max: 2.2, col: '#ffd23f' };
      A.sfx('warrior-drums', { vol: 0.35, max: FRENZY_T * 1000 });
    } else {
      const v = Math.max(50, baseLps() * 60 + (tapBase + baseLps() * tapPct) * 25);
      earn(v);
      msg = { text: t(L.lucky), sub: '+' + big(v) + ' ₺', t: 2, max: 2, col: '#ffd23f' };
    }
    pops.push({ x: g.x, y: Math.min(330, g.y + 70), text: t(L.golden), life: 1.4, max: 1.4, size: 24, col: '#ffd23f' });
  }

  function rowAt(x, y) {
    if (x < ROW_X - 4 || x > ROW_X + ROW_W + 4) return -1;
    const i = Math.floor((y - ROW_Y + (ROW_STEP - ROW_H) / 2) / ROW_STEP);
    return i >= 0 && i < PROD.length ? i : -1;
  }

  // Rule 4: one tap or one held finger does everything; the mouse works the same way
  function down(x, y, api) {
    if (phase === 'closing') { closeQuiet = 0; return; }   // still mashing: keep the closing banner up a moment longer
    if (gold && Math.hypot(x - gold.x, y - gold.y) < 62) { catchGold(); return; }
    if (x >= PANEL.x) {
      const i = rowAt(x, y);
      if (i >= 0) { heldRow = i; holdT = 0; holdTick = 0; buy(i, false); }
      return;
    }
    tapSucuk(x, y);
  }
  function up() { heldRow = -1; }
  function keyDown(code) {
    if (code === 'Space' || code === 'Enter') tapSucuk(-1, -1);
    const m = /^(?:Digit|Numpad)([1-8])$/.exec(code);
    if (m) buy(+m[1] - 1, false);
  }

  /* ---------- loop ---------- */
  function update(dt, api) {
    const p = api.pointer;
    // hold a shop row to keep buying
    if (heldRow >= 0) {
      if (!p.down || rowAt(p.x, p.y) !== heldRow) heldRow = -1;
      else {
        holdT += dt;
        if (holdT > 0.42) { holdTick -= dt; if (holdTick <= 0) { holdTick = 0.085; buy(heldRow, true); } }
      }
    }
    if (phase !== 'closing') {
      const lps = baseLps() * fMul();
      if (lps > 0) earn(lps * dt);
      timeLeft -= dt;
      if (frenzyT > 0) frenzyT = Math.max(0, frenzyT - dt);
      if (api.time - lastTap > 0.6) combo = 0;
      // the last seconds of the day tick
      const sec = Math.ceil(timeLeft);
      if (sec <= 5 && sec >= 1 && sec !== tickSec) { tickSec = sec; api.sfx('sfx-ui-click-soft', { vol: 0.4, rate: 1.3 }); if (sec === 5 && !(evenings > 0)) msg = msg || { text: t(L.lastSec), sub: '', t: 1.2, max: 1.2, col: '#ff9f1c' }; }
      if (timeLeft <= 0) {
        if (evenings > 0) {
          // Rule 2 second chance: the market stays open for an evening
          evenings--; isEvening = true; phase = 'evening'; timeLeft = eveLen; tickSec = 99;
          msg = { text: t(L.wind), sub: fill(L.windSub, eveLen), t: 2.6, max: 2.6, col: '#ffb3f0' };
          api.sfx('trailer-sparkle-flourish', { vol: 0.55, max: 2200 });
          api.sfx('level-up', { vol: 0.5 });
          api.sfx('church-bell-1', { vol: 0.3, max: 1800 });
          api.fx('cfxr4-falling-stars', SCENE_W / 2, 110, 620, { hold: 2200 });
          api.fx('cfxr3-hit-magical-stars-rainbow', SCENE_W / 2, 220, 300, { delay: 120 });
          flash = 0.4; shake = Math.max(shake, 6);
        } else {
          phase = 'closing'; closeT = 1.8; closeQuiet = 0; timeLeft = 0; heldRow = -1;
          msg = { text: t(L.closed), sub: fill(L.closedSub, big(total)), t: 1.8, max: 1.8, col: '#ffd23f' };
          api.sfx('church-bell-1', { vol: 0.45, max: 2400 });
          api.fx('cfxr-smoke-poof', SUCUK.x, SUCUK.y - 30, 260);
        }
      }
      // golden sucuk
      if (gold) {
        gold.t += dt;
        if (gold.t > gold.life) {
          A.fx('cfxr-smoke-poof', gold.x, gold.y, 110); gold = null;
        }
      } else {
        goldNext -= dt;
        if (goldNext <= 0 && timeLeft > 4) {
          gold = { x: rand(80, 480), y: rand(140, 290), t: 0, life: 7, ph: rand(0, TAU) };
          goldNext = rand(20, 32);
          api.sfx('magic-chimes', { vol: 0.35, max: 1200 });
        }
      }
      if (!hintBuy && own[0] === 0 && bank >= costOf(0)) hintBuy = true;
    } else {
      closeT -= dt; closeQuiet += dt;
      if (msg) msg.t = Math.max(msg.t, 0.6);
      // the shell starts a new run on a tap 650 ms after game over, so wait until the fingers rest (max ~4 s more)
      if (closeT <= 0 && (closeQuiet > 0.9 || closeT < -4)) { api.setScore(scoreOf(total)); api.end(); return; }
    }
    api.setScore(scoreOf(total));
    fireLoop.set(true, frenzyT > 0 ? 0.42 : 0.2);

    // juice timers
    squash = Math.max(0, squash - dt * 7); sevT = Math.max(0, sevT - dt);
    shake = Math.max(0, shake - dt * 30); flash = Math.max(0, flash - dt * 1.5);
    if (msg) { msg.t -= dt; if (msg.t <= 0) msg = null; }
    for (let i = 0; i < PROD.length; i++) { rowFlash[i] = Math.max(0, rowFlash[i] - dt * 3); rowShake[i] = Math.max(0, rowShake[i] - dt); }
    truckT += dt;
    tickParticles(dt);
  }

  function tickParticles(dt) {
    // smoke from the coals (thicker in a frenzy)
    smokeT -= dt;
    if (smokeT <= 0) {
      smokeT = frenzyT > 0 ? 0.05 : 0.13;
      smoke.push({ x: rand(215, 480), y: 432, vx: rand(-14, 22), vy: rand(-70, -45), r: rand(9, 14), life: rand(1.8, 2.6), max: 2.4 });
    }
    for (let i = smoke.length - 1; i >= 0; i--) {
      const s = smoke[i]; s.life -= dt;
      if (s.life <= 0 || s.y < 40) { smoke.splice(i, 1); continue; }
      s.x += s.vx * dt + Math.sin(s.y * 0.03) * 10 * dt; s.y += s.vy * dt; s.r += 14 * dt;
    }
    if (Math.random() < dt * (frenzyT > 0 ? 18 : 6)) { const p = sucukPoint(rand(0.05, 0.95)); bubbles.push({ x: p.x + rand(-12, 12), y: p.y + rand(-12, 8), life: 0.35, max: 0.35 }); }
    for (let i = bubbles.length - 1; i >= 0; i--) { bubbles[i].life -= dt; if (bubbles[i].life <= 0) bubbles.splice(i, 1); }
    for (let i = slices.length - 1; i >= 0; i--) {
      const s = slices[i]; s.life -= dt; s.vy += 1300 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.rot += s.vr * dt;
      if (s.life <= 0 || s.y > H + 40) slices.splice(i, 1);
    }
    for (let i = pops.length - 1; i >= 0; i--) { const q = pops[i]; q.life -= dt; q.y -= 46 * dt; if (q.life <= 0) pops.splice(i, 1); }
    if (pops.length > 40) pops.splice(0, pops.length - 40);
  }

  /* ---------- art ---------- */
  function fitText(ctx, str, x, y, size, max, color, o) {
    ctx.save(); ctx.font = `${size}px ${AG.FONT}`; const w = ctx.measureText(str).width; ctx.restore();
    cel.text(ctx, str, x, y, w > max ? size * max / w : size, color, o);
  }

  // the little producer icons (shop rows) also stand in the scene, scaled up
  const ICONS = [
    function grinder(ctx) {
      cel.rect(ctx, -11, -6, 22, 25, '#c98a4a', { line: 3, depth: 4 }, 5);
      cel.rect(ctx, -13, -13, 26, 9, '#8b5a2b', { line: 3, depth: 2 }, 3);
      cel.circle(ctx, -4, 4, 2.6, '#d8452f', { line: 0, depth: 0 }); cel.circle(ctx, 4, 10, 2.6, '#d8452f', { line: 0, depth: 0 }); cel.circle(ctx, 3, 0, 2, '#ffd23f', { line: 0, depth: 0 });
      ctx.save(); ctx.translate(0, -13); ctx.rotate(A ? A.time * 4 : 0);
      cel.line(ctx, 0, 0, 12, -6, '#9aa3b8', 3); cel.circle(ctx, 12, -6, 4, '#ff5a5a', { line: 2.5, depth: 0 }); ctx.restore();
    },
    function apprentice(ctx) {
      cel.circle(ctx, 0, 3, 14, '#f2b483', { line: 3, depth: 4 });
      cel.shape(ctx, c => { c.moveTo(-14, -1); c.arc(0, -1, 14, Math.PI, 0); c.closePath(); }, '#3d7bd9', { line: 3, depth: 3 });
      cel.rect(ctx, 2, -4, 16, 5, '#2a5aa8', { line: 3, depth: 0 }, 2);
      cel.circle(ctx, -5, 4, 1.9, INK, { line: 0, depth: 0 }); cel.circle(ctx, 5, 4, 1.9, INK, { line: 0, depth: 0 });
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 8, 5, 0.2, Math.PI - 0.2); ctx.stroke(); ctx.restore();
    },
    function butcher(ctx) {
      ctx.save(); ctx.rotate(-0.35);
      cel.rect(ctx, 6, -4, 16, 7, '#8b5a2b', { line: 3, depth: 2 }, 3);
      cel.shape(ctx, c => { c.moveTo(-18, -14); c.lineTo(8, -14); c.lineTo(8, 8); c.lineTo(-14, 8); c.quadraticCurveTo(-20, -2, -18, -14); c.closePath(); }, '#dfe5ee', { line: 3, depth: 4, shade: '#aab4c4' });
      cel.circle(ctx, -9, -7, 2.6, '#7a6a8a', { line: 2, depth: 0 });
      ctx.restore();
    },
    function truck(ctx) {
      cel.rect(ctx, -20, -9, 27, 19, '#ff5a5a', { line: 3, depth: 4 }, 3);
      cel.rect(ctx, 7, -3, 13, 13, '#ffd23f', { line: 3, depth: 3 }, 3);
      cel.rect(ctx, 11, 0, 6, 5, '#bde7ff', { line: 2, depth: 0 }, 1);
      cel.shape(ctx, c => { c.moveTo(-17, -10); c.quadraticCurveTo(-6, -20, 4, -10); c.lineTo(0, -10); c.quadraticCurveTo(-6, -15, -13, -10); c.closePath(); }, '#b3392f', { line: 2.5, depth: 0 });
      cel.circle(ctx, -11, 11, 5, '#3a3550', { line: 3, depth: 0 }); cel.circle(ctx, 12, 11, 5, '#3a3550', { line: 3, depth: 0 });
    },
    function smokehouse(ctx) {
      cel.rect(ctx, 6, -20, 7, 14, '#7d7d8f', { line: 3, depth: 2 });
      cel.rect(ctx, -15, -4, 30, 21, '#a0673a', { line: 3, depth: 4 });
      cel.poly(ctx, [[-19, -3], [0, -17], [19, -3]], '#7a3b22', { line: 3, depth: 3 });
      cel.rect(ctx, -5, 5, 10, 12, '#4a2a18', { line: 2.5, depth: 0 });
      cel.circle(ctx, 10, -24, 4, '#e6e8ef', { line: 2, depth: 0 }); cel.circle(ctx, 15, -29, 3, '#e6e8ef', { line: 2, depth: 0 });
    },
    function factory(ctx) {
      cel.rect(ctx, 9, -21, 8, 20, '#c0392b', { line: 3, depth: 2 });
      cel.poly(ctx, [[-19, 17], [-19, -4], [-10, -11], [-10, -4], [-1, -11], [-1, -4], [8, -11], [8, -4], [19, -4], [19, 17]], '#9aa3b8', { line: 3, depth: 4 });
      cel.rect(ctx, -14, 3, 7, 6, '#ffe680', { line: 2, depth: 0 }); cel.rect(ctx, -3, 3, 7, 6, '#ffe680', { line: 2, depth: 0 }); cel.rect(ctx, 8, 3, 7, 6, '#ffe680', { line: 2, depth: 0 });
      cel.circle(ctx, 13, -25, 4, '#e6e8ef', { line: 2, depth: 0 });
    },
    function franchise(ctx) {
      cel.circle(ctx, 0, 0, 16, '#4d96ff', { line: 3, depth: 5 });
      cel.shape(ctx, c => { c.moveTo(-10, -6); c.quadraticCurveTo(-2, -14, 4, -6); c.quadraticCurveTo(0, 2, -8, 2); c.closePath(); c.moveTo(4, 4); c.quadraticCurveTo(12, 2, 10, 10); c.quadraticCurveTo(4, 12, 4, 4); c.closePath(); }, '#6bcb77', { line: 2, depth: 0 });
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.beginPath(); ctx.ellipse(0, 2, 22, 7, -0.25, 0.15, Math.PI - 0.15); ctx.stroke();
      ctx.strokeStyle = '#d8452f'; ctx.lineWidth = 3.5; ctx.stroke(); ctx.restore();
    },
    function station(ctx) {
      cel.rect(ctx, -22, -4, 12, 8, '#4d96ff', { line: 2.5, depth: 0 }, 1); cel.rect(ctx, 10, -4, 12, 8, '#4d96ff', { line: 2.5, depth: 0 }, 1);
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.beginPath(); ctx.ellipse(0, 0, 13, 13, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#d8452f'; ctx.lineWidth = 3.5; ctx.stroke(); ctx.restore();
      cel.circle(ctx, 0, 0, 7, '#dfe5ee', { line: 3, depth: 2 });
      cel.circle(ctx, 0, 0, 2.5, '#ffd23f', { line: 0, depth: 0 });
    }
  ];
  function icon(ctx, i, x, y, s) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ICONS[i](ctx); ctx.restore(); }

  // where each producer shows up in the scene (also used for its "new" effect)
  function spotOf(i) {
    return [{ x: 70, y: 520 }, { x: 532, y: 500 }, { x: 95, y: 270 }, { x: 280, y: 335 }, { x: 345, y: 255 }, { x: 225, y: 250 }, { x: 470, y: 225 }, { x: 410, y: 120 }][i];
  }

  function skyColors() {
    if (isEvening) { const k = 1 - timeLeft / eveLen; return [AG.mixHex('#4a2f8f', '#1d1445', k), AG.mixHex('#ff8aa8', '#7a3f9a', k)]; }
    const p = 1 - timeLeft / dayLen;
    if (p < 0.5) { const k = p / 0.5; return [AG.mixHex('#ff9fb0', '#4fb6ff', k), AG.mixHex('#ffe3a8', '#d6f4ff', k)]; }
    const k = (p - 0.5) / 0.5; return [AG.mixHex('#4fb6ff', '#ff6f61', k), AG.mixHex('#d6f4ff', '#ffc36b', k)];
  }

  function drawSun(ctx, api) {
    const p = isEvening ? 1 - timeLeft / eveLen : 1 - timeLeft / dayLen;
    const a = Math.PI - Math.PI * clamp(p, 0, 1);
    const x = 280 + Math.cos(a) * 238, y = 312 - Math.sin(a) * 222;
    // the arc it travels (the day clock)
    ctx.save(); ctx.setLineDash([4, 12]); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(280, 312, 238, 222, 0, Math.PI, TAU); ctx.stroke(); ctx.restore();
    if (isEvening) {
      cel.circle(ctx, x, y, 26, '#fff3c4', { line: 5, depth: 0 });
      cel.circle(ctx, x + 10, y - 6, 22, skyColors()[0], { line: 0, depth: 0 });
      return;
    }
    ctx.save(); ctx.translate(x, y); ctx.rotate(api.time * 0.6);
    for (let i = 0; i < 10; i++) { ctx.rotate(TAU / 10); cel.poly(ctx, [[-6, -34], [0, -48], [6, -34]], '#ffb703', { line: 3, depth: 0 }); }
    ctx.restore();
    cel.circle(ctx, x, y, 30, '#ffd23f', { line: 5, depth: 7, shade: '#f4a300' });
    cel.circle(ctx, x - 9, y - 3, 3, INK, { line: 0, depth: 0 }); cel.circle(ctx, x + 9, y - 3, 3, INK, { line: 0, depth: 0 });
    ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(x, y + 4, 9, 0.25, Math.PI - 0.25); ctx.stroke(); ctx.restore();
    cel.circle(ctx, x - 15, y + 7, 4, '#ff9f8a', { line: 0, depth: 0 }); cel.circle(ctx, x + 15, y + 7, 4, '#ff9f8a', { line: 0, depth: 0 });
  }

  function drawSkyline(ctx, api) {
    const dusk = isEvening ? 0.55 : 0;
    const far = AG.mixHex('#c9b6e8', '#4b3a78', dusk), near = AG.mixHex('#e8c9a0', '#6a4c7c', dusk);
    // distant city: domes and a minaret (original silhouettes)
    cel.rect(ctx, -10, 268, SCENE_W + 20, 60, far, { line: 4, depth: 0 });
    cel.shape(ctx, c => { c.moveTo(130, 272); c.arc(165, 272, 35, Math.PI, 0); c.closePath(); c.moveTo(390, 272); c.arc(415, 272, 25, Math.PI, 0); c.closePath(); }, far, { line: 4, depth: 6 });
    cel.rect(ctx, 506, 190, 12, 84, far, { line: 4, depth: 3 });
    cel.poly(ctx, [[502, 192], [512, 166], [522, 192]], far, { line: 4, depth: 0 });
    cel.rect(ctx, 500, 214, 24, 6, far, { line: 3, depth: 0 });
    // owned big producers on the skyline
    if (own[5] > 0) { icon(ctx, 5, 225, 262, 2.6); smokePuffs(ctx, 260, 196, api, 1); }
    if (own[4] > 0) { icon(ctx, 4, 345, 268, 2.2); smokePuffs(ctx, 370, 210, api, 0.5); }
    if (own[6] > 0) {
      cel.line(ctx, 470, 300, 470, 250, '#8a8fa8', 6);
      ctx.save(); ctx.translate(470, 222); ctx.rotate(Math.sin(api.time) * 0.06); ctx.scale(2, 2); ICONS[6](ctx); ctx.restore();
    }
    // nearer houses
    const hs = [[0, 70, 46], [60, 60, 32], [150, 80, 40], [255, 70, 28], [345, 66, 38], [430, 76, 30], [496, 70, 44]];
    for (const [x, w, h] of hs) {
      cel.rect(ctx, x, 322 - h, w, h + 8, near, { line: 4, depth: 5 });
      cel.poly(ctx, [[x - 4, 324 - h], [x + w / 2, 304 - h], [x + w + 4, 324 - h]], AG.mixHex('#d8452f', '#5a2a4a', dusk), { line: 4, depth: 3 });
      cel.rect(ctx, x + w / 2 - 7, 332 - h, 14, 12, isEvening ? '#ffe680' : '#8fd3ff', { line: 3, depth: 0 }, 2);
    }
  }
  function smokePuffs(ctx, x, y, api, k) {
    for (let i = 0; i < 3; i++) {
      const ph = (api.time * 0.5 * (0.7 + k * 0.6) + i / 3) % 1;
      ctx.save(); ctx.globalAlpha = 0.85 * (1 - ph);
      cel.circle(ctx, x + ph * 30 + Math.sin(ph * 6) * 4, y - ph * 70, 8 + ph * 14, '#eef0f5', { line: 3, depth: 0 });
      ctx.restore();
    }
  }

  function drawStreet(ctx, api) {
    const dusk = isEvening ? 0.5 : 0;
    cel.rect(ctx, -10, 330, SCENE_W + 20, 290, AG.mixHex('#e2c294', '#7c5f7a', dusk), { line: 5, depth: 0 });
    ctx.save(); ctx.fillStyle = AG.mixHex('#cfa974', '#664c68', dusk);
    for (let r = 0; r < 6; r++) for (let c = 0; c < 9; c++) {
      const x = c * 66 + (r % 2) * 33 + 6, y = 350 + r * 44;
      ctx.beginPath(); ctx.ellipse(x, y, 24, 10, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
    // sucuk trucks drive by once you own one
    if (own[3] > 0) {
      const period = Math.max(2.4, 7 - own[3] * 0.25), k = (truckT % period) / period;
      const x = lerp(-80, SCENE_W + 80, k), bob = Math.sin(api.time * 14) * 1.5;
      icon(ctx, 3, x, 344 + bob, 1.8);
    }
  }

  function drawRack(ctx, api) {   // master butchers hang sucuk rings on a wooden rack
    if (own[2] <= 0) return;
    cel.line(ctx, 26, 330, 26, 222, '#8b5a2b', 8); cel.line(ctx, 168, 330, 168, 222, '#8b5a2b', 8);
    cel.line(ctx, 18, 226, 176, 226, '#a0673a', 8);
    const n = Math.min(6, own[2]);
    for (let i = 0; i < n; i++) {
      const x = 42 + i * 24, sw = Math.sin(api.time * 2 + i) * 0.08;
      ctx.save(); ctx.translate(x, 230); ctx.rotate(sw);
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 8); ctx.stroke(); ctx.restore();
      cel.shape(ctx, c => { c.moveTo(-9, 8); c.lineTo(-9, 40); c.arc(0, 40, 9, Math.PI, 0, true); c.lineTo(9, 8); c.closePath(); }, '#b3392f', { line: 3, depth: 3 });
      ctx.restore();
    }
    if (own[2] > 6) cel.text(ctx, '×' + own[2], 97, 300, 22, '#ffffff');
  }

  function drawSevket(ctx, api) {
    const x = 108, bob = Math.sin(api.time * 3) * 2;
    const cheer = phase === 'closing' || frenzyT > 0;
    const yb = 430 + bob;
    // legs and body
    cel.rect(ctx, x - 34, yb + 40, 26, 70, '#3a3550', { line: 5, depth: 4 }, 8);
    cel.rect(ctx, x + 8, yb + 40, 26, 70, '#3a3550', { line: 5, depth: 4 }, 8);
    cel.ellipse(ctx, x, yb, 62, 72, 0, '#3d7bd9', { line: 5, depth: 9 });
    cel.shape(ctx, c => { c.moveTo(x - 40, yb - 34); c.lineTo(x + 40, yb - 34); c.lineTo(x + 46, yb + 66); c.quadraticCurveTo(x, yb + 80, x - 46, yb + 66); c.closePath(); }, '#ffffff', { line: 5, depth: 7, shade: '#d6dbe8' });
    cel.rect(ctx, x - 16, yb + 4, 32, 22, '#f0f2f7', { line: 3, depth: 0 }, 6);    // apron pocket
    cel.circle(ctx, x - 6, yb + 15, 4, '#d8452f', { line: 2, depth: 0 }); cel.circle(ctx, x + 6, yb + 15, 4, '#d8452f', { line: 2, depth: 0 });
    // left arm: waves when cheering
    const wave = cheer ? Math.sin(api.time * 12) * 0.5 : 0;
    ctx.save(); ctx.translate(x - 52, yb - 30); ctx.rotate(cheer ? -2.3 + wave : 0.35);
    cel.rect(ctx, -11, 0, 22, 56, '#3d7bd9', { line: 5, depth: 4 }, 10);
    cel.circle(ctx, 0, 60, 13, '#f2b483', { line: 4, depth: 3 });
    ctx.restore();
    // head
    const hy = yb - 98;
    cel.circle(ctx, x, hy, 44, '#f2b483', { line: 5, depth: 8, shade: '#d9946a' });
    cel.circle(ctx, x - 44, hy + 4, 10, '#f2b483', { line: 4, depth: 3 }); cel.circle(ctx, x + 44, hy + 4, 10, '#f2b483', { line: 4, depth: 3 });
    // chef cap
    // the puffy top: one union outline (all strokes first, then all fills), then a soft shade
    const puffs = [[x - 22, hy - 52, 20], [x + 2, hy - 62, 24], [x + 24, hy - 50, 19]];
    ctx.save();
    ctx.beginPath(); for (const [px, py, pr] of puffs) cel.circlePath(ctx, px, py, pr);
    ctx.lineWidth = 10; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.clip(); ctx.fillStyle = '#d6dbe8';
    ctx.beginPath(); ctx.rect(x - 50, hy - 46, 100, 30); ctx.fill();
    ctx.restore();
    cel.shape(ctx, c => { c.moveTo(x - 40, hy - 22); c.lineTo(x + 40, hy - 22); c.lineTo(x + 36, hy - 40); c.lineTo(x - 36, hy - 40); c.closePath(); }, '#ffffff', { line: 5, depth: 4, shade: '#d6dbe8' });
    cel.rect(ctx, x - 40, hy - 26, 80, 8, '#d8452f', { line: 3, depth: 0 }, 3);
    // eyes, brows, nose, big moustache
    const blink = (api.time % 3.4) < 0.12;
    if (blink) { cel.line(ctx, x - 22, hy - 4, x - 10, hy - 4, INK, 1); cel.line(ctx, x + 10, hy - 4, x + 22, hy - 4, INK, 1); }
    else {
      cel.circle(ctx, x - 16, hy - 4, 7, '#ffffff', { line: 3, depth: 0 }); cel.circle(ctx, x + 16, hy - 4, 7, '#ffffff', { line: 3, depth: 0 });
      cel.circle(ctx, x - 14, hy - 3, 3.4, INK, { line: 0, depth: 0 }); cel.circle(ctx, x + 18, hy - 3, 3.4, INK, { line: 0, depth: 0 });
    }
    cel.rect(ctx, x - 27, hy - 19, 20, 6, '#3b2416', { line: 2, depth: 0 }, 3); cel.rect(ctx, x + 7, hy - 19, 20, 6, '#3b2416', { line: 2, depth: 0 }, 3);
    cel.ellipse(ctx, x, hy + 8, 9, 11, 0, '#e8946a', { line: 4, depth: 3 });
    const mw = Math.sin(api.time * 6) * (sevT > 0 || cheer ? 4 : 1.2);
    cel.shape(ctx, c => {
      c.moveTo(x, hy + 14);
      c.bezierCurveTo(x - 18, hy + 8, x - 34, hy + 14, x - 42, hy + 4 + mw);
      c.bezierCurveTo(x - 44, hy + 22, x - 22, hy + 32, x, hy + 22);
      c.bezierCurveTo(x + 22, hy + 32, x + 44, hy + 22, x + 42, hy + 4 - mw);
      c.bezierCurveTo(x + 34, hy + 14, x + 18, hy + 8, x, hy + 14); c.closePath();
    }, '#3b2416', { line: 4, depth: 0 });
    // smile
    ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, hy + 26, cheer ? 10 : 7, 0.3, Math.PI - 0.3); ctx.stroke(); ctx.restore();
    // right arm with tongs reaching the sucuk; it flips when you tap
    const lift = sevT > 0 ? Math.sin((0.28 - sevT) / 0.28 * Math.PI) : 0;
    ctx.save(); ctx.translate(x + 50, yb - 28); ctx.rotate(-1.05 - lift * 0.45);
    cel.rect(ctx, -11, 0, 22, 60, '#3d7bd9', { line: 5, depth: 4 }, 10);
    cel.circle(ctx, 0, 64, 13, '#f2b483', { line: 4, depth: 3 });
    cel.line(ctx, -3, 66, -8, 130, '#c8d0de', 4); cel.line(ctx, 3, 66, 9, 130, '#c8d0de', 4);
    ctx.restore();
  }

  function sucukPath(c, s) {
    const n = 30, out = [], inn = [];
    for (let i = 0; i <= n; i++) {
      const a = Math.PI - Math.PI * i / n;
      const x = SUCUK.x + Math.cos(a) * SUCUK.rx, y = SUCUK.y - Math.sin(a) * SUCUK.ry;
      let nx = Math.cos(a) / SUCUK.rx, ny = -Math.sin(a) / SUCUK.ry; const l = Math.hypot(nx, ny); nx /= l; ny /= l;
      out.push([x + nx * s, y + ny * s]); inn.push([x - nx * s, y - ny * s]);
    }
    c.moveTo(out[0][0], out[0][1]);
    for (const p of out) c.lineTo(p[0], p[1]);
    c.arc(SUCUK.x + SUCUK.rx, SUCUK.y, s, 0, Math.PI, false);
    for (let i = n; i >= 0; i--) c.lineTo(inn[i][0], inn[i][1]);
    c.arc(SUCUK.x - SUCUK.rx, SUCUK.y, s, 0, Math.PI, false);
    c.closePath();
  }
  const SPECKS = Array.from({ length: 26 }, (_, i) => ({ u: (i + 0.5) / 26, o: ((i * 7) % 5 - 2) / 2.6, r: 2 + (i % 3) }));

  function drawMangal(ctx, api) {
    const hot = frenzyT > 0 ? 1 : 0;
    // legs
    cel.line(ctx, 212, 500, 204, 588, '#4a4a5a', 9); cel.line(ctx, 478, 500, 486, 588, '#4a4a5a', 9);
    cel.line(ctx, 345, 500, 345, 588, '#4a4a5a', 9);
    // coals
    cel.rect(ctx, 192, 440, 306, 20, '#2b2238', { line: 5, depth: 0 }, 4);
    for (let i = 0; i < 15; i++) {
      const fl = 0.5 + 0.5 * Math.sin(api.time * (5 + i % 4) + i * 1.7);
      cel.circle(ctx, 205 + i * 20.5, 446, 10, AG.mixHex('#ff4d2e', '#ffd23f', fl * (0.4 + hot * 0.6)), { line: 3, depth: 3 });
    }
    // frenzy flames lick up from the coals
    if (hot) for (let i = 0; i < 8; i++) {
      const fh = 30 + 18 * Math.sin(api.time * 13 + i * 2.1);
      cel.poly(ctx, [[208 + i * 38, 444], [226 + i * 38, 444 - fh], [244 + i * 38, 444]], i % 2 ? '#ffb703' : '#ff7a2f', { line: 3, depth: 0 });
    }
    // grill body
    cel.rect(ctx, 186, 456, 318, 50, '#5c5c70', { line: 5, depth: 8 }, 6);
    for (let i = 0; i < 6; i++) cel.circle(ctx, 222 + i * 50, 481, 7, '#3a3550', { line: 3, depth: 0 });
    cel.rect(ctx, 176, 450, 338, 12, '#7d7d8f', { line: 4, depth: 3 }, 4);
  }

  function drawSucuk(ctx, api) {
    const k = squash;
    ctx.save();
    ctx.translate(SUCUK.x, SUCUK.y + 20); ctx.scale(1 + 0.07 * k, 1 - 0.09 * k); ctx.translate(-SUCUK.x, -SUCUK.y - 20);
    if (frenzyT > 0) {   // golden glow in a frenzy
      ctx.save(); ctx.globalAlpha = 0.35 + 0.15 * Math.sin(api.time * 10);
      cel.shape(ctx, c => sucukPath(c, SUCUK.th / 2 + 14), '#ffd23f', { line: 0, depth: 0 }); ctx.restore();
    }
    cel.shape(ctx, c => sucukPath(c, SUCUK.th / 2), '#b3392f', { line: 6, depth: 10, shade: '#7e2420' });
    ctx.save(); ctx.beginPath(); sucukPath(ctx, SUCUK.th / 2); ctx.clip();
    // fat specks
    for (const s of SPECKS) {
      const p = sucukPoint(s.u);
      ctx.fillStyle = '#f6d2c0'; ctx.beginPath(); ctx.ellipse(p.x + s.o * 10, p.y + s.o * 8, s.r, s.r * 0.8, 0, 0, TAU); ctx.fill();
    }
    // grill marks
    ctx.strokeStyle = '#4a1410'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let i = 1; i < 9; i++) {
      const p = sucukPoint(i / 9);
      ctx.beginPath(); ctx.moveTo(p.x - 14, p.y - 18); ctx.lineTo(p.x + 10, p.y + 18); ctx.stroke();
    }
    ctx.restore();
    // shine along the top
    ctx.save(); ctx.globalAlpha = 0.5; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(SUCUK.x, SUCUK.y, SUCUK.rx - 2, SUCUK.ry + 12, 0, Math.PI * 1.22, Math.PI * 1.45); ctx.stroke(); ctx.restore();
    // twine ties at both ends
    for (const u of [0.04, 0.96]) { const p = sucukPoint(u); cel.rect(ctx, p.x - 16, p.y + 14, 32, 7, '#e9d3a0', { line: 3, depth: 0 }, 3); }
    ctx.restore();
    // grease bubbles popping on top
    for (const b of bubbles) {
      const q = 1 - b.life / b.max;
      ctx.save(); ctx.globalAlpha = 1 - q;
      cel.circle(ctx, b.x, b.y - q * 8, 2 + q * 5, '#fff3b0', { line: 2, depth: 0 });
      ctx.restore();
    }
  }

  function drawCrate(ctx, api) {   // spice grinders sit on the crate in front of Şevket
    cel.rect(ctx, 4, 512, 182, 92, '#c98a4a', { line: 5, depth: 8 }, 6);
    cel.line(ctx, 14, 546, 176, 546, '#a0673a', 3); cel.line(ctx, 14, 576, 176, 576, '#a0673a', 3);
    const n = Math.min(5, own[0]);
    for (let i = 0; i < n; i++) icon(ctx, 0, 28 + i * 33, 494, 1.15);
    if (own[0] > 5) cel.text(ctx, '×' + own[0], 95, 562, 26, '#ffffff');
    else if (own[0] === 0) cel.text(ctx, '₺', 95, 560, 34, '#ffd23f');
  }

  function drawApprentice(ctx, api) {   // an apprentice fans the coals
    if (own[1] <= 0) return;
    const x = 532, y = 500, fan = Math.sin(api.time * (8 + Math.min(10, own[1]))) * 0.6;
    cel.rect(ctx, x - 18, y + 30, 14, 52, '#3a3550', { line: 4, depth: 3 }, 6); cel.rect(ctx, x + 4, y + 30, 14, 52, '#3a3550', { line: 4, depth: 3 }, 6);
    cel.ellipse(ctx, x, y + 12, 26, 32, 0, '#ff9f1c', { line: 4, depth: 6 });
    ctx.save(); ctx.translate(x - 20, y); ctx.rotate(-0.9 + fan);
    cel.rect(ctx, -6, 0, 12, 34, '#ff9f1c', { line: 4, depth: 2 }, 6);
    cel.shape(ctx, c => { c.moveTo(0, 34); c.arc(0, 34, 26, Math.PI * 0.35, Math.PI * 0.85); c.closePath(); }, '#ffd23f', { line: 4, depth: 3 });
    ctx.restore();
    icon(ctx, 1, x, y - 34, 1.7);
    if (own[1] > 1) {
      cel.circle(ctx, x + 22, y - 60, 15, '#ff5a8a', { line: 3, depth: 3 });
      fitText(ctx, '×' + own[1], x + 22, y - 60, 15, 26, '#ffffff', { line: 3 });
    }
  }

  function drawStation(ctx, api) {
    if (own[7] <= 0) return;
    const x = 410 + Math.cos(api.time * 0.4) * 16, y = 120 + Math.sin(api.time * 0.4) * 8;
    ctx.save(); ctx.translate(x, y); ctx.rotate(api.time * 0.3); ctx.scale(2.1, 2.1); ICONS[7](ctx); ctx.restore();
  }

  function drawLights(ctx, api) {   // evening string lights
    ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 196); ctx.quadraticCurveTo(SCENE_W / 2, 262, SCENE_W, 196); ctx.stroke(); ctx.restore();
    const cols = ['#ffd23f', '#ff5a8a', '#7ee0ff', '#8be86b'];
    for (let i = 1; i < 14; i++) {
      const u = i / 14, x = u * SCENE_W, y = lerp(lerp(196, 229, u), lerp(229, 196, u), u) + 8;
      const on = 0.6 + 0.4 * Math.sin(api.time * 4 + i);
      ctx.save(); ctx.globalAlpha = 0.35 * on; ctx.fillStyle = cols[i % 4]; ctx.beginPath(); ctx.arc(x, y, 16, 0, TAU); ctx.fill(); ctx.restore();
      cel.circle(ctx, x, y, 7, cols[i % 4], { line: 3, depth: 2 });
    }
  }

  function drawGold(ctx, api) {
    if (!gold) return;
    const g = gold, k = g.t / g.life;
    const y = g.y + Math.sin(api.time * 3 + g.ph) * 8;
    g.drawY = y;
    const blinkOut = k > 0.75 && Math.floor(api.time * 10) % 2 === 0;
    const pop = Math.min(1, g.t * 4);
    ctx.save(); ctx.translate(g.x, y); ctx.scale(pop, pop);
    ctx.save(); ctx.globalAlpha = 0.45 + 0.2 * Math.sin(api.time * 8);
    ctx.rotate(api.time * 1.2);
    for (let i = 0; i < 8; i++) { ctx.rotate(TAU / 8); cel.poly(ctx, [[-7, -34], [0, -62], [7, -34]], '#fff3b0', { line: 0, depth: 0 }); }
    ctx.restore();
    if (!blinkOut) {
      ctx.rotate(Math.sin(api.time * 4) * 0.25);
      cel.shape(ctx, c => { c.moveTo(-34, 10); c.arc(0, 10, 34, Math.PI, 0); c.lineTo(20, 10); c.arc(0, 10, 20, 0, Math.PI, true); c.closePath(); }, '#ffd23f', { line: 5, depth: 7, shade: '#e0a400' });
      cel.circle(ctx, -27, 12, 8, '#ffd23f', { line: 4, depth: 0 }); cel.circle(ctx, 27, 12, 8, '#ffd23f', { line: 4, depth: 0 });
      cel.gloss(ctx, -12, -14, 9, 4, 0.8);
    }
    ctx.restore();
    if (Math.random() < 0.3) sparks.push({ x: g.x + rand(-34, 34), y: y + rand(-30, 20), vx: 0, vy: -40, life: 0.5, max: 0.5, r: rand(2, 4), color: '#ffffff', line: 2 });
  }

  function drawSlices(ctx) {
    for (const s of slices) {
      const sq = Math.abs(Math.cos(s.rot));
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot * 0.3);
      cel.ellipse(ctx, 0, 0, s.r, Math.max(3, s.r * sq), 0, '#b3392f', { line: 3, depth: 0 });
      if (sq > 0.4) {
        cel.ellipse(ctx, 0, 0, s.r * 0.72, s.r * 0.72 * sq, 0, '#d9574a', { line: 0, depth: 0 });
        ctx.fillStyle = '#f6d2c0';
        for (const [dx, dy] of [[-4, -2], [3, 3], [2, -5], [-2, 5]]) { ctx.beginPath(); ctx.arc(dx, dy * sq, 1.8, 0, TAU); ctx.fill(); }
      }
      ctx.restore();
    }
  }

  function drawSmoke(ctx) {
    for (const s of smoke) {
      ctx.save(); ctx.globalAlpha = 0.6 * Math.min(1, s.life / s.max * 1.4);
      cel.circle(ctx, s.x, s.y, s.r, '#eef0f5', { line: 3, depth: 0 });
      ctx.restore();
    }
  }

  function drawPanel(ctx, api) {
    cel.rect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, '#7a4a2a', { line: 5, depth: 0 }, 16);
    ctx.save(); ctx.strokeStyle = 'rgba(0,0,0,0.15)'; ctx.lineWidth = 3;
    for (let y = 40; y < 594; y += 46) { ctx.beginPath(); ctx.moveTo(PANEL.x + 10, y); ctx.lineTo(PANEL.x + PANEL.w - 10, y + 6); ctx.stroke(); }
    ctx.restore();
    // header: the day's bank and its rate
    const fz = frenzyT > 0;
    cel.rect(ctx, HEAD.x, HEAD.y, HEAD.w, HEAD.h, fz ? '#fff1a8' : '#fff6e0', { line: 4, depth: 6 }, 14);
    fitText(ctx, '₺ ' + big(bank), HEAD.x + HEAD.w / 2, HEAD.y + 38, 42, HEAD.w - 30, fz ? '#ff9f1c' : '#ffd23f');
    const lps = baseLps() * fMul();
    fitText(ctx, `+${big(lps)} ₺ ${t(L.perSec)}`, HEAD.x + HEAD.w / 2, HEAD.y + 78, 22, HEAD.w - (fz ? 110 : 30), fz ? '#ff5a2e' : '#ffffff');
    if (fz) {
      const s = 1 + 0.12 * Math.sin(api.time * 14);
      ctx.save(); ctx.translate(HEAD.x + HEAD.w - 34, HEAD.y + 78); ctx.scale(s, s);
      cel.star(ctx, 0, 0, 30, 20, 8, '#ff5a2e', { line: 3, depth: 0 });
      cel.text(ctx, 'x7', 0, 1, 22, '#ffffff', { line: 4 }); ctx.restore();
    }
    // the producer rows
    for (let i = 0; i < PROD.length; i++) {
      const c = costOf(i), can = bank >= c, show = seen[i] || own[i] > 0;
      const pressed = heldRow === i && api.pointer.down;
      const sx = rowShake[i] > 0 ? Math.sin(rowShake[i] * 60) * 5 : 0;
      const x = ROW_X + sx, y = ROW_Y + i * ROW_STEP + (pressed ? 2 : 0);
      const base = !show ? '#a8937a' : can ? '#fff6e0' : '#e3d3b8';
      cel.rect(ctx, x, y, ROW_W, ROW_H, rowFlash[i] > 0 ? AG.mixHex('#fff6e0', '#ffe680', rowFlash[i]) : base, { line: 4, depth: pressed ? 2 : 5 }, 12);
      // affordability bar
      if (show && !can) { const f = clamp(bank / c, 0, 1); cel.rect(ctx, x + 60, y + ROW_H - 10, (ROW_W - 72) * f, 5, '#ffb703', { line: 0, depth: 0 }, 3); }
      cel.rect(ctx, x + 6, y + 5, 44, 44, show ? (can ? '#ffe9b0' : '#d8c4a2') : '#8f7b63', { line: 3, depth: 3 }, 10);
      if (show) {
        if (!can) { ctx.save(); ctx.globalAlpha = 0.75; }
        icon(ctx, i, x + 28, y + 28, 0.95);
        if (!can) ctx.restore();
      } else cel.text(ctx, '?', x + 28, y + 28, 28, '#ffffff');
      fitText(ctx, show ? t(PROD[i].name) : t(L.locked), x + 60, y + 17, 21, 230, show ? '#ffffff' : '#d8c8b0', { align: 'left' });
      const line2 = `₺${big(c)}` + (show ? '  ·  ' + fill(L.each, big(PROD[i].lps)) : '');
      fitText(ctx, line2, x + 60, y + 38, 17, 236, can ? '#7be08a' : '#ff8a7a', { align: 'left', line: 4 });
      if (own[i] > 0) {
        const s = 1 + rowFlash[i] * 0.35;
        ctx.save(); ctx.translate(x + ROW_W - 34, y + ROW_H / 2); ctx.scale(s, s);
        fitText(ctx, String(own[i]), 0, 0, 30, 54, '#ffd23f');
        ctx.restore();
      }
    }
  }

  function drawTimer(ctx, api) {
    const sec = Math.max(0, Math.ceil(timeLeft));
    const str = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    const low = sec <= 10 && phase !== 'closing';
    const k = low ? 1 + 0.1 * Math.max(0, Math.sin(api.time * 10)) : 1;
    ctx.save(); ctx.translate(500, 38); ctx.scale(k, k);
    cel.rect(ctx, -52, -24, 104, 48, isEvening ? '#6b4fbf' : '#ffffff', { line: 4, depth: 5 }, 22);
    cel.circle(ctx, -32, 0, 12, isEvening ? '#fff3c4' : '#ffd23f', { line: 3, depth: 0 });
    cel.text(ctx, str, 12, 1, 26, low ? '#ff5a5a' : isEvening ? '#fff3c4' : '#ffb703');
    ctx.restore();
  }

  function draw(ctx, api) {
    ctx.save();
    if (shake > 0.5) ctx.translate(rand(-shake, shake), rand(-shake, shake));
    const [top, bot] = skyColors();
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, SCENE_W + 4, H); ctx.clip();
    const g = ctx.createLinearGradient(0, 0, 0, 340); g.addColorStop(0, top); g.addColorStop(1, bot);
    ctx.fillStyle = g; ctx.fillRect(0, 0, SCENE_W + 4, H);
    if (!isEvening) { cel.cloud(ctx, (api.time * 9) % 700 - 90, 150, 0.55, '#ffffff'); cel.cloud(ctx, (api.time * 6 + 380) % 700 - 90, 96, 0.4, '#ffffff'); }
    drawSun(ctx, api);
    drawStation(ctx, api);
    drawSkyline(ctx, api);
    if (isEvening) drawLights(ctx, api);
    drawStreet(ctx, api);
    drawRack(ctx, api);
    drawSmoke(ctx);
    drawSevket(ctx, api);
    drawMangal(ctx, api);
    drawSucuk(ctx, api);
    drawApprentice(ctx, api);
    drawCrate(ctx, api);
    drawGold(ctx, api);
    drawSlices(ctx);
    if (frenzyT > 0) { ctx.save(); ctx.globalAlpha = 0.12 + 0.06 * Math.sin(api.time * 12); ctx.fillStyle = '#ffd23f'; ctx.fillRect(0, 0, SCENE_W, H); ctx.restore(); }
    ctx.restore();
    drawPanel(ctx, api);
    cel.particles(ctx, sparks, 1 / 60);
    if (api.state !== 'menu') {
      drawTimer(ctx, api);
      // hints for the first day
      const bobY = Math.sin(api.time * 5) * 6;
      if (total < 12 && phase === 'day') cel.text(ctx, t(L.tapHint), SUCUK.x, 312 + bobY, 30, '#ffd23f');
      else if (hintBuy && own[0] === 0) fitText(ctx, t(L.buyHint), 440, ROW_Y + 27 + bobY * 0.5, 26, 230, '#ffd23f');
      else if (own[0] > 0 && own[0] < 3 && total < 400) fitText(ctx, t(L.holdHint), 300, 312 + bobY, 22, 380, '#ffffff');
      if (combo >= 5) {
        const s = 1 + Math.min(0.4, combo / 120);
        cel.text(ctx, fill(L.combo, combo), SUCUK.x, 360 - Math.min(20, combo / 3), 24 * s, combo >= 25 ? '#ff9f1c' : '#ffffff');
      }
    }
    for (const q of pops) {
      const k = q.life / q.max;
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 2.5);
      const s = q.size * (k > 0.85 ? 1 + (k - 0.85) * 3 : 1);
      if (q.x > PANEL.x) fitText(ctx, q.text, q.x, q.y, s, 350, q.col); else cel.text(ctx, q.text, q.x, q.y, s, q.col);
      if (q.sub) cel.text(ctx, q.sub, q.x, q.y + s * 0.95, s * 0.8, '#ffffff');
      ctx.restore();
    }
    if (msg) {
      const k = msg.t / msg.max, sc = k > 0.85 ? 1 + (k - 0.85) * 4 : 1;
      ctx.save(); ctx.globalAlpha = Math.min(1, msg.t * 3); ctx.translate(SCENE_W / 2, 200); ctx.scale(sc, sc);
      fitText(ctx, msg.text, 0, 0, 44, SCENE_W - 30, msg.col);
      if (msg.sub) fitText(ctx, msg.sub, 0, 44, 24, SCENE_W - 40, '#ffffff');
      ctx.restore();
    }
    if (flash > 0) { ctx.save(); ctx.globalAlpha = flash; ctx.fillStyle = '#fff8d8'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    ctx.restore();
  }

  AG.create({
    id: 'sucuk',
    title: { en: "Şevket's Sucuk Empire", tr: 'Şevket Sucukları' },
    help: {
      en: "Tap the giant sizzling sucuk on Şevket's mangal to earn lira, then spend it on spice grinders, apprentices, butchers, trucks and factories that earn lira every second.\nCatch the golden sucuk for a x7 frenzy or a lucky windfall. Your score grows with every lira you earn before the sun sets.",
      tr: 'Şevket\'in mangalındaki dev, cızır cızır sucuğa dokunarak lira kazan; sonra parayı her saniye lira getiren baharat değirmenlerine, çıraklara, kasaplara, kamyonlara ve fabrikalara yatır.\nx7 çılgınlık ya da şanslı bir vurgun için altın sucuğu yakala. Güneş batmadan kazandığın her lira skorunu büyütür.'
    },
    controls: {
      en: 'Tap the sucuk to earn lira · Tap a shop row to buy, hold it to buy many · Tap golden sucuks · Space taps, 1-8 buy',
      tr: 'Lira için sucuğa dokun · Almak için dükkân satırına dokun, çok almak için basılı tut · Altın sucuklara dokun · Boşluk dokunur, 1-8 satın alır'
    },
    ambient: ['tavern-crowd-1', 0.08],
    coinRate: 0.08,
    mastery: 1400,
    upgrades: [
      { id: 'knife', icon: '🔪', max: 5, cost: 30, name: { en: 'Sharper Knife', tr: 'Keskin Bıçak' }, desc: { en: '+1 lira per tap, and each tap earns +3% of your lira/s per level', tr: 'Seviye başına dokunuş başına +1 lira ve her dokunuşta lira/sn\'nin +%3\'ü' } },
      { id: 'longday', icon: '☀️', max: 4, cost: 40, name: { en: 'Longer Market Day', tr: 'Uzun Pazar Günü' }, desc: { en: '+20 s of daylight per level', tr: 'Seviye başına +20 sn gün ışığı' } },
      { id: 'bulk', icon: '🧾', max: 5, cost: 35, name: { en: 'Wholesale Deals', tr: 'Toptan Pazarlık' }, desc: { en: 'Producers 6% cheaper and a bigger starting purse per level', tr: 'Seviye başına üreticiler %6 ucuz ve daha dolu başlangıç kesesi' } },
      { id: 'second', icon: '🌅', max: 2, cost: 80, grow: 2.2, name: { en: 'Second Wind', tr: 'İkinci Nefes' }, desc: { en: 'When the sun sets, the market stays open for a +45 s evening (once per level)', tr: 'Güneş batınca pazar +45 sn akşam boyunca açık kalır (seviye başına bir kez)' } }
    ],
    init, reset, update, draw, down, up, keyDown
  });
})();
