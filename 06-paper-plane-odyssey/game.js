/* Paper Plane Odyssey / Kağıt Uçak Serüveni */
(function () {
  const { W, H, cel, rand, clamp, pick } = AG;
  const PX = 210, CEIL = 34, FLOOR = H - 44, GRAV = 520, LIFT = 1250, VENT = 1750, GUST = 950;

  let pl, items, fx, dist, speed, nextItem, nextDoor, popup, ventTime, papers;
  let windLoop, wasVent = false, wasGust = false, wasHeld = false;
  let gravK = 1, wideGap = 0, folds = 0, invuln = 0;   // upgrades
  let A;

  function reset(api) {
    gravK = 1 - 0.07 * api.lvl('glide'); wideGap = 14 * api.lvl('wide'); folds = api.lvl('fold'); invuln = 0;
    pl = { y: 250, vy: 0, wob: 0 };
    items = []; fx = []; papers = []; dist = 0; speed = 230; nextItem = 520; nextDoor = 1500; popup = null; ventTime = 0;
  }

  function spawnItem() {
    const x = W + 120, r = Math.random();
    if (r < 0.3) {
      const h = rand(90, 150);
      items.push({ type: 'desk', x, w: h * 1.6, h });
      if (Math.random() < 0.55) items.push({ type: 'vent', x: x + rand(220, 300), w: 90 });
    } else if (r < 0.52) items.push({ type: 'lamp', x, w: 80, h: rand(90, 200) });
    else if (r < 0.7) items.push({ type: 'vent', x, w: 100 });
    else if (r < 0.85) items.push({ type: 'fan', x, w: 130 });
    else items.push({ type: 'cabinet', x, w: 90, h: rand(200, 260) });
    nextItem = rand(260, 400);
  }
  function spawnDoor() {
    const gap = Math.max(170, 240 - dist / 600) + wideGap, cy = rand(CEIL + gap / 2 + 40, FLOOR - gap / 2 - 40);
    items.push({ type: 'wall', x: W + 80, w: 44, g0: cy - gap / 2, g1: cy + gap / 2 });
    nextDoor = rand(1500, 2100);
  }

  function boxes(o) { // solid rectangles [x0,y0,x1,y1]
    if (o.type === 'desk' || o.type === 'cabinet') return [[o.x, FLOOR - o.h, o.x + o.w, FLOOR]];
    if (o.type === 'lamp') return [[o.x, CEIL + o.h - 50, o.x + o.w, CEIL + o.h]];
    if (o.type === 'wall') return [[o.x, CEIL, o.x + o.w, o.g0], [o.x, o.g1, o.x + o.w, FLOOR]];
    return [];
  }

  function crash(api, text) {
    if (folds > 0) { // Sturdy Fold upgrade: shrug off one crash per level
      folds--; invuln = 1.1;
      pl.y = clamp(pl.y, CEIL + 70, FLOOR - 70); pl.vy = 0;
      items = items.filter(o => !boxes(o).length || o.x > PX + 70 || o.x + o.w < PX - 70);
      popup = { t: 1.1, text: { en: 'STURDY FOLD!', tr: 'SAĞLAM KATLAMA!' } };
      api.sfx('sfx-shield-block', { vol: 0.6 });
      api.fx('cfxr2-pickup-heart', PX, pl.y, 150);
      return;
    }
    windLoop.set(false);
    api.sfx('sfx-page-turn', { vol: 0.8, rate: 0.8 });
    api.sfx('punch-hit', { vol: 0.45, max: 500 });
    api.fx('cfxr-lines-poof', PX, pl.y, 190);
    api.fx('cfxr3-hit-misc-f-smoke', PX, pl.y, 150);
    cel.burst(fx, PX, pl.y, 26, ['#ffffff', '#d6e4ff', '#ffd23f'], { max: 300, g: 600 });
    popup = { t: 2, text };
    api.end();
  }

  function update(dt, api) {
    speed = Math.min(430, 230 + api.time * 4);
    const dx = speed * dt;
    dist += dx;
    api.setScore(dist / 10);
    nextItem -= dx; nextDoor -= dx;
    if (nextItem <= 0) spawnItem();
    if (nextDoor <= 0) spawnDoor();
    for (const o of items) o.x -= dx;
    items = items.filter(o => o.x + o.w > -80);

    let force = GRAV * gravK, inVent = false, inGust = false;
    invuln = Math.max(0, invuln - dt);
    const held = api.held();
    if (held) force -= LIFT;
    if (held && !wasHeld) api.sfx('sfx-page-turn', { vol: 0.22, max: 350, rate: 1.4 });
    wasHeld = held;
    for (const o of items) {
      if (o.type === 'wall' && !o.passed && o.x + o.w < PX - 20) {
        o.passed = true; api.addScore(20); api.addCoins(1);
        api.sfx('sfx-coin-bag', { vol: 0.5 });
        api.fx('cfxr2-pickup-magic-stars', PX, pl.y, 150);
      }
      if (PX < o.x || PX > o.x + o.w) continue;
      if (o.type === 'vent') { force -= VENT; inVent = true; }
      if (o.type === 'fan' && pl.y < 330) { force += GUST; inGust = true; }
    }
    if (inVent && !wasVent) {
      api.sfx('trailer-swoosh', { vol: 0.4, max: 1000, rate: 0.9 });
      api.fx('cfxr3-flying-ember-upward-erratic', PX + 20, pl.y + 60, 180, { hold: 1200 });
    }
    if (inGust && !wasGust) {
      api.sfx('trailer-woosh', { vol: 0.45 });
      api.fx('cfxr4-wind-zone', PX + 60, pl.y, 300, { hold: 900 });
    }
    windLoop.set(inVent || inGust, inVent ? 0.3 : 0.4);
    wasVent = inVent; wasGust = inGust;
    if (inVent) {
      ventTime += dt; api.addScore(0);
      if (Math.random() < 0.3) papers.push({ x: PX + rand(-30, 30), y: pl.y + 30, life: 0.5 });
      if (!popup || popup.vent) popup = { t: 0.6, vent: true, text: { en: 'WARM AIR!', tr: 'SICAK HAVA!' } };
    }
    pl.vy = clamp(pl.vy + force * dt, -380, 420);
    pl.y += pl.vy * dt;
    pl.wob += dt * 7;
    for (const p of papers) { p.life -= dt; p.y -= 60 * dt; }
    papers = papers.filter(p => p.life > 0);

    if (pl.y < CEIL + 10) return crash(api, { en: 'BONK! Hit the ceiling', tr: 'BONK! Tavana çarptın' });
    if (pl.y > FLOOR - 8) return crash(api, { en: 'Crash landing!', tr: 'Zorunlu iniş!' });
    if (invuln <= 0) for (const o of items) for (const b of boxes(o)) {
      if (PX + 26 > b[0] && PX - 22 < b[2] && pl.y + 8 > b[1] && pl.y - 8 < b[3]) {
        return crash(api, o.type === 'wall' ? { en: 'Missed the doorway!', tr: 'Kapıyı kaçırdın!' } : { en: 'Crumpled!', tr: 'Buruştun!' });
      }
    }
    if (popup) { popup.t -= dt; if (popup.t <= 0) popup = null; }
  }

  function drawArtItem(ctx, o, api) {
    const a = api.art, t = api.time;
    if (o.type === 'desk') {
      const top = FLOOR - o.h;
      cel.img(ctx, a.desk, o.x, top - 4, o.w, o.h + 6, { ax: 0, ay: 0 });
      cel.img(ctx, a.monitor, o.x + o.w * 0.32, top + 4, 50, null, { ay: 1 });
      cel.img(ctx, a.mug, o.x + o.w * 0.72, top + 4, 22, null, { ay: 1 });
      // steam curls up from the mug
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (let i = 0; i < 2; i++) {
        const p = (t * 0.8 + i * 0.5) % 1, sx = o.x + o.w * 0.72 + Math.sin(p * 8 + i) * 4;
        ctx.globalAlpha = 1 - p; ctx.beginPath(); ctx.arc(sx, top - 36 - p * 30, 4, 0, Math.PI * 1.4); ctx.stroke();
      }
      ctx.restore();
      return true;
    }
    if (o.type === 'cabinet') {
      cel.img(ctx, a.cabinet, o.x, FLOOR - o.h, o.w, o.h + 4, { ax: 0, ay: 0 });
      // the plant on top sways in the draught
      cel.img(ctx, a.plant, o.x + o.w / 2, FLOOR - o.h + 4, 50, null, { ay: 1, rot: Math.sin(t * 2.2 + o.x * 0.01) * 0.07 });
      return true;
    }
    if (o.type === 'lamp') {
      const cx = o.x + o.w / 2, sw = Math.sin(t * 1.7 + o.x * 0.01) * 0.04;
      ctx.save(); ctx.translate(cx, CEIL); ctx.rotate(sw);
      const flick = 0.22 + Math.sin(t * 9) * 0.03;
      ctx.save(); ctx.globalAlpha = flick; ctx.fillStyle = '#fff3a6';
      ctx.beginPath(); ctx.moveTo(-o.w / 2, o.h); ctx.lineTo(o.w / 2, o.h); ctx.lineTo(o.w / 2 + 50, FLOOR - CEIL); ctx.lineTo(-o.w / 2 - 50, FLOOR - CEIL); ctx.fill(); ctx.restore();
      cel.line(ctx, 0, 0, 0, o.h - 60, '#3a3a5a', 4);
      cel.img(ctx, a.lamp, 0, o.h + 6, o.w + 6, null, { ay: 1 });
      ctx.restore();
      return true;
    }
    if (o.type === 'vent') {
      drawCodeItem(ctx, o, api, true);
      cel.img(ctx, a.vent, o.x + o.w / 2, FLOOR + 10, o.w + 20, null, { ay: 1 });
      return true;
    }
    return false;
  }

  function drawItem(ctx, o, api) {
    if (api.art.desk.naturalWidth && drawArtItem(ctx, o, api)) return;
    drawCodeItem(ctx, o, api);
  }

  function drawCodeItem(ctx, o, api, wavesOnly) {
    if (o.type === 'desk') {
      const top = FLOOR - o.h;
      cel.rect(ctx, o.x, top, o.w, 18, '#c98a4b', { line: 5, depth: 5 }, 4);
      cel.rect(ctx, o.x + 8, top + 18, 14, o.h - 18, '#a66a32', { line: 4, depth: 3 });
      cel.rect(ctx, o.x + o.w - 22, top + 18, 14, o.h - 18, '#a66a32', { line: 4, depth: 3 });
      cel.rect(ctx, o.x + o.w * 0.25, top - 46, 54, 40, '#3b4a6b', { line: 4, depth: 4 }, 5);   // monitor
      cel.rect(ctx, o.x + o.w * 0.25 + 6, top - 40, 42, 26, '#7fd8ff', { line: 3, depth: 0 }, 3);
      cel.rect(ctx, o.x + o.w * 0.65, top - 26, 26, 26, '#ffffff', { line: 4, depth: 4 }, 3);  // mug
    } else if (o.type === 'cabinet') {
      cel.rect(ctx, o.x, FLOOR - o.h, o.w, o.h, '#8a9bb0', { line: 5, depth: 8 }, 6);
      for (let i = 0; i < 3; i++) cel.rect(ctx, o.x + 20, FLOOR - o.h + 20 + i * o.h / 3, o.w - 40, 10, '#5a6c86', { line: 3, depth: 0 }, 3);
      cel.circle(ctx, o.x + o.w / 2, FLOOR - o.h - 22, 22, '#5de2a5', { line: 4, depth: 6 });            // plant
      cel.rect(ctx, o.x + o.w / 2 - 14, FLOOR - o.h - 14, 28, 14, '#c9603a', { line: 4, depth: 3 }, 3);
    } else if (o.type === 'lamp') {
      cel.line(ctx, o.x + o.w / 2, CEIL, o.x + o.w / 2, CEIL + o.h - 50, '#3a3a5a', 4);
      cel.poly(ctx, [[o.x + 18, CEIL + o.h - 50], [o.x + o.w - 18, CEIL + o.h - 50], [o.x + o.w, CEIL + o.h], [o.x, CEIL + o.h]], '#ff6b6b', { line: 5, depth: 6 });
      ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = '#fff3a6';
      ctx.beginPath(); ctx.moveTo(o.x, CEIL + o.h); ctx.lineTo(o.x + o.w, CEIL + o.h); ctx.lineTo(o.x + o.w + 50, FLOOR); ctx.lineTo(o.x - 50, FLOOR); ctx.fill(); ctx.restore();
    } else if (o.type === 'vent') {
      ctx.save(); ctx.globalAlpha = 0.28; ctx.fillStyle = '#ff9f1c'; ctx.fillRect(o.x, CEIL, o.w, FLOOR - CEIL); ctx.restore();
      ctx.save(); ctx.strokeStyle = 'rgba(255,159,28,0.85)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const xx = o.x + 20 + i * (o.w - 40) / 2;
        ctx.beginPath();
        for (let y = FLOOR; y > CEIL + 40; y -= 12) ctx.lineTo(xx + Math.sin(y * 0.05 + api.time * 6 + i) * 8, y - ((api.time * 140) % 24));
        ctx.stroke();
      }
      ctx.restore();
      if (!wavesOnly) cel.rect(ctx, o.x - 6, FLOOR - 12, o.w + 12, 16, '#5a6c86', { line: 4, depth: 3 }, 3);
    } else if (o.type === 'fan') {
      ctx.save(); ctx.globalAlpha = 0.22; ctx.fillStyle = '#7fd8ff'; ctx.fillRect(o.x, CEIL, o.w, 300); ctx.restore();
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) { const yy = CEIL + 40 + ((api.time * 260 + i * 70) % 260); ctx.beginPath(); ctx.moveTo(o.x + 20 + i * 28, yy); ctx.lineTo(o.x + 20 + i * 28, yy + 26); ctx.stroke(); }
      ctx.restore();
      cel.line(ctx, o.x + o.w / 2, CEIL, o.x + o.w / 2, CEIL + 22, '#3a3a5a', 5);
      ctx.save(); ctx.translate(o.x + o.w / 2, CEIL + 28); ctx.scale(1, 0.3); ctx.rotate(api.time * 12);
      for (let i = 0; i < 3; i++) { ctx.rotate(Math.PI * 2 / 3); cel.ellipse(ctx, 34, 0, 34, 12, 0, '#e8e2d0', { line: 5, depth: 0 }); }
      ctx.restore();
      cel.circle(ctx, o.x + o.w / 2, CEIL + 28, 10, '#8a8fa8', { line: 4, depth: 0 });
    } else if (o.type === 'wall') {
      cel.rect(ctx, o.x, CEIL - 10, o.w, o.g0 - CEIL + 10, '#e8d5b0', { line: 5, depth: 8 });
      cel.rect(ctx, o.x, o.g1, o.w, FLOOR - o.g1 + 10, '#e8d5b0', { line: 5, depth: 8 });
      cel.rect(ctx, o.x - 6, o.g0 - 12, o.w + 12, 14, '#a66a32', { line: 4, depth: 3 }, 3);
      cel.rect(ctx, o.x - 6, o.g1 - 2, o.w + 12, 14, '#a66a32', { line: 4, depth: 3 }, 3);
      cel.rect(ctx, o.x - 14, o.g0 - 70, o.w + 28, 34, '#5de2a5', { line: 4, depth: 4 }, 6);
      cel.text(ctx, api.t({ en: 'EXIT', tr: 'ÇIKIŞ' }), o.x + o.w / 2, o.g0 - 53, 18, '#ffffff', { line: 3 });
    }
  }

  function drawPlane(ctx) {
    const tilt = Math.atan2(pl.vy, speed * 1.6) + Math.sin(pl.wob) * 0.04;
    if (A.state === 'over' && A.art.paper.naturalWidth) {
      cel.img(ctx, A.art.paper, PX, pl.y, 38, null, { rot: A.time * 4 });
      return;
    }
    if (cel.img(ctx, A.art.plane, PX, pl.y, 66, null, { rot: tilt, alpha: invuln > 0 ? 0.5 + Math.sin(A.time * 40) * 0.3 : 1 })) return;
    ctx.save(); ctx.translate(PX, pl.y);
    ctx.rotate(tilt);
    cel.poly(ctx, [[30, 0], [-26, -18], [-8, 2]], '#ffffff', { line: 4, depth: 0 });
    cel.poly(ctx, [[30, 0], [-8, 2], [-22, 16]], '#d6e4ff', { line: 4, depth: 0 });
    cel.poly(ctx, [[30, 0], [-8, 2], [-14, 8]], '#b8c8ee', { line: 3, depth: 0 });
    ctx.restore();
  }

  function draw(ctx, api) {
    cel.sky(ctx, '#f6e2bc', '#f2cf98');
    const wall = api.art.office, wallArt = wall.complete && wall.naturalWidth;
    if (wallArt) {
      // the office wall slides past slowly, mirrored tiles join without a seam
      const tw = H * wall.naturalWidth / wall.naturalHeight, px = dist * 0.3;
      const i0 = Math.floor(px / tw);
      for (let i = i0; i <= i0 + Math.ceil(W / tw) + 1; i++) {
        ctx.save(); ctx.translate(i * tw - px + (i & 1 ? tw : 0), 0); ctx.scale(i & 1 ? -1 : 1, 1);
        ctx.drawImage(wall, 0, 0, tw, H); ctx.restore();
      }
      // dust motes drifting in the sunlight
      ctx.save(); ctx.fillStyle = 'rgba(255,250,220,0.7)';
      for (let i = 0; i < 18; i++) {
        const x = ((i * 137 - dist * 0.15 + Math.sin(api.time * 0.5 + i) * 30) % (W + 40) + W + 40) % (W + 40) - 20;
        const y = 80 + (i * 71) % 380 + Math.sin(api.time * 0.8 + i * 2) * 12;
        ctx.beginPath(); ctx.arc(x, y, 1.5 + (i % 3), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    const off = -(dist * 0.3) % 320;
    for (let x = off - 320; x < W + 320 && !wallArt; x += 320) {
      cel.rect(ctx, x + 60, 90, 180, 170, '#8fd8ff', { line: 6, depth: 0 }, 6);
      cel.cloud(ctx, x + 150, 160, 0.45);
      ctx.fillStyle = 'rgba(26,16,48,0.12)'; for (let i = 0; i < 6; i++) ctx.fillRect(x + 60, 96 + i * 28, 180, 10);
      cel.line(ctx, x + 150, 90, x + 150, 260, '#e8d5b0', 6);
    }
    // ceiling + carpet
    cel.rect(ctx, -10, -10, W + 20, CEIL + 10, '#ffffff', { line: 5, depth: 0 });
    ctx.fillStyle = 'rgba(26,16,48,0.12)'; const toff = -(dist % 90); for (let x = toff; x < W; x += 90) ctx.fillRect(x, 0, 4, CEIL);
    cel.rect(ctx, -10, FLOOR, W + 20, H - FLOOR + 10, '#6a8caf', { line: 5, depth: 0 });
    for (const o of items) drawItem(ctx, o, api);
    for (const p of papers) { ctx.save(); ctx.globalAlpha = p.life * 2; cel.rect(ctx, p.x, p.y, 10, 8, '#ffffff', { line: 2, depth: 0 }); ctx.restore(); }
    if (api.state !== 'over' || fx.length === 0 || api.art.paper.naturalWidth) drawPlane(ctx);
    cel.particles(ctx, fx, 1 / 60);
    if (api.state !== 'menu') cel.text(ctx, `${Math.floor(dist / 10)} m`, W - 90, 70, 30, '#ffffff');
    if (popup) cel.text(ctx, api.t(popup.text), W / 2, popup.vent ? 110 : H / 2, popup.vent ? 34 : 48, popup.vent ? '#ff9f1c' : '#ffffff');
    if (api.state === 'playing' && api.time < 3) cel.text(ctx, api.t({ en: 'Hold to lift · Let go to glide', tr: 'Yükselmek için basılı tut · Süzülmek için bırak' }), W / 2, H / 2 + 80, 28, '#ff5a8a');
  }

  AG.create({
    id: 'plane',
    title: { en: 'Paper Plane Odyssey', tr: 'Kağıt Uçak Serüveni' },
    help: {
      en: 'Fly your paper plane through room after room of a windy office.\nHold to lift, let go to glide down. Orange warm-air vents push you up, ceiling fans blow you down.\nSqueeze through the exit doorways and do not touch desks, lamps, the ceiling or the floor!',
      tr: 'Kağıt uçağını rüzgarlı bir ofisin odaları boyunca uçur.\nYükselmek için basılı tut, süzülmek için bırak. Turuncu sıcak hava menfezleri seni yukarı iter, tavan vantilatörleri aşağı üfler.\nÇıkış kapılarından geç ve masalara, lambalara, tavana ya da zemine değme!'
    },
    controls: { en: 'Hold mouse / tap / Space to lift · Release to glide', tr: 'Yükselmek için fare / dokunma / Boşluk basılı tut · Süzülmek için bırak' },
    ambient: ['tavern-crowd-1', 0.06],
    coinRate: 0.08, mastery: 900,
    upgrades: [
      { id: 'glide', icon: '🪶', max: 4, cost: 30, name: { en: 'Feather Glide', tr: 'Tüy Süzülüş' }, desc: { en: 'Sink 7% slower per level', tr: 'Seviye başına %7 daha yavaş alçalır' } },
      { id: 'wide', icon: '🚪', max: 4, cost: 35, name: { en: 'Wide Doorways', tr: 'Geniş Kapılar' }, desc: { en: 'Doorway gaps grow per level', tr: 'Kapı aralıkları seviye başına büyür' } },
      { id: 'fold', icon: '📄', max: 2, cost: 80, grow: 2.2, name: { en: 'Sturdy Fold', tr: 'Sağlam Katlama' }, desc: { en: 'Survive one crash per level', tr: 'Seviye başına bir kazadan kurtulur' } }
    ],
    init(api) { A = api; windLoop = api.loop('wind-howling-night', 0.3); },
    art: {
      office: 'art/office.webp', plane: 'art/plane.webp', paper: 'art/paper.webp', desk: 'art/desk.webp', monitor: 'art/monitor.webp',
      mug: 'art/mug.webp', cabinet: 'art/cabinet.webp', plant: 'art/plant.webp', lamp: 'art/lamp.webp', vent: 'art/vent.webp'
    },
    reset: api => { wasVent = wasGust = wasHeld = false; reset(api); }, update, draw
  });
})();
