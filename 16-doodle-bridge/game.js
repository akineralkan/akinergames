/* Doodle Bridge / Çizgi Köprü
   Drag once to draw one line, then a tiny two-wheeled car drives itself across it. The car is two wheel particles
   held at a fixed wheelbase (position-based dynamics, 10 substeps a frame), pushed out of every segment: the drawn
   polyline and the ledges alike. */
(function () {
  const { W, H, cel, rand, clamp, lerp } = AG;
  const INK = AG.INK;
  const PIT = 552;             // surface of the water / tips of the spikes
  const R = 13, WB = 46;       // wheel radius, wheelbase
  const G = 980, LH = 4.5;     // gravity, half thickness of the drawn line
  const SUB = 10, VMAXABS = 950;
  const BTN_GO = { x: W - 182, y: H - 88, w: 166, h: 72 };
  const BTN_RE = { x: 16, y: H - 88, w: 166, h: 72 };

  const L = {
    go: { en: 'GO!', tr: 'BAŞLA!' },
    redraw: { en: 'REDRAW', tr: 'TEKRAR ÇİZ' },
    level: { en: 'Level', tr: 'Bölüm' },
    drawHint: { en: 'Drag to draw a bridge!', tr: 'Köprü çizmek için sürükle!' },
    drawHint2: { en: 'One line only: your pencil is your ink', tr: 'Tek çizgi: kalemin, mürekkebin kadar' },
    readyHint: { en: 'Tap GO! or drag a new line', tr: 'BAŞLA!\'ya dokun ya da yeni çizgi sürükle' },
    outInk: { en: 'Out of ink!', tr: 'Mürekkep bitti!' },
    clear: { en: 'LEVEL CLEAR!', tr: 'BÖLÜM GEÇİLDİ!' },
    inkBonus: { en: 'Ink bonus +{n}', tr: 'Mürekkep bonusu +{n}' },
    allStars: { en: 'ALL STARS! +2 coins', tr: 'TÜM YILDIZLAR! +2 altın' },
    milestone: { en: '{n} levels! +3 coins', tr: '{n} bölüm! +3 altın' },
    splash: { en: 'SPLASH!', tr: 'CUMBURLOP!' },
    spikes: { en: 'YIKES!', tr: 'EYVAH!' },
    bonk: { en: 'BONK!', tr: 'BONK!' },
    flip: { en: 'FLIPPED!', tr: 'TAKLA ATTI!' },
    stuck: { en: 'STALLED!', tr: 'TAKILDI!' },
    lifeLost: { en: '-1 life', tr: '-1 can' },
    spare: { en: 'SPARE CAR!', tr: 'YEDEK ARABA!' },
    spareSub: { en: 'A spare car saved your run', tr: 'Yedek araba turunu kurtardı' },
    lastLife: { en: 'Last car!', tr: 'Son araba!' }
  };

  let A, scratch;
  let inkMax = 640, inkCap = 640, accel = 520, vmax = 240, starPts = 30, reach = 34, spare = 0;   // set from the upgrades in reset()
  let n, lives, phase, lt, led, ledgeSegs, lineSegs, allSegs, stars, obs, line, inkUsed, drawing, backup, outInk;
  let car, fx, pops, shake, flash, crashT, crashKind, winT, turn, banner, msg, starsLvl, cleared, lastMoveT, seed, hatch;
  let clouds, lastDraw = 0;

  /* ---------- helpers ---------- */
  const fmtT = (o, k) => A.t(o).replace('{n}', k);
  function seg(x1, y1, x2, y2, h) {
    const ex = x2 - x1, ey = y2 - y1;
    return { x1, y1, x2, y2, h, ex, ey, l2: ex * ex + ey * ey || 1,
      minx: Math.min(x1, x2), maxx: Math.max(x1, x2), miny: Math.min(y1, y2), maxy: Math.max(y1, y2) };
  }
  function pop(x, y, text, color, size, life) { pops.push({ x, y, text, color: color || '#ffd23f', size: size || 30, t: life || 1.2, max: life || 1.2 }); }
  function inBtn(b, x, y, pad) { pad = pad || 8; return x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad; }
  function fitSize(ctx, str, maxW, size) {
    ctx.save(); ctx.font = `${size}px ${cel.FONT}`; const w = ctx.measureText(str).width; ctx.restore();
    return w > maxW ? Math.floor(size * maxW / w) : size;
  }
  function polyLen(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; }

  /* ---------- level ---------- */
  function makeLevel(k) {
    const gap = Math.min(545, 205 + k * 27 + rand(-25, 25));
    const Lx = Math.round(rand(190, 235));
    const Rx = Math.round(Math.min(768, Lx + gap));
    const dh = Math.min(165, 18 + k * 14);
    const Ly = Math.round(rand(320, 430));
    const Ry = Math.round(clamp(Ly + rand(-dh, dh * 0.6), 250, 455));
    const pit = k === 1 ? 'water' : (Math.random() < 0.5 ? 'water' : 'spikes');
    led = { Lx, Ly, Rx, Ry, pit, flagX: Math.min(W - 62, Rx + 108) };
    ledgeSegs = [
      seg(-2, -900, -2, Ly, 0), seg(-2, Ly, Lx, Ly, 0), seg(Lx, Ly, Lx, H + 60, 0),
      seg(Rx, H + 60, Rx, Ry, 0), seg(Rx, Ry, W + 2, Ry, 0), seg(W + 2, Ry, W + 2, -900, 0)
    ];
    const arch = rand(35, 85);
    const chord = t => [lerp(Lx, Rx, t), lerp(Ly, Ry, t) - Math.sin(Math.PI * t) * arch];
    stars = [0.25, 0.5, 0.75].map(t => { const p = chord(t); return { x: p[0], y: p[1] - 30, got: false, ph: rand(0, 6) }; });
    if (k >= 3) { const s = stars[Math.floor(rand(0, 3))]; s.y -= rand(55, 95); }
    obs = [];
    const nObs = k >= 12 ? 3 : k >= 8 ? 2 : k >= 4 ? 1 : 0;
    for (let i = 0; i < nObs; i++) {
      const t = nObs === 1 ? rand(0.42, 0.58) : lerp(0.32, 0.68, i / (nObs - 1)) + rand(-0.04, 0.04);
      const sy = lerp(Ly, Ry, t);
      const moving = k >= 6 && (i === 0 || Math.random() < 0.45);
      obs.push({ x: lerp(Lx, Rx, t), y0: clamp(sy + (k >= 9 ? rand(-25, 40) : rand(5, 40)), 190, PIT - 90), y: 0, r: moving ? 25 : 23,
        amp: moving ? rand(45, 75) + Math.min(30, k * 2) : 0, ph: rand(0, 6), sp: rand(1.5, 2.3) + Math.min(1, k * 0.05), saw: moving, spin: 0 });
    }
    for (const s of stars) for (const o of obs) {
      if (Math.hypot(s.x - o.x, s.y - o.y0) < o.r + o.amp + 46) s.y = o.y0 - o.amp - o.r - 50;
    }
    for (const s of stars) s.y = clamp(s.y, 130, PIT - 60);
    for (const o of obs) o.y = o.y0;
    seed = Math.floor(rand(0, 1000));
    hatch = [];
    for (let i = 0; i < 26; i++) hatch.push({ x: rand(0, 1), y: rand(0.12, 1), l: rand(8, 18) });
    // every level hands you a slightly shorter pencil
    inkCap = Math.round(inkMax * clamp(1.025 - 0.025 * k, 0.6, 1));
    line = []; lineSegs = []; allSegs = ledgeSegs.slice(); inkUsed = 0; drawing = false; backup = null; outInk = false;
    starsLvl = 0; phase = 'draw'; lt = 0;
    placeCar();
    banner = { t: 1.4, text: `${A.t(L.level)} ${k}` };
  }
  function placeCar() {
    const y = led.Ly - R;
    const w = x => ({ x, y, px: x, py: y, vx: 0, vy: 0, cn: null, nx: 0, ny: 0 });
    car = { a: w(52), b: w(52 + WB), spin: 0, flipT: 0, stillT: 0, driveT: 0, frozen: false, sink: false, bob: 0 };
  }
  function rebuildLineSegs() {
    lineSegs = [];
    for (let i = 1; i < line.length; i++) lineSegs.push(seg(line[i - 1][0], line[i - 1][1], line[i][0], line[i][1], LH));
    allSegs = ledgeSegs.concat(lineSegs);
  }

  /* ---------- physics ---------- */
  function pushOut(p, r, acc) {
    let hit = false;
    for (const s of allSegs) {
      const rr = r + s.h;
      if (p.x < s.minx - rr || p.x > s.maxx + rr || p.y < s.miny - rr || p.y > s.maxy + rr) continue;
      const t = clamp(((p.x - s.x1) * s.ex + (p.y - s.y1) * s.ey) / s.l2, 0, 1);
      const qx = s.x1 + s.ex * t, qy = s.y1 + s.ey * t;
      let nx = p.x - qx, ny = p.y - qy;
      const d = Math.hypot(nx, ny);
      if (d >= rr) continue;
      if (d < 1e-6) { const l = Math.sqrt(s.l2); nx = s.ey / l; ny = -s.ex / l; if (ny > 0) { nx = -nx; ny = -ny; } } else { nx /= d; ny /= d; }
      p.x = qx + nx * rr; p.y = qy + ny * rr;
      if (acc) { acc.nx += nx; acc.ny += ny; }
      hit = true;
    }
    return hit;
  }
  function touches(px, py, r) {
    for (const s of allSegs) {
      const rr = r + s.h;
      if (px < s.minx - rr || px > s.maxx + rr || py < s.miny - rr || py > s.maxy + rr) continue;
      const t = clamp(((px - s.x1) * s.ex + (py - s.y1) * s.ey) / s.l2, 0, 1);
      if (Math.hypot(px - (s.x1 + s.ex * t), py - (s.y1 + s.ey * t)) < rr) return true;
    }
    return false;
  }
  function frame() {
    const a = car.a, b = car.b;
    const hx = b.x - a.x, hy = b.y - a.y, hl = Math.hypot(hx, hy) || 1;
    const dx = hx / hl, dy = hy / hl;
    return { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, dx, dy, ux: dy, uy: -dx };
  }
  function substep(h, drive, brake) {
    const ws = [car.a, car.b];
    const f = frame();
    for (const w of ws) {
      w.vy += G * h;
      if (w.cn && drive) {
        let tx = -w.cn.y, ty = w.cn.x;
        if (tx * f.dx + ty * f.dy < 0) { tx = -tx; ty = -ty; }
        const vt = w.vx * tx + w.vy * ty;
        if (vt < vmax) { const k = Math.min(accel * h, vmax - vt); w.vx += tx * k; w.vy += ty * k; }
      }
      if (w.cn && brake) { w.vx *= 1 - Math.min(1, 5 * h); }
      w.px = w.x; w.py = w.y; w.x += w.vx * h; w.y += w.vy * h;
      w.nx = 0; w.ny = 0;
    }
    for (let it = 0; it < 3; it++) {
      const ex = car.b.x - car.a.x, ey = car.b.y - car.a.y, el = Math.hypot(ex, ey) || 1, k = (el - WB) / el * 0.5;
      car.a.x += ex * k; car.a.y += ey * k; car.b.x -= ex * k; car.b.y -= ey * k;
      for (const w of ws) pushOut(w, R, w);
      // the chassis: a round body just above the axle, so a sharp peak can't slice through the car
      const g = frame();
      const c = { x: g.mx + g.ux * 12, y: g.my + g.uy * 12 }, c0x = c.x, c0y = c.y;
      if (pushOut(c, 12, null)) { const ox = c.x - c0x, oy = c.y - c0y; for (const w of ws) { w.x += ox; w.y += oy; } }
    }
    for (const w of ws) {
      w.vx = (w.x - w.px) / h; w.vy = (w.y - w.py) / h;
      const sp = Math.hypot(w.vx, w.vy);
      if (sp > VMAXABS) { w.vx *= VMAXABS / sp; w.vy *= VMAXABS / sp; }
      if (w.nx || w.ny) {
        const l = Math.hypot(w.nx, w.ny); w.cn = { x: w.nx / l, y: w.ny / l };
        w.vx *= 1 - 0.25 * h; w.vy *= 1 - 0.25 * h;      // rolling resistance
      } else w.cn = null;
    }
  }

  function stepPhysics(dt, drive, brake) {
    if (car.frozen) return;
    const f0 = frame(), v0y = (car.a.vy + car.b.vy) / 2;
    const h = dt / SUB;
    for (let i = 0; i < SUB; i++) {
      substep(h, drive, brake);
      if (car.sink) for (const w of [car.a, car.b]) if (w.y > PIT) { w.vx *= 0.9; w.vy = Math.min(w.vy * 0.9, 60); }
    }
    const f = frame();
    const vx = (car.a.vx + car.b.vx) / 2, vy = (car.a.vy + car.b.vy) / 2;
    car.spin += (vx * f.dx + vy * f.dy) * dt / R;
    // a hard landing thumps and kicks up pencil dust
    const grounded = car.a.cn || car.b.cn;
    if (grounded && v0y - vy > 260) {
      A.sfx('punch-hit', { vol: 0.25, rate: 0.8, max: 260, voices: 2 });
      cel.burst(fx, f.mx, f.my + R, 8, ['#d9cbb0', '#ffffff', '#b8a98c'], { max: 140, rmax: 6 });
      shake = Math.max(shake, 4);
    }
    if (drive && grounded && Math.hypot(vx, vy) > 120 && Math.random() < 0.35) {
      const w = Math.random() < 0.5 ? car.a : car.b;
      fx.push({ x: w.x - f.dx * 8, y: w.y + R - 2, vx: -f.dx * rand(30, 80), vy: rand(-60, -20), life: 0.4, max: 0.4, r: rand(3, 6), color: '#e8dcc2', line: 2 });
    }
    return f0;
  }

  /* ---------- game flow ---------- */
  function init(api) {
    A = api;
    scratch = api.loop('quill-write-1', 0.32);
    clouds = Array.from({ length: 4 }, (_, i) => ({ x: 120 + i * 240 + rand(-40, 40), y: rand(120, 210), s: rand(0.45, 0.7), v: rand(6, 14) }));
  }

  function reset(api) {
    A = api;
    // Rule 2: every upgrade is read here, once per run
    inkMax = Math.round(640 * (1 + 0.15 * api.lvl('ink')));
    accel = 600 * (1 + 0.18 * api.lvl('grip'));
    vmax = 250 * (1 + 0.06 * api.lvl('grip'));
    starPts = Math.round(30 * (1 + 0.35 * api.lvl('shine')));
    reach = 34 + 9 * api.lvl('shine');
    spare = api.lvl('spare');
    n = 1; lives = 3; cleared = 0;
    fx = []; pops = []; shake = 0; flash = 0; crashT = 0; crashKind = ''; winT = 0; turn = null; msg = null; lastMoveT = -1;
    makeLevel(1);
    api.debug = () => ({ phase, crashKind, busy: !!turn && turn.t < 0.55, n, lives, spare, inkMax: inkCap, inkBase: inkMax, inkUsed, line, led, stars, obs, car, cleared, outInk, BTN_GO, BTN_RE,
      jump(k) { n = k; makeLevel(k); }, setLine(pts) { line = pts.map(p => [p[0], p[1]]); inkUsed = polyLen(line); rebuildLineSegs(); phase = 'ready'; } });
  }

  function beginStroke(x, y) {
    backup = line.length ? { line, inkUsed, outInk } : null;
    line = [[x, y]]; inkUsed = 0; outInk = false; drawing = true; lineSegs = []; allSegs = ledgeSegs.slice();
    A.sfx('sfx-ui-click-soft', { vol: 0.3 });
  }
  function down(x, y, api) {
    if (api.time < 0.12 || (turn && turn.t < 0.55)) return;   // the tap that started the run, or the first half of a page turn
    if (phase === 'ready') {
      if (inBtn(BTN_GO, x, y)) { go(); return; }
      if (inBtn(BTN_RE, x, y)) { redraw(); return; }
      beginStroke(clamp(x, 4, W - 4), clamp(y, 60, H - 8));
      return;
    }
    if (phase === 'draw') beginStroke(clamp(x, 4, W - 4), clamp(y, 60, H - 8));
  }
  function move(x, y) {
    if (!drawing || outInk) return;
    x = clamp(x, 4, W - 4); y = clamp(y, 60, H - 8);
    const l = line[line.length - 1];
    let d = Math.hypot(x - l[0], y - l[1]);
    if (d < 7) return;
    const left = inkCap - inkUsed;
    if (d >= left) {
      const k = left / d; x = l[0] + (x - l[0]) * k; y = l[1] + (y - l[1]) * k; d = left;
      outInk = true;
      A.sfx('sfx-wood-thud-error', { vol: 0.4 });
      pop(x, y - 30, A.t(L.outInk), '#ff5a6e', 28);
      shake = Math.max(shake, 3);
    }
    line.push([x, y]); inkUsed += d; lastMoveT = lt;
    if (Math.random() < 0.5) fx.push({ x, y, vx: rand(-50, 50), vy: rand(-80, -10), life: 0.45, max: 0.45, r: rand(2, 4), color: Math.random() < 0.5 ? '#ff9f1c' : '#6b5b4a', g: 300, line: 2 });
  }
  function up() {
    if (!drawing) return;
    drawing = false;
    if (line.length < 2 || inkUsed < 16) {
      if (backup) { line = backup.line; inkUsed = backup.inkUsed; outInk = backup.outInk; rebuildLineSegs(); phase = 'ready'; }
      else { line = []; inkUsed = 0; phase = 'draw'; }
      backup = null;
      return;
    }
    backup = null;
    // one smoothing pass takes the wobble out of a finger stroke (ends stay put)
    if (line.length > 3) {
      const s = line.map(p => p.slice());
      for (let i = 1; i < line.length - 1; i++) { s[i][0] = (line[i - 1][0] + 2 * line[i][0] + line[i + 1][0]) / 4; s[i][1] = (line[i - 1][1] + 2 * line[i][1] + line[i + 1][1]) / 4; }
      line = s;
    }
    inkUsed = Math.min(inkCap, polyLen(line));
    rebuildLineSegs();
    phase = 'ready';
    A.sfx('sfx-ui-click', { vol: 0.35 });
    const e = line[line.length - 1];
    cel.burst(fx, e[0], e[1], 6, ['#ff9f1c', '#ffd23f'], { max: 120 });
  }
  function keyDown(code) {
    if (code === 'Enter' || code === 'Space' || code === 'KeyG') go();
    else if (code === 'KeyR' || code === 'Backspace') redraw();
  }
  function go() {
    if (phase !== 'ready' || drawing) return;
    phase = 'drive'; car.driveT = 0; car.stillT = 0; car.flipT = 0;
    A.sfx('sfx-ui-click', { vol: 0.5 });
    A.sfx('trailer-woosh-quick', { vol: 0.4, max: 800 });
    A.fx('cfxr-lines-poof', car.a.x - 10, car.a.y, 120);
  }
  function redraw() {
    if (phase !== 'ready' || drawing) return;
    for (let i = 0; i < line.length; i += 4) cel.burst(fx, line[i][0], line[i][1], 2, ['#ffb3c6', '#ffffff'], { max: 90, rmax: 5 });
    line = []; inkUsed = 0; outInk = false; lineSegs = []; allSegs = ledgeSegs.slice(); phase = 'draw';
    A.sfx('sfx-page-turn', { vol: 0.45, max: 700 });
  }

  function crash(kind) {
    if (phase !== 'drive') return;
    phase = 'crash'; crashKind = kind; crashT = 0;
    const f = frame();
    msg = { t: 1.3, text: A.t(L[kind]), color: kind === 'splash' ? '#6ec9ff' : '#ff5a6e' };
    if (kind === 'splash') {
      car.sink = true;
      A.sfx('splash-3', { vol: 0.7 });
      A.fx('cfxr-water-splash', f.mx, PIT - 10, 220);
      cel.burst(fx, f.mx, PIT, 22, ['#6ec9ff', '#ffffff', '#3d8bff'], { max: 320, g: 700 });
      shake = Math.max(shake, 8);
    } else if (kind === 'spikes') {
      car.frozen = true;
      A.sfx('heavy-impacts', { vol: 0.65, max: 1000 });
      A.fx('cfxr2-ground-hit-alt-debris-lit', f.mx, PIT - 10, 220);
      cel.burst(fx, f.mx, f.my, 20, ['#ff4d5e', '#ffffff', '#9aa3b8'], { max: 300, g: 600 });
      shake = Math.max(shake, 16); flash = 0.25;
    } else if (kind === 'bonk') {
      A.sfx('punch-hit', { vol: 0.7, max: 700 });
      A.fx('cfxr3-hit-misc-a', f.mx, f.my, 160);
      cel.burst(fx, f.mx, f.my, 16, ['#ffffff', '#ffd23f', '#9aa3b8'], { max: 260 });
      shake = Math.max(shake, 12); flash = 0.2;
    } else if (kind === 'flip') {
      A.sfx('heavy-impacts', { vol: 0.45, max: 700 });
      A.fx('cfxr3-hit-misc-f-smoke', f.mx, f.my, 150);
      shake = Math.max(shake, 8);
    } else {
      A.sfx('sfx-wood-thud-error', { vol: 0.5 });
      A.fx('cfxr3-hit-misc-f-smoke-only', f.mx + f.ux * 30, f.my + f.uy * 30, 130);
    }
  }
  function afterCrash() {
    if (lives > 1) {
      lives--;
      A.sfx('sfx-player-hurt', { vol: 0.45 });
      pop(W / 2, 250, A.t(lives === 1 ? L.lastLife : L.lifeLost), '#ff5a6e', 34, 1.3);
    } else if (spare > 0) {
      // second chance: a spare car rolls in instead of the run ending
      spare--;
      A.sfx('sfx-shield-block', { vol: 0.6 });
      A.sfx('magic-shimmer-glass', { vol: 0.4, max: 1400 });
      A.fx('cfxr2-pickup-heart', 80, led.Ly - 40, 170);
      A.fx('cfxr-magic-poof', 80, led.Ly - 20, 180);
      pop(W / 2, 220, A.t(L.spare), '#5de2a5', 52, 1.8);
      pop(W / 2, 270, A.t(L.spareSub), '#ffffff', 26, 1.8);
      flash = 0.3;
    } else {
      lives = 0;
      A.end();
      return;
    }
    placeCar();
    car.a.y -= 40; car.b.y -= 40; car.a.py = car.a.y; car.b.py = car.b.y;   // drops in from above
    phase = 'ready'; crashKind = '';
    A.fx('cfxr-smoke-poof', 75, led.Ly - 30, 130);
    if (!line.length) phase = 'draw';
  }
  function win() {
    phase = 'win'; winT = 0; cleared++;
    const clearPts = 60 + 15 * n;
    const inkPts = Math.floor((inkCap - inkUsed) / 5);
    A.addScore(clearPts + inkPts);
    A.sfx('level-up', { vol: 0.5 });
    A.sfx('magic-chimes', { vol: 0.3, max: 1500 });
    A.fx('cfxr3-hit-magical-stars-rainbow', led.flagX, led.Ry - 70, 260);
    cel.burst(fx, led.flagX, led.Ry - 80, 30, ['#ff5a8a', '#ffd23f', '#5de2a5', '#6ec9ff', '#ffffff'], { max: 360, g: 500, life: 1.2 });
    msg = { t: 1.5, text: A.t(L.clear), color: '#5de2a5' };
    pop(led.flagX - 40, led.Ry - 150, `+${clearPts}`, '#ffd23f', 36, 1.5);
    if (inkPts > 0) pop(W / 2, 330, fmtT(L.inkBonus, inkPts), '#ff9f1c', 28, 1.6);
    if (starsLvl === stars.length) {
      A.addCoins(2);
      A.sfx('crystal-ping-1', { vol: 0.5 });
      A.fx('cfxr2-pickup-magic-stars', W / 2, 380, 180);
      pop(W / 2, 380, A.t(L.allStars), '#ffd23f', 30, 1.7);
    }
    if (cleared % 5 === 0) {
      A.addCoins(3);
      A.sfx('rpg-item-jingle', { vol: 0.45 });
      pop(W / 2, 420, fmtT(L.milestone, cleared), '#ffffff', 28, 1.8);
    }
  }

  function update(dt, api) {
    lt += dt;
    for (const o of obs) { o.y = o.y0 + o.amp * Math.sin(lt * o.sp + o.ph); o.spin += dt * (o.saw ? 9 : 1.2); }
    for (const c of clouds) { c.x += c.v * dt; if (c.x > W + 120) c.x = -120; }
    scratch.set(drawing && !outInk && lt - lastMoveT < 0.12, 0.32);
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    if (msg) { msg.t -= dt; if (msg.t <= 0) msg = null; }

    if (turn) {
      const was = turn.t;
      turn.t += dt / 0.8;
      if (was < 0.5 && turn.t >= 0.5) { n++; makeLevel(n); }
      if (turn.t >= 1) turn = null;
      return;
    }

    if (phase === 'ready' || phase === 'draw') {
      // a respawned car settles onto the ledge
      if (car.a.y < led.Ly - R - 0.5 || car.a.vy) stepPhysics(dt, false, true);
      return;
    }
    if (phase === 'drive') {
      stepPhysics(dt, true, false);
      car.driveT += dt;
      const f = frame();
      // stars
      for (const s of stars) {
        if (s.got) continue;
        if (Math.hypot(s.x - f.mx, s.y - f.my + 10) < reach || Math.hypot(s.x - car.a.x, s.y - car.a.y) < reach - 8 || Math.hypot(s.x - car.b.x, s.y - car.b.y) < reach - 8) {
          s.got = true; starsLvl++;
          api.addScore(starPts); api.addCoins(1);
          api.sfx('item-pickup', { vol: 0.55 });
          api.fx('cfxr2-pickup-magic-star', s.x, s.y, 110);
          cel.burst(fx, s.x, s.y, 12, ['#ffd23f', '#ffffff', '#ff9f1c']);
          pop(s.x, s.y - 24, `+${starPts}`, '#ffd23f', 28);
        }
      }
      // hazards
      const pitHit = (car.a.y > PIT - R + (led.pit === 'water' ? 8 : -2)) || (car.b.y > PIT - R + (led.pit === 'water' ? 8 : -2));
      if (pitHit) { crash(led.pit === 'water' ? 'splash' : 'spikes'); return; }
      for (const o of obs) {
        const hitW = w => Math.hypot(w.x - o.x, w.y - o.y) < o.r + R - 3;
        const bx = f.mx + f.ux * 16, by = f.my + f.uy * 16;
        if (hitW(car.a) || hitW(car.b) || Math.hypot(bx - o.x, by - o.y) < o.r + 14) {
          const nx = f.mx - o.x, ny = f.my - o.y, l = Math.hypot(nx, ny) || 1;
          for (const w of [car.a, car.b]) { w.vx = nx / l * 380; w.vy = ny / l * 380 - 120; }
          crash('bonk'); return;
        }
      }
      if (touches(f.mx + f.ux * 40, f.my + f.uy * 40, 3)) { crash(f.uy < 0 ? 'bonk' : 'flip'); return; }
      if (f.uy > 0.25) { car.flipT += dt; if (car.flipT > 0.45) { crash('flip'); return; } } else car.flipT = 0;
      const sp = Math.hypot((car.a.vx + car.b.vx) / 2, (car.a.vy + car.b.vy) / 2);
      if (sp < 14) car.stillT += dt; else car.stillT = 0;
      if (car.stillT > 1.4 || car.driveT > 16) { crash('stuck'); return; }
      if (f.mx > led.flagX) win();
      return;
    }
    if (phase === 'crash') {
      crashT += dt;
      stepPhysics(dt, false, false);
      if (crashKind === 'splash' && Math.random() < 0.3) fx.push({ x: frame().mx + rand(-20, 20), y: Math.min(frame().my, H - 20), vx: 0, vy: -60, life: 0.6, max: 0.6, r: rand(3, 6), color: '#bfe6ff', line: 2 });
      if (crashT > 1.35) afterCrash();
      return;
    }
    if (phase === 'win') {
      winT += dt;
      stepPhysics(dt, false, true);
      if (winT > 1.7) { turn = { t: 0 }; A.sfx('sfx-page-turn', { vol: 0.5, max: 800 }); }
    }
  }

  /* ---------- drawing ---------- */
  function drawPaper(ctx, t) {
    cel.sky(ctx, '#fffaf0', '#f3e9d2');
    ctx.save();
    ctx.strokeStyle = 'rgba(80,140,220,0.22)'; ctx.lineWidth = 2;
    for (let y = 104; y < H; y += 34) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(230,80,110,0.28)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(92, 0); ctx.lineTo(92, H); ctx.stroke();
    // pencil doodles in the margins: a sun and a few birds
    ctx.strokeStyle = 'rgba(70,60,90,0.35)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(860, 150, 26, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 10; i++) {
      const an = i * Math.PI / 5 + t * 0.2;
      ctx.beginPath(); ctx.moveTo(860 + Math.cos(an) * 34, 150 + Math.sin(an) * 34); ctx.lineTo(860 + Math.cos(an) * 46, 150 + Math.sin(an) * 46); ctx.stroke();
    }
    for (let i = 0; i < 3; i++) {
      const bx = (520 + i * 70 + t * 12) % (W + 80) - 40, by = 130 + i * 18 + Math.sin(t * 2 + i) * 4, fl = Math.sin(t * 6 + i) * 5;
      ctx.beginPath(); ctx.moveTo(bx - 12, by - 2 - fl); ctx.quadraticCurveTo(bx - 5, by - 6, bx, by); ctx.quadraticCurveTo(bx + 5, by - 6, bx + 12, by - 2 - fl); ctx.stroke();
    }
    ctx.restore();
    ctx.save(); ctx.globalAlpha = 0.85;
    for (const c of clouds) cel.cloud(ctx, c.x, c.y, c.s, '#ffffff');
    ctx.restore();
  }
  function drawPit(ctx, t) {
    const x0 = led.Lx - 10, x1 = led.Rx + 10;
    if (led.pit === 'water') {
      cel.shape(ctx, c => {
        c.moveTo(x0, H + 10);
        for (let x = x0; x <= x1; x += 12) c.lineTo(x, PIT + Math.sin(x * 0.045 + t * 3) * 4);
        c.lineTo(x1, H + 10); c.closePath();
      }, '#4da3ff', { line: 5, depth: 10, shade: '#2f7fe0' });
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const x = x0 + 30 + ((i * 97 + t * 25) % Math.max(40, x1 - x0 - 60)), y = PIT + 18 + (i % 3) * 12;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 18, y); ctx.stroke();
      }
      ctx.restore();
    } else {
      cel.rect(ctx, x0, PIT + 16, x1 - x0, H - PIT, '#5a4a6e', { line: 5, depth: 0 });
      const nS = Math.max(3, Math.floor((x1 - x0) / 26));
      const sw = (x1 - x0) / nS;
      for (let i = 0; i < nS; i++) {
        const x = x0 + i * sw;
        cel.poly(ctx, [[x + 1, PIT + 22], [x + sw / 2, PIT - 8], [x + sw - 1, PIT + 22]], '#cfd6e6', { line: 4, depth: 4, shade: '#8a8fa8' });
        cel.poly(ctx, [[x + sw / 2 - 3, PIT - 2], [x + sw / 2, PIT - 8], [x + sw / 2 + 3, PIT - 2]], '#ff5a6e', { line: 0, depth: 0 });
      }
    }
  }
  function drawLedge(ctx, x0, x1, y) {
    cel.rect(ctx, x0, y, x1 - x0, H - y + 30, '#d9a066', { line: 6, depth: 12, shade: '#b57a45' });
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y, x1 - x0, H - y); ctx.clip();
    ctx.strokeStyle = 'rgba(120,70,30,0.45)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (const hh of hatch) {
      const hx = x0 + 14 + hh.x * (x1 - x0 - 28), hy = y + 26 + hh.y * (H - y - 30);
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + hh.l * 0.6, hy - hh.l * 0.6); ctx.stroke();
    }
    ctx.restore();
    cel.rect(ctx, x0 - 2, y - 2, x1 - x0 + 4, 20, '#7ed957', { line: 5, depth: 5, shade: '#58b83a' }, 8);
    for (let x = x0 + 14; x < x1 - 10; x += 34) cel.poly(ctx, [[x, y - 1], [x + 5, y - 11], [x + 10, y - 1]], '#93e86b', { line: 3, depth: 0 });
  }
  function drawFlag(ctx, t) {
    const x = led.flagX, y = led.Ry, wave = phase === 'win' ? 9 : 4;
    cel.rect(ctx, x - 4, y - 118, 8, 118, '#8b5a2b', { line: 4, depth: 3 }, 3);
    cel.circle(ctx, x, y - 122, 7, '#ffd23f', { line: 4, depth: 2 });
    const pts = [];
    for (let i = 0; i <= 6; i++) pts.push([x + 4 + i * 10, y - 114 + Math.sin(t * 6 - i * 0.8) * wave * i / 6]);
    for (let i = 6; i >= 0; i--) pts.push([x + 4 + i * 10, y - 78 + Math.sin(t * 6 - i * 0.8) * wave * i / 6]);
    ctx.save();
    cel.poly(ctx, pts, '#ffffff', { line: 0, depth: 0 });
    ctx.beginPath(); cel.polyPath(ctx, pts); ctx.clip();
    ctx.fillStyle = INK;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) ctx.fillRect(x + 4 + i * 10, y - 120 + j * 10 + Math.sin(t * 6 - i * 0.8) * wave * i / 6, 10, 10);
    ctx.restore();
    cel.shape(ctx, c => cel.polyPath(c, pts), 'rgba(0,0,0,0)', { line: 4, depth: 0 });
  }
  function drawStars(ctx, t) {
    for (const s of stars) {
      if (s.got) continue;
      const y = s.y + Math.sin(t * 3 + s.ph) * 5;
      ctx.save(); ctx.globalAlpha = 0.25; cel.circle(ctx, s.x, y, 24, '#fff3a8', { line: 0, depth: 0 }); ctx.restore();
      cel.star(ctx, s.x, y, 20, 9, 5, '#ffd23f', { line: 4, depth: 5, shade: '#f0a800' }, -Math.PI / 2 + Math.sin(t * 2 + s.ph) * 0.3);
      cel.gloss(ctx, s.x - 5, y - 6, 4, 2.5, 0.8);
    }
  }
  function drawObstacle(ctx, o, t) {
    if (o.saw) {
      ctx.save(); ctx.strokeStyle = 'rgba(70,60,90,0.35)'; ctx.lineWidth = 3; ctx.setLineDash([2, 10]); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(o.x, o.y0 - o.amp); ctx.lineTo(o.x, o.y0 + o.amp); ctx.stroke(); ctx.restore();
      ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.spin);
      const pts = [];
      for (let i = 0; i < 24; i++) { const an = i * Math.PI / 12, r = i % 2 ? o.r - 6 : o.r + 4; pts.push([Math.cos(an) * r, Math.sin(an) * r]); }
      cel.poly(ctx, pts, '#cfd6e6', { line: 4, depth: 5, shade: '#9aa3b8' });
      cel.circle(ctx, 0, 0, 8, '#ff5a6e', { line: 4, depth: 2 });
      ctx.restore();
      return;
    }
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.spin * 0.3);
    for (let i = 0; i < 8; i++) {
      const an = i * Math.PI / 4;
      cel.poly(ctx, [[Math.cos(an - 0.3) * o.r * 0.8, Math.sin(an - 0.3) * o.r * 0.8], [Math.cos(an) * (o.r + 12), Math.sin(an) * (o.r + 12)], [Math.cos(an + 0.3) * o.r * 0.8, Math.sin(an + 0.3) * o.r * 0.8]], '#9aa3b8', { line: 4, depth: 0 });
    }
    ctx.restore();
    cel.circle(ctx, o.x, o.y, o.r, '#7a6a9a', { line: 5, depth: 6 });
    // grumpy face
    cel.circle(ctx, o.x - 8, o.y - 3, 4, '#ffffff', { line: 2, depth: 0 }); cel.circle(ctx, o.x + 8, o.y - 3, 4, '#ffffff', { line: 2, depth: 0 });
    ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(o.x - 13, o.y - 11); ctx.lineTo(o.x - 4, o.y - 8); ctx.moveTo(o.x + 13, o.y - 11); ctx.lineTo(o.x + 4, o.y - 8);
    ctx.moveTo(o.x - 6, o.y + 9); ctx.quadraticCurveTo(o.x, o.y + 5, o.x + 6, o.y + 9); ctx.stroke(); ctx.restore();
  }
  function strokePath(ctx, pts, width, color) {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }
  function drawLine(ctx, pts, ghost) {
    if (pts.length < 2) { if (pts.length) cel.circle(ctx, pts[0][0], pts[0][1], 6, '#ff9f1c', { line: 3, depth: 0 }); return; }
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (ghost) ctx.globalAlpha = 0.5;
    ctx.save(); ctx.translate(3, 5); strokePath(ctx, pts, LH * 2 + 8, 'rgba(60,40,20,0.18)'); ctx.restore();
    strokePath(ctx, pts, LH * 2 + 8, INK);
    strokePath(ctx, pts, LH * 2, '#ff9f1c');
    ctx.save(); ctx.translate(-1, -2); strokePath(ctx, pts, 2.5, 'rgba(255,240,200,0.9)'); ctx.restore();
    ctx.restore();
  }
  function drawPencil(ctx, x, y, t, scale) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.75); ctx.scale(scale || 1, scale || 1);
    cel.poly(ctx, [[0, 0], [14, -7], [14, 7]], '#f3d2a2', { line: 3, depth: 0 });
    cel.poly(ctx, [[0, 0], [5, -2.5], [5, 2.5]], '#4a4458', { line: 0, depth: 0 });
    cel.rect(ctx, 14, -7, 50, 14, '#ffd23f', { line: 3, depth: 3, shade: '#e0a400' });
    cel.rect(ctx, 64, -7, 8, 14, '#cfd6e6', { line: 3, depth: 0 });
    cel.rect(ctx, 72, -7, 10, 14, '#ff8ac2', { line: 3, depth: 2 }, 3);
    ctx.restore();
  }
  function drawCar(ctx, t) {
    const f = frame();
    const ang = Math.atan2(f.dy, f.dx);
    const idle = phase === 'draw' || phase === 'ready';
    const bob = idle ? Math.sin(t * 4) * 1.2 : 0;
    ctx.save(); ctx.translate(f.mx, f.my + bob); ctx.rotate(ang);
    // exhaust puff while driving
    if (phase === 'drive') cel.circle(ctx, -38 - (t * 60) % 14, -10, 4 + (t * 8) % 3, '#e8e2d6', { line: 2, depth: 0 });
    cel.poly(ctx, [[-17, -22], [-11, -40], [11, -40], [19, -22]], '#ffffff', { line: 4, depth: 4, shade: '#d5dcef' });
    cel.poly(ctx, [[-12, -23], [-8, -36], [0, -36], [0, -23]], '#9fdcff', { line: 3, depth: 0 });
    cel.poly(ctx, [[4, -23], [4, -36], [9, -36], [14, -23]], '#9fdcff', { line: 3, depth: 0 });
    // the little driver
    cel.circle(ctx, -4, -29, 5.5, '#ffd9b3', { line: 2.5, depth: 0 });
    cel.circle(ctx, -2, -30, 1.4, INK, { line: 0, depth: 0 });
    cel.rect(ctx, -34, -24, 68, 19, '#ff4d5e', { line: 4, depth: 5, shade: '#d6334a' }, 8);
    cel.rect(ctx, 26, -20, 8, 6, '#ffd23f', { line: 2.5, depth: 0 }, 2);
    cel.rect(ctx, -34, -18, 6, 5, '#ff9f1c', { line: 2.5, depth: 0 }, 2);
    cel.gloss(ctx, -16, -19, 9, 2.5, 0.55);
    ctx.restore();
    for (const w of [car.a, car.b]) {
      const wy = w.y + bob;
      cel.circle(ctx, w.x, wy, R, '#2b2840', { line: 4, depth: 3, shade: '#15132a' });
      cel.circle(ctx, w.x, wy, 5.5, '#cfd6e6', { line: 2.5, depth: 0 });
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(w.x + Math.cos(car.spin) * 2, wy + Math.sin(car.spin) * 2); ctx.lineTo(w.x + Math.cos(car.spin) * 10, wy + Math.sin(car.spin) * 10); ctx.stroke();
      ctx.restore();
    }
  }
  function heart(ctx, x, y, s, color) {
    cel.shape(ctx, c => {
      c.moveTo(x, y + s * 0.9);
      c.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.7, y - s * 1.1, x, y - s * 0.35);
      c.bezierCurveTo(x + s * 0.7, y - s * 1.1, x + s * 1.4, y - s * 0.1, x, y + s * 0.9);
      c.closePath();
    }, color, { line: 4, depth: 3 });
  }
  function miniCar(ctx, x, y, color) {
    cel.rect(ctx, x - 13, y - 7, 26, 10, color, { line: 3, depth: 2 }, 4);
    cel.rect(ctx, x - 6, y - 14, 12, 8, '#ffffff', { line: 3, depth: 0 }, 3);
    cel.circle(ctx, x - 7, y + 4, 4, '#2b2840', { line: 2.5, depth: 0 });
    cel.circle(ctx, x + 7, y + 4, 4, '#2b2840', { line: 2.5, depth: 0 });
  }
  function button(ctx, b, label, color, t, pulse, icon) {
    const k = pulse ? 1 + Math.sin(t * 6) * 0.035 : 1;
    ctx.save(); ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.scale(k, k);
    cel.rect(ctx, -b.w / 2, -b.h / 2, b.w, b.h, color, { line: 5, depth: 8 }, 20);
    cel.gloss(ctx, -b.w / 2 + 28, -b.h / 2 + 14, 16, 5, 0.5);
    const str = (icon ? icon + ' ' : '') + label;
    cel.text(ctx, str, 0, 2, fitSize(ctx, str, b.w - 24, 32), '#ffffff');
    ctx.restore();
  }
  function hint(ctx, str, y, size, maxW, color) {   // a paper label behind the text keeps it readable over the clouds
    const sz = fitSize(ctx, str, maxW, size);
    ctx.save(); ctx.font = `${sz}px ${cel.FONT}`; const w = ctx.measureText(str).width + sz * 1.4; ctx.restore();
    ctx.save(); ctx.globalAlpha = 0.85; cel.rect(ctx, W / 2 - w / 2, y - sz * 0.75, w, sz * 1.5, '#fffaf0', { line: 3, depth: 0 }, sz * 0.75); ctx.restore();
    cel.text(ctx, str, W / 2, y, sz, color);
  }
  function drawHud(ctx, t, api) {
    // the ink pencil: it shrinks as you draw
    const px = 418, py = 38, full = 214;
    const frac = clamp(1 - inkUsed / inkCap, 0, 1);
    ctx.save(); ctx.setLineDash([6, 7]); ctx.strokeStyle = 'rgba(26,16,48,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.rect(px + 18, py - 11, full, 22); ctx.stroke(); ctx.restore();
    const bodyL = Math.max(6, full * frac);
    cel.rect(ctx, px - 2, py - 15, 22, 30, '#ff8ac2', { line: 4, depth: 3 }, 6);
    cel.rect(ctx, px + 12, py - 14, 12, 28, '#cfd6e6', { line: 4, depth: 0 });
    cel.rect(ctx, px + 24, py - 13, bodyL, 26, frac < 0.2 ? '#ff7a5a' : '#ffd23f', { line: 4, depth: 5, shade: frac < 0.2 ? '#d6513a' : '#e0a400' });
    const tx0 = px + 24 + bodyL;
    cel.poly(ctx, [[tx0, py - 13], [tx0 + 22, py], [tx0, py + 13]], '#f3d2a2', { line: 4, depth: 0 });
    cel.poly(ctx, [[tx0 + 14, py - 5], [tx0 + 22, py], [tx0 + 14, py + 5]], '#4a4458', { line: 0, depth: 0 });
    cel.text(ctx, `${Math.round(frac * 100)}%`, px + 24 + Math.max(40, bodyL / 2), py + 1, 20, '#ffffff', { line: 4 });
    // stars of this level
    for (let i = 0; i < stars.length; i++) {
      const got = i < starsLvl;
      cel.star(ctx, px + 80 + i * 40, 84, 14, 6.5, 5, got ? '#ffd23f' : '#efe6d4', { line: 3.5, depth: got ? 3 : 0, shade: '#f0a800' });
    }
    // level, lives, spare cars
    const lab = `${api.t(L.level)} ${n}`;
    const ls = fitSize(ctx, lab, 200, 28);
    ctx.save(); ctx.font = `${ls}px ${cel.FONT}`; const lw = ctx.measureText(lab).width + 36; ctx.restore();
    cel.rect(ctx, W - 16 - lw, 14, lw, 48, '#6ec9ff', { line: 4, depth: 5 }, 24);
    cel.text(ctx, lab, W - 16 - lw / 2, 39, ls, '#ffffff');
    let hx = W - 34;
    for (let i = 0; i < 3; i++) { heart(ctx, hx, 86, 11, i < lives ? '#ff5a6e' : '#e6dccb'); hx -= 32; }
    for (let i = 0; i < spare; i++) { miniCar(ctx, hx - 4, 88, '#5de2a5'); hx -= 36; }
  }

  function draw(ctx, api) {
    const now = performance.now();
    let rdt = lastDraw ? Math.min(0.05, (now - lastDraw) / 1000) : 0;
    lastDraw = now;
    if (api.state === 'paused') rdt = 0;
    const t = api.state === 'playing' ? api.time : now / 1000;
    if (api.state !== 'playing') for (const c of clouds) { c.x += c.v * rdt; if (c.x > W + 120) c.x = -120; }
    shake = Math.max(0, shake - rdt * 40); flash = Math.max(0, flash - rdt * 1.6);

    drawPaper(ctx, t);
    ctx.save();
    if (shake > 0.5) ctx.translate(rand(-shake, shake), rand(-shake, shake));
    drawPit(ctx, t);
    drawLedge(ctx, -30, led.Lx, led.Ly);
    drawLedge(ctx, led.Rx, W + 30, led.Ry);
    drawFlag(ctx, t);
    drawStars(ctx, t);
    for (const o of obs) drawObstacle(ctx, o, t);
    if (api.state === 'menu') {
      // the menu shows a bridge being doodled across the gap
      const k = Math.min(1, (t % 4.2) / 2.6), pts = [];
      const x0 = led.Lx - 50, y0 = led.Ly - 4, x1 = led.Rx + 50, y1 = led.Ry - 4, cx = (x0 + x1) / 2, cy = Math.min(y0, y1) - 90;
      for (let i = 0; i <= 40 * k; i++) { const u = i / 40; pts.push([(1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * cx + u * u * x1, (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * cy + u * u * y1]); }
      if (pts.length > 1) { drawLine(ctx, pts); const e = pts[pts.length - 1]; drawPencil(ctx, e[0], e[1], t); }
    } else if (line.length) drawLine(ctx, line, false);
    if (drawing && backup) drawLine(ctx, backup.line, true);
    drawCar(ctx, t);
    cel.particles(ctx, fx, rdt);
    for (let i = pops.length - 1; i >= 0; i--) {
      const q = pops[i]; q.t -= rdt; q.y -= 40 * rdt;
      if (q.t <= 0) { pops.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = clamp(q.t / q.max * 2.5, 0, 1);
      cel.text(ctx, q.text, q.x, q.y, fitSize(ctx, q.text, W - 40, q.size), q.color); ctx.restore();
    }
    ctx.restore();
    if (flash > 0) { ctx.save(); ctx.globalAlpha = Math.min(0.5, flash); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (api.state === 'menu') return;

    // pencil cursor (mouse hover, or under the finger while drawing)
    const p = api.pointer;
    if (drawing && line.length) { const e = line[line.length - 1]; drawPencil(ctx, e[0], e[1], t); }
    else if (api.state === 'playing' && p.type === 'mouse' && (phase === 'draw' || phase === 'ready') && !inBtn(BTN_GO, p.x, p.y, 0) && !inBtn(BTN_RE, p.x, p.y, 0) && p.y > 60) drawPencil(ctx, p.x, p.y, t, 0.9);

    drawHud(ctx, t, api);
    if (phase === 'ready' && !drawing) {
      button(ctx, BTN_GO, api.t(L.go), '#5de2a5', t, true, '▶');
      button(ctx, BTN_RE, api.t(L.redraw), '#ff9f1c', t, false, '↺');
      if (n <= 2) hint(ctx, api.t(L.readyHint), 150, 28, 560, '#ffffff');
    }
    if (phase === 'draw' && !drawing && !banner) {
      const bob = Math.sin(t * 4) * 5;
      hint(ctx, api.t(L.drawHint), 150 + bob, 40, 600, '#ffd23f');
      hint(ctx, api.t(L.drawHint2), 200 + bob, 22, 600, '#ffffff');
      if (n === 1) {
        // a dotted guide from ledge to ledge on the first level
        ctx.save(); ctx.setLineDash([3, 14]); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(26,16,48,0.45)'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(led.Lx - 40, led.Ly - 3); ctx.quadraticCurveTo((led.Lx + led.Rx) / 2, Math.min(led.Ly, led.Ry) - 70, led.Rx + 40, led.Ry - 3);
        ctx.lineDashOffset = -t * 30; ctx.stroke(); ctx.restore();
      }
    }
    if (msg) {
      const k = 1 + Math.max(0, msg.t - 1.1) * 2;
      ctx.save(); ctx.translate(W / 2, 250); ctx.scale(k, k);
      cel.text(ctx, msg.text, 0, 0, fitSize(ctx, msg.text, 760, 72), msg.color);
      ctx.restore();
    }
    if (banner && !turn) {
      ctx.save(); ctx.globalAlpha = clamp(banner.t * 2, 0, 1);
      cel.rect(ctx, W / 2 - 150, 222, 300, 76, '#ffffff', { line: 5, depth: 7 }, 24);
      cel.text(ctx, banner.text, W / 2, 260, fitSize(ctx, banner.text, 260, 44), '#ff9f1c');
      ctx.restore();
    }
    if (turn) {
      // page turn: a fresh sheet of paper slides over and away
      const x = W * (1 - 2 * turn.t);
      ctx.save();
      ctx.fillStyle = 'rgba(26,16,48,0.18)'; ctx.fillRect(x - 14, 0, 14, H);
      ctx.fillStyle = '#fffaf0'; ctx.fillRect(x, 0, W, H);
      ctx.strokeStyle = 'rgba(80,140,220,0.25)'; ctx.lineWidth = 2;
      for (let y = 104; y < H; y += 34) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + W, y); ctx.stroke(); }
      ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      const lab = `${api.t(L.level)} ${turn.t < 0.5 ? n + 1 : n}`;
      cel.text(ctx, lab, x + W / 2, H / 2, 64, '#ff9f1c');
      drawPencil(ctx, x + W / 2 + 150, H / 2 + 40, t, 1.2);
      ctx.restore();
    }
  }

  AG.create({
    id: 'doodle',
    title: { en: 'Doodle Bridge', tr: 'Çizgi Köprü' },
    help: {
      en: 'Drag once to draw a single line: a bridge, a ramp, a loop, anything!\nLet go, tap GO! and the tiny car drives itself across. Reach the flag to clear the level, grab stars on the way and save ink for bonus points.\nFall in, crash or stall and you lose a life. How many gaps can you cross?',
      tr: 'Tek bir çizgi çizmek için bir kez sürükle: köprü, rampa, ne istersen!\nBırak, BAŞLA!\'ya dokun ve minik araba kendi kendine karşıya geçsin. Bölümü geçmek için bayrağa ulaş, yolda yıldızları topla, bonus puan için mürekkep biriktir.\nDüşersen, çarparsan ya da takılırsan bir can gider. Kaç boşluğu geçebilirsin?'
    },
    controls: {
      en: 'Drag a finger or the mouse to draw one line (the pencil shows your ink) · Tap GO! to drive, REDRAW to erase, or just drag a new line · Space = Go, R = Redraw',
      tr: 'Tek bir çizgi çizmek için parmağını ya da fareyi sürükle (kalem mürekkebini gösterir) · Sürmek için BAŞLA!\'ya, silmek için TEKRAR ÇİZ\'e dokun ya da yeni bir çizgi sürükle · Boşluk = Başla, R = Tekrar çiz'
    },
    ambient: ['birds-1', 0.1],
    coinRate: 0.018,
    mastery: 5000,
    upgrades: [
      { id: 'ink', icon: '✏️', max: 5, cost: 30, name: { en: 'Bigger Pencil', tr: 'Büyük Kalem' }, desc: { en: '+15% ink per level: longer lines and a bigger ink bonus', tr: 'Seviye başına +%15 mürekkep: daha uzun çizgiler, daha büyük mürekkep bonusu' } },
      { id: 'grip', icon: '🛞', max: 4, cost: 45, name: { en: 'Grippy Tyres', tr: 'Tutunan Lastikler' }, desc: { en: '+18% engine pull and +6% top speed per level: climb steeper ramps, jump further', tr: 'Seviye başına +%18 motor gücü ve +%6 hız: daha dik rampalara tırman, daha uzağa zıpla' } },
      { id: 'shine', icon: '⭐', max: 4, cost: 35, name: { en: 'Shiny Stars', tr: 'Parlak Yıldızlar' }, desc: { en: '+35% star points and a wider star grab per level', tr: 'Seviye başına +%35 yıldız puanı ve daha geniş toplama alanı' } },
      { id: 'spare', icon: '🚗', max: 2, cost: 80, grow: 2.2, name: { en: 'Spare Car', tr: 'Yedek Araba' }, desc: { en: 'Each level: one spare car per run that rolls in when your last life is lost', tr: 'Her seviye: son canın gidince devreye giren, tur başına bir yedek araba' } }
    ],
    init, reset, update, draw, down, move, up, keyDown
  });
})();
