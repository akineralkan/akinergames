/* Shadow Ninja Dash / Gölge Ninja Koşusu */
(function () {
  const { W, H, cel, rand, clamp } = AG;
  const NX = 230, GRAV = 2000;
  let RANGE = 380, smokes = 0, stealthT = 0, lanternPts = 10, boostTime = 2.5;   // upgrades

  let ninja, plats, lights, lanterns, fx, dist, speed, boost, genX, popup, slashes, sky, caughtT;

  let A, puffs = [];   // smoke puffs left behind by teleports (world x)
  function init(api) {
    A = api;
    sky = Array.from({ length: 50 }, () => ({ x: rand(0, W), y: rand(0, H * 0.6), r: rand(1, 2.5) }));
  }

  /* world x grows to the right; screen x = worldX - dist */
  function gen() {
    while (genX < dist + W * 2.2) {
      const roofW = rand(260, 520), roofY = rand(390, 470);
      const roof = { x: genX, w: roofW, y: roofY, shadow: false };
      plats.push(roof);
      // a shadow patch on most roofs (safe zone under the spotlight)
      if (Math.random() < 0.8) plats.push({ x: genX + rand(30, roofW - 130), w: rand(90, 120), y: roofY, shadow: true, onRoof: true });
      // floating shadow pads over gaps and roofs
      const gap = rand(110, 230);
      if (Math.random() < 0.85) plats.push({ x: genX + roofW + gap / 2 - 55, w: 110, y: rand(250, 340), shadow: true });
      if (Math.random() < 0.6) lanterns.push({ x: genX + rand(60, roofW), y: rand(170, 300), cut: false, ph: rand(0, 6) });
      if (genX > 900 && Math.random() < 0.6) lights.push({ x: genX + rand(0, roofW), sp: rand(0.9, 1.6), ph: rand(0, 6), amp: rand(0.35, 0.6) });
      genX += roofW + gap;
    }
  }

  function reset(api) {
    RANGE = 380 + 40 * api.lvl('range'); smokes = api.lvl('smoke'); stealthT = 0;
    lanternPts = 10 + 8 * api.lvl('lantern'); boostTime = 2.5 + 0.5 * api.lvl('lantern');
    puffs = [];
    plats = []; lights = []; lanterns = []; fx = []; slashes = []; dist = 0; speed = 300; boost = 0; genX = -200; popup = null; caughtT = 0;
    plats.push({ x: -200, w: 900, y: 430, shadow: false });
    genX = 700;
    gen();
    ninja = { x: NX, y: 430, vy: 0, on: plats[0], tele: 0, run: 0 };
  }

  function standingOn() {
    const wx = dist + NX;
    let best = null;
    for (const p of plats) {
      if (wx >= p.x - 6 && wx <= p.x + p.w + 6 && Math.abs(ninja.y - p.y) < 2) if (!best || p.shadow) best = p;
    }
    return best;
  }

  function teleport() {
    const wx = dist + NX;
    let target = null;
    for (const p of plats) {
      if (!p.shadow) continue;
      const px = p.x + p.w / 2;
      if (px <= wx + 30 || px > wx + RANGE) continue;
      if (ninja.on === p) continue;
      if (!target || px < target.x + target.w / 2) target = p;
    }
    if (target) {
      A.sfx('trailer-woosh-quick', { vol: 0.5, max: 600, rate: 1.2 });
      A.fx('cfxr-smoke-poof', NX, ninja.y - 26, 110);
      A.fx('cfxr-magic-poof', NX, target.y - 26, 120, { delay: 60 });
      cel.burst(fx, NX, ninja.y - 26, 14, ['#1a1030', '#5b3fa8', '#ffffff'], { max: 200 });
      puffs.push({ x: wx, y: ninja.y - 30, t: 0.7, r: Math.random() * 6 });
      const shift = (target.x + target.w / 2) - wx;
      dist += shift;                        // the world jumps under the ninja
      for (const s of slashes) s.x -= shift;
      ninja.y = target.y; ninja.vy = 0; ninja.on = target; ninja.tele = 0.25;
      cel.burst(fx, NX, ninja.y - 26, 18, ['#1a1030', '#5b3fa8', '#ffffff'], { max: 240 });
      gen();
    } else if (ninja.on) {
      ninja.vy = -720; ninja.on = null;     // no shadow in reach: a plain jump
      A.sfx('sfx-chainmail-rustle', { vol: 0.45 });
    }
  }

  function beam(l, t) { // spotlight: emitter at the top, centre x at height y
    const ang = Math.sin(t * l.sp + l.ph) * l.amp;
    return { sx: l.x - dist, ang };
  }
  function lit(l, t, sx, y) {
    const b = beam(l, t);
    const cx = b.sx + Math.tan(b.ang) * y, hw = 26 + y * 0.16;
    return Math.abs(sx - cx) < hw;
  }

  function update(dt, api) {
    if (caughtT > 0) { caughtT -= dt; if (caughtT <= 0) api.end(); return; }
    boost = Math.max(0, boost - dt);
    speed = Math.min(620, 300 + api.time * 5) * (boost > 0 ? 1.45 : 1);
    dist += speed * dt;
    ninja.run += dt * speed / 30;
    ninja.tele = Math.max(0, ninja.tele - dt);
    for (const p of puffs) p.t -= dt;
    puffs = puffs.filter(p => p.t > 0);
    gen();
    const wx = dist + NX;
    if (ninja.on) ninja.on = standingOn(); // also notices stepping into a roof shadow
    if (!ninja.on) {
      const prevY = ninja.y;
      ninja.vy += GRAV * dt;
      ninja.y += ninja.vy * dt;
      if (ninja.vy > 0) for (const p of plats) {
        if (wx >= p.x - 4 && wx <= p.x + p.w + 4 && prevY <= p.y && ninja.y >= p.y) {
          ninja.y = p.y; ninja.vy = 0; ninja.on = p;
          api.sfx('sfx-chainmail-rustle', { vol: 0.25, rate: 0.8 });
          api.fx('cfxr2-ground-hit', NX, p.y, 70);
          break;
        }
      }
      if (ninja.y > H + 80) {
        popup = { t: 2, text: { en: 'FELL OFF THE ROOFS!', tr: 'ÇATIDAN DÜŞTÜN!' } };
        api.sfx('trailer-woosh', { vol: 0.5, rate: 0.7 });
        api.fx('cfxr3-hit-misc-f-smoke', NX, H - 30, 220);
        api.end(); return;
      }
    }
    plats = plats.filter(p => p.x + p.w > dist - 300);
    lights = lights.filter(l => l.x > dist - 500);
    lanterns = lanterns.filter(l => l.x > dist - 100);
    for (const s of slashes) s.life -= dt;
    slashes = slashes.filter(s => s.life > 0);

    // spotlights catch you unless you hide in a shadow
    stealthT = Math.max(0, stealthT - dt);
    const hidden = (ninja.on && ninja.on.shadow) || stealthT > 0;
    if (!hidden) for (const l of lights) {
      if (lit(l, api.time, NX, ninja.y - 26) && smokes > 0) { // Smoke Bomb upgrade: vanish instead of getting caught
        smokes--; stealthT = 1.2;
        popup = { t: 1.1, text: { en: 'SMOKE BOMB!', tr: 'SİS BOMBASI!' } };
        api.sfx('trailer-woosh-quick', { vol: 0.5 });
        api.fx('cfxr-smoke-poof', NX, ninja.y - 26, 200);
        break;
      }
      if (lit(l, api.time, NX, ninja.y - 26)) {
        popup = { t: 2, text: { en: 'SPOTTED!', tr: 'YAKALANDIN!' } };
        caughtT = 0.6;
        api.sfx('church-bell-1', { vol: 0.45, max: 1600 });
        api.sfx('sfx-player-hurt', { vol: 0.6 });
        api.fx('cfxr3-hit-light-a-air', NX, ninja.y - 26, 200);
        api.fx('cfxr2-expression-stun-loop', NX, ninja.y - 70, 110, { hold: 1200 });
        return;
      }
    }
    // lanterns: run through them or swipe them
    for (const l of lanterns) {
      if (l.cut) continue;
      const lx = l.x - dist, ly = l.y + Math.sin(api.time * 2 + l.ph) * 8;
      if (Math.hypot(lx - NX, ly - (ninja.y - 26)) < 40) cutLantern(l, lx, ly, api);
    }
    api.setScore(dist / 25 + api._lanterns * lanternPts);
    if (popup) { popup.t -= dt; if (popup.t <= 0) popup = null; }
  }

  function cutLantern(l, lx, ly, api) {
    api.sfx('sfx-sword-swing', { vol: 0.7, rate: 1.1 });
    api.sfx('fire-crackling-short', { vol: 0.35, max: 600 });
    api.fx('cfxr-slash-cross-orange', lx, ly, 130);
    api.fx('cfxr3-hit-fire-a-air', lx, ly, 150);
    l.cut = true; api._lanterns++; boost = boostTime;
    if (api._lanterns % 3 === 0) api.addCoins(2);
    cel.burst(fx, lx, ly, 18, ['#ff5a3a', '#ffd23f', '#ffffff'], { max: 260 });
    popup = { t: 0.9, text: { en: 'SPEED BOOST!', tr: 'HIZ ARTTI!' } };
  }

  let swipePrev = null;
  function down(x, y, api) {
    swipePrev = { x, y, moved: 0 };
    if (api.time > 0.1) teleport();
  }
  function move(x, y, api) {
    if (!api.pointer.down || !swipePrev) return;
    slashes.push({ x1: swipePrev.x, y1: swipePrev.y, x2: x, y2: y, life: 0.18 });
    for (const l of lanterns) {
      if (l.cut) continue;
      const lx = l.x - dist, ly = l.y + Math.sin(api.time * 2 + l.ph) * 8;
      if (Math.hypot(lx - x, ly - y) < 34) cutLantern(l, lx, ly, api);
    }
    swipePrev = { x, y };
  }
  function up() { swipePrev = null; }
  function keyDown(code) { if (code === 'Space' || code === 'ArrowRight' || code === 'ArrowUp') teleport(); }

  function drawNinja(ctx, api) {
    if (api.art.run.naturalWidth) {
      const alpha = ninja.tele > 0 ? 0.4 + (0.25 - ninja.tele) * 2.4 : 1;
      // a soft moonlit rim keeps the dark ninja readable against the dark roofs
      const g = ctx.createRadialGradient(NX, ninja.y - 34, 4, NX, ninja.y - 34, 58);
      g.addColorStop(0, 'rgba(214,200,255,0.42)'); g.addColorStop(1, 'rgba(214,200,255,0)');
      ctx.fillStyle = g; ctx.fillRect(NX - 60, ninja.y - 94, 120, 120);
      if (stealthT > 0) cel.img(ctx, api.art.smoke, NX - 6, ninja.y - 34, 96 + Math.sin(api.time * 5) * 6, null, { alpha: 0.55, rot: api.time * 0.6 });
      if (caughtT > 0 || api.state === 'over') {
        // frozen in the light, trembling
        cel.img(ctx, api.art.run, NX + Math.sin(api.time * 50) * 2, ninja.y + 2, 78, null, { frame: 0, ay: 1, rot: -0.12 });
      } else if (ninja.on) {
        const bob = Math.abs(Math.sin(ninja.run)) * 3;
        cel.img(ctx, api.art.run, NX, ninja.y + 2 - bob, 78, null, { frame: ninja.run * 0.64, ay: 1, alpha });
      } else cel.img(ctx, api.art.leap, NX, ninja.y + 4, 90, null, { ay: 1, rot: clamp(ninja.vy / 2400, -0.25, 0.3), alpha });
      return;
    }
    ctx.save(); ctx.translate(NX, ninja.y);
    if (ninja.tele > 0) ctx.globalAlpha = 0.4 + (0.25 - ninja.tele) * 2.4;
    const step = ninja.on ? Math.sin(ninja.run) * 9 : 6;
    cel.line(ctx, -6, -16, -6 - step, 0, '#1a1030', 7);
    cel.line(ctx, 6, -16, 6 + step, 0, '#1a1030', 7);
    cel.circle(ctx, 0, -30, 19, '#241a4a', { line: 4, depth: 5, shade: '#120b2e' });
    cel.rect(ctx, -14, -38, 28, 10, '#ffe2c4', { line: 3, depth: 0 }, 4);
    ctx.fillStyle = '#1a1030'; ctx.fillRect(-6, -35, 4, 5); ctx.fillRect(4, -35, 4, 5);
    const flap = Math.sin(api.time * 18) * 6;
    cel.line(ctx, -16, -36, -34, -40 + flap, '#ff3b5c', 5);
    cel.line(ctx, -16, -32, -32, -28 - flap, '#ff3b5c', 5);
    cel.line(ctx, 10, -44, 22, -64, '#c9d4f0', 4); // sword hilt over the back
    ctx.restore();
  }

  function draw(ctx, api) {
    cel.sky(ctx, '#140c36', '#41307e');
    ctx.save();
    const z = 1.04 + Math.sin(api.time * 0.06) * 0.02;
    ctx.translate(W / 2 - (dist * 0.01) % 20, H / 2); ctx.scale(z, z);
    const skyArt = cel.cover(ctx, api.art.skyline, -W / 2, -H / 2, W, H);
    ctx.restore();
    for (const s of (skyArt ? [] : sky)) { ctx.fillStyle = '#fff7c2'; ctx.fillRect(s.x, s.y, s.r, s.r); }
    if (!skyArt) cel.circle(ctx, 780, 110, 60, '#fff6c8', { line: 6, depth: 14, shade: '#f2dc8a' });
    // far skyline
    const far = -(dist * 0.2) % 240;
    for (let x = far - 240; x < W + 240 && !skyArt; x += 240) {
      cel.rect(ctx, x, 300, 90, 300, '#2a1f5a', { line: 4, depth: 0 });
      cel.poly(ctx, [[x + 100, 330], [x + 170, 290], [x + 240, 330], [x + 240, 600], [x + 100, 600]], '#30246a', { line: 4, depth: 0 });
    }
    // spotlights
    for (const l of lights) {
      const b = beam(l, api.time);
      if (b.sx < -400 || b.sx > W + 400) continue;
      const y1 = H, cx1 = b.sx + Math.tan(b.ang) * y1, hw = 26 + y1 * 0.16;
      ctx.save(); ctx.globalAlpha = 0.32; ctx.fillStyle = '#fff6a0';
      ctx.beginPath(); ctx.moveTo(b.sx - 20, 0); ctx.lineTo(b.sx + 20, 0); ctx.lineTo(cx1 + hw, y1); ctx.lineTo(cx1 - hw, y1); ctx.closePath(); ctx.fill(); ctx.restore();
      if (!cel.img(ctx, api.art.searchlight, b.sx, -14, 50, null, { ay: 0, rot: -b.ang })) cel.rect(ctx, b.sx - 24, -6, 48, 22, '#8a8fa8', { line: 4, depth: 4 }, 5);
    }
    // roofs and shadows
    for (const p of plats) {
      const sx = p.x - dist;
      if (sx > W + 50 || sx + p.w < -50) continue;
      if (!p.shadow) {
        cel.rect(ctx, sx, p.y, p.w, H - p.y + 20, '#3b2d72', { line: 5, depth: 10 });
        for (let wy = p.y + 40; wy < H; wy += 50) for (let wx = sx + 24; wx < sx + p.w - 30; wx += 56) {
          // window lights flicker on and off now and then
          const on = (Math.floor(wx + dist + wy) % 3 < 1) !== (Math.sin(api.time * 0.7 + (wx + dist) * 0.13 + wy) > 0.96);
          cel.rect(ctx, wx, wy, 22, 26, on ? '#ffd23f' : '#241a4a', { line: 3, depth: 0 }, 3);
        }
        if (!cel.img(ctx, api.art.tiles, sx - 14, p.y - 18, p.w + 28, 34, { ax: 0, ay: 0 })) cel.rect(ctx, sx - 8, p.y - 6, p.w + 16, 16, '#5b4aa0', { line: 5, depth: 4 }, 4);
        const seed = Math.floor(p.x) % 7;
        if (seed < 2 && p.w > 300) cel.img(ctx, api.art.tank, sx + p.w * 0.78, p.y - 10, 58, null, { ay: 1 });
        if (seed === 3 || seed === 5) {
          const cx = sx + p.w * 0.18, near = cx - NX < 90 && cx - NX > -200;
          const fly = near ? Math.min(1, (90 - (cx - NX)) / 160) : 0;   // the crow takes off as the ninja comes
          cel.img(ctx, api.art.crow, cx - fly * 120, p.y - 12 - fly * 160, 46, null, { ay: 1, rot: fly * -0.5 + (fly ? 0 : Math.sin(api.time * 3 + p.x) * 0.05), alpha: 1 - fly * 0.6 });
        }
      } else if (p.onRoof) {
        ctx.save(); ctx.globalAlpha = 0.7; ctx.fillStyle = '#0b0620'; ctx.beginPath(); ctx.ellipse(sx + p.w / 2, p.y + 2, p.w / 2, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      } else {
        if (cel.img(ctx, api.art.mist, sx + p.w / 2, p.y + 8, (p.w + 50) * (1 + Math.sin(api.time * 2 + p.x) * 0.04), 40, { alpha: 0.95 })) continue;
        cel.rect(ctx, sx, p.y, p.w, 14, '#1a1030', { line: 4, depth: 0 }, 7);
        ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = '#5b3fa8';
        ctx.beginPath(); ctx.ellipse(sx + p.w / 2, p.y + 16, p.w / 2, 10 + Math.sin(api.time * 3 + p.x) * 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
    }
    // lanterns
    for (const l of lanterns) {
      if (l.cut) continue;
      const lx = l.x - dist, ly = l.y + Math.sin(api.time * 2 + l.ph) * 8;
      if (lx < -40 || lx > W + 40) continue;
      ctx.save(); ctx.globalAlpha = 0.3 + Math.sin(api.time * 8 + l.ph) * 0.05; ctx.fillStyle = '#ffb36b'; ctx.beginPath(); ctx.arc(lx, ly, 40, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      cel.line(ctx, lx, ly - 26, lx, ly - 60, '#1a1030', 2);
      if (cel.img(ctx, api.art.lantern, lx, ly - 30, 38, null, { ay: 0, rot: Math.sin(api.time * 2.2 + l.ph) * 0.12 })) continue;
      cel.ellipse(ctx, lx, ly, 18, 24, 0, '#ff5a3a', { line: 4, depth: 6 });
      cel.rect(ctx, lx - 10, ly - 28, 20, 6, '#ffd23f', { line: 3, depth: 0 }, 2);
      cel.rect(ctx, lx - 10, ly + 22, 20, 6, '#ffd23f', { line: 3, depth: 0 }, 2);
    }
    // teleport range hint
    if (api.state === 'playing') {
      const wx = dist + NX;
      for (const p of plats) {
        if (!p.shadow) continue;
        const px = p.x + p.w / 2;
        if (px > wx + 30 && px <= wx + RANGE && ninja.on !== p) {
          cel.star(ctx, px - dist, p.y - 34 + Math.sin(api.time * 6) * 4, 12, 5, 4, '#b388ff', { line: 3, depth: 0 });
          break;
        }
      }
    }
    for (const s of slashes) { ctx.save(); ctx.globalAlpha = s.life * 5; cel.line(ctx, s.x1, s.y1, s.x2, s.y2, '#ffffff', 4); ctx.restore(); }
    for (const p of puffs) cel.img(ctx, api.art.smoke, p.x - dist, p.y - (0.7 - p.t) * 30, 60 + (0.7 - p.t) * 90, null, { alpha: Math.min(1, p.t * 2), rot: p.r + p.t });
    drawNinja(ctx, api);
    cel.particles(ctx, fx, 1 / 60);
    if (boost > 0) cel.text(ctx, '>>>', NX - 70, ninja.y - 30, 26, '#ffd23f');
    if (api.state !== 'menu') cel.text(ctx, `${Math.floor(dist / 25)} m · 🏮${api._lanterns}`, W - 130, 34, 26, '#ffd23f');
    if (popup) cel.text(ctx, api.t(popup.text), W / 2, 150, 44, '#ffffff');
    if (api.state === 'playing' && api.time < 3.5) cel.text(ctx, api.t({ en: 'Tap: teleport to the next shadow ★', tr: 'Dokun: sonraki gölgeye ışınlan ★' }), W / 2, 220, 28, '#b388ff');
  }

  AG.create({
    id: 'ninja',
    title: { en: 'Shadow Ninja Dash', tr: 'Gölge Ninja Koşusu' },
    help: {
      en: 'Your ninja races across the rooftops at night.\nTap to teleport into the next shadow (marked with ★); with no shadow in reach you just jump.\nSpotlights sweep the roofs: while one is on you, you must be standing in a shadow. Swipe or run through lanterns for a speed boost!',
      tr: 'Ninjan gece çatıların üzerinde koşuyor.\nSonraki gölgeye (★ ile işaretli) ışınlanmak için dokun; yakında gölge yoksa sadece zıplarsın.\nProjektörler çatıları tarıyor: ışık üstündeyken bir gölgede durmalısın. Hız için fenerleri kes ya da içlerinden geç!'
    },
    controls: { en: 'Tap / click / Space to teleport · Drag across lanterns to slice them', tr: 'Işınlanmak için dokun / tıkla / Boşluk · Fenerleri kesmek için üstlerinden sürükle' },
    ambient: ['night-crickets-chorus', 0.2],
    art: {
      skyline: 'art/skyline.webp', run: { src: 'art/run.webp', frames: 4 }, leap: 'art/leap.webp', lantern: 'art/lantern.webp',
      searchlight: 'art/searchlight.webp', smoke: 'art/smoke.webp', crow: 'art/crow.webp', tiles: 'art/tiles.webp', tank: 'art/tank.webp', mist: 'art/mist.webp'
    },
    coinRate: 0.12, mastery: 500,
    upgrades: [
      { id: 'range', icon: '🌀', max: 4, cost: 35, name: { en: 'Long Shadow Step', tr: 'Uzun Gölge Adımı' }, desc: { en: 'Teleport further per level', tr: 'Seviye başına daha uzağa ışınlan' } },
      { id: 'smoke', icon: '💨', max: 2, cost: 80, grow: 2.2, name: { en: 'Smoke Bomb', tr: 'Sis Bombası' }, desc: { en: 'Escape one spotlight per level', tr: 'Seviye başına bir projektörden kaç' } },
      { id: 'lantern', icon: '🏮', max: 4, cost: 30, name: { en: 'Lantern Hunter', tr: 'Fener Avcısı' }, desc: { en: 'More points and a longer boost per lantern', tr: 'Fener başına daha çok puan ve uzun hız' } }
    ],
    init, reset: api => { api._lanterns = 0; reset(api); }, update, draw, down, move, up, keyDown
  });
})();
