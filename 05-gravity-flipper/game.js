/* Gravity Flipper / Yerçekimi Cambazı */
(function () {
  const { W, H, cel, rand, clamp } = AG;
  const CEIL = 70, FLOOR = H - 70, PX = 220, PS = 40, GRAV = 2300;

  let pl, obs, coins, fx, dist, speed, nextObs, coinsGot, popup, trail;
  let shields = 0, invuln = 0, reach = 34, cellPts = 0, cellValue = 5;   // upgrades
  let drones = [], droneIn = 2;   // maintenance drones drifting behind the windows

  function reset(api) {
    shields = api.lvl('shield'); invuln = 0; reach = 34 + 16 * api.lvl('magnet'); cellValue = 5 + 3 * api.lvl('cells'); cellPts = 0;
    pl = { y: FLOOR - PS / 2, vy: 0, g: 1, rot: 0, run: 0, grounded: true };
    drones = []; droneIn = 2;
    obs = []; coins = []; fx = []; trail = []; dist = 0; speed = 330; nextObs = 700; coinsGot = 0; popup = null;
  }

  let A, lastMeter = 0;
  function flip() {
    A.sfx('trailer-woosh-quick', { vol: 0.4, max: 500, rate: 1.35 });
    A.fx(pl.g > 0 ? 'cfxr4-teleporter-rings-upwards-hdr-purple' : 'cfxr4-teleporter-rings-downwards-hdr-green', PX, pl.y, 110, { hold: 700 });
    pl.g = -pl.g; pl.grounded = false; pl.vy = pl.g * 120;
    cel.burst(fx, PX, pl.y, 8, ['#29e7ff', '#ffffff'], { max: 160 });
  }

  function spawn() {
    const x = W + 60;
    const roll = Math.random();
    if (roll < 0.42) obs.push({ x, side: 'floor', h: rand(170, 250), w: 28 });
    else if (roll < 0.84) obs.push({ x, side: 'ceil', h: rand(170, 250), w: 28 });
    else {
      // laser gate: both sides blocked, gap in the middle you must flip through
      obs.push({ x, side: 'floor', h: 150, w: 28, gate: true });
      obs.push({ x, side: 'ceil', h: 150, w: 28, gate: true });
    }
    // a line of energy cells floating mid-air
    if (Math.random() < 0.7) {
      const cy = rand(CEIL + 60, FLOOR - 60), n = 4;
      for (let i = 0; i < n; i++) coins.push({ x: x + 160 + i * 46, y: cy + Math.sin(i) * 20, taken: false });
    }
    nextObs = rand(330, 520) + speed * 0.35;
  }

  function update(dt, api) {
    speed = Math.min(780, 330 + api.time * 9);
    const dx = speed * dt;
    dist += dx;
    api.setScore(dist / 20 + cellPts);
    invuln = Math.max(0, invuln - dt);
    nextObs -= dx;
    if (nextObs <= 0) spawn();
    for (const o of obs) o.x -= dx;
    for (const c of coins) c.x -= dx;
    obs = obs.filter(o => o.x > -60);
    coins = coins.filter(c => c.x > -40);

    const wasGrounded = pl.grounded;
    pl.vy += pl.g * GRAV * dt;
    pl.y += pl.vy * dt;
    pl.grounded = false;
    const meter = Math.floor(dist / 2000);
    if (meter > lastMeter) { lastMeter = meter; api.sfx('ui-ping', { vol: 0.25, max: 500 }); }
    if (pl.y > FLOOR - PS / 2) { pl.y = FLOOR - PS / 2; if (pl.g > 0) { pl.vy = 0; pl.grounded = true; } }
    if (pl.y < CEIL + PS / 2) { pl.y = CEIL + PS / 2; if (pl.g < 0) { pl.vy = 0; pl.grounded = true; } }
    if (pl.grounded && !wasGrounded) {
      api.sfx('sfx-shield-block', { vol: 0.3, rate: 1.2 });
      api.fx('cfxr2-ground-hit-contrast', PX, pl.g > 0 ? FLOOR : CEIL, 100);
    }
    pl.rot += ((pl.g > 0 ? 0 : Math.PI) - pl.rot) * Math.min(1, dt * 14);
    pl.run += dt * speed / 40;
    trail.push({ y: pl.y, life: 0.25 });
    for (const t of trail) t.life -= dt;
    trail = trail.filter(t => t.life > 0);

    const top = pl.y - PS / 2 + 6, bot = pl.y + PS / 2 - 6;
    for (const o of obs) {
      if (o.x + o.w / 2 < PX - PS / 2 + 6 || o.x - o.w / 2 > PX + PS / 2 - 6) continue;
      const y0 = o.side === 'floor' ? FLOOR - o.h : CEIL, y1 = o.side === 'floor' ? FLOOR : CEIL + o.h;
      if (bot > y0 && top < y1 && invuln > 0) continue;
      if (bot > y0 && top < y1 && shields > 0) { // Force Field upgrade: the shield pops instead of you
        shields--; invuln = 0.9;
        obs = obs.filter(q => Math.abs(q.x - o.x) > 4);
        popup = { t: 1.1, text: { en: 'FORCE FIELD!', tr: 'KALKAN!' } };
        api.sfx('sfx-shield-block', { vol: 0.7 });
        api.fx('cfxr3-hit-electric-b-air-cyan', PX, pl.y, 200);
        break;
      }
      if (bot > y0 && top < y1) {
        cel.burst(fx, PX, pl.y, 30, ['#ff3b5c', '#ffd23f', '#ffffff'], { max: 380 });
        popup = { t: 2, text: { en: 'ZAPPED!', tr: 'ÇARPILDIN!' } };
        api.sfx('magic-smite', { vol: 0.7 });
        api.sfx('thunder-crack', { vol: 0.35, max: 1300 });
        api.fx('cfxr-lightning-strike-impact-purple', PX, pl.y, 220);
        api.fx('cfxr-electric-explosion', PX, pl.y, 200, { delay: 120 });
        api.end();
        return;
      }
    }
    for (const c of coins) {
      if (!c.taken && Math.abs(c.x - PX) < reach && Math.abs(c.y - pl.y) < reach) {
        c.taken = true; coinsGot++; cellPts += cellValue;
        if (coinsGot % 4 === 0) api.addCoins(1);
        api.sfx('item-pickup', { vol: 0.45, rate: 1.1 + (coinsGot % 4) * 0.08 });
        api.fx('cfxr3-hit-electric-b-air-cyan', c.x, c.y, 100);
        cel.burst(fx, c.x, c.y, 8, ['#5de2a5', '#ffffff'], { max: 180 });
      }
    }
    if (popup) { popup.t -= dt; if (popup.t <= 0) popup = null; }
    droneIn -= dt;
    if (droneIn <= 0) { droneIn = rand(3, 7); drones.push({ x: W + 60, y: rand(CEIL + 70, FLOOR - 90), v: rand(0.2, 0.45), w: rand(34, 52), ph: rand(0, 6) }); }
    for (const d of drones) d.x -= dx * d.v;
    drones = drones.filter(d => d.x > -80);
  }

  function down(x, y, api) { if (api.time > 0.1) flip(); }
  function keyDown(code) { if (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown') flip(); }

  function drawRunner(ctx, api) {
    for (const t of trail) {
      ctx.save(); ctx.globalAlpha = t.life * 2; ctx.fillStyle = '#29e7ff';
      ctx.fillRect(PX - 60 * (1 - t.life * 4) - 20, t.y - 4, 26, 8); ctx.restore();
    }
    if (api.art.run.naturalWidth) {
      ctx.save(); ctx.translate(PX, pl.y);
      if (shields > 0 || invuln > 0) {
        const pulse = 1 + Math.sin(api.time * 6) * 0.05;
        cel.img(ctx, api.art.shield, 0, 0, 82 * pulse, null, { alpha: invuln > 0 ? 0.25 + Math.sin(api.time * 40) * 0.2 : 0.28 });
      }
      const up = pl.rot > Math.PI / 2, over = api.state === 'over';
      if (over) cel.img(ctx, api.art.dizzy, 0, 0, 58, null, { rot: pl.rot, flip: up });
      else if (pl.grounded) {
        // run cycle with a little bounce on every step
        const bob = Math.abs(Math.sin(pl.run)) * 3;
        ctx.rotate(pl.rot); ctx.translate(0, -bob);
        cel.img(ctx, api.art.run, 0, PS / 2 + 3, 54, null, { frame: pl.run * 0.64, ay: 1, flip: up });
      } else cel.img(ctx, api.art.flip, 0, 0, 58, null, { rot: api.time * 13 * pl.g, flip: up });
      ctx.restore();
      return;
    }
    ctx.save(); ctx.translate(PX, pl.y); ctx.rotate(pl.rot);
    const legs = pl.grounded ? Math.sin(pl.run) * 10 : 4;
    cel.line(ctx, -8, 10, -8 - legs, 22, '#3a3a5a', 6);
    cel.line(ctx, 8, 10, 8 + legs, 22, '#3a3a5a', 6);
    cel.rect(ctx, -20, -20, 40, 34, '#ffd23f', { line: 5, depth: 6 }, 10);
    cel.rect(ctx, -14, -13, 30, 14, '#1a1030', { line: 0, depth: 0 }, 6);
    const blink = (api.time % 3) < 0.12 ? 1 : 6;
    cel.rect(ctx, -6, -10, 6, blink, '#29e7ff', { line: 0, depth: 0 }, 2);
    cel.rect(ctx, 6, -10, 6, blink, '#29e7ff', { line: 0, depth: 0 }, 2);
    cel.line(ctx, 0, -20, 4, -30, '#8a8fa8', 3);
    cel.circle(ctx, 4, -32, 5, '#ff4fd8', { line: 3, depth: 0 });
    cel.gloss(ctx, -12, -15, 6, 3, 0.6);
    ctx.restore();
  }

  function draw(ctx, api) {
    cel.sky(ctx, '#0f2f4a', '#1b5d6e');
    const wall = api.art.corridor, wallArt = wall.complete && wall.naturalWidth;
    if (wallArt) {
      // the corridor scrolls past at under half speed, mirrored tiles join without a seam
      const tw = H * wall.naturalWidth / wall.naturalHeight, px = dist * 0.42;
      const i0 = Math.floor(px / tw);
      for (let i = i0; i <= i0 + Math.ceil(W / tw) + 1; i++) {
        ctx.save(); ctx.translate(i * tw - px + (i & 1 ? tw : 0), 0); ctx.scale(i & 1 ? -1 : 1, 1);
        ctx.drawImage(wall, 0, 0, tw, H); ctx.restore();
      }
      for (const d of drones) cel.img(ctx, api.art.drone, d.x, d.y + Math.sin(api.time * 2 + d.ph) * 10, d.w, null, { rot: Math.sin(api.time * 3 + d.ph) * 0.1, alpha: 0.9 });
    }
    const off = -(dist * 0.5) % 160;
    for (let x = off - 160; x < W + 160 && !wallArt; x += 160) {
      cel.rect(ctx, x + 6, CEIL + 24, 148, FLOOR - CEIL - 48, '#20455f', { line: 4, depth: 0 }, 10);
      cel.rect(ctx, x + 30, CEIL + 60, 100, 60, '#163449', { line: 3, depth: 0 }, 8);
      ctx.fillStyle = 'rgba(41,231,255,0.25)'; ctx.fillRect(x + 36, CEIL + 66, 88, 10);
      cel.circle(ctx, x + 80, FLOOR - 70, 16, '#163449', { line: 3, depth: 0 });
    }
    // floor & ceiling
    for (const [y, h] of [[0, CEIL], [FLOOR, H - FLOOR]]) {
      cel.rect(ctx, -10, y, W + 20, h, wallArt ? '#2c3b4f' : '#c7d6e8', { line: 6, depth: 0 });
      const so = -(dist % 60);
      ctx.save(); ctx.beginPath(); ctx.rect(0, y + 6, W, h - 12); ctx.clip();
      ctx.fillStyle = '#ffd23f';
      for (let x = so - 60; x < W + 60; x += 60) { ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x + 24, y + h); ctx.lineTo(x + 54, y); ctx.lineTo(x + 30, y); ctx.fill(); }
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(26,16,48,0.6)'; ctx.fillRect(0, CEIL, W, 6); ctx.fillRect(0, FLOOR - 6, W, 6);
    // lasers
    for (const o of obs) {
      const y0 = o.side === 'floor' ? FLOOR - o.h : CEIL, y1 = o.side === 'floor' ? FLOOR : CEIL + o.h;
      const flick = 0.75 + Math.sin(api.time * 30 + o.x) * 0.25;
      ctx.save(); ctx.globalAlpha = 0.35 * flick; ctx.fillStyle = '#ff3b5c'; ctx.fillRect(o.x - o.w, y0, o.w * 2, y1 - y0); ctx.restore();
      cel.rect(ctx, o.x - o.w / 2, y0, o.w, y1 - y0, '#ff3b5c', { line: 4, depth: 0 }, 6);
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = flick; ctx.fillRect(o.x - 4, y0 + 4, 8, y1 - y0 - 8); ctx.globalAlpha = 1;
      if (wallArt) {
        const base = o.side === 'floor' ? FLOOR + 4 : CEIL - 4, tip = o.side === 'floor' ? FLOOR - o.h : CEIL + o.h;
        cel.img(ctx, api.art.emitter, o.x, base, 52, null, { ay: 1, rot: o.side === 'floor' ? 0 : Math.PI });
        cel.img(ctx, api.art.emitter, o.x, tip, 40, null, { ay: 1, rot: o.side === 'floor' ? Math.PI : 0 });
        if (o.gate && o.side === 'ceil') {
          // a warning siren spins above every laser gate
          const on = Math.sin(api.time * 12 + o.x * 0.01) > 0;
          if (on) { ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = '#ff3b5c'; ctx.beginPath(); ctx.arc(o.x + 46, CEIL + 22, 44, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
          cel.img(ctx, api.art.siren, o.x + 46, CEIL - 4, 34, null, { ay: 1, rot: Math.PI });
        }
        continue;
      }
      const ey = o.side === 'floor' ? FLOOR - o.h - 14 : CEIL + o.h - 4;
      cel.rect(ctx, o.x - 26, o.side === 'floor' ? FLOOR - 22 : CEIL - 4, 52, 26, '#5a6c86', { line: 4, depth: 5 }, 6);
      cel.rect(ctx, o.x - 18, ey, 36, 18, '#8a8fa8', { line: 4, depth: 4 }, 5);
    }
    for (const c of coins) {
      if (c.taken) continue;
      const s = Math.abs(Math.sin(api.time * 4 + c.x * 0.02));
      if (cel.img(ctx, api.art.cell, c.x, c.y + Math.sin(api.time * 3 + c.x * 0.03) * 5, 36, null, { rot: -0.75 + Math.sin(api.time * 4 + c.x * 0.02) * 0.25 })) continue;
      ctx.save(); ctx.translate(c.x, c.y); ctx.scale(0.4 + s * 0.6, 1);
      cel.rect(ctx, -12, -16, 24, 32, '#5de2a5', { line: 4, depth: 5 }, 6);
      cel.text(ctx, '⚡', 0, 1, 18, '#ffffff', { line: 3 });
      ctx.restore();
    }
    drawRunner(ctx, api);
    cel.particles(ctx, fx, 1 / 60);
    if (api.state !== 'menu') {
      cel.text(ctx, `${Math.floor(dist / 20)} m · ⚡${coinsGot}`, W - 150, 34, 26, '#29e7ff');
    }
    if (popup) cel.text(ctx, api.t(popup.text), W / 2, H / 2, 56, '#ff3b5c');
    if (api.state === 'playing' && api.time < 3.5) cel.text(ctx, api.t({ en: 'Click to flip gravity!', tr: 'Yerçekimini çevirmek için tıkla!' }), W / 2, H / 2, 32, '#ffd23f');
  }

  AG.create({
    id: 'gravity',
    title: { en: 'Gravity Flipper', tr: 'Yerçekimi Cambazı' },
    help: {
      en: 'Your lab robot sprints on its own, faster and faster.\nClick anywhere to flip gravity and run on the ceiling, then click again to drop back to the floor.\nDodge the red laser traps and grab the green energy cells for bonus points.',
      tr: 'Laboratuvar robotun kendi kendine, giderek hızlanarak koşuyor.\nTavanda koşmak için herhangi bir yere tıklayıp yerçekimini çevir, zemine dönmek için yine tıkla.\nKırmızı lazer tuzaklarından kaç, bonus için yeşil enerji hücrelerini topla.'
    },
    controls: { en: 'Click / tap anywhere or Space to flip gravity', tr: 'Yerçekimini çevirmek için herhangi bir yere tıkla / dokun veya Boşluk' },
    ambient: ['film-crystal-hum', 0.14],
    art: {
      corridor: 'art/corridor.webp', run: { src: 'art/run.webp', frames: 4 }, flip: 'art/flip.webp', dizzy: 'art/dizzy.webp',
      emitter: 'art/emitter.webp', cell: 'art/cell.webp', shield: 'art/shield.webp', drone: 'art/drone.webp', siren: 'art/siren.webp'
    },
    coinRate: 0.12, mastery: 500,
    upgrades: [
      { id: 'shield', icon: '🛡️', max: 2, cost: 80, grow: 2.2, name: { en: 'Force Field', tr: 'Kalkan' }, desc: { en: 'Absorbs one zap per level', tr: 'Seviye başına bir elektrik çarpmasını emer' } },
      { id: 'magnet', icon: '🧲', max: 4, cost: 30, name: { en: 'Cell Magnet', tr: 'Hücre Mıknatısı' }, desc: { en: 'Grab energy cells from further away', tr: 'Enerji hücrelerini daha uzaktan topla' } },
      { id: 'cells', icon: '⚡', max: 4, cost: 35, name: { en: 'Overcharge', tr: 'Aşırı Şarj' }, desc: { en: '+3 points per energy cell per level', tr: 'Seviye başına hücre başına +3 puan' } }
    ],
    init(api) { A = api; },
    reset: api => { lastMeter = 0; reset(api); }, update, draw, down, keyDown
  });
})();
