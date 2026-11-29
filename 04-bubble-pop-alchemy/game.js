/* Bubble Pop Alchemy / Baloncuk Simyacısı */
(function () {
  const { W, H, cel, rand, clamp, pick } = AG;
  const D = 46, R = 23, COLS = 15, LEFT = 125, RIGHT = LEFT + COLS * D + R, TOP = 58, ROWH = D * 0.866;
  const DANGER = 468, SX = W / 2, SY = 540, SPEED = 1050;
  const COLORS = ['#ff5d8f', '#4cc9f0', '#ffd166', '#80ed99', '#b388ff'];

  let A, bombEvery = 9, minDrop = 5, guide = 26;   // set from the upgrades each run
  let grid, shift, shot, loaded, next, aim, fx, falling, dropTimer, dropEvery, slide, shots, popup, keyAim;
  let cheer = 0, sparks = [], bats = [], batIn = 4, owlBlink = 3;   // generated-art motion
  const BUBBLE_ART = ['bPink', 'bCyan', 'bYellow', 'bGreen', 'bPurple'];

  const key = (r, c) => r * 100 + c;
  const odd = r => (r + shift) & 1;
  const cx = (r, c) => LEFT + R + c * D + (odd(r) ? R : 0);
  const cy = r => TOP + R + r * ROWH - slide;
  const valid = (r, c) => r >= 0 && c >= 0 && c < COLS - (odd(r) ? 1 : 0);

  function neighbors(r, c) {
    const o = odd(r);
    return [[r, c - 1], [r, c + 1], [r - 1, c - 1 + o], [r - 1, c + o], [r + 1, c - 1 + o], [r + 1, c + o]].filter(([a, b]) => valid(a, b));
  }
  function presentColors() {
    const s = new Set();
    for (const b of grid.values()) if (!b.bomb) s.add(b.color);
    return s.size ? [...s] : COLORS;
  }
  function makeAmmo() {
    shots++;
    return shots % bombEvery === 0 ? { color: '#2b2238', bomb: true } : { color: pick(presentColors()), bomb: false };
  }
  function addRow() {
    const g = new Map();
    for (const [k, b] of grid) g.set(k + 100, b);
    shift ^= 1;
    grid = g;
    for (let c = 0; c < COLS; c++) if (valid(0, c)) grid.set(key(0, c), { color: pick(COLORS), bomb: Math.random() < 0.03 });
    slide = ROWH;
  }

  function reset(api) {
    bombEvery = 9 - api.lvl('bomb'); minDrop = 5 + 0.6 * api.lvl('ceiling'); guide = 26 + 8 * api.lvl('guide');
    grid = new Map(); shift = 0; slide = 0; shot = null; fx = []; falling = []; shots = 0; popup = null; keyAim = null;
    cheer = 0; sparks = []; bats = []; batIn = 4;
    for (let r = 0; r < 6; r++) for (let c = 0; c < COLS; c++) if (valid(r, c)) grid.set(key(r, c), { color: pick(COLORS), bomb: Math.random() < 0.03 });
    slide = 0;
    loaded = makeAmmo(); next = makeAmmo();
    aim = -Math.PI / 2; dropEvery = 11 + 1.5 * api.lvl('ceiling'); dropTimer = dropEvery;
  }

  function setAim(x, y) { aim = clamp(Math.atan2(y - SY, x - SX), -Math.PI + 0.16, -0.16); }

  function fire() {
    if (shot) return;
    shot = { x: SX, y: SY - 20, vx: Math.cos(aim) * SPEED, vy: Math.sin(aim) * SPEED, color: loaded.color, bomb: loaded.bomb };
    loaded = next; next = makeAmmo();
    A.sfx('bow-release-1', { vol: 0.5, rate: 1.25 });
    A.fx('cfxr-smoke-poof', SX, SY - 30, 70);
  }

  function snap(api) {
    const r0 = Math.round((shot.y + slide - TOP - R) / ROWH);
    let best = null;
    for (let r = r0 - 1; r <= r0 + 1; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!valid(r, c) || grid.has(key(r, c))) continue;
        const d = Math.hypot(cx(r, c) - shot.x, cy(r) - shot.y);
        if (!best || d < best.d) best = { r, c, d };
      }
    }
    if (!best) { shot = null; return; }
    grid.set(key(best.r, best.c), { color: shot.color, bomb: shot.bomb });
    A.sfx('splash-3', { vol: 0.25, max: 350, rate: 1.4 });
    shot = null;
    resolve(best.r, best.c, api);
  }

  function popCell(r, c, list) {
    const b = grid.get(key(r, c));
    if (!b) return;
    grid.delete(key(r, c));
    list.push({ r, c, b });
    cel.burst(fx, cx(r, c), cy(r), 7, [b.color, '#ffffff'], { max: 240 });
    if (sparks.length < 40) sparks.push({ x: cx(r, c), y: cy(r), vx: rand(-40, 40), vy: rand(-140, -70), t: 1, rot: rand(0, 6), s: rand(18, 30) });
    if (list.length <= 8) A.fx('cfxr2-bubbles-burst', cx(r, c), cy(r), 90, { hold: 1200 });
  }

  function explode(r, c, popped) {
    cel.burst(fx, cx(r, c), cy(r), 26, ['#ffd23f', '#ff7a2f', '#ffffff'], { max: 380, rmax: 12 });
    A.sfx('trailer-boom', { vol: 0.55, max: 1400 });
    A.fx('cfxr3-fire-explosion-b', cx(r, c), cy(r), 240);
    const ox = cx(r, c), oy = cy(r);
    for (const [k, b] of [...grid]) {
      const rr = Math.floor(k / 100), cc = k % 100;
      if (Math.hypot(cx(rr, cc) - ox, cy(rr) - oy) < D * 2.05) {
        popCell(rr, cc, popped);
        if (b.bomb) explode(rr, cc, popped);
      }
    }
  }

  function resolve(r, c, api) {
    const start = grid.get(key(r, c));
    const popped = [];
    let chain = 0;
    if (start.bomb) { popCell(r, c, popped); explode(r, c, popped); chain = 1; }
    else {
      const seen = new Set([key(r, c)]), queue = [[r, c]], group = [];
      while (queue.length) {
        const [a, b] = queue.pop(); group.push([a, b]);
        for (const [na, nb] of neighbors(a, b)) {
          const kk = key(na, nb), nbB = grid.get(kk);
          if (!seen.has(kk) && nbB && !nbB.bomb && nbB.color === start.color) { seen.add(kk); queue.push([na, nb]); }
        }
      }
      if (group.length >= 3) {
        const bombs = [];
        for (const [a, b] of group) for (const [na, nb] of neighbors(a, b)) { const nbB = grid.get(key(na, nb)); if (nbB && nbB.bomb) bombs.push([na, nb]); }
        for (const [a, b] of group) popCell(a, b, popped);
        for (const [a, b] of bombs) if (grid.has(key(a, b))) { chain++; popCell(a, b, popped); explode(a, b, popped); }
      }
    }
    if (!popped.length) return;
    // drop everything no longer hanging from the ceiling
    const hold = new Set(), q = [];
    for (const k of grid.keys()) if (Math.floor(k / 100) === 0) { hold.add(k); q.push(k); }
    while (q.length) {
      const k = q.pop();
      for (const [a, b] of neighbors(Math.floor(k / 100), k % 100)) { const kk = key(a, b); if (grid.has(kk) && !hold.has(kk)) { hold.add(kk); q.push(kk); } }
    }
    let dropped = 0;
    for (const [k, b] of [...grid]) if (!hold.has(k)) {
      const rr = Math.floor(k / 100), cc = k % 100;
      falling.push({ x: cx(rr, cc), y: cy(rr), vx: rand(-80, 80), vy: rand(-120, 0), color: b.color, bomb: b.bomb });
      grid.delete(k); dropped++;
    }
    api.addScore(popped.length * 10 + dropped * 20 + chain * 50);
    api.sfx('potion-bubbles', { vol: 0.5, max: 700, rate: 1.2 });
    api.sfx('crystal-ping-1', { vol: 0.35, rate: Math.min(1.8, 0.9 + popped.length * 0.06) });
    if (dropped >= 5) api.addCoins(1);
    if (dropped) {
      api.sfx('sfx-coin-bag', { vol: 0.5 });
      falling.slice(-dropped).slice(0, 4).forEach(f => api.fx('cfxr2-pickup-magic-star', f.x, f.y, 80));
    }
    if (popped.length + dropped >= 5 || chain) cheer = 1.4;
    if (chain || popped.length + dropped >= 8) popup = { t: 1.1, text: chain ? { en: `CHAIN x${chain + 1}!`, tr: `ZİNCİR x${chain + 1}!` } : { en: 'BUBBLE BURST!', tr: 'BALONCUK PATLAMASI!' } };
    if (!grid.size) {
      api.sfx('sfx-victory-trumpets', { vol: 0.55, max: 3000 });
      api.fx('cfxr3-hit-magical-stars-rainbow', W / 2, 250, 520);
      api.addScore(500); api.addCoins(10); popup = { t: 1.5, text: { en: 'BOARD CLEARED! +500', tr: 'TAHTA TEMİZ! +500' } }; for (let i = 0; i < 4; i++) addRow(); slide = 0; }
  }

  function update(dt, api) {
    slide = Math.max(0, slide - dt * ROWH * 3);
    if (api.keys.has('ArrowLeft')) aim = clamp(aim - 1.8 * dt, -Math.PI + 0.16, -0.16);
    if (api.keys.has('ArrowRight')) aim = clamp(aim + 1.8 * dt, -Math.PI + 0.16, -0.16);
    if (shot) {
      let steps = Math.ceil(SPEED * dt / 4);
      while (steps-- > 0 && shot) {
        shot.x += shot.vx * dt / Math.ceil(SPEED * dt / 4);
        shot.y += shot.vy * dt / Math.ceil(SPEED * dt / 4);
        if (shot.x < LEFT + R) { shot.x = LEFT + R; shot.vx = Math.abs(shot.vx); }
        if (shot.x > RIGHT - R) { shot.x = RIGHT - R; shot.vx = -Math.abs(shot.vx); }
        if (shot.y <= TOP + R - slide) { snap(api); break; }
        for (const k of grid.keys()) {
          const rr = Math.floor(k / 100), cc = k % 100;
          if (Math.hypot(cx(rr, cc) - shot.x, cy(rr) - shot.y) < D * 0.86) { snap(api); break; }
        }
      }
    }
    for (const f of falling) { f.vy += 1400 * dt; f.x += f.vx * dt; f.y += f.vy * dt; }
    falling = falling.filter(f => f.y < H + 60);
    dropTimer -= dt;
    if (dropTimer <= 0) {
      api.sfx('door-close-heavy', { vol: 0.35, max: 900 });
      api.fx('cfxr4-ambient-dust-brown', W / 2, TOP + 20, 700, { hold: 1200 });
      addRow(); dropEvery = Math.max(minDrop, dropEvery - 0.35); dropTimer = dropEvery; }
    if (popup) { popup.t -= dt; if (popup.t <= 0) popup = null; }
    cheer = Math.max(0, cheer - dt);
    for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; p.t -= dt * 0.9; p.rot += dt * 3; }
    sparks = sparks.filter(p => p.t > 0);
    owlBlink -= dt; if (owlBlink < -0.25) owlBlink = rand(2.5, 6);
    batIn -= dt;
    if (batIn <= 0) { batIn = rand(7, 14); const dir = Math.random() < 0.5 ? 1 : -1; bats.push({ x: dir > 0 ? -60 : W + 60, y: rand(70, 260), v: dir * rand(140, 200), ph: rand(0, 4) }); }
    for (const b of bats) { b.x += b.v * dt; b.ph += dt * 12; }
    bats = bats.filter(b => b.x > -100 && b.x < W + 100);
    for (const k of grid.keys()) if (cy(Math.floor(k / 100)) + R > DANGER + 4 && slide <= 0) {
      popup = { t: 2, text: { en: 'THE BUBBLES CROSSED!', tr: 'BALONCUKLAR GEÇTİ!' } };
      api.sfx('monster-growl-cthulhu', { vol: 0.4, max: 1800 });
      api.fx('cfxr2-poison-cloud-skulls', W / 2, DANGER - 40, 420, { hold: 2500 });
      api.end(); break;
    }
  }

  // mouse: point and click fires. touch: press and drag to aim with the guide, release to fire.
  let touchAim = false;
  function down(x, y, api) {
    setAim(x, y);
    if (api.time <= 0.15) return;
    if (api.pointer.type === 'mouse') fire(); else touchAim = true;
  }
  function move(x, y) { setAim(x, y); }
  function up(x, y) { if (touchAim) { touchAim = false; setAim(x, y); fire(); } }
  function keyDown(code) { if (code === 'Space' || code === 'ArrowUp') fire(); }

  function drawBubble(ctx, x, y, b, r) {
    r = r || R - 1;
    const t = performance.now() / 1000;
    if (b.bomb && cel.img(ctx, A.art.bomb, x, y - r * 0.12, r * 2.25, null, { rot: Math.sin(t * 6 + x) * 0.08 })) {
      // the fuse spark flickers
      cel.star(ctx, x + r * 0.78, y - r * 1.02, 6 + Math.sin(t * 30) * 2, 3, 5, '#ffd23f', { line: 2, depth: 0 }, t * 8);
      return;
    }
    const art = !b.bomb && A.art[BUBBLE_ART[COLORS.indexOf(b.color)]];
    if (art) {
      const wob = 1 + Math.sin(t * 3 + x * 0.05 + y * 0.03) * 0.03;   // bubbles breathe a little
      if (cel.img(ctx, art, x, y, r * 2.12 * wob, r * 2.12 / wob)) return;
    }
    if (b.bomb) {
      cel.circle(ctx, x, y, r, '#2b2238', { line: 4, depth: 6, shade: '#160f22' });
      cel.line(ctx, x + r * 0.5, y - r * 0.7, x + r * 0.9, y - r * 1.1, '#c9a66b', 4);
      cel.star(ctx, x + r * 0.95, y - r * 1.15, 8, 3.5, 5, '#ffd23f', { line: 2, depth: 0 }, performance.now() / 120);
      cel.text(ctx, '!', x, y + 2, r, '#ff5d5d', { line: 4 });
    } else {
      cel.circle(ctx, x, y, r, b.color, { line: 4, depth: 7 });
      cel.gloss(ctx, x - r * 0.35, y - r * 0.4, r * 0.32, r * 0.18, 0.85);
      ctx.save(); ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.arc(x + r * 0.35, y + r * 0.3, r * 0.1, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }

  function drawFlask(ctx, x, y, a, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    cel.rect(ctx, -6, -34, 12, 16, '#d9f2ff', { line: 3, depth: 0 }, 2);
    cel.circle(ctx, 0, -6, 16, '#d9f2ff', { line: 4, depth: 0 });
    cel.circle(ctx, 0, -2, 11, a, { line: 0, depth: 3 });
    cel.rect(ctx, -7, -40, 14, 7, '#a5682a', { line: 3, depth: 0 }, 2);
    ctx.restore();
  }

  function draw(ctx, api) {
    cel.sky(ctx, '#2a1550', '#5b2a86');
    ctx.save();
    const z = 1.03 + Math.sin(api.time * 0.07) * 0.02;
    ctx.translate(W / 2, H / 2); ctx.scale(z, z);
    const labArt = cel.cover(ctx, api.art.lab, -W / 2, -H / 2, W, H);
    ctx.restore();
    if (labArt) drawLab(ctx, api); else drawCodeLab(ctx);
    drawField(ctx, api, labArt);
  }

  function drawLab(ctx, api) {
    // candle light breathing over the shelves
    const flick = 0.1 + Math.sin(api.time * 7) * 0.025 + Math.sin(api.time * 17) * 0.02;
    for (const [x, y] of [[70, 470], [890, 420]]) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, 170);
      g.addColorStop(0, `rgba(255,190,90,${flick})`); g.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 170, y - 170, 340, 340);
    }
    // a dark glass pane behind the field keeps the bubbles readable
    ctx.save(); ctx.fillStyle = 'rgba(18,8,36,0.58)';
    ctx.beginPath(); ctx.roundRect(LEFT - 4, 0, RIGHT - LEFT + 8, H, 18); ctx.fill(); ctx.restore();
    for (const b of bats) cel.img(ctx, api.art.bat, b.x, b.y + Math.sin(b.ph * 0.4) * 10, 54, null, { frame: b.ph, flip: b.v < 0, alpha: 0.85 });
    cel.img(ctx, owlBlink < 0 ? api.art.owlSleep : api.art.owl, 58, 240 + Math.sin(api.time * 1.3) * 2, 74, null, { ay: 1 });
    cel.img(ctx, api.art.book, 903, 300 + Math.sin(api.time * 1.6) * 10, 84, null, { rot: Math.sin(api.time * 1.1) * 0.08 });
  }

  function drawCodeLab(ctx) {
    // stone wall + shelves
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 3;
    for (let y = 0; y < H; y += 40) for (let x = (y / 40) % 2 ? 0 : 40; x < W; x += 80) ctx.strokeRect(x, y, 80, 40);
    ctx.restore();
    for (const side of [0, 1]) {
      const x0 = side ? RIGHT + 6 : 0, w = side ? W - RIGHT - 6 : LEFT - 6;
      cel.rect(ctx, x0, 0, w, H, '#3b2560', { line: 5, depth: 0 });
      for (let i = 0; i < 4; i++) {
        const sy = 120 + i * 120;
        cel.rect(ctx, x0 + 6, sy, w - 12, 12, '#8b5a2b', { line: 4, depth: 4 }, 3);
        for (let j = 0; j < 2; j++) drawFlask(ctx, x0 + w * (0.3 + j * 0.4), sy - 2, COLORS[(i * 2 + j + side) % 5], 0.8);
      }
    }
  }

  function drawField(ctx, api, labArt) {
    // danger line
    ctx.save(); ctx.setLineDash([16, 10]); ctx.strokeStyle = '#ff3b5c'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(LEFT, DANGER); ctx.lineTo(RIGHT, DANGER); ctx.stroke(); ctx.restore();
    // drop timer bar on the ceiling
    cel.rect(ctx, LEFT, 10, RIGHT - LEFT, 22, '#1a1030', { line: 3, depth: 0 }, 10);
    cel.rect(ctx, LEFT + 3, 13, (RIGHT - LEFT - 6) * clamp(dropTimer / dropEvery, 0, 1), 16, '#80ed99', { line: 0, depth: 4 }, 8);
    cel.text(ctx, api.t({ en: 'NEXT ROW', tr: 'YENİ SIRA' }), W / 2, 22, 16, '#fff', { line: 3 });
    for (const [k, b] of grid) drawBubble(ctx, cx(Math.floor(k / 100), k % 100), cy(Math.floor(k / 100)), b);
    for (const f of falling) drawBubble(ctx, f.x, f.y, f);

    // aim guide with one bounce
    if (api.state !== 'over') {
      let x = SX, y = SY - 20, vx = Math.cos(aim), vy = Math.sin(aim);
      ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < guide; i++) {
        x += vx * 18; y += vy * 18;
        if (x < LEFT + R || x > RIGHT - R) vx = -vx;
        if (y < TOP) break;
        ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    // cauldron
    if (labArt) {
      const danger = [...grid.keys()].some(k => cy(Math.floor(k / 100)) + R > DANGER - ROWH * 1.5);
      const who = api.state === 'over' || danger ? api.art.alchScared : cheer > 0 ? api.art.alchCheer : api.art.alch;
      const hop = cheer > 0 ? Math.abs(Math.sin(cheer * 8)) * 16 : Math.sin(api.time * 2) * 2;
      cel.img(ctx, who, SX - 205, H + 4 - hop, 104, null, { ay: 1, rot: danger ? Math.sin(api.time * 30) * 0.03 : 0 });
      const sq = 1 + Math.sin(api.time * 4) * 0.025;
      cel.img(ctx, api.art.cauldron, SX, SY - 36, 156 * sq, 182 / sq, { ay: 0 });
      // potion bubbles burble out of the cauldron
      for (let i = 0; i < 4; i++) {
        const p = (api.time * 0.7 + i / 4) % 1;
        ctx.save(); ctx.globalAlpha = 1 - p; ctx.fillStyle = '#9dff7a'; ctx.strokeStyle = AG.INK; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(SX - 40 + i * 26 + Math.sin(p * 9 + i) * 6, SY - 14 - p * 46, 4 + i % 2 * 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
      }
    } else {
      cel.ellipse(ctx, SX, SY + 26, 92, 22, 0, '#24192f', { line: 5, depth: 0 });
      cel.shape(ctx, c => { c.moveTo(SX - 80, SY); c.quadraticCurveTo(SX - 92, SY + 58, SX, SY + 62); c.quadraticCurveTo(SX + 92, SY + 58, SX + 80, SY); c.closePath(); }, '#3a2b4c', { line: 6, depth: 12 });
      cel.ellipse(ctx, SX, SY, 80, 16, 0, '#5de2a5', { line: 5, depth: 4 });
    }
    cel.text(ctx, api.t({ en: 'next', tr: 'sıradaki' }), SX + 130, SY + 4, 16, '#ffffff', { line: 3 });
    drawBubble(ctx, SX + 130, SY + 30, next, 15);
    ctx.save(); ctx.translate(SX, SY - 20); ctx.rotate(aim + Math.PI / 2);
    cel.poly(ctx, [[-10, -34], [0, -52], [10, -34]], '#ffd23f', { line: 4, depth: 0 });
    ctx.restore();
    if (!shot) drawBubble(ctx, SX, SY - 20, loaded);
    if (shot) drawBubble(ctx, shot.x, shot.y, shot);
    cel.particles(ctx, fx, 1 / 60);
    for (const p of sparks) cel.img(ctx, api.art.sparkle, p.x, p.y, p.s, null, { rot: p.rot, alpha: Math.min(1, p.t * 1.5) });
    if (popup) cel.text(ctx, api.t(popup.text), W / 2, 300 - (1 - popup.t) * 30, 44, '#ffd23f');
  }

  AG.create({
    id: 'bubble',
    title: { en: 'Bubble Pop Alchemy', tr: 'Baloncuk Simyacısı' },
    help: {
      en: 'Aim the cauldron and fire potions at the bubbles. Match 3 or more of the same color to pop them; bubbles left hanging fall for bonus points.\nBlack bomb bubbles blow up everything around them and set off chain reactions.\nA new row drops in every few seconds: do not let any bubble cross the red line!',
      tr: 'Kazanı nişanla ve baloncuklara iksir fırlat. Aynı renkten 3 veya daha fazlasını birleştirerek patlat; boşta kalan baloncuklar bonus puanla düşer.\nSiyah bomba baloncuklar etrafındaki her şeyi patlatır ve zincirleme reaksiyon başlatır.\nBirkaç saniyede bir yeni sıra iner: hiçbir baloncuk kırmızı çizgiyi geçmesin!'
    },
    controls: {
      en: 'Mouse: point to aim, click to shoot · Touch: drag to aim, release to shoot · Arrows + Space also work',
      tr: 'Fare: nişan al, atmak için tıkla · Dokunmatik: nişan için sürükle, atmak için bırak · Oklar + Boşluk da çalışır'
    },
    ambient: ['potion-bubbles', 0.12],
    art: {
      lab: 'art/lab.webp', cauldron: 'art/cauldron.webp', bomb: 'art/bomb.webp', book: 'art/book.webp', sparkle: 'art/sparkle.webp',
      bPink: 'art/b-pink.webp', bCyan: 'art/b-cyan.webp', bYellow: 'art/b-yellow.webp', bGreen: 'art/b-green.webp', bPurple: 'art/b-purple.webp',
      alch: 'art/alch.webp', alchCheer: 'art/alch-cheer.webp', alchScared: 'art/alch-scared.webp',
      owl: 'art/owl.webp', owlSleep: 'art/owl-sleep.webp', bat: { src: 'art/bat.webp', frames: 4 }
    },
    coinRate: 0.02, mastery: 6000,
    upgrades: [
      { id: 'bomb', icon: '💣', max: 4, cost: 35, name: { en: 'Bomb Brewing', tr: 'Bomba Demleme' }, desc: { en: 'A bomb bubble one shot sooner per level', tr: 'Seviye başına bir atış daha erken bomba' } },
      { id: 'ceiling', icon: '⏳', max: 4, cost: 30, name: { en: 'Slow Ceiling', tr: 'Yavaş Tavan' }, desc: { en: 'New rows arrive later', tr: 'Yeni sıralar daha geç gelir' } },
      { id: 'guide', icon: '🔭', max: 4, cost: 25, name: { en: 'Long Sight', tr: 'Uzak Görüş' }, desc: { en: 'Longer aim guide per level', tr: 'Seviye başına daha uzun nişan çizgisi' } }
    ],
    init(api) { A = api; },
    reset, update, draw, down, move, up, keyDown
  });
})();
