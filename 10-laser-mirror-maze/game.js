/* Laser Mirror Maze / Lazer Ayna Labirenti */
(function () {
  const { W, H, cel, rand, randi, clamp } = AG;

  let A;
  let level, cols, rows, S, ox, oy, grid, r0, beam, timeLeft, moves, solvedT, fx, popup, hover;

  const inb = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows;
  const reflect = (d, state) => state === 0 ? [-d[1], -d[0]] : [d[1], d[0]];   // 0 = '/', 1 = '\'

  function genLevel(n) {
    cols = Math.min(12, 6 + Math.floor(n / 2));
    rows = Math.min(8, 5 + Math.floor(n / 3));
    S = Math.floor(Math.min(740 / cols, 440 / rows));
    ox = Math.round((W - cols * S) / 2 + 24); oy = Math.round(110 + (440 - rows * S) / 2);
    const turnsWanted = Math.min(2 + Math.floor(n / 1.5), 9);
    for (let attempt = 0; attempt < 400; attempt++) {
      const g = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ t: 'empty' })));
      const start = randi(0, rows - 1);
      const seen = new Set();
      let c = 0, r = start, d = [1, 0], turns = 0, ok = true, steps = 0;
      seen.add(r * 100 + c);
      while (true) {
        steps++;
        if (steps > 80) { ok = false; break; }
        const free = (cc, rr) => inb(cc, rr) && !seen.has(rr * 100 + cc);
        if (turns >= turnsWanted) {
          // run straight a little, then place the crystal
          let k = randi(1, 3), placed = false;
          while (k-- > 0 && free(c + d[0], r + d[1])) { c += d[0]; r += d[1]; seen.add(r * 100 + c); placed = true; }
          if (!placed) { ok = false; break; }
          g[r][c] = { t: 'target' };
          break;
        }
        const canStraight = free(c + d[0], r + d[1]);
        const turnOpts = [[-d[1], d[0]], [d[1], -d[0]]].filter(e => free(c + e[0], r + e[1]));
        const wantTurn = steps > 1 && turnOpts.length && (Math.random() < 0.42 || !canStraight);
        if (wantTurn) {
          const e = turnOpts[randi(0, turnOpts.length - 1)];
          const sol = reflect(d, 0)[0] === e[0] && reflect(d, 0)[1] === e[1] ? 0 : 1;
          g[r][c] = { t: 'mirror', sol, state: sol };
          d = e; turns++;
          c += d[0]; r += d[1]; seen.add(r * 100 + c);
        } else if (canStraight) {
          c += d[0]; r += d[1]; seen.add(r * 100 + c);
        } else { ok = false; break; }
      }
      if (!ok) continue;
      // scramble the path mirrors, add rocks and decoy mirrors off the path
      for (const row of g) for (const cell of row) if (cell.t === 'mirror' && Math.random() < 0.7) cell.state = 1 - cell.sol;
      const empties = [];
      for (let rr = 0; rr < rows; rr++) for (let cc = 0; cc < cols; cc++) if (!seen.has(rr * 100 + cc)) empties.push([cc, rr]);
      empties.sort(() => Math.random() - 0.5);
      const rocks = Math.min(empties.length, Math.floor(cols * rows * 0.09) + Math.floor(n / 2));
      const decoys = Math.min(empties.length - rocks, 1 + Math.floor(n / 2));
      for (let i = 0; i < rocks; i++) { const [cc, rr] = empties[i]; g[rr][cc] = { t: 'rock' }; }
      for (let i = rocks; i < rocks + decoys; i++) { const [cc, rr] = empties[i]; const s = randi(0, 1); g[rr][cc] = { t: 'mirror', state: s, decoy: true }; }
      for (const row of g) for (const cell of row) if (cell.t === 'mirror') { cell.ang = cell.state ? Math.PI / 4 : -Math.PI / 4; cell.target = cell.ang; }
      grid = g; r0 = start;
      trace();
      if (beam.hit) { // make sure the level does not start solved
        for (const row of grid) for (const cell of row) if (cell.t === 'mirror' && !cell.decoy) { cell.state = 1 - cell.state; cell.target += Math.PI / 2; cell.ang = cell.target; break; }
        trace();
      }
      if (beam.hit) continue;
      return;
    }
    genLevel(Math.max(1, n - 2)); // very unlucky rolls: fall back to a smaller board
  }

  function trace() {
    let c = -1, r = r0, d = [1, 0];
    const pts = [[ox - 30, oy + r0 * S + S / 2]];
    let hit = false;
    for (let i = 0; i < 300; i++) {
      c += d[0]; r += d[1];
      if (!inb(c, r)) { pts.push([ox + (c + 0.5) * S - d[0] * S / 2, oy + (r + 0.5) * S - d[1] * S / 2]); break; }
      const cell = grid[r][c], px = ox + (c + 0.5) * S, py = oy + (r + 0.5) * S;
      if (cell.t === 'rock') { pts.push([px - d[0] * S * 0.35, py - d[1] * S * 0.35]); break; }
      if (cell.t === 'target') { pts.push([px, py]); hit = true; break; }
      if (cell.t === 'mirror') { pts.push([px, py]); d = reflect(d, cell.state); }
    }
    beam = { pts, hit };
  }

  function startLevel() {
    genLevel(level);
    // Prism Lens upgrade: some scrambled path mirrors start the level already turned the right way
    let fixes = A ? A.lvl('prism') : 0;
    const wrong = [];
    for (const row of grid) for (const cell of row) if (cell.t === 'mirror' && !cell.decoy && cell.state !== cell.sol) wrong.push(cell);
    while (fixes-- > 0 && wrong.length > 1) {
      const cell = wrong.pop();
      cell.state = cell.sol; cell.target = cell.ang = cell.state ? Math.PI / 4 : -Math.PI / 4; cell.hint = true;
    }
    trace();
    timeLeft = 40 + level * 6 + (A ? 6 * A.lvl('clock') : 0); moves = 0; solvedT = 0;
    popup = { t: 1.4, text: { en: `LEVEL ${level}`, tr: `BÖLÜM ${level}` } };
    if (A && level > 1) A.sfx('magic-chimes', { vol: 0.35, max: 1400 });
  }

  function reset() { level = 1; fx = []; hover = null; startLevel(); }

  function cellAt(x, y) {
    const c = Math.floor((x - ox) / S), r = Math.floor((y - oy) / S);
    return inb(c, r) ? { c, r } : null;
  }

  function down(x, y, api) {
    if (solvedT > 0 || api.time < 0.1) return;
    const at = cellAt(x, y);
    if (!at) return;
    const cell = grid[at.r][at.c];
    if (cell.t !== 'mirror') return;
    cell.state = 1 - cell.state; cell.target += Math.PI / 2; moves++;
    cel.burst(fx, ox + (at.c + 0.5) * S, oy + (at.r + 0.5) * S, 6, ['#bff6ff', '#ffffff'], { max: 120 });
    api.sfx('sfx-ui-click', { vol: 0.45, rate: 0.9 + Math.random() * 0.25 });
    api.fx('cfxr3-hit-light-a-air', ox + (at.c + 0.5) * S, oy + (at.r + 0.5) * S, S * 1.1);
    trace();
    if (beam.hit) {
      solvedT = 1.6;
      const bonus = Math.round((100 * level + Math.ceil(timeLeft) * 5) * (1 + 0.2 * api.lvl('bonus')));
      api.addCoins(level);
      api.addScore(bonus);
      popup = { t: 1.6, text: { en: `CRYSTAL LIT! +${bonus}`, tr: `KRİSTAL YANDI! +${bonus}` } };
      const last = beam.pts[beam.pts.length - 1];
      cel.burst(fx, last[0], last[1], 30, ['#b388ff', '#ffffff', '#5de2a5', '#ffd23f'], { max: 340 });
      api.sfx('film-glimmer-chime', { vol: 0.6 });
      api.sfx('crystal-ping-1', { vol: 0.5 });
      api.fx('cfxr-impact-glowing-hdr-blue', last[0], last[1], 260);
      api.fx('cfxr4-shiny-treasure-content', last[0], last[1], 200, { delay: 150 });
    }
  }
  function move(x, y) { hover = cellAt(x, y); }

  function update(dt, api) {
    for (const row of grid) for (const cell of row) if (cell.t === 'mirror') cell.ang += (cell.target - cell.ang) * Math.min(1, dt * 14);
    if (popup) { popup.t -= dt; if (popup.t <= 0) popup = null; }
    if (solvedT > 0) {
      solvedT -= dt;
      if (solvedT <= 0) { level++; startLevel(); }
      return;
    }
    timeLeft -= dt;
    if (timeLeft <= 0) { timeLeft = 0; popup = { t: 3, text: { en: "TIME'S UP!", tr: 'SÜRE DOLDU!' } }; api.sfx('sfx-wood-thud-error', { vol: 0.6 }); api.end(); }
    else if (timeLeft < 5 && Math.ceil(timeLeft) !== Math.ceil(timeLeft + dt)) api.sfx('ui-ping', { vol: 0.35, rate: 1.3 });
  }

  function drawBeam(ctx, api) {
    const pts = beam.pts;
    const pulse = 0.8 + Math.sin(api.time * 20) * 0.2;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const [w, c, a] of [[18, '#ff2e63', 0.25], [11, '#1a1030', 1], [7, '#ff2e63', 1], [2.5, '#ffffff', pulse]]) {
      ctx.globalAlpha = a; ctx.strokeStyle = c; ctx.lineWidth = w * (S / 70);
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts) ctx.lineTo(p[0], p[1]); ctx.stroke();
    }
    ctx.restore();
    const end = pts[pts.length - 1];
    if (!beam.hit) cel.star(ctx, end[0], end[1], 10 + Math.random() * 4, 4, 6, '#ffd23f', { line: 2, depth: 0 }, api.time * 6);
  }

  function draw(ctx, api) {
    cel.sky(ctx, '#132a4a', '#2f5e96');
    ctx.save(); ctx.globalAlpha = 0.08; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 200, H); ctx.stroke(); }
    ctx.restore();
    // board
    cel.rect(ctx, ox - 12, oy - 12, cols * S + 24, rows * S + 24, '#1e3a63', { line: 6, depth: 10 }, 18);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = ox + c * S, y = oy + r * S, cell = grid[r][c];
      ctx.fillStyle = (r + c) % 2 ? '#2a4f80' : '#305a8e';
      ctx.fillRect(x, y, S, S);
      if (hover && hover.c === c && hover.r === r && cell.t === 'mirror') { ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(x, y, S, S); }
    }
    // emitter
    const ey = oy + r0 * S + S / 2;
    cel.rect(ctx, ox - 70, ey - 26, 54, 52, '#8a9bb0', { line: 5, depth: 7 }, 10);
    cel.rect(ctx, ox - 26, ey - 10, 22, 20, '#5a6c86', { line: 4, depth: 3 }, 4);
    cel.circle(ctx, ox - 44, ey, 10, '#ff2e63', { line: 4, depth: 0 });

    drawBeam(ctx, api);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const cell = grid[r][c], x = ox + (c + 0.5) * S, y = oy + (r + 0.5) * S;
      if (cell.t === 'rock') {
        cel.poly(ctx, [[x - S * 0.38, y + S * 0.3], [x - S * 0.3, y - S * 0.18], [x - S * 0.05, y - S * 0.38], [x + S * 0.32, y - S * 0.22], [x + S * 0.4, y + S * 0.3]], '#6b5c8a', { line: 4, depth: S * 0.12 });
      } else if (cell.t === 'target') {
        const lit = beam.hit, bob = Math.sin(api.time * 3) * 3;
        if (lit) { ctx.save(); ctx.globalAlpha = 0.4; cel.circle(ctx, x, y, S * 0.5, '#b388ff', { line: 0, depth: 0 }); ctx.restore(); }
        cel.poly(ctx, [[x, y - S * 0.38 + bob], [x + S * 0.26, y + bob], [x, y + S * 0.38 + bob], [x - S * 0.26, y + bob]], lit ? '#e0ccff' : '#b388ff', { line: 4, depth: S * 0.1 });
        cel.gloss(ctx, x - S * 0.07, y - S * 0.12 + bob, S * 0.06, S * 0.03, 0.9);
      } else if (cell.t === 'mirror') {
        const bob = Math.sin(api.time * 2 + c + r) * 3;
        ctx.save(); ctx.globalAlpha = 0.3; ctx.fillStyle = '#0b1830'; ctx.beginPath(); ctx.ellipse(x, y + S * 0.34, S * 0.28, S * 0.07, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        ctx.save(); ctx.translate(x, y + bob); ctx.rotate(cell.ang);
        cel.rect(ctx, -S * 0.42, -S * 0.08, S * 0.84, S * 0.16, '#bff6ff', { line: 4, depth: S * 0.05, shade: '#6fc3d9' }, S * 0.08);
        ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(-S * 0.3, -S * 0.04, S * 0.25, S * 0.03);
        ctx.restore();
        cel.circle(ctx, x, y + bob, S * 0.07, '#ffd23f', { line: 3, depth: 0 });
      }
    }
    cel.particles(ctx, fx, 1 / 60);
    if (api.state !== 'menu') {
      cel.text(ctx, `${api.t({ en: 'Level', tr: 'Bölüm' })} ${level}`, W / 2, 40, 30, '#ffffff');
      const tc = timeLeft < 10 ? '#ff3b5c' : '#5de2a5';
      cel.text(ctx, `⏱ ${Math.ceil(timeLeft)}`, W - 90, 40, 30, tc);
      cel.text(ctx, `${api.t({ en: 'Moves', tr: 'Hamle' })}: ${moves}`, W - 110, H - 24, 20, '#bff6ff', { line: 4 });
    }
    if (popup) cel.text(ctx, api.t(popup.text), W / 2, H / 2, 46, '#ffd23f');
  }

  AG.create({
    id: 'laser',
    title: { en: 'Laser Mirror Maze', tr: 'Lazer Ayna Labirenti' },
    help: {
      en: 'A laser fires from the left. Click a floating mirror to turn it 90°.\nBounce the beam around the rocks until it hits the purple crystal.\nEvery level adds mirrors, rocks and decoys. Solve each one before the clock runs out; spare seconds become bonus points.',
      tr: 'Soldan bir lazer ateşleniyor. Yüzen bir aynayı 90° çevirmek için tıkla.\nIşını kayaların etrafından sektirerek mor kristale ulaştır.\nHer bölüm yeni aynalar, kayalar ve tuzak aynalar ekler. Süre dolmadan çöz; kalan saniyeler bonus puan olur.'
    },
    controls: { en: 'Click / tap a mirror to rotate it', tr: 'Döndürmek için bir aynaya tıkla / dokun' },
    ambient: ['film-crystal-hum', 0.12],
    coinRate: 0.03, mastery: 4000,
    upgrades: [
      { id: 'clock', icon: '⏱️', max: 5, cost: 30, name: { en: 'Extra Time', tr: 'Ek Süre' }, desc: { en: '+6 seconds on every level', tr: 'Her bölümde +6 saniye' } },
      { id: 'bonus', icon: '💎', max: 4, cost: 35, name: { en: 'Crystal Polish', tr: 'Kristal Cilası' }, desc: { en: '+20% solve bonus per level', tr: 'Seviye başına +%20 çözüm bonusu' } },
      { id: 'prism', icon: '🔮', max: 3, cost: 60, grow: 2, name: { en: 'Prism Lens', tr: 'Prizma Mercek' }, desc: { en: 'One more mirror starts turned right', tr: 'Bir ayna daha doğru yönde başlar' } }
    ],
    init(api) { A = api; },
    reset, update, draw, down, move
  });
})();
