/* Sketchbook Sledder / Çizgi Kızağı
   Draw pencil tracks on a long sketchbook page (it scrolls to the right), then tap RIDE! and a cheerful sledder slides
   down them on real physics. The sled is a circle pushed out of one-sided segments (12 substeps a frame): each stroke's
   snowy side is its riding side, and a stroke never catches the sled on its own far-away parts, so drawn loops work.
   A run is 3 pages with one ride each; two crashes end it early. */
(function () {
  const { W, H, cel, rand, clamp, lerp } = AG;
  const INK = AG.INK;
  const G = 900, SUB = 12, R = 11, LH = 3.5, RR = R + LH, VMAX = 1600, NEAR = 9, CELL = 128, FRICTION = 0.04;
  const DRAW_TOP = 76, DRAW_BOT = 500, PAGES = 3, SNAP = 30, STEP = 9;
  const BTN_UNDO = { x: 16, y: 518, w: 134, h: 68 };
  const BTN_ERASE = { x: 158, y: 518, w: 142, h: 68 };
  const BTN_RIDE = { x: W - 198, y: 512, w: 182, h: 76 };
  const MAP = { x: 314, y: 528, w: 432, h: 56 };
  const ARROW_L = { x: 46, y: 300, r: 38 }, ARROW_R = { x: W - 46, y: 300, r: 38 };
  const TAU = Math.PI * 2;

  const L = {
    ride: { en: 'RIDE!', tr: 'KAY!' },
    undo: { en: 'UNDO', tr: 'GERİ AL' },
    erase: { en: 'ERASE', tr: 'SİL' },
    page: { en: 'Page', tr: 'Sayfa' },
    drawHint: { en: 'Drag to draw a snowy track!', tr: 'Karlı bir pist çizmek için sürükle!' },
    drawHint2: { en: 'Start at the dotted ring, end on the flag hill', tr: 'Noktalı halkadan başla, bayraklı tepede bitir' },
    panHint: { en: 'Hold ▶ or drag the strip below to scroll', tr: 'Kaydırmak için ▶ okuna basılı tut ya da alttaki şeridi sürükle' },
    rideHint: { en: 'Track ready? Tap RIDE!', tr: 'Pist hazır mı? KAY!\'a dokun' },
    eraseHint: { en: 'Drag over a line to erase it', tr: 'Silmek için çizginin üstünden sürükle' },
    outInk: { en: 'Out of ink!', tr: 'Mürekkep bitti!' },
    needTrack: { en: 'Draw a track first!', tr: 'Önce bir pist çiz!' },
    loop: { en: 'LOOP!', tr: 'ÇEMBER!' },
    air: { en: 'AIR {n}s', tr: 'HAVADA {n} sn' },
    boost: { en: 'TURBO!', tr: 'TURBO!' },
    finish: { en: 'FINISH!', tr: 'BİTİŞ!' },
    finishSign: { en: 'FINISH', tr: 'BİTİŞ' },
    allStars: { en: 'ALL STARS! +1 coin', tr: 'TÜM YILDIZLAR! +1 altın' },
    hard: { en: 'TOO HARD!', tr: 'ÇOK SERT!' },
    flip: { en: 'WIPEOUT!', tr: 'TEPETAKLAK!' },
    thorn: { en: 'OUCH, THORNS!', tr: 'AY, DİKEN!' },
    fall: { en: 'OFF THE PAGE!', tr: 'SAYFADAN DÜŞTÜ!' },
    stopped: { en: 'STOPPED', tr: 'DURDU' },
    helmet: { en: 'HELMET BOUNCE!', tr: 'KASK ZIPLATTI!' },
    helmetSub: { en: 'The bounce helmet saved your ride', tr: 'Zıplayan kask sürüşünü kurtardı' },
    dist: { en: 'Distance', tr: 'Mesafe' },
    stars: { en: 'Stars', tr: 'Yıldız' },
    airL: { en: 'Airtime', tr: 'Havada kalma' },
    loops: { en: 'Loops', tr: 'Çember' },
    finishL: { en: 'Finish flag', tr: 'Bitiş bayrağı' },
    total: { en: 'Page total', tr: 'Sayfa toplamı' },
    crashed: { en: 'Crashed', tr: 'Kaza' },
    tapNext: { en: 'Tap to turn the page', tr: 'Sayfayı çevirmek için dokun' },
    tapEnd: { en: 'Tap to finish the run', tr: 'Turu bitirmek için dokun' },
    lastSled: { en: 'Careful: one more crash ends the run!', tr: 'Dikkat: bir kaza daha turu bitirir!' },
    outOfSleds: { en: 'Out of sleds!', tr: 'Kızak kalmadı!' },
    bookDone: { en: 'SKETCHBOOK COMPLETE! +300', tr: 'ÇİZİM DEFTERİ TAMAM! +300' },
    bookCoins: { en: '+3 coins', tr: '+3 altın' }
  };

  let A, scratch, wind, paperPat = null;
  let inkK = 1, landMax = 650, tiltCos = 0.26, mult = 1, reach = 36, helmets = 0;   // set from the upgrades in reset()
  let page, crashes, finishes, phase, pt, PW, camX, strokes, history, inkUsed, inkCap, cur, erasing, eraseBatch, pan, mapDrag;
  let fixedStrokes, stars, thorns, boosts, goal, start, rampEnd, lip, segs, buckets, sled, stats, debris, scarf;
  let fx, pops, shake, flash, msg, turn, decor, flakes, demo = false, lastDraw = 0, lastMoveT = -1, eraseSndT = 0, outInkShown = false;

  /* ---------- helpers ---------- */
  const fmtN = (o, n) => A.t(o).replace('{n}', n);
  const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
  const snd = (name, o) => { if (!demo) A.sfx(name, o); };
  const vfx = (id, x, y, s, o) => { if (!demo) A.fx(id, x - camX, y, s, o); };
  function score(n) { n = Math.round(n); if (n <= 0) return 0; if (demo) return n; A.addScore(n); stats.total += n; return n; }
  function coin(n) { if (!demo) A.addCoins(n); }
  function pop(x, y, text, color, size, life, world) { pops.push({ x, y, text, color: color || '#ffd23f', size: size || 30, t: life || 1.2, max: life || 1.2, world: !!world }); }
  function inBtn(b, x, y, pad) { pad = pad == null ? 6 : pad; return x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad; }
  function inCirc(c, x, y) { return Math.hypot(x - c.x, y - c.y) < c.r + 8; }
  function fitSize(ctx, str, maxW, size) {
    ctx.save(); ctx.font = `${size}px ${cel.FONT}`; const w = ctx.measureText(str).width; ctx.restore();
    return w > maxW ? Math.max(10, Math.floor(size * maxW / w)) : size;
  }
  function polyLen(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; }
  function bez(p0, p1, p2, p3, n) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
        u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
    }
    return out;
  }
  function smooth(pts, passes) {
    for (let k = 0; k < passes; k++) {
      if (pts.length < 4) return pts;
      const s = pts.map(p => p.slice());
      for (let i = 1; i < pts.length - 1; i++) { s[i][0] = (pts[i - 1][0] + 2 * pts[i][0] + pts[i + 1][0]) / 4; s[i][1] = (pts[i - 1][1] + 2 * pts[i][1] + pts[i + 1][1]) / 4; }
      pts = s;
    }
    return pts;
  }

  /* A stroke: points + which side rides. sign flips the drawn normal so most of the stroke faces up (a loop's top
     then faces its centre). The snow cap marks the riding side. */
  function makeStroke(pts, fixed, sign) {
    if (sign == null) {
      let up = 0;
      for (let i = 1; i < pts.length; i++) up += pts[i][0] - pts[i - 1][0];   // the drawn normal (dy,-dx) points up when moving right
      sign = up >= 0 ? 1 : -1;
    }
    const st = { pts, fixed: !!fixed, sign, len: polyLen(pts), cap: [] };
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      st.cap.push([pts[i][0] + sign * dy / l * 3, pts[i][1] - sign * dx / l * 3]);
    }
    return st;
  }
  function buildSegs() {
    segs = []; buckets = {};
    const all = fixedStrokes.concat(strokes);
    all.forEach((st, si) => {
      const p = st.pts;
      for (let i = 1; i < p.length; i++) {
        const x1 = p[i - 1][0], y1 = p[i - 1][1], x2 = p[i][0], y2 = p[i][1];
        const ex = x2 - x1, ey = y2 - y1, l = Math.hypot(ex, ey);
        if (l < 0.5) continue;
        const g = { x1, y1, x2, y2, ex, ey, l2: l * l, nx: st.sign * ey / l, ny: -st.sign * ex / l, si, i,
          minx: Math.min(x1, x2), maxx: Math.max(x1, x2), miny: Math.min(y1, y2), maxy: Math.max(y1, y2) };
        segs.push(g);
        for (let c = Math.floor((g.minx - RR - 2) / CELL); c <= Math.floor((g.maxx + RR + 2) / CELL); c++) (buckets[c] || (buckets[c] = [])).push(g);
      }
    });
  }
  const EMPTY = [];
  const near = x => buckets[Math.floor(x / CELL)] || EMPTY;
  function inkOf() { let s = 0; for (const st of strokes) s += st.len; return s + (cur ? polyLen(cur.pts) : 0); }

  /* ---------- page ---------- */
  function makePage(k) {
    PW = [2300, 2700, 3100][k - 1];
    const sy = [150, 140, 130][k - 1], gy = [430, 400, 360][k - 1];
    goal = { x: PW - 250, y: gy };
    const ramp = bez([-90, sy - 50], [70, sy - 8], [160, sy + 48], [262, sy + 90], 18);
    rampEnd = ramp[ramp.length - 1];
    lip = [goal.x - 170, gy - 12];
    fixedStrokes = [
      makeStroke(ramp, true, 1),
      makeStroke([lip, [goal.x - 128, gy], [goal.x, gy], [PW + 90, gy]], true, 1),
      makeStroke([[lip[0] - 2, lip[1] + 2], [lip[0] - 30, H + 60]], true, -1)   // the flag hill's left wall
    ];
    start = { x: 40, y: 0 };
    { let best = ramp[0]; for (const p of ramp) if (Math.abs(p[0] - start.x) < Math.abs(best[0] - start.x)) best = p; start.y = best[1] - RR - 0.5; }
    // stars along the way: some on the natural slope, some up high for jumps and loops
    stars = [];
    const n = k === 3 ? 6 : 5;
    const base = u => lerp(rampEnd[1], gy, u);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.6) / (n + 0.1), x = lerp(520, goal.x - 230, u);
      const high = k >= 2 ? (i % 2 === 1) : (i === 3);
      const y = high ? rand(sy + 70, sy + 150) : base(u) + rand(-50, 50);
      stars.push({ x: x + rand(-40, 40), y: clamp(y, 130, 470), got: false, ph: rand(0, 6) });
    }
    thorns = []; boosts = [];
    for (let i = 0; i < k - 1; i++) {
      const u = k === 2 ? 0.55 : [0.38, 0.72][i];
      thorns.push({ x: lerp(560, goal.x - 260, u) + rand(-50, 50), y: clamp(base(u) + rand(0, 50), 270, 460), r: 26, ph: rand(0, 6) });
    }
    for (let i = 0; i < k - 1; i++) {
      const u = k === 2 ? 0.25 : [0.2, 0.55][i];
      boosts.push({ x: lerp(560, goal.x - 260, u) + rand(-40, 40), y: clamp(base(u) - rand(20, 70), 200, 430), a: -0.32, cd: 0 });
    }
    for (const s of stars) for (const t of thorns) if (Math.hypot(s.x - t.x, s.y - t.y) < 120) s.y = clamp(t.y - 130, 130, 470);
    for (const b of boosts) for (const t of thorns) if (Math.hypot(b.x - t.x, b.y - t.y) < 140) b.x -= 160;
    inkCap = Math.round(PW * 1.0 * inkK);
    strokes = []; history = []; cur = null; erasing = false; eraseBatch = null; pan = 0; mapDrag = false; outInkShown = false;
    inkUsed = 0; camX = 0; phase = 'draw'; pt = 0; debris = null;
    decor = { trees: [], hills: [] };
    for (let x = 300; x < PW; x += rand(180, 380)) decor.trees.push({ x, s: rand(0.7, 1.2) });
    for (let x = -200; x < PW * 0.4 + W; x += rand(160, 260)) decor.hills.push({ x, h: rand(60, 140), w: rand(160, 260) });
    buildSegs();
    placeSled();
  }
  function placeSled() {
    sled = { x: start.x, y: start.y, px: start.x, py: start.y, vx: 0, vy: 0, ang: Math.atan2(40, 90), air: 0, ground: true, cn: [0, -1],
      curSi: -1, curI: 0, invul: 0, maxX: start.x, stillT: 0, rideT: 0, rotAcc: 0, loopX: -1e9, hard: 0 };
    const a = sled.ang - 0.2; scarf = Array.from({ length: 7 }, (_, i) => [sled.x - 6 - i * 7 * Math.cos(a), sled.y - 26 + i * 2]);
    stats = { dist: 0, distPts: 0, stars: 0, starPts: 0, air: 0, airPts: 0, loops: 0, loopPts: 0, finishPts: 0, bonusPts: 0, total: 0, end: '', crashed: false };
  }

  /* ---------- the menu shows a demo ride with a loop and a jump ---------- */
  function setupDemo() {
    demo = true;
    makePage(1);
    stars = [{ x: 760, y: 330, got: false, ph: 0 }, { x: 1250, y: 330, got: false, ph: 1 }, { x: 1600, y: 420, got: false, ph: 2 }];
    strokes = demoTracks().map(p => makeStroke(p));
    buildSegs();
    startRide(true);
  }
  function demoTracks() {
    const E = rampEnd;
    let pts = bez(E, [E[0] + 110, E[1] + 44], [560, 470], [700, 470], 26);
    for (let i = 1; i <= 64; i++) {
      const f = i / 64 * TAU, Rr = 80 + 34 * f / TAU, cx = 700 + 150 * f / TAU;
      pts.push([cx + Rr * Math.sin(f), 390 + Rr * Math.cos(f)]);
    }
    pts = pts.concat(bez([850, 504], [960, 504], [1050, 490], [1140, 440], 14).slice(1));
    const land = bez([1290, 438], [1420, 470], [1560, 500], [1650, 494], 16).concat(bez([1660, 492], [1720, 488], [1740, 430], lip, 8).slice(1));
    return [pts, land];
  }

  /* ---------- physics ---------- */
  function substep(h, live) {
    const s = sled;
    s.vy += G * h;
    const pvx = s.vx, pvy = s.vy;
    s.px = s.x; s.py = s.y;
    s.x += s.vx * h; s.y += s.vy * h;
    let nx = 0, ny = 0, impact = 0, best = -1, hit = null, hitT = 0;
    const list = near(s.x);
    for (let it = 0; it < 2; it++) {
      for (let j = 0; j < list.length; j++) {
        const g = list[j];
        if (s.x < g.minx - RR || s.x > g.maxx + RR || s.y < g.miny - RR || s.y > g.maxy + RR) continue;
        if (g.si === s.curSi && s.air < 0.05 && (g.i < s.curI - NEAR || g.i > s.curI + NEAR)) continue;   // a stroke never catches the sled on its own far-away parts (loops)
        const t = clamp(((s.x - g.x1) * g.ex + (s.y - g.y1) * g.ey) / g.l2, 0, 1);
        const qx = g.x1 + g.ex * t, qy = g.y1 + g.ey * t;
        const dx = s.x - qx, dy = s.y - qy;
        const sd = dx * g.nx + dy * g.ny;
        if (sd < 0) continue;                       // behind the line: one-sided, pass through
        const d = Math.hypot(dx, dy);
        if (d >= RR) continue;
        const inner = t > 0 && t < 1;
        let ux = g.nx, uy = g.ny;
        if (!inner && d > 1e-4) { ux = dx / d; uy = dy / d; }
        const pen = RR - (inner ? sd : d);
        s.x += ux * pen; s.y += uy * pen;
        nx += ux; ny += uy;
        const imp = -(pvx * ux + pvy * uy);
        if (imp > impact) impact = imp;
        if (pen > best) { best = pen; hit = g; hitT = t; }
      }
    }
    s.vx = (s.x - s.px) / h; s.vy = (s.y - s.py) / h;
    const sp = Math.hypot(s.vx, s.vy);
    if (sp > VMAX) { s.vx *= VMAX / sp; s.vy *= VMAX / sp; }
    if (nx || ny) {
      const l = Math.hypot(nx, ny); nx /= l; ny /= l;
      // pushing the sled out of a line must not launch it: keep at most the outward speed it already had
      const vn = s.vx * nx + s.vy * ny, keep = Math.max(0, pvx * nx + pvy * ny);
      if (vn > keep) { s.vx -= (vn - keep) * nx; s.vy -= (vn - keep) * ny; }
      s.cn = [nx, ny];
      if (hit && hitT > 0 && hitT < 1) { s.curSi = hit.si; s.curI = hit.i; }
      const k = 1 - (phase === 'finish' ? 1.6 : FRICTION) * h; s.vx *= k; s.vy *= k;
      if (live) landing(impact, nx, ny);
      s.air = 0; s.ground = true;
    } else {
      s.air += h; s.ground = false;
      const k = 1 - 0.004 * h; s.vx *= k; s.vy *= k;
    }
  }
  function landing(impact, nx, ny) {
    const s = sled;
    if (s.invul > 0) return;
    const ux = Math.sin(s.ang), uy = -Math.cos(s.ang);
    if (impact > landMax) { crash('hard', nx, ny); return; }
    if (s.air > 0.12 && ux * nx + uy * ny < tiltCos) { crash('flip', nx, ny); return; }
    if (s.air > 0.35) {
      const p = score(s.air * 75 * mult);
      stats.air += s.air; stats.airPts += p;
      const str = fmtN(L.air, A.lang === 'tr' ? s.air.toFixed(1).replace('.', ',') : s.air.toFixed(1)) + ` +${p}`;
      pop(s.x, s.y - 60, str, '#6ec9ff', 28, 1.3, true);
      snd('trailer-woosh-quick', { vol: 0.3, max: 500 });
    }
    if (s.air > 0.12 && impact > 220) {
      snd('punch-hit', { vol: clamp(impact / 1400, 0.12, 0.45), rate: 0.75, max: 260, voices: 2 });
      cel.burst(fx, s.x, s.y + R, 10, ['#ffffff', '#dbe9ff', '#b8cff5'], { max: 160, rmax: 6, g: 300 });
      if (impact > landMax * 0.65) { shake = Math.max(shake, 6); vfx('cfxr3-hit-ice-a-ground', s.x, s.y + R, 120); }
    }
  }
  function orient(dt) {
    const s = sled;
    let target, rate;
    if (s.ground || s.air < 0.06) { target = Math.atan2(s.cn[0], -s.cn[1]); rate = 22; }
    else {
      if (Math.hypot(s.vx, s.vy) < 40) return;
      const dot = s.vx * Math.cos(s.ang) + s.vy * Math.sin(s.ang);
      target = dot >= 0 ? Math.atan2(s.vy, s.vx) : Math.atan2(-s.vy, -s.vx); rate = 3.2;
    }
    const d = wrap(target - s.ang) * Math.min(1, rate * dt);
    s.ang += d; s.rotAcc += d;
    if (Math.abs(s.rotAcc) >= TAU) {
      s.rotAcc -= Math.sign(s.rotAcc) * TAU;
      if (s.maxX > s.loopX + 60 && phase === 'ride') {   // a loop only counts when the sled went somewhere since the last one
        s.loopX = s.maxX;
        stats.loops++;
        const p = score(150 * mult); stats.loopPts += p;
        coin(1);
        pop(s.x, s.y - 70, `${A.t(L.loop)} +${p}`, '#ff8ac2', 36, 1.4, true);
        snd('magic-chimes', { vol: 0.4, max: 1300 }); snd('crystal-ping-1', { vol: 0.35 });
        vfx('cfxr3-hit-magical-stars-rainbow', s.x, s.y - 30, 170);
        cel.burst(fx, s.x, s.y, 16, ['#ff8ac2', '#ffd23f', '#6ec9ff', '#ffffff'], { max: 260 });
      }
    }
  }

  function startRide(isDemo) {
    phase = 'ride'; pt = 0; erasing = false; cur = null; pan = 0; mapDrag = false;
    buildSegs(); placeSled();
    sled.vx = 70 * Math.cos(sled.ang); sled.vy = 70 * Math.sin(sled.ang);
    for (const b of boosts) b.cd = 0;
    for (const s of stars) s.got = false;
    if (!isDemo) {
      A.sfx('sfx-ui-click', { vol: 0.5 });
      A.sfx('trailer-swoosh', { vol: 0.4, max: 900 });
      A.fx('cfxr-lines-poof', sled.x - camX + 10, sled.y, 140);
    }
  }
  function rideStep(dt) {
    const s = sled, live = phase === 'ride';
    const h = dt / SUB;
    for (let k = 0; k < SUB; k++) {
      substep(h, live && s.invul <= 0);
      if (live && phase !== 'ride') return;
    }
    s.invul = Math.max(0, s.invul - dt);
    orient(dt);
    if (!live) return;
    s.rideT += dt;
    if (s.x > s.maxX + 0.5) { s.maxX = s.x; s.stillT = 0; } else s.stillT += dt;
    const d = Math.floor(Math.max(0, s.maxX - start.x) / 10);
    if (d > stats.dist) { stats.distPts += score(d - stats.dist); stats.dist = d; }
    // stars
    for (const st of stars) {
      if (st.got || Math.hypot(st.x - s.x, st.y - (s.y - 14)) > reach) continue;
      st.got = true; stats.stars++;
      const p = score(40 * mult); stats.starPts += p;
      coin(1);
      snd('item-pickup', { vol: 0.55 });
      vfx('cfxr2-pickup-magic-star', st.x, st.y, 110);
      cel.burst(fx, st.x, st.y, 12, ['#ffd23f', '#ffffff', '#ff9f1c']);
      pop(st.x, st.y - 26, `+${p}`, '#ffd23f', 30, 1.1, true);
    }
    // turbo arrows
    for (const b of boosts) {
      b.cd = Math.max(0, b.cd - dt);
      if (b.cd > 0 || Math.hypot(b.x - s.x, b.y - s.y) > 44) continue;
      b.cd = 1.2;
      s.vx += Math.cos(b.a) * 380; s.vy += Math.sin(b.a) * 380;
      snd('trailer-swoosh', { vol: 0.5, max: 700 });
      vfx('cfxr2-sparks-hit-directional', b.x, b.y, 150);
      pop(b.x, b.y - 46, A.t(L.boost), '#5de2a5', 32, 1, true);
      cel.burst(fx, b.x, b.y, 14, ['#5de2a5', '#ffffff', '#ffd23f'], { max: 240 });
      shake = Math.max(shake, 3);
    }
    if (s.invul <= 0) for (const t of thorns) {
      const dx = s.x - t.x, dy = s.y - t.y, dd = Math.hypot(dx, dy) || 1;
      if (dd < t.r + R) { crash('thorn', dx / dd, dy / dd); return; }
    }
    if (s.y > H + 30) { crash('fall', 0, -1); return; }
    if (s.x < -50) { crash('fall', 1, 0); return; }
    if (s.x > goal.x + 40) { finishRide(); return; }
    if (s.stillT > 3.5 || s.rideT > 40) endRide('stopped');
  }

  function crash(kind, nx, ny) {
    if (phase !== 'ride') return;
    const s = sled;
    if (helmets > 0) { helmetSave(kind, nx, ny); return; }
    phase = 'crash'; pt = 0; crashes++; stats.crashed = true; stats.end = kind;
    debris = {
      rider: { x: s.x + Math.sin(s.ang) * 22, y: s.y - Math.cos(s.ang) * 22, vx: s.vx * 0.55 + rand(-60, 60), vy: Math.min(s.vy * 0.3, 0) - 330, rot: s.ang, w: rand(7, 12) * (Math.random() < 0.5 ? -1 : 1) },
      sled: { x: s.x, y: s.y, vx: s.vx * 0.8, vy: Math.min(s.vy * 0.4, 0) - 160, rot: s.ang, w: rand(-7, 7) }
    };
    msg = { t: 1.4, text: A.t(L[kind]), color: '#ff5a6e' };
    snd('heavy-impacts', { vol: 0.6, max: 900 });
    snd('sfx-player-hurt', { vol: 0.45 });
    vfx(kind === 'thorn' ? 'cfxr2-hit' : 'cfxr3-hit-misc-a', s.x, Math.min(s.y, H - 40), 170);
    vfx('cfxr3-hit-misc-f-smoke', s.x, Math.min(s.y, H - 40), 150, { delay: 120 });
    cel.burst(fx, s.x, Math.min(s.y, H - 20), 22, ['#ffffff', '#dbe9ff', '#ff8c42', '#ffd23f'], { max: 320, g: 600 });
    shake = Math.max(shake, 14); flash = 0.25;
  }
  function helmetSave(kind, nx, ny) {
    const s = sled;
    helmets--;
    s.invul = 0.9; s.curSi = -1; s.air = 0;
    if (kind === 'fall') {
      if (s.x < 0) { s.x = 10; s.vx = 320; s.vy = -520; }
      else { s.y = Math.min(s.y, H + 20); s.vy = -Math.sqrt(2 * G * Math.max(160, s.y - 230)); s.vx = Math.max(220, Math.abs(s.vx)) * (s.vx < 0 ? -1 : 1); }
    } else {
      const vn = s.vx * nx + s.vy * ny;
      const tx = s.vx - vn * nx, ty = s.vy - vn * ny;
      const out = clamp(Math.abs(vn) * 0.6, 320, 620);
      s.vx = tx * 0.75 + nx * out; s.vy = ty * 0.75 + ny * out;
      s.x += nx * 4; s.y += ny * 4;
      s.ang += wrap(Math.atan2(nx, -ny) - s.ang);
    }
    snd('sfx-shield-block', { vol: 0.65 });
    snd('magic-shimmer-glass', { vol: 0.4, max: 1300 });
    const fy = Math.min(s.y, H - 40);
    vfx('cfxr2-pickup-heart', s.x, fy - 30, 160);
    vfx('cfxr-magic-poof', s.x, fy, 180);
    cel.burst(fx, s.x, fy, 18, ['#ffd23f', '#ffffff', '#5de2a5'], { max: 300 });
    pop(W / 2, 200, A.t(L.helmet), '#5de2a5', 50, 1.8);
    pop(W / 2, 250, A.t(L.helmetSub), '#ffffff', 26, 1.8);
    flash = 0.3; shake = Math.max(shake, 6);
  }
  function finishRide() {
    phase = 'finish'; pt = 0; finishes++; stats.end = 'finish';
    const p = score(150 + 50 * page); stats.finishPts = p;
    coin(2);
    msg = { t: 1.5, text: A.t(L.finish), color: '#5de2a5' };
    snd('level-up', { vol: 0.5 });
    snd('film-fanfare-trumpets', { vol: 0.35, max: 1800 });
    vfx('cfxr3-hit-magical-stars-rainbow', goal.x + 40, goal.y - 80, 260);
    cel.burst(fx, goal.x + 40, goal.y - 90, 30, ['#ff5a8a', '#ffd23f', '#5de2a5', '#6ec9ff', '#ffffff'], { max: 360, g: 500, life: 1.2 });
    pop(goal.x - 20, goal.y - 160, `+${p}`, '#ffd23f', 38, 1.5, true);
    if (stars.length && stats.stars === stars.length) {
      stats.bonusPts = score(100);
      coin(1);
      snd('rpg-item-jingle', { vol: 0.45 });
      pop(W / 2, 320, A.t(L.allStars), '#ffd23f', 30, 1.8);
    }
  }
  function endRide(kind) {
    if (phase !== 'ride') return;
    stats.end = kind; phase = 'crash'; pt = 0; debris = null;
    msg = { t: 1.2, text: A.t(L.stopped), color: '#ff9f1c' };
    snd('sfx-wood-thud-error', { vol: 0.4 });
  }
  function toResult() {
    phase = 'result'; pt = 0;
    snd('sfx-page-turn', { vol: 0.35, max: 600 });
    if (crashes >= 2 || page >= PAGES) return;
    if (crashes === 1 && stats.crashed) pop(W / 2, 470, A.t(L.lastSled), '#ff5a6e', 24, 2.2);
  }
  function advance() {
    if (phase !== 'result' || pt < 0.6) return;
    if (crashes >= 2) { phase = 'end'; pt = 0; msg = { t: 1.6, text: A.t(L.outOfSleds), color: '#ff5a6e' }; A.sfx('sfx-wood-thud-error', { vol: 0.4 }); return; }
    if (page >= PAGES) {
      phase = 'end'; pt = 0;
      if (finishes >= PAGES) {
        score(300); coin(3);
        msg = { t: 2, text: A.t(L.bookDone), color: '#ffd23f' };
        pop(W / 2, 330, A.t(L.bookCoins), '#ffd23f', 30, 2);
        A.sfx('sfx-victory-trumpets', { vol: 0.45, max: 2400 });
        A.fx('cfxr4-falling-stars', W / 2, 120, 900, { hold: 1800 });
      }
      return;
    }
    turn = { t: 0 };
    A.sfx('sfx-page-turn', { vol: 0.5, max: 800 });
  }

  /* ---------- drawing tracks ---------- */
  function snapPoint(x, y, skip) {
    let best = null, bd = SNAP;
    const cands = [rampEnd, lip];
    for (const st of strokes) if (st !== skip) { cands.push(st.pts[0]); cands.push(st.pts[st.pts.length - 1]); }
    for (const c of cands) { const d = Math.hypot(c[0] - x, c[1] - y); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  function beginStroke(x, y) {
    const wx = x + camX, wy = clamp(y, DRAW_TOP, DRAW_BOT);
    if (inkCap - inkOf() < 12) { pop(x, y - 30, A.t(L.outInk), '#ff5a6e', 28); A.sfx('sfx-wood-thud-error', { vol: 0.4 }); return; }
    const sp = snapPoint(wx, wy);
    cur = { pts: [sp ? [sp[0], sp[1]] : [wx, wy]], out: false };
    A.sfx('sfx-ui-click-soft', { vol: 0.3 });
  }
  function addPoint(wx, wy) {
    if (!cur || cur.out) return;
    wy = clamp(wy, DRAW_TOP, DRAW_BOT); wx = clamp(wx, -40, PW + 40);
    const l = cur.pts[cur.pts.length - 1];
    let d = Math.hypot(wx - l[0], wy - l[1]);
    if (d < STEP) return;
    const left = inkCap - inkOf();
    if (d >= left) {
      const k = Math.max(0, left) / d; wx = l[0] + (wx - l[0]) * k; wy = l[1] + (wy - l[1]) * k;
      cur.out = true;
      A.sfx('sfx-wood-thud-error', { vol: 0.4 });
      pop(wx - camX, wy - 34, A.t(L.outInk), '#ff5a6e', 28);
      shake = Math.max(shake, 3);
    }
    // long jumps between pointer samples are split so the line stays smooth
    const n = Math.max(1, Math.ceil(Math.hypot(wx - l[0], wy - l[1]) / (STEP * 2)));
    for (let i = 1; i <= n; i++) cur.pts.push([lerp(l[0], wx, i / n), lerp(l[1], wy, i / n)]);
    lastMoveT = A.time;
    if (Math.random() < 0.45) fx.push({ x: wx, y: wy, vx: rand(-50, 50), vy: rand(-80, -10), life: 0.45, max: 0.45, r: rand(2, 4), color: Math.random() < 0.5 ? '#4d8dff' : '#6b5b4a', g: 300, line: 2 });
  }
  function endStroke() {
    const c = cur; cur = null;
    if (!c || c.pts.length < 2 || polyLen(c.pts) < 16) return;
    let pts = smooth(c.pts, 2);
    const e = pts[pts.length - 1], sp = snapPoint(e[0], e[1]);
    if (sp && Math.hypot(sp[0] - pts[0][0], sp[1] - pts[0][1]) > 1) pts[pts.length - 1] = [sp[0], sp[1]];
    const st = makeStroke(pts);
    strokes.push(st); history.push({ add: st });
    inkUsed = inkOf();
    A.sfx('sfx-ui-click', { vol: 0.3 });
    cel.burst(fx, e[0], e[1], 6, ['#4d8dff', '#ffffff'], { max: 120 });
  }
  function eraseAt(x, y) {
    const wx = x + camX;
    let hit = false;
    for (let i = strokes.length - 1; i >= 0; i--) {
      const st = strokes[i];
      if (st.pts.some(p => Math.hypot(p[0] - wx, p[1] - y) < 24)) {
        strokes.splice(i, 1); eraseBatch.push(st); hit = true;
        for (let j = 0; j < st.pts.length; j += 3) cel.burst(fx, st.pts[j][0], st.pts[j][1], 1, ['#ffb3c6', '#ffffff'], { max: 90, rmax: 5 });
      }
    }
    if (hit) { inkUsed = inkOf(); snd('sfx-bush-rustle', { vol: 0.45, max: 500 }); shake = Math.max(shake, 2); }
    else if (A.time - eraseSndT > 0.25 && Math.random() < 0.2) { eraseSndT = A.time; fx.push({ x: x + camX, y: y + 10, vx: rand(-40, 40), vy: rand(-40, 0), life: 0.4, max: 0.4, r: 3, color: '#ffb3c6', g: 300, line: 2 }); }
  }
  function undo() {
    const hst = history.pop();
    if (!hst) { A.sfx('sfx-wood-thud-error', { vol: 0.3 }); return; }
    if (hst.add) { const i = strokes.indexOf(hst.add); if (i >= 0) strokes.splice(i, 1); }
    else strokes.push(...hst.erase);
    inkUsed = inkOf(); outInkShown = false;
    A.sfx('sfx-page-turn', { vol: 0.3, max: 400 });
    A.fx('cfxr-smoke-poof', BTN_UNDO.x + BTN_UNDO.w / 2, BTN_UNDO.y - 10, 90);
  }
  function tryRide() {
    if (phase !== 'draw' || cur || turn) return;
    if (!strokes.length) { pop(W / 2, 300, A.t(L.needTrack), '#ff5a6e', 34, 1.3); A.sfx('sfx-wood-thud-error', { vol: 0.4 }); return; }
    startRide(false);
  }
  function setCamFromMap(x) { camX = clamp((x - MAP.x) / MAP.w * PW - W / 2, 0, PW - W); }

  /* ---------- input (shell hooks) ---------- */
  function down(x, y, api) {
    if (api.time < 0.15 || turn) return;   // the tap that started the run, or a page turn
    if (phase === 'result') { advance(); return; }
    if (phase !== 'draw') return;
    if (inBtn(BTN_RIDE, x, y)) { tryRide(); return; }
    if (inBtn(BTN_UNDO, x, y)) { undo(); return; }
    if (inBtn(BTN_ERASE, x, y)) { erasing = !erasing; A.sfx('sfx-ui-click-soft', { vol: 0.5 }); return; }
    if (inBtn(MAP, x, y, 4)) { mapDrag = true; setCamFromMap(x); A.sfx('sfx-ui-click-soft', { vol: 0.25 }); return; }
    if (camX > 0 && inCirc(ARROW_L, x, y)) { pan = -1; return; }
    if (camX < PW - W && inCirc(ARROW_R, x, y)) { pan = 1; return; }
    if (y < DRAW_TOP - 14 || y > DRAW_BOT + 14) return;
    if (erasing) { eraseBatch = []; eraseAt(x, y); return; }
    beginStroke(x, y);
  }
  function move(x, y) {
    if (phase !== 'draw') return;
    if (mapDrag) { setCamFromMap(x); return; }
    if (eraseBatch) { eraseAt(x, y); return; }
    if (cur) addPoint(x + camX, y);
  }
  function up() {
    pan = 0; mapDrag = false;
    if (eraseBatch) { if (eraseBatch.length) history.push({ erase: eraseBatch }); eraseBatch = null; }
    if (cur) endStroke();
  }
  function keyDown(code) {
    if (code === 'Enter' || code === 'Space' || code === 'KeyR') { if (phase === 'result') advance(); else tryRide(); }
    else if (code === 'KeyZ' || code === 'Backspace') { if (phase === 'draw' && !cur) undo(); }
    else if (code === 'KeyE') { if (phase === 'draw') { erasing = !erasing; A.sfx('sfx-ui-click-soft', { vol: 0.5 }); } }
  }

  /* ---------- game flow ---------- */
  function init(api) {
    A = api;
    scratch = api.loop('quill-write-1', 0.3);
    wind = api.loop('wind-howling-night', 0);
    try {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const g = c.getContext('2d');
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${120 + rand(0, 60) | 0},${100 + rand(0, 40) | 0},70,${rand(0.03, 0.08)})`; g.fillRect(rand(0, 256), rand(0, 256), rand(1, 2.5), rand(1, 2.5)); }
      g.strokeStyle = 'rgba(140,110,70,0.06)'; g.lineWidth = 1;
      for (let i = 0; i < 40; i++) { const x = rand(0, 256), y = rand(0, 256), a = rand(0, 6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * rand(6, 18), y + Math.sin(a) * rand(6, 18)); g.stroke(); }
      paperPat = c;
    } catch (_) { paperPat = null; }
    flakes = Array.from({ length: 26 }, () => ({ x: rand(0, W), y: rand(0, H), v: rand(14, 30), s: rand(3, 6), ph: rand(0, 6) }));
  }

  function reset(api) {
    A = api; demo = false;
    // Rule 2: every upgrade is read here, once per run
    inkK = 1 + 0.15 * api.lvl('ink');
    landMax = 650 * (1 + 0.2 * api.lvl('sturdy'));
    tiltCos = Math.cos((75 + 8 * api.lvl('sturdy')) * Math.PI / 180);
    mult = 1 + 0.25 * api.lvl('stunt');
    reach = 36 + 8 * api.lvl('stunt');
    helmets = api.lvl('helmet');
    page = 1; crashes = 0; finishes = 0;
    fx = []; pops = []; shake = 0; flash = 0; msg = null; turn = null;
    makePage(1);
    api.debug = () => ({ phase, page, crashes, finishes, helmets, PW, camX, inkUsed: inkOf(), inkCap, goal, start, rampEnd, lip, stars, thorns, boosts, stats, sled,
      strokes: strokes.map(s => s.pts), busy: !!turn, BTN_UNDO, BTN_ERASE, BTN_RIDE, MAP, ARROW_L, ARROW_R, erasing,
      setStrokes(list) { strokes = list.map(p => makeStroke(p.map(q => [q[0], q[1]]))); inkUsed = inkOf(); buildSegs(); },
      ride() { tryRide(); }, advance() { advance(); }, demo() { setupDemo(); }, demoTracks });
  }

  function update(dt, api) {
    pt += dt;
    for (const b of boosts) b.glow = (b.glow || 0) + dt;
    scratch.set(!!cur && !cur.out && api.time - lastMoveT < 0.12, 0.3);
    const spd = Math.hypot(sled.vx, sled.vy);
    wind.set(phase === 'ride' || phase === 'finish', clamp((spd - 150) / 1400, 0, 0.32));
    if (msg) { msg.t -= dt; if (msg.t <= 0) msg = null; }
    if (turn) {
      const was = turn.t;
      turn.t += dt / 0.85;
      if (was < 0.5 && turn.t >= 0.5) { page++; makePage(page); }
      if (turn.t >= 1) turn = null;
      return;
    }
    tick(dt, api);
  }
  function tick(dt, api) {
    if (phase === 'draw') {
      let v = pan;
      if (api && api.keys && !demo) { if (api.keys.has('ArrowLeft')) v = -1; if (api.keys.has('ArrowRight')) v = 1; }
      if (cur && api && api.pointer.down) {      // drawing near an edge scrolls the page under the pencil
        if (api.pointer.x > W - 90) v = 0.6 * clamp((api.pointer.x - (W - 90)) / 60, 0.3, 1);
        else if (api.pointer.x < 90 && camX > 0) v = -0.6 * clamp((90 - api.pointer.x) / 60, 0.3, 1);
      }
      if (v) {
        const c0 = camX;
        camX = clamp(camX + v * 900 * dt, 0, PW - W);
        if (cur && camX !== c0) addPoint(api.pointer.x + camX, api.pointer.y);
      }
      return;
    }
    if (phase === 'ride' || phase === 'finish') {
      rideStep(dt);
      if (phase === 'finish' && pt > 1.8) toResult();
    } else if (phase === 'crash') {
      if (debris) for (const k of ['rider', 'sled']) {
        const o = debris[k];
        o.vy += G * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += o.w * dt;
        // the pieces bounce off the drawn lines (both sides) and come to rest
        for (const g of near(o.x)) {
          const t = clamp(((o.x - g.x1) * g.ex + (o.y - g.y1) * g.ey) / g.l2, 0, 1);
          const dx = o.x - (g.x1 + g.ex * t), dy = o.y - (g.y1 + g.ey * t), d = Math.hypot(dx, dy);
          if (d < 12 && d > 1e-3) {
            const ux = dx / d, uy = dy / d, vn = o.vx * ux + o.vy * uy;
            o.x += ux * (12 - d); o.y += uy * (12 - d);
            if (vn < 0) { o.vx -= 1.5 * vn * ux; o.vy -= 1.5 * vn * uy; o.vx *= 0.75; o.vy *= 0.75; o.w *= 0.6; }
          }
        }
      }
      if (pt > 1.6) toResult();
    } else if (phase === 'end') {
      if (pt > (finishes >= PAGES && page >= PAGES ? 2.2 : 1.4) && !demo) A.end();
    }
    // the camera follows the sled (or the tumbling rider)
    if (phase === 'ride' || phase === 'finish' || phase === 'crash') {
      const fx0 = debris ? debris.rider.x : sled.x, lead = debris ? 0 : clamp(sled.vx * 0.25, -120, 160);
      const target = clamp(fx0 - 330 + lead, 0, PW - W);
      camX += (target - camX) * Math.min(1, dt * 5);
    }
  }

  /* ---------- art ---------- */
  function drawPaper(ctx, t) {
    cel.sky(ctx, '#fffaf0', '#f3ead6');
    if (paperPat) {
      const ox = -((camX * 1) % 256);
      for (let x = ox; x < W; x += 256) for (let y = 0; y < H; y += 256) ctx.drawImage(paperPat, x, y);
    }
    ctx.save();
    // far pencil hills (parallax)
    ctx.strokeStyle = 'rgba(90,110,150,0.22)'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(200,215,240,0.25)';
    for (const hh of decor.hills) {
      const x = hh.x - camX * 0.35;
      if (x > W + 300 || x + hh.w < -300) continue;
      ctx.beginPath(); ctx.moveTo(x - hh.w * 0.6, 520); ctx.lineTo(x, 520 - hh.h); ctx.lineTo(x + hh.w * 0.6, 520); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - hh.w * 0.16, 520 - hh.h * 0.72); ctx.lineTo(x, 520 - hh.h); ctx.lineTo(x + hh.w * 0.18, 520 - hh.h * 0.7); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(80,140,220,0.22)'; ctx.lineWidth = 2;
    for (let y = 100; y < H; y += 34) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    const mx = 78 - camX;
    if (mx > -10) { ctx.strokeStyle = 'rgba(230,80,110,0.3)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(mx, 0); ctx.lineTo(mx, H); ctx.stroke(); }
    // a pencil sun that drifts slowly
    const sx = 820 - camX * 0.08, sy = 140;
    ctx.strokeStyle = 'rgba(230,150,40,0.45)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(sx, sy, 28, 0, TAU); ctx.stroke();
    for (let i = 0; i < 10; i++) {
      const an = i * Math.PI / 5 + t * 0.2;
      ctx.beginPath(); ctx.moveTo(sx + Math.cos(an) * 36, sy + Math.sin(an) * 36); ctx.lineTo(sx + Math.cos(an) * 48, sy + Math.sin(an) * 48); ctx.stroke();
    }
    ctx.restore();
    // pencil pine trees along the bottom of the page
    ctx.save(); ctx.strokeStyle = 'rgba(60,110,90,0.32)'; ctx.fillStyle = 'rgba(120,200,160,0.18)'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    for (const tr of decor.trees) {
      const x = tr.x - camX * 0.7, s = tr.s;
      if (x < -60 || x > W + 60) continue;
      ctx.beginPath(); ctx.moveTo(x, 600 - 96 * s); ctx.lineTo(x + 26 * s, 600 - 40 * s); ctx.lineTo(x + 14 * s, 600 - 40 * s); ctx.lineTo(x + 32 * s, 600 - 6 * s);
      ctx.lineTo(x - 32 * s, 600 - 6 * s); ctx.lineTo(x - 14 * s, 600 - 40 * s); ctx.lineTo(x - 26 * s, 600 - 40 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  function drawFlakes(ctx, dt) {
    ctx.save(); ctx.strokeStyle = 'rgba(110,150,210,0.45)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (const f of flakes) {
      f.y += f.v * dt; f.ph += dt;
      if (f.y > H + 10) { f.y = -10; f.x = rand(0, W); }
      const x = f.x + Math.sin(f.ph) * 10, y = f.y, s = f.s;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + f.ph * 0.3; ctx.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s); ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); }
      ctx.stroke();
    }
    ctx.restore();
  }
  function strokePath(ctx, pts, width, color, step) {
    step = step || 1;
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = step; i < pts.length; i += step) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    ctx.stroke();
  }
  function drawTrack(ctx, st, ghost) {
    const pts = st.pts || st;
    if (pts.length < 2) { cel.circle(ctx, pts[0][0], pts[0][1], 6, '#4d8dff', { line: 3, depth: 0 }); return; }
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (ghost) ctx.globalAlpha = 0.55;
    ctx.save(); ctx.translate(3, 5); strokePath(ctx, pts, 12, 'rgba(60,40,20,0.16)'); ctx.restore();
    strokePath(ctx, pts, 11, INK);
    strokePath(ctx, pts, 5.5, '#4d8dff');
    if (st.cap) strokePath(ctx, st.cap, 3.2, '#ffffff');
    ctx.restore();
  }
  function hillPath(c, top, bottomLeft, bottomRight) {
    c.moveTo(top[0][0], top[0][1]);
    for (let i = 1; i < top.length; i++) c.lineTo(top[i][0], top[i][1]);
    c.lineTo(bottomRight, H + 40); c.lineTo(bottomLeft, H + 40); c.closePath();
  }
  function drawHills(ctx, t) {
    const ramp = fixedStrokes[0].pts;
    if (camX < 360) {
      // the start hill: a snowy cliff whose ramp juts out like a ski-jump lip
      cel.shape(ctx, c => hillPath(c, ramp, ramp[0][0], rampEnd[0] - 70), '#f7fbff', { line: 5, depth: 14, shade: '#cfe0f7' });
      ctx.save(); ctx.strokeStyle = 'rgba(90,120,170,0.35)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      for (let i = 0; i < 14; i++) { const x = -10 + (i * 53) % 210, y = 280 + (i * 37) % 300; if (x < rampEnd[0] - 90 - (y - 280) * 0.18) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 16, y - 9); ctx.moveTo(x + 6, y + 6); ctx.lineTo(x + 20, y - 2); ctx.stroke(); } }
      ctx.restore();
      for (let i = 0; i < 3; i++) { const y = rampEnd[1] + 90 + i * 110, x = rampEnd[0] - 70 * ((y - rampEnd[1]) / (H + 40 - rampEnd[1])) - 16; cel.ellipse(ctx, x, y, 20 - i * 2, 13, 0.3, '#a9b6cc', { line: 4, depth: 4, shade: '#7f8ca6' }); }
      drawPine(ctx, 14, rampEnd[1] + 96, 0.9); drawPine(ctx, 96, rampEnd[1] + 70, 0.75);
      // the start: a dotted ring at the ramp's lip shows where to begin drawing
      if (phase === 'draw') {
        ctx.save(); ctx.setLineDash([4, 8]); ctx.lineDashOffset = -t * 20; ctx.strokeStyle = 'rgba(26,16,48,0.6)'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(rampEnd[0], rampEnd[1], 22 + Math.sin(t * 4) * 3, 0, TAU); ctx.stroke(); ctx.restore();
      }
    }
    if (goal.x + 400 > camX) {
      const pad = fixedStrokes[1].pts;
      cel.shape(ctx, c => hillPath(c, pad, lip[0] - 30, PW + 90), '#ffffff', { line: 5, depth: 12, shade: '#d4e4fb' });
      if (phase === 'draw') {
        ctx.save(); ctx.setLineDash([4, 8]); ctx.lineDashOffset = -t * 20; ctx.strokeStyle = 'rgba(26,16,48,0.6)'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(lip[0], lip[1], 22 + Math.sin(t * 4 + 1) * 3, 0, TAU); ctx.stroke(); ctx.restore();
      }
      drawFlag(ctx, t);
      drawSnowman(ctx, goal.x + 150, goal.y, t);
    }
  }
  function drawPine(ctx, x, y, s) {
    cel.rect(ctx, x - 5 * s, y - 14 * s, 10 * s, 16 * s, '#8b5a2b', { line: 3, depth: 2 });
    for (let i = 0; i < 3; i++) {
      const w = (34 - i * 8) * s, yy = y - (12 + i * 20) * s;
      cel.poly(ctx, [[x - w, yy], [x, yy - 34 * s], [x + w, yy]], '#5ccf8f', { line: 4, depth: 5, shade: '#3aa36c' });
      cel.poly(ctx, [[x - w * 0.55, yy - 12 * s], [x, yy - 34 * s], [x + w * 0.55, yy - 12 * s], [x + w * 0.2, yy - 8 * s], [x - w * 0.2, yy - 10 * s]], '#ffffff', { line: 0, depth: 0 });
    }
  }
  function drawFlag(ctx, t) {
    const x = goal.x + 40, y = goal.y, wave = phase === 'finish' ? 9 : 4;
    cel.rect(ctx, x - 4, y - 128, 8, 128, '#8b5a2b', { line: 4, depth: 3 }, 3);
    cel.circle(ctx, x, y - 132, 7, '#ffd23f', { line: 4, depth: 2 });
    const pts = [];
    for (let i = 0; i <= 6; i++) pts.push([x + 4 + i * 11, y - 124 + Math.sin(t * 6 - i * 0.8) * wave * i / 6]);
    for (let i = 6; i >= 0; i--) pts.push([x + 4 + i * 11, y - 84 + Math.sin(t * 6 - i * 0.8) * wave * i / 6]);
    ctx.save();
    cel.poly(ctx, pts, '#ffffff', { line: 0, depth: 0 });
    ctx.beginPath(); cel.polyPath(ctx, pts); ctx.clip();
    ctx.fillStyle = INK;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) ctx.fillRect(x + 4 + i * 11, y - 130 + j * 11 + Math.sin(t * 6 - i * 0.8) * wave * i / 6, 11, 11);
    ctx.restore();
    cel.shape(ctx, c => cel.polyPath(c, pts), 'rgba(0,0,0,0)', { line: 4, depth: 0 });
    // a little wooden sign
    const lab = A.t(L.finishSign);
    cel.rect(ctx, x - 96, y - 66, 8, 66, '#8b5a2b', { line: 3, depth: 0 });
    cel.rect(ctx, x - 140, y - 92, 96, 34, '#ffcf8a', { line: 4, depth: 5, shade: '#e0a85a' }, 6);
    cel.text(ctx, lab, x - 92, y - 75, fitSize(ctx, lab, 84, 22), '#ff5a6e', { line: 4 });
  }
  function drawSnowman(ctx, x, y, t) {
    cel.circle(ctx, x, y - 26, 26, '#ffffff', { line: 4, depth: 6, shade: '#d4e4fb' });
    cel.circle(ctx, x, y - 66, 18, '#ffffff', { line: 4, depth: 5, shade: '#d4e4fb' });
    cel.poly(ctx, [[x + 2, y - 68], [x + 22, y - 64], [x + 2, y - 61]], '#ff9f1c', { line: 3, depth: 0 });
    cel.circle(ctx, x - 6, y - 72, 2.6, INK, { line: 0, depth: 0 }); cel.circle(ctx, x + 6, y - 72, 2.6, INK, { line: 0, depth: 0 });
    cel.rect(ctx, x - 16, y - 88, 32, 6, '#5a4a6e', { line: 3, depth: 0 }, 2);
    cel.rect(ctx, x - 10, y - 106, 20, 20, '#5a4a6e', { line: 3, depth: 3 }, 3);
    const wv = Math.sin(t * 3) * 0.3;
    ctx.save(); ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 22, y - 40); ctx.lineTo(x - 44, y - 58 - wv * 20); ctx.moveTo(x + 22, y - 40); ctx.lineTo(x + 42, y - 50); ctx.stroke(); ctx.restore();
  }
  function drawStars(ctx, t) {
    for (const s of stars) {
      if (s.got || s.x < camX - 40 || s.x > camX + W + 40) continue;
      const y = s.y + Math.sin(t * 3 + s.ph) * 5;
      ctx.save(); ctx.globalAlpha = 0.25; cel.circle(ctx, s.x, y, 24, '#fff3a8', { line: 0, depth: 0 }); ctx.restore();
      cel.star(ctx, s.x, y, 20, 9, 5, '#ffd23f', { line: 4, depth: 5, shade: '#f0a800' }, -Math.PI / 2 + Math.sin(t * 2 + s.ph) * 0.3);
      cel.gloss(ctx, s.x - 5, y - 6, 4, 2.5, 0.8);
    }
  }
  function drawThorn(ctx, o, t) {
    const pts = [];
    for (let i = 0; i < 18; i++) { const an = i * TAU / 18 + Math.sin(t + o.ph) * 0.05, r = i % 2 ? o.r - 4 : o.r + 9; pts.push([o.x + Math.cos(an) * r, o.y + Math.sin(an) * r]); }
    cel.poly(ctx, pts, '#d94a5a', { line: 4, depth: 5, shade: '#a8323f' });
    ctx.save(); ctx.strokeStyle = 'rgba(80,20,30,0.55)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); for (let i = 0; i < 3; i++) { const a = i * 2.1 + o.ph; ctx.moveTo(o.x + Math.cos(a) * 14, o.y + Math.sin(a) * 14); ctx.quadraticCurveTo(o.x, o.y, o.x - Math.cos(a + 1) * 12, o.y - Math.sin(a + 1) * 12); } ctx.stroke(); ctx.restore();
    cel.circle(ctx, o.x - 8, o.y - 3, 4.5, '#ffffff', { line: 2, depth: 0 }); cel.circle(ctx, o.x + 8, o.y - 3, 4.5, '#ffffff', { line: 2, depth: 0 });
    cel.circle(ctx, o.x - 7, o.y - 2, 2, INK, { line: 0, depth: 0 }); cel.circle(ctx, o.x + 9, o.y - 2, 2, INK, { line: 0, depth: 0 });
    ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(o.x - 14, o.y - 12); ctx.lineTo(o.x - 4, o.y - 8); ctx.moveTo(o.x + 14, o.y - 12); ctx.lineTo(o.x + 4, o.y - 8);
    ctx.moveTo(o.x - 6, o.y + 10); ctx.quadraticCurveTo(o.x, o.y + 5, o.x + 6, o.y + 10); ctx.stroke(); ctx.restore();
  }
  function drawBoost(ctx, b, t) {
    const k = 1 + Math.sin(t * 6) * 0.06;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.scale(k, k);
    ctx.save(); ctx.globalAlpha = 0.25 + (b.cd > 0 ? 0.3 : 0); cel.circle(ctx, 0, 0, 44, '#bff5d8', { line: 0, depth: 0 }); ctx.restore();
    cel.rect(ctx, -38, -24, 76, 48, '#5de2a5', { line: 4, depth: 6, shade: '#3cb984' }, 14);
    for (let i = 0; i < 2; i++) {
      const ox = -14 + i * 18 + ((t * 30) % 6);
      cel.poly(ctx, [[ox - 6, -13], [ox + 6, 0], [ox - 6, 13], [ox - 1, 13], [ox + 11, 0], [ox - 1, -13]], '#ffffff', { line: 2.5, depth: 0 });
    }
    ctx.restore();
  }

  /* The sledder: bobble hat (or the yellow bounce helmet), a long red scarf, an orange puffer coat, a wooden sled.
     Local frame: +x forward, -y up, origin at the physics centre; the runners touch the track at y = +RR. */
  function drawSledBody(ctx) {
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-26, 11); ctx.lineTo(16, 11); ctx.quadraticCurveTo(30, 11, 29, 0); ctx.quadraticCurveTo(28, -6, 22, -4); ctx.stroke();
    ctx.strokeStyle = '#c3cbe0'; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-16, 3); ctx.lineTo(-16, 10); ctx.moveTo(8, 3); ctx.lineTo(8, 10); ctx.stroke();
    ctx.restore();
    cel.rect(ctx, -27, -3, 46, 9, '#e0843a', { line: 4, depth: 3, shade: '#b8622a' }, 4);
  }
  function drawRider(ctx, t, o) {
    o = o || {};
    // legs and boots stretched forward
    cel.rect(ctx, -6, -11, 22, 9, '#3d5afe', { line: 3.5, depth: 3, shade: '#2c43c4' }, 4);
    cel.ellipse(ctx, 18, -8, 6.5, 5.5, 0, '#6b3f2a', { line: 3.5, depth: 2 });
    // puffer coat
    cel.ellipse(ctx, -9, -17, 13, 14, 0, '#ff8c42', { line: 4, depth: 5, shade: '#e0662a' });
    ctx.save(); ctx.strokeStyle = 'rgba(160,60,20,0.55)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-20, -18); ctx.quadraticCurveTo(-9, -14, 2, -18); ctx.moveTo(-19, -10); ctx.quadraticCurveTo(-9, -6, 1, -10); ctx.stroke(); ctx.restore();
    // arm reaching for the rope at the sled's curl
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(-4, -20); ctx.lineTo(12, -13); ctx.stroke();
    ctx.strokeStyle = '#ff8c42'; ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(14, -12); ctx.quadraticCurveTo(22, -8, 26, -3); ctx.stroke();
    ctx.restore();
    cel.circle(ctx, 14, -12, 4, '#5de2a5', { line: 3, depth: 0 });
    // head
    const hx = -7, hy = -36;
    cel.circle(ctx, hx, hy, 11.5, '#ffd9b3', { line: 4, depth: 3, shade: '#f0b98a' });
    ctx.save(); ctx.globalAlpha = 0.5; cel.circle(ctx, hx + 3, hy + 5, 3, '#ff8a9a', { line: 0, depth: 0 }); ctx.restore();
    cel.ellipse(ctx, hx + 5, hy - 1, 3.4, 4.2, 0, '#ffffff', { line: 2, depth: 0 });
    cel.circle(ctx, hx + 6, hy - 0.5, 2, INK, { line: 0, depth: 0 });
    ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    if (o.open) { ctx.fillStyle = '#a8323f'; ctx.beginPath(); ctx.ellipse(hx + 6, hy + 6, 3, 3.6, 0, 0, TAU); ctx.fill(); ctx.stroke(); }
    else if (o.ouch) { ctx.beginPath(); ctx.moveTo(hx + 2, hy + 7); ctx.lineTo(hx + 5, hy + 5); ctx.lineTo(hx + 8, hy + 7); ctx.lineTo(hx + 11, hy + 5); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(hx + 6, hy + 4, 4, 0.3, 2.4); ctx.stroke(); }
    ctx.restore();
    if (o.helmet) {
      cel.shape(ctx, c => { c.moveTo(hx - 14, hy - 1); c.arc(hx, hy - 2, 14, Math.PI, 0); c.closePath(); }, '#ffd23f', { line: 4, depth: 4, shade: '#e0a400' });
      cel.rect(ctx, hx - 3, hy - 16, 6, 14, '#ff5a6e', { line: 2.5, depth: 0 }, 2);
      cel.gloss(ctx, hx - 6, hy - 10, 4, 2, 0.8);
    } else {
      cel.shape(ctx, c => { c.moveTo(hx - 12.5, hy - 2); c.arc(hx, hy - 3, 12.5, Math.PI, 0); c.closePath(); }, '#5de2a5', { line: 4, depth: 4, shade: '#3cb984' });
      cel.rect(ctx, hx - 14, hy - 5, 28, 6, '#ffffff', { line: 3, depth: 0 }, 3);
      cel.circle(ctx, hx - 4, hy - 17, 5.5, '#ffffff', { line: 3, depth: 2, shade: '#d4e4fb' });
    }
  }
  function neck(x, y, a) { return [x + Math.cos(a) * -9 + Math.sin(a) * 25, y + Math.sin(a) * -9 - Math.cos(a) * 25]; }
  function updateScarf(dt, x, y, a, vx, vy) {
    const n0 = neck(x, y, a);
    scarf[0] = n0;
    for (let i = 1; i < scarf.length; i++) {
      const p = scarf[i], q = scarf[i - 1];
      p[0] += (-vx * 0.9 - 18) * dt + Math.sin(A.time * 14 + i) * 0.6;
      p[1] += (-vy * 0.9 + 60) * dt + Math.cos(A.time * 11 + i * 1.3) * 0.6;
      const dx = p[0] - q[0], dy = p[1] - q[1], d = Math.hypot(dx, dy) || 1;
      p[0] = q[0] + dx / d * 7; p[1] = q[1] + dy / d * 7;
    }
  }
  function drawScarf(ctx) {
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    strokePath(ctx, scarf, 11, INK); strokePath(ctx, scarf, 6, '#ff3d6e');
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6;
    for (let i = 2; i < scarf.length; i += 2) { const p = scarf[i], q = scarf[i - 1]; ctx.beginPath(); ctx.moveTo(lerp(q[0], p[0], 0.35), lerp(q[1], p[1], 0.35)); ctx.lineTo(lerp(q[0], p[0], 0.65), lerp(q[1], p[1], 0.65)); ctx.stroke(); }
    ctx.restore();
  }
  function drawSledder(ctx, t) {
    const s = sled;
    const air = !s.ground && s.air > 0.15;
    const bob = phase === 'draw' ? Math.sin(t * 3) * 1 : 0;
    drawScarf(ctx);
    ctx.save(); ctx.translate(s.x, s.y + bob); ctx.rotate(s.ang);
    if (s.invul > 0 && Math.floor(t * 16) % 2) ctx.globalAlpha = 0.6;
    drawSledBody(ctx);
    drawRider(ctx, t, { open: air, helmet: helmets > 0 });
    ctx.restore();
  }
  function drawDebris(ctx, t) {
    const d = debris;
    ctx.save(); ctx.translate(d.sled.x, d.sled.y); ctx.rotate(d.sled.rot); drawSledBody(ctx); ctx.restore();
    ctx.save(); ctx.translate(d.rider.x, d.rider.y); ctx.rotate(d.rider.rot); ctx.translate(8, 22); drawRider(ctx, t, { ouch: true }); ctx.restore();
    // dizzy stars over the rider
    for (let i = 0; i < 3; i++) {
      const a = t * 5 + i * TAU / 3;
      cel.star(ctx, d.rider.x + Math.cos(a) * 20, d.rider.y - 36 + Math.sin(a) * 6, 7, 3, 5, '#ffd23f', { line: 2.5, depth: 0 });
    }
  }

  /* ---------- HUD ---------- */
  function drawPencil(ctx, x, y, scale) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.75); ctx.scale(scale || 1, scale || 1);
    cel.poly(ctx, [[0, 0], [14, -7], [14, 7]], '#f3d2a2', { line: 3, depth: 0 });
    cel.poly(ctx, [[0, 0], [5, -2.5], [5, 2.5]], '#4d8dff', { line: 0, depth: 0 });
    cel.rect(ctx, 14, -7, 50, 14, '#4d8dff', { line: 3, depth: 3, shade: '#2f6ae0' });
    cel.rect(ctx, 64, -7, 8, 14, '#cfd6e6', { line: 3, depth: 0 });
    cel.rect(ctx, 72, -7, 10, 14, '#ff8ac2', { line: 3, depth: 2 }, 3);
    ctx.restore();
  }
  function drawEraserCursor(ctx, x, y) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.5);
    cel.rect(ctx, -14, -26, 28, 22, '#6ec9ff', { line: 3.5, depth: 3 }, 3);
    cel.rect(ctx, -14, -6, 28, 14, '#ff8ac2', { line: 3.5, depth: 3, shade: '#e06a9e' }, 4);
    ctx.restore();
    ctx.save(); ctx.strokeStyle = 'rgba(255,90,140,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([3, 5]);
    ctx.beginPath(); ctx.arc(x, y, 24, 0, TAU); ctx.stroke(); ctx.restore();
  }
  function button(ctx, b, label, color, t, o) {
    o = o || {};
    const k = o.pulse ? 1 + Math.sin(t * 6) * 0.035 : 1;
    ctx.save(); ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.scale(k, k);
    if (o.on) { ctx.save(); ctx.globalAlpha = 0.5; cel.rect(ctx, -b.w / 2 - 6, -b.h / 2 - 6, b.w + 12, b.h + 12, '#ffffff', { line: 0, depth: 0 }, 24); ctx.restore(); }
    cel.rect(ctx, -b.w / 2, -b.h / 2 + (o.on ? 4 : 0), b.w, b.h - (o.on ? 4 : 0), color, { line: 5, depth: o.on ? 3 : 8 }, 20);
    cel.gloss(ctx, -b.w / 2 + 26, -b.h / 2 + 14, 14, 5, 0.5);
    const str = (o.icon ? o.icon + ' ' : '') + label;
    cel.text(ctx, str, 0, 3, fitSize(ctx, str, b.w - 22, o.size || 28), '#ffffff');
    ctx.restore();
  }
  function arrow(ctx, c, dir, t, active) {
    ctx.save(); ctx.globalAlpha = active ? 1 : 0.82;
    const k = active ? 0.92 : 1 + Math.sin(t * 4) * 0.03;
    ctx.translate(c.x, c.y); ctx.scale(k, k);
    cel.circle(ctx, 0, 0, c.r, '#ffffff', { line: 4, depth: 6, shade: '#e6dccb' });
    cel.poly(ctx, [[-12 * dir, -16], [16 * dir, 0], [-12 * dir, 16]], '#ff9f1c', { line: 4, depth: 3 });
    ctx.restore();
  }
  function drawMap(ctx) {
    const m = MAP, sx = m.w / PW, sy = (m.h - 8) / H;
    cel.rect(ctx, m.x, m.y, m.w, m.h, '#fffaf0', { line: 4, depth: 4, shade: '#e6dccb' }, 12);
    ctx.save(); ctx.beginPath(); cel.rr(ctx, m.x + 2, m.y + 2, m.w - 4, m.h - 4, 10); ctx.clip();
    ctx.translate(m.x, m.y + 4);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const sc = pts => pts.map(p => [p[0] * sx, p[1] * sy]);
    strokePath(ctx, sc(fixedStrokes[0].pts), 3, '#9fb6d8');
    strokePath(ctx, sc(fixedStrokes[1].pts), 3, '#9fb6d8');
    for (const st of strokes) strokePath(ctx, sc(st.pts), 2.5, '#4d8dff', 2);
    if (cur && cur.pts.length > 1) strokePath(ctx, sc(cur.pts), 2.5, '#4d8dff', 2);
    for (const s of stars) if (!s.got) cel.circle(ctx, s.x * sx, s.y * sy, 2.6, '#ffd23f', { line: 1.5, depth: 0 });
    for (const o of thorns) cel.circle(ctx, o.x * sx, o.y * sy, 3, '#d94a5a', { line: 1.5, depth: 0 });
    for (const b of boosts) cel.circle(ctx, b.x * sx, b.y * sy, 3, '#5de2a5', { line: 1.5, depth: 0 });
    cel.rect(ctx, (goal.x + 38) * sx, (goal.y - 34) * sy, 2, 34 * sy, INK, { line: 0, depth: 0 });
    cel.rect(ctx, (goal.x + 40) * sx, (goal.y - 34) * sy, 7, 5, '#ff5a6e', { line: 1, depth: 0 });
    ctx.restore();
    // the visible part of the page
    const vx = m.x + camX * sx;
    ctx.save(); ctx.strokeStyle = '#ff9f1c'; ctx.lineWidth = 4; ctx.beginPath(); cel.rr(ctx, vx + 1, m.y + 3, W * sx - 2, m.h - 6, 8); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = '#ff9f1c'; ctx.beginPath(); cel.rr(ctx, vx + 1, m.y + 3, W * sx - 2, m.h - 6, 8); ctx.fill(); ctx.restore();
  }
  function miniSled(ctx, x, y, color, on) {
    ctx.save(); if (!on) ctx.globalAlpha = 0.35;
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 14, y + 6); ctx.lineTo(x + 8, y + 6); ctx.quadraticCurveTo(x + 16, y + 6, x + 15, y - 1); ctx.stroke();
    ctx.strokeStyle = '#c3cbe0'; ctx.lineWidth = 2; ctx.stroke();
    cel.rect(ctx, x - 15, y - 5, 26, 7, on ? color : '#cfc6b4', { line: 3, depth: 2 }, 3);
    ctx.restore();
  }
  function drawTopHud(ctx, t, api) {
    const px = 418, py = 38, full = 196;
    if (phase === 'draw') {
      // the ink pencil: it shrinks as you draw
      const frac = clamp(1 - inkOf() / inkCap, 0, 1);
      ctx.save(); ctx.setLineDash([6, 7]); ctx.strokeStyle = 'rgba(26,16,48,0.35)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.rect(px + 18, py - 11, full, 22); ctx.stroke(); ctx.restore();
      const bodyL = Math.max(6, full * frac);
      cel.rect(ctx, px - 2, py - 15, 22, 30, '#ff8ac2', { line: 4, depth: 3 }, 6);
      cel.rect(ctx, px + 12, py - 14, 12, 28, '#cfd6e6', { line: 4, depth: 0 });
      cel.rect(ctx, px + 24, py - 13, bodyL, 26, frac < 0.15 ? '#ff7a5a' : '#4d8dff', { line: 4, depth: 5, shade: frac < 0.15 ? '#d6513a' : '#2f6ae0' });
      const tx0 = px + 24 + bodyL;
      cel.poly(ctx, [[tx0, py - 13], [tx0 + 22, py], [tx0, py + 13]], '#f3d2a2', { line: 4, depth: 0 });
      cel.poly(ctx, [[tx0 + 14, py - 5], [tx0 + 22, py], [tx0 + 14, py + 5]], '#4d8dff', { line: 0, depth: 0 });
      cel.text(ctx, `${Math.round(frac * 100)}%`, px + 24 + Math.max(36, bodyL / 2), py + 1, 20, '#ffffff', { line: 4 });
    } else {
      // ride progress: a little sled slides toward the flag
      const x0 = px + 4, x1 = px + full + 34, f = clamp((sled.maxX - start.x) / (goal.x + 40 - start.x), 0, 1);
      cel.rect(ctx, x0, py - 6, x1 - x0, 12, '#ffffff', { line: 4, depth: 3, shade: '#e6dccb' }, 6);
      cel.rect(ctx, x0, py - 6, Math.max(12, (x1 - x0) * f), 12, '#6ec9ff', { line: 4, depth: 0 }, 6);
      cel.rect(ctx, x1 + 6, py - 22, 4, 30, '#8b5a2b', { line: 2.5, depth: 0 });
      cel.rect(ctx, x1 + 10, py - 22, 18, 12, '#ff5a6e', { line: 2.5, depth: 0 }, 2);
      miniSled(ctx, x0 + (x1 - x0) * f, py - 12, '#e0843a', true);
    }
    for (let i = 0; i < stars.length; i++) {
      const got = phase === 'draw' ? false : stars[i].got;
      cel.star(ctx, px + 48 + i * 34, 82, 13, 6, 5, got ? '#ffd23f' : '#efe6d4', { line: 3.5, depth: got ? 3 : 0, shade: '#f0a800' });
    }
    // page, sleds left, helmets
    const lab = `${api.t(L.page)} ${page}/${PAGES}`;
    const ls = fitSize(ctx, lab, 190, 28);
    ctx.save(); ctx.font = `${ls}px ${cel.FONT}`; const lw = ctx.measureText(lab).width + 36; ctx.restore();
    cel.rect(ctx, W - 16 - lw, 14, lw, 48, '#6ec9ff', { line: 4, depth: 5 }, 24);
    cel.text(ctx, lab, W - 16 - lw / 2, 39, ls, '#ffffff');
    let hx = W - 38;
    for (let i = 0; i < 2; i++) { miniSled(ctx, hx, 86, '#ff8c42', i >= crashes); hx -= 40; }
    for (let i = 0; i < helmets; i++) {
      cel.shape(ctx, c => { c.moveTo(hx - 13, 92); c.arc(hx, 92, 13, Math.PI, 0); c.closePath(); }, '#ffd23f', { line: 3.5, depth: 3, shade: '#e0a400' });
      cel.rect(ctx, hx - 2.5, 78, 5, 12, '#ff5a6e', { line: 2, depth: 0 }, 2);
      hx -= 36;
    }
  }
  function hint(ctx, str, y, size, maxW, color) {
    const sz = fitSize(ctx, str, maxW, size);
    ctx.save(); ctx.font = `${sz}px ${cel.FONT}`; const w = ctx.measureText(str).width + sz * 1.4; ctx.restore();
    ctx.save(); ctx.globalAlpha = 0.88; cel.rect(ctx, W / 2 - w / 2, y - sz * 0.75, w, sz * 1.5, '#fffaf0', { line: 3, depth: 0 }, sz * 0.75); ctx.restore();
    cel.text(ctx, str, W / 2, y, sz, color);
  }
  function drawResult(ctx, t, api) {
    const k = clamp(pt * 4, 0, 1), y0 = 118 + (1 - k) * 40;
    ctx.save(); ctx.globalAlpha = k;
    ctx.fillStyle = 'rgba(26,16,48,0.25)'; ctx.fillRect(0, 0, W, H);
    cel.rect(ctx, W / 2 - 270, y0, 540, 372, '#fffaf0', { line: 6, depth: 10, shade: '#e6dccb' }, 26);
    ctx.save(); ctx.strokeStyle = 'rgba(80,140,220,0.25)'; ctx.lineWidth = 2;
    for (let y = y0 + 96; y < y0 + 340; y += 34) { ctx.beginPath(); ctx.moveTo(W / 2 - 250, y); ctx.lineTo(W / 2 + 250, y); ctx.stroke(); }
    ctx.restore();
    const head = `${api.t(L.page)} ${page}/${PAGES}` + (stats.end === 'finish' ? ' ✓' : '');
    cel.text(ctx, head, W / 2, y0 + 42, fitSize(ctx, head, 480, 44), stats.end === 'finish' ? '#5de2a5' : '#ff9f1c');
    const end = stats.end === 'finish' ? '' : stats.crashed ? `${api.t(L.crashed)}: ${api.t(L[stats.end])}` : api.t(L.stopped);
    if (end) cel.text(ctx, end, W / 2, y0 + 80, fitSize(ctx, end, 480, 22), '#ff5a6e', { line: 4 });
    const rows = [
      [api.t(L.dist), `${stats.dist}`, stats.distPts],
      [api.t(L.stars), `${stats.stars}/${stars.length}`, stats.starPts + stats.bonusPts],
      [api.t(L.airL), `${(A.lang === 'tr' ? stats.air.toFixed(1).replace('.', ',') : stats.air.toFixed(1))}`, stats.airPts],
      [api.t(L.loops), `${stats.loops}`, stats.loopPts],
      [api.t(L.finishL), stats.end === 'finish' ? '✓' : '–', stats.finishPts]
    ];
    rows.forEach((r, i) => {
      const y = y0 + 116 + i * 34, show = pt > 0.15 + i * 0.12;
      if (!show) return;
      cel.text(ctx, r[0], W / 2 - 230, y, fitSize(ctx, r[0], 230, 24), '#5a4a6e', { align: 'left', line: 0 });
      cel.text(ctx, r[1], W / 2 + 60, y, 24, '#4d8dff', { line: 0 });
      cel.text(ctx, `+${r[2]}`, W / 2 + 230, y, 26, '#ffb703', { align: 'right', line: 4 });
    });
    if (pt > 0.8) {
      const tl = `${api.t(L.total)}: +${stats.total}`;
      cel.text(ctx, tl, W / 2, y0 + 296, fitSize(ctx, tl, 480, 34), '#ff5a8a');
      const tap = api.t(crashes >= 2 || page >= PAGES ? L.tapEnd : L.tapNext);
      cel.text(ctx, tap, W / 2, y0 + 342 + Math.sin(t * 4) * 3, fitSize(ctx, tap, 480, 24), '#ffffff', { line: 5 });
    }
    ctx.restore();
  }

  function draw(ctx, api) {
    const now = performance.now();
    let rdt = lastDraw ? Math.min(0.05, (now - lastDraw) / 1000) : 0;
    lastDraw = now;
    if (api.state === 'paused' || api.state === 'over') rdt = api.state === 'over' ? rdt : 0;
    const t = api.state === 'playing' ? api.time : now / 1000;
    if (api.state === 'menu') {
      if (!demo) setupDemo();
      pt += rdt;
      tick(rdt, null);
      if (phase === 'result' || phase === 'end' || (phase === 'crash' && pt > 1.5) || (phase === 'finish' && pt > 1.6)) setupDemo();
    }
    shake = Math.max(0, shake - rdt * 40); flash = Math.max(0, flash - rdt * 1.6);
    const sp = sled ? Math.hypot(sled.vx, sled.vy) : 0;
    if (api.state !== 'paused') {
      if (phase === 'ride' || phase === 'finish' || phase === 'draw') updateScarf(rdt, sled.x, sled.y, sled.ang, phase === 'draw' ? 0 : sled.vx, phase === 'draw' ? 0 : sled.vy);
      if ((phase === 'ride' || phase === 'finish') && sled.ground && sp > 220 && Math.random() < 0.6)
        fx.push({ x: sled.x - Math.cos(sled.ang) * 20, y: sled.y + 10, vx: -sled.vx * 0.2 + rand(-30, 30), vy: rand(-90, -30), life: 0.45, max: 0.45, r: rand(3, 6), color: '#ffffff', line: 2, g: 200 });
    }

    drawPaper(ctx, t);
    ctx.save();
    if (shake > 0.5) ctx.translate(rand(-shake, shake), rand(-shake, shake));
    ctx.save(); ctx.translate(-camX, 0);
    drawHills(ctx, t);
    for (const b of boosts) if (b.x > camX - 60 && b.x < camX + W + 60) drawBoost(ctx, b, t);
    for (const st of strokes) drawTrack(ctx, st, false);
    if (cur) drawTrack(ctx, cur.pts, false);
    for (const o of thorns) if (o.x > camX - 60 && o.x < camX + W + 60) drawThorn(ctx, o, t);
    drawStars(ctx, t);
    // speed lines behind a fast sled
    if ((phase === 'ride' || phase === 'finish') && sp > 520) {
      ctx.save(); ctx.strokeStyle = 'rgba(26,16,48,0.25)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      const ux = sled.vx / sp, uy = sled.vy / sp;
      for (let i = 0; i < 4; i++) {
        const off = (i - 1.5) * 9, l = 30 + ((t * 300 + i * 23) % 40);
        const bx = sled.x - ux * (40 + i * 6) - uy * off, by = sled.y - 14 - uy * (40 + i * 6) + ux * off;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - ux * l, by - uy * l); ctx.stroke();
      }
      ctx.restore();
    }
    if (phase === 'crash' && debris) drawDebris(ctx, t);
    else if (phase !== 'end' || !debris) drawSledder(ctx, t);
    cel.particles(ctx, fx, rdt);   // every particle lives in page coordinates
    ctx.restore();
    for (let i = pops.length - 1; i >= 0; i--) {
      const q = pops[i]; q.t -= rdt; q.y -= 40 * rdt;
      if (q.t <= 0) { pops.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = clamp(q.t / q.max * 2.5, 0, 1);
      cel.text(ctx, q.text, q.world ? q.x - camX : q.x, q.y, fitSize(ctx, q.text, W - 40, q.size), q.color); ctx.restore();
    }
    ctx.restore();
    drawFlakes(ctx, rdt);
    if (flash > 0) { ctx.save(); ctx.globalAlpha = Math.min(0.5, flash); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (api.state === 'menu') return;

    const p = api.pointer;
    drawTopHud(ctx, t, api);
    if (phase === 'draw' && !turn) {
      if (cur && cur.pts.length) { const e = cur.pts[cur.pts.length - 1]; drawPencil(ctx, e[0] - camX, e[1]); }
      else if (eraseBatch || (erasing && p.type === 'mouse' && p.y > DRAW_TOP && p.y < DRAW_BOT)) drawEraserCursor(ctx, p.x, p.y);
      else if (api.state === 'playing' && p.type === 'mouse' && p.y > DRAW_TOP && p.y < DRAW_BOT && !inCirc(ARROW_L, p.x, p.y) && !inCirc(ARROW_R, p.x, p.y)) drawPencil(ctx, p.x, p.y, 0.9);
      if (!cur) {
        if (camX > 0) arrow(ctx, ARROW_L, -1, t, pan < 0);
        if (camX < PW - W) arrow(ctx, ARROW_R, 1, t, pan > 0);
      }
      button(ctx, BTN_UNDO, api.t(L.undo), history.length ? '#ff9f1c' : '#cfc6b4', t, { icon: '↶', size: 26 });
      button(ctx, BTN_ERASE, api.t(L.erase), '#ff8ac2', t, { icon: '⌫', size: 26, on: erasing });
      button(ctx, BTN_RIDE, api.t(L.ride), strokes.length ? '#5de2a5' : '#cfc6b4', t, { icon: '▶', size: 34, pulse: strokes.length > 0 && !cur });
      drawMap(ctx);
      if (!cur && !eraseBatch) {
        if (erasing) hint(ctx, api.t(L.eraseHint), 140, 26, 560, '#ff8ac2');
        else if (!strokes.length) {
          const bob = Math.sin(t * 4) * 4;
          hint(ctx, api.t(L.drawHint), 140 + bob, 34, 600, '#4d8dff');
          hint(ctx, api.t(L.drawHint2), 186 + bob, 22, 600, '#5a4a6e');
          if (page === 1) {
            ctx.save(); ctx.translate(-camX, 0); ctx.setLineDash([3, 14]); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(26,16,48,0.35)'; ctx.lineWidth = 6;
            ctx.beginPath(); ctx.moveTo(rampEnd[0] + 20, rampEnd[1] + 6); ctx.quadraticCurveTo((rampEnd[0] + lip[0]) / 2, lip[1] + 40, lip[0], lip[1]);
            ctx.lineDashOffset = -t * 30; ctx.stroke(); ctx.restore();
          }
        } else if (page === 1 && camX < 40) hint(ctx, api.t(L.panHint), 140, 24, 600, '#ff9f1c');
        else if (page === 1 && camX > PW - W - 40) hint(ctx, api.t(L.rideHint), 140, 26, 600, '#5de2a5');
      }
    }
    if (msg) {
      const k = 1 + Math.max(0, msg.t - 1.1) * 2;
      ctx.save(); ctx.translate(W / 2, 250); ctx.scale(k, k);
      cel.text(ctx, msg.text, 0, 0, fitSize(ctx, msg.text, 800, 66), msg.color);
      ctx.restore();
    }
    if (phase === 'result') drawResult(ctx, t, api);
    if (turn) {
      // page turn: a fresh sheet of paper slides over and away
      const x = W * (1 - 2 * turn.t);
      ctx.save();
      ctx.fillStyle = 'rgba(26,16,48,0.18)'; ctx.fillRect(x - 14, 0, 14, H);
      ctx.fillStyle = '#fffaf0'; ctx.fillRect(x, 0, W, H);
      ctx.strokeStyle = 'rgba(80,140,220,0.25)'; ctx.lineWidth = 2;
      for (let y = 100; y < H; y += 34) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + W, y); ctx.stroke(); }
      ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      const lab = `${api.t(L.page)} ${turn.t < 0.5 ? page + 1 : page}`;
      cel.text(ctx, lab, x + W / 2, H / 2, 64, '#4d8dff');
      drawPencil(ctx, x + W / 2 + 150, H / 2 + 40, 1.2);
      ctx.restore();
    }
  }

  AG.create({
    id: 'sledder',
    title: { en: 'Sketchbook Sledder', tr: 'Çizgi Kızağı' },
    help: {
      en: 'Drag to draw snowy tracks on the sketchbook page: slopes, ramps, jumps and loop-de-loops. The page goes on to the right, so scroll with the arrows or the strip at the bottom.\nTap RIDE! and the sledder slides down your track on real physics. Grab stars, fly through the air, loop the loop and reach the flag. Land too hard or upside down and you crash.\nA run is 3 pages with one ride each; two crashes end it early.',
      tr: 'Çizim defterinin sayfasına sürükleyerek karlı pistler çiz: yokuşlar, rampalar, atlayışlar ve çemberler. Sayfa sağa doğru devam eder; oklarla ya da alttaki şeritle kaydır.\nKAY!\'a dokun, kızakçı gerçek fizikle pistinden kaysın. Yıldızları topla, havada uç, çember çevir ve bayrağa ulaş. Çok sert ya da baş aşağı inersen kaza yaparsın.\nBir tur, her birinde tek sürüş olan 3 sayfadır; iki kaza turu erken bitirir.'
    },
    controls: {
      en: 'Drag a finger or the mouse to draw · Hold the ◀ ▶ arrows or drag the bottom strip to scroll · Tap UNDO, ERASE (then drag over a line) and RIDE! · Keys: arrows scroll, Z undo, E erase, Enter ride',
      tr: 'Çizmek için parmağını ya da fareyi sürükle · Kaydırmak için ◀ ▶ oklarına basılı tut ya da alttaki şeridi sürükle · GERİ AL, SİL (sonra çizginin üstünden sürükle) ve KAY!\'a dokun · Tuşlar: oklar kaydırır, Z geri al, E sil, Enter kayışı başlatır'
    },
    ambient: ['birds-1', 0.07],
    coinRate: 0.016,
    mastery: 7000,
    upgrades: [
      { id: 'ink', icon: '✏️', max: 5, cost: 30, name: { en: 'Bigger Pencil', tr: 'Büyük Kalem' }, desc: { en: '+15% ink on every page: longer tracks, more loops and jumps', tr: 'Her sayfada +%15 mürekkep: daha uzun pistler, daha çok çember ve atlayış' } },
      { id: 'sturdy', icon: '🛷', max: 4, cost: 40, name: { en: 'Sturdy Sled', tr: 'Sağlam Kızak' }, desc: { en: '+20% landing strength and a wider safe tilt per level: survive harder, wilder landings', tr: 'Seviye başına +%20 iniş dayanıklılığı ve daha geniş güvenli eğim: daha sert, daha çılgın inişlerden sağ çık' } },
      { id: 'stunt', icon: '⭐', max: 4, cost: 35, name: { en: 'Stunt Show', tr: 'Gösteri Şovu' }, desc: { en: '+25% star, airtime and loop points and a wider star grab per level', tr: 'Seviye başına +%25 yıldız, havada kalma ve çember puanı, daha geniş yıldız toplama' } },
      { id: 'helmet', icon: '⛑️', max: 2, cost: 80, grow: 2.2, name: { en: 'Bounce Helmet', tr: 'Zıplayan Kask' }, desc: { en: 'Each level: once per run, a crash becomes a big bounce and the ride goes on', tr: 'Her seviye: turda bir kez kaza büyük bir zıplamaya dönüşür, sürüş devam eder' } }
    ],
    init, reset, update, draw, down, move, up, keyDown
  });
})();
