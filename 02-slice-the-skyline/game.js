/* Slice the Skyline / Ufku Dilimle */
(function () {
  const { W, H, cel, rand, clamp } = AG;
  const BH = 36, BASE_Y = H - 70, CX = W / 2, BASE_W = 320, HOVER_ROWS = 5;
  const COLORS = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#c77dff', '#ff9f1c', '#2ec4b6'];

  let stack, cur, debris, fx, camY, camTarget, phase, speed, combo, popup, swipe, city;
  let hook, cheer, sky, pigeons, pigeonIn;   // generated-art motion: crane hook, worker mood, drifting sky things

  let A, tol = 6, speedCap = 4.2, nets = 0;   // set from the upgrades each run
  function init(api) {
    A = api;
    city = [];
    let x = -20;
    while (x < W + 40) {
      const w = rand(50, 110);
      city.push({ x, w, h: rand(80, 260), c: Math.random() < 0.5 ? '#7a5ca8' : '#9a6fb8', layer: Math.random() < 0.5 ? 0 : 1 });
      x += w + rand(-10, 10);
    }
    sky = [
      { art: 'cloud', x: 120, y: 90, w: 170, v: 7, k: 0.1 }, { art: 'cloudLong', x: 560, y: 60, w: 230, v: 4, k: 0.06 },
      { art: 'cloud', x: 820, y: 210, w: 120, v: 10, k: 0.14 }, { art: 'balloon', x: 700, y: 150, w: 54, v: 5, k: 0.2, bob: 1 },
      { art: 'blimp', x: -200, y: 70, w: 110, v: 16, k: 0.12 }
    ];
  }

  function newBlock() {
    const top = stack[stack.length - 1];
    phase = Math.random() < 0.5 ? 0 : Math.PI;
    const shapeRoll = Math.random();
    cur = {
      w: clamp(top.w + rand(30, 110), 90, 360),
      cx: CX, row: stack.length + HOVER_ROWS, color: COLORS[stack.length % COLORS.length],
      shape: shapeRoll < 0.2 ? 'gem' : shapeRoll < 0.4 ? 'round' : 'box',
      dropping: false, vy: 0, sliced: 0
    };
  }

  function reset(api) {
    const slow = 1 - 0.08 * api.lvl('crane');
    tol = 6 + 3 * api.lvl('laser'); speedCap = 4.2 * slow; nets = api.lvl('net');
    stack = [{ cx: CX, w: BASE_W, color: '#8b6b4a', shape: 'base' }];
    debris = []; fx = []; camY = 0; camTarget = 0; speed = 1.6 * slow; combo = 0; popup = null; swipe = null;
    cheer = 0; pigeons = []; pigeonIn = 3;
    newBlock();
    hook = { x: cur.cx, y: -140 };
  }

  const rowTop = row => BASE_Y - (row + 1) * BH + camY;   // screen y of a row's top edge

  function addDebris(cx, w, row, color, dir) {
    debris.push({ cx, w, y: rowTop(row) - camY, color, vx: dir * rand(60, 160), vy: -rand(40, 160), rot: 0, vr: dir * rand(2, 5) });
  }

  function slice(x) {
    const top = stack[stack.length - 1];
    const L = cur.cx - cur.w / 2, R = cur.cx + cur.w / 2;
    if (x < L + 12 || x > R - 12) return;
    const tl = top.cx - top.w / 2, tr = top.cx + top.w / 2;
    const ov = (a, b) => Math.max(0, Math.min(b, tr) - Math.max(a, tl));
    const keepLeft = ov(L, x) >= ov(x, R);
    const [kl, kr] = keepLeft ? [L, x] : [x, R];
    if (kr - kl < 30) return;
    const [cl, cr] = keepLeft ? [x, R] : [L, x];
    addDebris((cl + cr) / 2, cr - cl, cur.row, cur.color, keepLeft ? 1 : -1);
    cel.burst(fx, x, rowTop(cur.row) + BH / 2, 10, ['#fff', cur.color], { max: 220 });
    cur.cx = (kl + kr) / 2; cur.w = kr - kl; cur.sliced++;
    A.sfx('sfx-sword-swing', { vol: 0.7, rate: 0.9 + Math.random() * 0.3 });
    A.fx('cfxr-slash-blue', x, rowTop(cur.row) + BH / 2, 170);
  }

  function drop() {
    if (cur.dropping) return;
    cur.dropping = true; cur.vy = 0;
    A.sfx('trailer-woosh-quick', { vol: 0.3, max: 500, rate: 1.3 });
  }

  function land(api) {
    const top = stack[stack.length - 1];
    const L = Math.max(cur.cx - cur.w / 2, top.cx - top.w / 2);
    const R = Math.min(cur.cx + cur.w / 2, top.cx + top.w / 2);
    const row = stack.length;
    if (R - L <= 4) {
      addDebris(cur.cx, cur.w, row, cur.color, cur.cx < top.cx ? -1 : 1);
      if (nets > 0) { // Safety Net upgrade: the missed block falls away and the run goes on
        nets--; combo = 0;
        popup = { t: 1.2, text: { en: 'SAFETY NET!', tr: 'GÜVENLİK AĞI!' } };
        api.sfx('sfx-shield-block', { vol: 0.6 });
        api.fx('cfxr2-pickup-heart', cur.cx, rowTop(row), 160);
        newBlock();
        return;
      }
      popup = { t: 1.2, text: { en: 'MISSED!', tr: 'KAÇTI!' } };
      api.sfx('heavy-impacts', { vol: 0.6, max: 1300 });
      api.fx('cfxr-explosion-smoke-2-solo-hdr', cur.cx, rowTop(row) + BH, 220);
      api.end();
      return;
    }
    const perfect = Math.abs(cur.cx - top.cx) < tol && Math.abs(cur.w - top.w) < tol + 2 || (Math.abs((cur.cx - cur.w / 2) - (top.cx - top.w / 2)) < tol && Math.abs((cur.cx + cur.w / 2) - (top.cx + top.w / 2)) < tol);
    let block;
    if (perfect) {
      block = { cx: top.cx, w: top.w, color: cur.color, shape: cur.shape };
      combo++;
      api.sfx('crystal-ping-1', { vol: 0.55, rate: Math.min(1.6, 0.95 + combo * 0.08) });
      api.fx('cfxr3-hit-magical-stars-rainbow', top.cx, rowTop(row) + BH / 2, 260);
      api.addScore(1 + combo);
      if (combo % 3 === 0) api.addCoins(2);
      popup = { t: 1, text: { en: `PERFECT x${combo}`, tr: `MÜKEMMEL x${combo}` } };
      cheer = 1.2;
      cel.burst(fx, top.cx, rowTop(row) + BH / 2, 22, ['#fff', '#ffd23f', cur.color], { max: 300 });
    } else {
      combo = 0;
      const cl = cur.cx - cur.w / 2, cr = cur.cx + cur.w / 2;
      if (cl < L - 1) addDebris((cl + L) / 2, L - cl, row, cur.color, -1);
      if (cr > R + 1) addDebris((R + cr) / 2, cr - R, row, cur.color, 1);
      block = { cx: (L + R) / 2, w: R - L, color: cur.color, shape: cur.shape };
      api.addScore(1);
      api.sfx('sfx-axe-chop-wood', { vol: 0.6 });
      api.fx('cfxr2-debris-wood-hit-lit', (L + R) / 2, rowTop(row) + BH, 170);
    }
    stack.push(block);
    // the tower's centre of mass must stay over the platform
    let m = 0, mx = 0;
    for (let i = 1; i < stack.length; i++) { m += stack[i].w; mx += stack[i].cx * stack[i].w; }
    const com = mx / m;
    if (Math.abs(com - CX) > BASE_W / 2 - 10) {
      popup = { t: 1.2, text: { en: 'TOPPLED!', tr: 'DEVRİLDİ!' } };
      api.sfx('heavy-impacts', { vol: 0.7, max: 1800 });
      api.fx('cfxr2-ground-hit-alt-debris-lit', com, BASE_Y + camY - 10, 300);
      for (let i = stack.length - 1; i >= Math.max(1, stack.length - 6); i--) addDebris(stack[i].cx, stack[i].w, i, stack[i].color, com < CX ? -1 : 1);
      stack.length = Math.max(1, stack.length - 6);
      api.end();
      return;
    }
    speed = Math.min(speedCap, speed + 0.09);
    camTarget = Math.max(0, (stack.length - 7) * BH);
    newBlock();
  }

  function update(dt, api) {
    camY += (camTarget - camY) * Math.min(1, dt * 6);
    if (!cur.dropping) {
      phase += dt * speed;
      const range = 330 - cur.w / 3;
      cur.cx = CX + Math.sin(phase) * range;
    } else {
      cur.vy += 2600 * dt;
      cur.row -= cur.vy * dt / BH;
      if (cur.row <= stack.length) { cur.row = stack.length; land(api); }
    }
    for (const d of debris) { d.vy += 1500 * dt; d.cx += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt; }
    debris = debris.filter(d => d.y < H + 300 + camY);
    // the crane hook carries the block, lets go on a drop, then comes back down for the next one
    const hy = cur.dropping ? -150 : rowTop(cur.row) + 8;
    hook.y += (hy - hook.y) * Math.min(1, dt * (cur.dropping ? 2.5 : 7));
    if (!cur.dropping) hook.x += (cur.cx - hook.x) * Math.min(1, dt * 18);
    cheer = Math.max(0, cheer - dt);
    for (const o of sky) { o.x += o.v * dt; if (o.x > W + 160) o.x = -160 - o.w; }
    pigeonIn -= dt;
    if (pigeonIn <= 0) {
      pigeonIn = rand(6, 12);
      const y0 = rand(80, 300), n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) pigeons.push({ x: -40 - i * 50, y: y0 + rand(-20, 20), v: rand(120, 170), ph: rand(0, 4) });
    }
    for (const b of pigeons) { b.x += b.v * dt; b.ph += dt * 11; }
    pigeons = pigeons.filter(b => b.x < W + 60);
    if (popup) { popup.t -= dt; if (popup.t <= 0) popup = null; }
  }

  function down(x, y, api) {
    if (api.time < 0.15) return; // the click that started the game is not a drop
    swipe = { x0: x, y0: y, lx: x, ly: y, moved: 0 };
  }
  function move(x, y) {
    if (!swipe || cur.dropping) return;
    const top = rowTop(cur.row), bot = top + BH;
    // a swipe slices where it crosses the block's band
    const minY = Math.min(swipe.ly, y), maxY = Math.max(swipe.ly, y);
    if (maxY >= top - 6 && minY <= bot + 6) {
      const t = Math.abs(y - swipe.ly) > 0.01 ? clamp(((top + bot) / 2 - swipe.ly) / (y - swipe.ly), 0, 1) : 0.5;
      const cx = swipe.lx + (x - swipe.lx) * t;
      if (Math.abs(y - swipe.ly) > 3 && cur.sliced < 3) slice(cx);
    }
    swipe.moved += Math.hypot(x - swipe.lx, y - swipe.ly);
    swipe.lx = x; swipe.ly = y;
  }
  function up() {
    if (swipe && swipe.moved < 14) drop();
    swipe = null;
  }
  function keyDown(code) { if (code === 'Space' || code === 'Enter' || code === 'ArrowDown') drop(); }

  function drawBlock(ctx, cx, y, w, color, shape, rot) {
    ctx.save(); ctx.translate(cx, y + BH / 2); if (rot) ctx.rotate(rot);
    const x = -w / 2, yy = -BH / 2;
    if (shape === 'base' && cel.img(ctx, A.art.base, 0, yy - 6, w + 20, BH + 66, { ay: 0 })) { ctx.restore(); return; }
    if (shape === 'base') {
      cel.rect(ctx, x, yy, w, BH + 40, color, { line: 6, depth: 10 }, 8);
      for (let i = 0; i < w / 40 - 1; i++) cel.rect(ctx, x + 14 + i * 40, yy + 12, 24, 10, '#6b4f36', { line: 3, depth: 0 }, 3);
    } else if (shape === 'gem') {
      cel.poly(ctx, [[x + 10, yy], [x + w - 10, yy], [x + w, yy + BH / 2], [x + w - 10, yy + BH], [x + 10, yy + BH], [x, yy + BH / 2]], color, { line: 5, depth: 7 });
    } else {
      cel.rect(ctx, x, yy, w, BH, color, { line: 5, depth: 7 }, shape === 'round' ? 16 : 5);
      if (w > 50) for (let i = 0; i < Math.floor((w - 20) / 34); i++) cel.rect(ctx, x + 14 + i * 34, yy + 9, 16, 13, '#fff7c2', { line: 3, depth: 0 }, 3);
    }
    if (shape !== 'base') cel.gloss(ctx, x + Math.min(30, w / 4), yy + 8, Math.min(16, w / 6), 4, 0.6);
    ctx.restore();
  }

  function draw(ctx, api) {
    cel.sky(ctx, '#ff8fb1', '#ffd36e');
    // the generated sunset city sinks slowly as the tower climbs, breathing a little (Ken Burns)
    ctx.save();
    const z = 1.2 + Math.sin(api.time * 0.08) * 0.02;
    ctx.translate(W / 2, H / 2 + Math.min(camY * 0.08, 60));
    ctx.scale(z, z);
    const cityArt = cel.cover(ctx, api.art.city, -W / 2, -H / 2, W, H);
    ctx.restore();
    if (cityArt) {
      for (const o of sky) {
        const yy = o.y + camY * o.k + (o.bob ? Math.sin(api.time * 0.8) * 8 : 0);
        cel.img(ctx, api.art[o.art], o.x, yy, o.w);
      }
      for (const b of pigeons) cel.img(ctx, api.art.pigeon, b.x, b.y + camY * 0.3 + Math.sin(b.ph * 0.5) * 6, 46, null, { frame: b.ph });
    }
    if (!cityArt) cel.circle(ctx, 760, 150 + camY * 0.05, 70, '#fff3a6', { line: 6, depth: 14, shade: '#ffd23f' });
    if (!cityArt) cel.cloud(ctx, 200, 110 + camY * 0.1, 0.8);
    if (!cityArt) cel.cloud(ctx, 620, 230 + camY * 0.15, 0.6);
    for (const b of (cityArt ? [] : city)) {
      const k = b.layer ? 0.35 : 0.2;
      const top = H - b.h - (b.layer ? 20 : 60) + camY * k;
      cel.rect(ctx, b.x, top, b.w, b.h + 200, b.layer ? '#6a4c98' : '#a77bc9', { line: 4, depth: 8 }, 3);
      ctx.fillStyle = 'rgba(255,240,170,0.8)';
      for (let wy = top + 14; wy < H; wy += 28) for (let wx = b.x + 10; wx < b.x + b.w - 14; wx += 22) if ((wx * 7 + wy) % 3 < 1.6) ctx.fillRect(wx, wy, 9, 12);
    }
    // stack
    for (let i = 0; i < stack.length; i++) {
      const y = rowTop(i);
      if (y > H + 60 || y < -60) continue;
      drawBlock(ctx, stack[i].cx, y, stack[i].w, stack[i].color, stack[i].shape);
    }
    const worker = api.state === 'over' ? api.art.workerScared : cheer > 0 ? api.art.workerCheer : api.art.worker;
    const jump = cheer > 0 ? Math.abs(Math.sin(cheer * 9)) * 14 : Math.sin(api.time * 2.2) * 2;
    cel.img(ctx, worker, CX - BASE_W / 2 - 62, BASE_Y + 34 + camY - jump, 58, null, { ay: 1 });
    // current block + guide
    if (api.state !== 'over' || cur.dropping) {
      const top = stack[stack.length - 1];
      const ty = rowTop(stack.length);
      ctx.save(); ctx.setLineDash([10, 8]); ctx.strokeStyle = 'rgba(26,16,48,0.55)'; ctx.lineWidth = 3;
      ctx.strokeRect(top.cx - top.w / 2, ty, top.w, BH); ctx.restore();
      drawBlock(ctx, cur.cx, rowTop(cur.row), cur.w, cur.color, cur.shape);
    }
    if (api.art.hook.naturalWidth && hook.y > -130) {
      const hw = 34, hh = hw * api.art.hook.naturalHeight / api.art.hook.naturalWidth;
      const sway = cur.dropping ? 0 : Math.cos(phase) * 0.06;
      ctx.save(); ctx.strokeStyle = AG.INK; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(hook.x, -10); ctx.lineTo(hook.x, hook.y - hh + 6); ctx.stroke(); ctx.restore();
      cel.img(ctx, api.art.hook, hook.x, hook.y - hh, hw, hh, { ay: 0, rot: sway });
    }
    for (const d of debris) drawBlock(ctx, d.cx, d.y + camY, d.w, d.color, 'box', d.rot);
    if (swipe && swipe.moved > 14) {
      cel.line(ctx, swipe.x0, swipe.y0, swipe.lx, swipe.ly, '#ffffff', 6);
    }
    cel.particles(ctx, fx, 1 / 60);
    if (popup) cel.text(ctx, api.t(popup.text), W / 2, 150 - (1 - popup.t) * 40, 50, '#ffffff');
    if (api.state === 'playing' && stack.length < 3) {
      cel.text(ctx, api.t({ en: 'Swipe through the block to slice · Tap to drop', tr: 'Kesmek için bloğun üstünden kaydır · Bırakmak için dokun' }), W / 2, 100, 24, '#ffd23f');
    }
  }

  AG.create({
    id: 'skyline',
    title: { en: 'Slice the Skyline', tr: 'Ufku Dilimle' },
    help: {
      en: 'A block slides above your tower. Swipe through it to slice off the extra part, then tap to drop it.\nAnything hanging over the edge breaks off, and if the tower leans past the platform it topples.\nPerfect drops build a combo!',
      tr: 'Kulenin üstünde bir blok kayıyor. Fazla kısmı kesmek için üstünden kaydır, sonra bırakmak için dokun.\nKenardan taşan her parça kırılır, kule platformun dışına eğilirse devrilir.\nKusursuz bırakışlar kombo yapar!'
    },
    controls: {
      en: 'Swipe across the block to slice · Click / tap or Space to drop',
      tr: 'Kesmek için bloğun üstünden kaydır · Bırakmak için tıkla / dokun veya Boşluk'
    },
    ambient: ['birds-1', 0.15],
    art: {
      city: 'art/city.webp', base: 'art/base.webp', hook: 'art/hook.webp',
      worker: 'art/worker.webp', workerCheer: 'art/worker-cheer.webp', workerScared: 'art/worker-scared.webp',
      cloud: 'art/cloud.webp', cloudLong: 'art/cloud-long.webp', balloon: 'art/balloon.webp', blimp: 'art/blimp.webp',
      pigeon: { src: 'art/pigeon.webp', frames: 4 }
    },
    coinRate: 2, mastery: 60,
    upgrades: [
      { id: 'crane', icon: '🏗️', max: 5, cost: 30, name: { en: 'Steady Crane', tr: 'Sakin Vinç' }, desc: { en: 'Blocks swing 8% slower per level', tr: 'Bloklar seviye başına %8 daha yavaş sallanır' } },
      { id: 'laser', icon: '📐', max: 4, cost: 35, name: { en: 'Laser Level', tr: 'Lazer Terazi' }, desc: { en: 'Wider PERFECT zone per level', tr: 'Seviye başına daha geniş KUSURSUZ alanı' } },
      { id: 'net', icon: '🥅', max: 2, cost: 80, grow: 2.2, name: { en: 'Safety Net', tr: 'Güvenlik Ağı' }, desc: { en: 'Survive one missed block per level', tr: 'Seviye başına bir kaçan bloğu affeder' } }
    ],
    init, reset, update, draw, down, move, up, keyDown
  });
})();
