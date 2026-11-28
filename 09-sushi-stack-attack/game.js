/* Sushi Stack Attack / Suşi Kulesi */
(function () {
  const { W, H, cel, rand, clamp, pick } = AG;
  const BH = 40, PLATE_Y = H - 60, DROP_X = W / 2, HOOK_Y = 110, PLATE_W = 240;
  const KINDS = [
    { top: '#ff8a65', name: 'salmon' }, { top: '#ffd23f', name: 'tamago' }, { top: '#e63946', name: 'tuna' },
    { top: '#7bd389', name: 'avocado' }, { top: '#ffb3c6', name: 'shrimp' }, { top: '#ff9f1c', name: 'roe' }
  ];

  let A, perfTol = 8, edge = 14, slowK = 1, maxLives = 3;   // upgrades
  let plateX, plateT, plateSpeed, stack, falling, held, lives, camY, camTarget, fx, popup, wobble, wobbleV, lost;

  function newHeld() { held = { w: rand(96, 138), kind: pick(KINDS), swing: 0 }; }

  function reset(api) {
    perfTol = 8 + 4 * api.lvl('rice'); edge = 14 - 5 * api.lvl('rice'); slowK = 1 - 0.07 * api.lvl('plate');
    plateX = W / 2; plateT = 0; plateSpeed = 1.1 * slowK; stack = []; falling = null; lives = maxLives = 3 + api.lvl('lives');
    camY = 0; camTarget = 0; fx = []; popup = null; wobble = 0; wobbleV = 0; lost = [];
    newHeld();
  }

  const topY = () => PLATE_Y - stack.length * BH + camY;     // screen y of the tower's top surface

  function drop() {
    if (falling || !held) return;
    A.sfx('trailer-woosh-quick', { vol: 0.35, max: 500, rate: 1.4 });
    falling = { x: DROP_X, y: HOOK_Y + 22, vy: 0, w: held.w, kind: held.kind };
    held = null;
  }

  function topCenter() { return stack.length ? plateX + stack[stack.length - 1].ox : plateX; }
  function topWidth() { return stack.length ? stack[stack.length - 1].w : PLATE_W; }

  function land(api) {
    const tc = topCenter(), tw = topWidth();
    const off = falling.x - tc;
    if (Math.abs(off) > (tw + falling.w) / 2 - edge) {
      lives--;
      api.sfx('splash-3', { vol: 0.6 });
      api.sfx('sfx-wood-thud-error', { vol: 0.4 });
      api.fx('cfxr-water-splash-small', falling.x, falling.y + BH, 170);
      lost.push({ x: falling.x, y: falling.y, vx: off < 0 ? -120 : 120, vy: -200, rot: 0, w: falling.w, kind: falling.kind });
      popup = { t: 1, text: lives > 0 ? { en: 'SPLAT! Missed', tr: 'ŞAP! Kaçtı' } : { en: 'OUT OF SUSHI!', tr: 'SUŞİ BİTTİ!' } };
      falling = null;
      if (lives <= 0) { api.end(); return; }
      setTimeout(() => { if (!held && !falling) newHeld(); }, 250);
      return;
    }
    const perfect = Math.abs(off) < perfTol;
    stack.push({ ox: falling.x - plateX, w: falling.w, kind: falling.kind });
    wobbleV += off * 0.0009 + (Math.random() - 0.5) * 0.004;
    api.addScore(perfect ? 3 : 1);
    api.sfx('punch-hit', { vol: 0.3, max: 300, rate: 1.4 });
    if (perfect) {
      popup = { t: 0.9, text: { en: 'PERFECT!', tr: 'KUSURSUZ!' } }; cel.burst(fx, falling.x, topY(), 16, ['#ffffff', '#ffd23f', '#ff8a65'], { max: 240 });
      api.sfx('rpg-item-jingle', { vol: 0.5, max: 1300 });
      api.addCoins(1);
      api.fx('cfxr2-pickup-heart', falling.x, topY(), 140);
    } else api.fx('cfxr3-hit-misc-f-smoke-only', falling.x, topY() + 6, 110);
    if (stack.length % 10 === 0) { api.sfx('level-up', { vol: 0.5 }); api.fx('cfxr3-hit-magical-stars-rainbow', DROP_X, topY(), 320); }
    falling = null;
    // centre of mass: if it leaves the plate the tower topples
    let m = 0, mx = 0;
    for (const b of stack) { m += b.w; mx += b.ox * b.w; }
    const com = mx / m;
    if (Math.abs(com) > PLATE_W / 2 - 10) {
      popup = { t: 2, text: { en: 'TIMBER! The tower toppled', tr: 'EYVAH! Kule devrildi' } };
      api.sfx('heavy-impacts', { vol: 0.7, max: 1800 });
      api.fx('cfxr2-debris-wood-hit-lit', plateX, PLATE_Y + camY - 40, 320);
      stack.forEach((b, i) => lost.push({ x: plateX + b.ox, y: PLATE_Y - (i + 1) * BH + camY, vx: (com < 0 ? -1 : 1) * rand(80, 260), vy: -rand(100, 300), rot: 0, w: b.w, kind: b.kind }));
      stack = [];
      api.end();
      return;
    }
    plateSpeed = Math.min(2.6 * slowK, plateSpeed + 0.06);
    camTarget = Math.max(0, (stack.length - 6) * BH);
    newHeld();
  }

  function update(dt, api) {
    plateT += dt * plateSpeed;
    plateX = W / 2 + Math.sin(plateT) * 230 + Math.sin(plateT * 2.3) * 30;
    camY += (camTarget - camY) * Math.min(1, dt * 5);
    // wobble spring, stronger the further the centre of mass leans
    let m = 0, mx = 0;
    for (const b of stack) { m += b.w; mx += b.ox * b.w; }
    const lean = m ? mx / m / (PLATE_W / 2) : 0;
    wobbleV += (-wobble * 30 + lean * 0.8 * Math.min(1, stack.length / 8)) * dt;
    wobbleV *= Math.pow(0.4, dt);
    wobble += wobbleV * dt;
    if (held) held.swing += dt;
    if (falling) {
      falling.vy += 1900 * dt;
      falling.y += falling.vy * dt;
      if (falling.y + BH >= topY()) { falling.y = topY() - BH; land(api); }
    }
    for (const l of lost) { l.vy += 1600 * dt; l.x += l.vx * dt; l.y += l.vy * dt; l.rot += l.vx * dt * 0.01; }
    lost = lost.filter(l => l.y < H + 200);
    if (popup) { popup.t -= dt; if (popup.t <= 0) popup = null; }
  }

  function down(x, y, api) { if (api.time > 0.1) drop(); }
  function keyDown(code) { if (code === 'Space' || code === 'ArrowDown') drop(); }

  function drawRoll(ctx, x, y, w, kind, rot) {
    ctx.save(); ctx.translate(x, y + BH / 2); if (rot) ctx.rotate(rot);
    cel.rect(ctx, -w / 2, -BH / 2, w, BH, '#2d3b2a', { line: 5, depth: 6, shade: '#1c261a' }, 14);
    cel.rect(ctx, -w / 2 + 6, -BH / 2 + 4, w - 12, 16, '#ffffff', { line: 3, depth: 4, shade: '#e3ddd0' }, 8);
    cel.rect(ctx, -w / 2 + 12, -BH / 2 + 2, w - 24, 10, kind.top, { line: 3, depth: 3 }, 5);
    for (let i = -w / 2 + 18; i < w / 2 - 14; i += 14) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(i, -BH / 2 + 4, 4, 3); }
    cel.gloss(ctx, -w / 2 + 20, -BH / 2 + 6, 8, 2.5, 0.8);
    ctx.restore();
  }

  function draw(ctx, api) {
    cel.sky(ctx, '#ffb3c6', '#ffe2a8');
    // sushi-bar backdrop: noren curtains and lanterns
    for (let i = 0; i < 6; i++) {
      cel.rect(ctx, i * 165 + 8, -10 + camY * 0.2, 150, 90, i % 2 ? '#3a5ba0' : '#e63946', { line: 5, depth: 6 }, 6);
      cel.circle(ctx, i * 165 + 83, 30 + camY * 0.2, 16, '#ffffff', { line: 4, depth: 0 });
    }
    cel.rect(ctx, -10, PLATE_Y + 24 + camY, W + 20, 200, '#c98a4b', { line: 6, depth: 0 });            // counter
    for (let x = 0; x < W; x += 80) { ctx.fillStyle = 'rgba(26,16,48,0.12)'; ctx.fillRect(x, PLATE_Y + 30 + camY, 4, 200); }
    // conveyor rail
    cel.rect(ctx, 40, PLATE_Y + 12 + camY, W - 80, 16, '#8a8fa8', { line: 4, depth: 4 }, 8);

    // tower with wobble (rotates around the plate)
    ctx.save();
    ctx.translate(plateX, PLATE_Y + camY);
    ctx.rotate(wobble);
    cel.ellipse(ctx, 0, 8, PLATE_W / 2 + 12, 18, 0, '#ffffff', { line: 5, depth: 6, shade: '#d0d6e8' });
    cel.ellipse(ctx, 0, 4, PLATE_W / 2 - 20, 9, 0, '#e8ecf6', { line: 3, depth: 0 });
    stack.forEach((b, i) => {
      const y = -(i + 1) * BH;
      if (PLATE_Y + camY + y > -60) drawRoll(ctx, b.ox, y, b.w, b.kind);
    });
    ctx.restore();

    // crane + held roll
    const hookY = HOOK_Y;
    cel.rect(ctx, -10, hookY - 70, W + 20, 18, '#5a6c86', { line: 5, depth: 4 });
    cel.line(ctx, DROP_X, hookY - 52, DROP_X, hookY - 6, '#3a3a5a', 5);
    if (held) {
      cel.line(ctx, DROP_X - 30, hookY + 8, DROP_X - 46, hookY + 40, '#c98a4b', 7);   // chopsticks
      cel.line(ctx, DROP_X + 30, hookY + 8, DROP_X + 46, hookY + 40, '#c98a4b', 7);
      drawRoll(ctx, DROP_X, hookY + 22, held.w, held.kind, Math.sin(held.swing * 4) * 0.04);
    }
    cel.rect(ctx, DROP_X - 40, hookY - 10, 80, 20, '#8a8fa8', { line: 4, depth: 4 }, 6);
    // drop guide
    if (held && api.state === 'playing') {
      ctx.save(); ctx.setLineDash([8, 10]); ctx.strokeStyle = 'rgba(26,16,48,0.35)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(DROP_X, hookY + 64); ctx.lineTo(DROP_X, topY() - 6); ctx.stroke(); ctx.restore();
      const aligned = Math.abs(topCenter() - DROP_X) < 10;
      if (aligned) cel.text(ctx, api.t({ en: 'NOW!', tr: 'ŞİMDİ!' }), DROP_X + 110, hookY + 24, 30, '#5de2a5');
    }
    if (falling) drawRoll(ctx, falling.x, falling.y, falling.w, falling.kind);
    for (const l of lost) drawRoll(ctx, l.x, l.y, l.w, l.kind, l.rot);
    cel.particles(ctx, fx, 1 / 60);
    if (api.state !== 'menu') {
      for (let i = 0; i < maxLives; i++) cel.text(ctx, '❤', W - 40 - i * 40, 40, 30, i < lives ? '#ff3b5c' : '#6b5c7a');
      cel.text(ctx, `${api.t({ en: 'Height', tr: 'Yükseklik' })}: ${stack.length}`, W - 110, 84, 22, '#ffffff');
    }
    if (popup) cel.text(ctx, api.t(popup.text), W / 2, 210, 44, '#ffffff');
  }

  AG.create({
    id: 'sushi',
    title: { en: 'Sushi Stack Attack', tr: 'Suşi Kulesi' },
    help: {
      en: 'The chef holds a sushi roll over a plate that slides back and forth.\nTap to drop it so it lands on top of your tower. Dead-centre drops are worth extra!\nRolls that miss cost a life (3 lives, more with upgrades), and if the tower leans past the plate it topples.',
      tr: 'Şef, ileri geri kayan bir tabağın üstünde bir suşi rulosu tutuyor.\nKulenin tepesine düşsün diye bırakmak için dokun. Tam ortaya düşenler ekstra puan!\nIskalanan rulolar bir can götürür (3 can, geliştirmelerle daha fazla), kule tabağın dışına eğilirse devrilir.'
    },
    controls: { en: 'Click / tap or Space to drop the roll', tr: 'Ruloyu bırakmak için tıkla / dokun veya Boşluk' },
    ambient: ['tavern-crowd-1', 0.1],
    coinRate: 1.5, mastery: 80,
    upgrades: [
      { id: 'rice', icon: '🍙', max: 4, cost: 30, name: { en: 'Sticky Rice', tr: 'Yapışkan Pirinç' }, desc: { en: 'Pieces stick nearer the edge; bigger PERFECT zone', tr: 'Parçalar kenara daha yakın tutunur; daha geniş KUSURSUZ' } },
      { id: 'plate', icon: '🍽️', max: 5, cost: 25, name: { en: 'Steady Plate', tr: 'Sabit Tabak' }, desc: { en: 'The plate slides 7% slower per level', tr: 'Tabak seviye başına %7 daha yavaş kayar' } },
      { id: 'lives', icon: '❤️', max: 2, cost: 70, grow: 2.2, name: { en: 'Spare Sushi', tr: 'Yedek Suşi' }, desc: { en: '+1 life per level', tr: 'Seviye başına +1 can' } }
    ],
    init(api) { A = api; },
    reset, update, draw, down, keyDown
  });
})();
