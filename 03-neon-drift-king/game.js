/* Neon Drift King / Neon Yanlama Kralı */
(function () {
  const { W, H, cel, rand, clamp } = AG;
  const TURN = 3.4;
  let HALF = 80, driftK = 1, bumpers = 0;   // set from the upgrades each run

  let segs, lastDir, turnSide, car, k, corners, fx, skids, popup, lockSign, drift, stars, crashed;

  let screechLoop, sparkT = 0;
  let flyers = [], flyIn = 1;   // drones and hover ships cruising in the air between the city and the track
  const PROPS = ['palm', 'cone', 'crystal', 'crystals', 'pad', 'billboard'];
  const camOf = () => ({ x: car.x + Math.cos(car.vd) * 90 - W / 2, y: car.y + Math.sin(car.vd) * 90 - H / 2 });
  function init(api) {
    screechLoop = api.loop('sword-clash-slide', 0.16);
    stars = Array.from({ length: 70 }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(1, 2.6), z: rand(0.1, 0.4) }));
  }

  function addSeg(len) {
    const prev = segs[segs.length - 1];
    const ax = prev ? prev.bx : 0, ay = prev ? prev.by : 0;
    let dir = lastDir;
    if (prev) { turnSide = -turnSide; dir = lastDir + turnSide * Math.PI / 2; }
    lastDir = dir;
    const dx = Math.round(Math.cos(dir)), dy = Math.round(Math.sin(dir));
    const props = [];
    if (prev) for (let n = 0; n < 2; n++) {   // generated props float beside the straight, clear of the road
      const t = len * (0.3 + 0.4 * Math.random()), side = Math.random() < 0.5 ? -1 : 1, off = 170 + Math.random() * 70;
      props.push({ kind: PROPS[Math.floor(Math.random() * PROPS.length)], x: ax + dx * t - dy * side * off, y: ay + dy * t + dx * side * off, rot: Math.random() * 6.28, ph: Math.random() * 6.28 });
    }
    segs.push({ ax, ay, bx: ax + dx * len, by: ay + dy * len, dx, dy, len, ang: Math.atan2(dy, dx), props });
  }
  function ensureTrack() {
    while (segs.length < k + 8) addSeg(rand(300, 520) + Math.min(200, corners * 4));
  }
  function cornerSign(i) { // turn between seg i and i+1: +1 = right (clockwise on screen)
    const a = segs[i], b = segs[i + 1];
    if (!a || !b) return 1;
    return a.dx * b.dy - a.dy * b.dx > 0 ? 1 : -1;
  }

  function reset(api) {
    HALF = 80 + 7 * api.lvl('tyres'); driftK = 1 + 0.25 * api.lvl('drift'); bumpers = api.lvl('bumper');
    segs = []; lastDir = 0; turnSide = Math.random() < 0.5 ? 1 : -1; k = 0; corners = 0;
    fx = []; skids = []; popup = null; lockSign = 0; drift = 0; crashed = false;
    addSeg(700);
    ensureTrack();
    car = { x: 120, y: 0, h: 0, vd: 0, v: 380, fall: 0 };
    flyers = []; flyIn = 1;
  }

  function nearest() {
    let best = null;
    for (let i = Math.max(0, k - 1); i <= Math.min(segs.length - 1, k + 2); i++) {
      const s = segs[i];
      const t = clamp((car.x - s.ax) * s.dx + (car.y - s.ay) * s.dy, 0, s.len);
      const px = s.ax + s.dx * t, py = s.ay + s.dy * t;
      const d = Math.hypot(car.x - px, car.y - py);
      if (!best || d < best.d - 0.01) best = { i, d, t };
    }
    return best;
  }

  function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }

  function update(dt, api) {
    if (crashed) {
      car.fall += dt; car.x += Math.cos(car.vd) * car.v * dt * 0.6; car.y += Math.sin(car.vd) * car.v * dt * 0.6; car.h += dt * 6;
      if (car.fall > 0.7) api.end();
      return;
    }
    const hold = api.held() || api.keys.has('ArrowLeft') || api.keys.has('ArrowRight');
    if (hold) {
      if (!lockSign) {
        // which corner is this drift for? the one just entered, or the next one ahead
        const s = segs[k];
        const distStart = Math.hypot(car.x - s.ax, car.y - s.ay);
        lockSign = (k > 0 && distStart < 140 && Math.abs(angDiff(car.h, s.ang)) > 0.35) ? cornerSign(k - 1) : cornerSign(k);
        api.sfx('trailer-swoosh', { vol: 0.35, max: 700, rate: 1.2 });
      }
      car.h += lockSign * TURN * dt;
    } else {
      lockSign = 0;
      const snap = Math.round(car.h / (Math.PI / 2)) * (Math.PI / 2);
      car.h += clamp(angDiff(car.h, snap), -1.4 * dt, 1.4 * dt);
    }
    const slipRate = hold ? 2.6 : 9;
    car.vd += clamp(angDiff(car.vd, car.h), -slipRate * dt, slipRate * dt);
    const slip = Math.abs(angDiff(car.vd, car.h));
    car.v = 380 + Math.min(440, corners * 9);
    car.x += Math.cos(car.vd) * car.v * dt;
    car.y += Math.sin(car.vd) * car.v * dt;

    const n = nearest();
    const cam = camOf();
    if (n.i > k) {
      corners += n.i - k; api.addScore(10 * (n.i - k)); k = n.i; ensureTrack();
      api.sfx('ui-ping', { vol: 0.25, max: 450, rate: 1.4 });
      if (corners % 10 === 0) {
        api.addCoins(3);
        popup = { t: 1.2, text: { en: `${corners} CORNERS!`, tr: `${corners} VİRAJ!` } };
        api.sfx('level-up', { vol: 0.55 });
        api.fx('cfxr4-sparks-explosion-straight-hdr', car.x - cam.x, car.y - cam.y, 320);
      }
    }
    screechLoop.set(slip > 0.25, Math.min(0.3, slip * 0.3));
    sparkT -= dt;
    if (slip > 0.25) {
      if (sparkT <= 0) {
        sparkT = 0.22;
        api.fx('cfxr2-sparks-hit-directional', car.x - Math.cos(car.h) * 24 - cam.x, car.y - Math.sin(car.h) * 24 - cam.y, 80);
      }
      drift += dt * slip * 40 * driftK;
      if (drift >= 1) { api.addScore(Math.floor(drift)); drift -= Math.floor(drift); }
      const rx = car.x - Math.cos(car.h) * 22, ry = car.y - Math.sin(car.h) * 22;
      const nx = -Math.sin(car.h) * 12, ny = Math.cos(car.h) * 12;
      skids.push({ x1: rx + nx, y1: ry + ny, x2: rx - nx, y2: ry - ny, life: 1.6 });
      if (Math.random() < 0.6) fx.push({ x: rx + rand(-10, 10), y: ry + rand(-10, 10), vx: rand(-30, 30), vy: rand(-30, 30), life: 0.6, max: 0.6, r: rand(6, 12), color: '#d9c9ff', line: 2, world: true });
    }
    for (const s of skids) s.life -= dt;
    skids = skids.filter(s => s.life > 0);
    for (const p of fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    fx = fx.filter(p => p.life > 0);
    if (popup) { popup.t -= dt; if (popup.t <= 0) popup = null; }
    flyIn -= dt;
    if (flyIn <= 0) {
      flyIn = rand(2.5, 5);
      const cx = car.x * 0.45, cy = car.y * 0.45, a = rand(0, Math.PI * 2), sp = rand(70, 150);
      flyers.push({ art: Math.random() < 0.55 ? 'drone' : 'ship', w: rand(44, 70), x: cx + W / 2 - Math.cos(a) * 700, y: cy + H / 2 - Math.sin(a) * 500, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 14 });
    }
    for (const fl of flyers) { fl.x += fl.vx * dt; fl.y += fl.vy * dt; fl.life -= dt; }
    flyers = flyers.filter(fl => fl.life > 0);
    if (n.d > HALF && bumpers > 0) { // Bumper upgrade: bounce back onto the track once per level
      bumpers--;
      const s = segs[n.i];
      car.x = s.ax + s.dx * n.t; car.y = s.ay + s.dy * n.t; car.h = car.vd = s.ang; lockSign = 0;
      popup = { t: 1.2, text: { en: 'BUMPER SAVE!', tr: 'TAMPON KURTARDI!' } };
      api.sfx('sfx-shield-block', { vol: 0.6 });
      api.fx('cfxr2-ground-hit-contrast', car.x - cam.x, car.y - cam.y, 160);
    } else if (n.d > HALF) {
      crashed = true; popup = { t: 2, text: { en: 'OFF THE TRACK!', tr: 'PİSTTEN ÇIKTIN!' } };
      screechLoop.set(false);
      api.sfx('trailer-boom-impact', { vol: 0.65, max: 2000 });
      api.fx('cfxr2-explosion-lit-omni', car.x - cam.x, car.y - cam.y, 340, { delay: 350 });
    }
  }

  function trackPath(ctx, from, to) {
    const s0 = segs[from];
    ctx.moveTo(s0.ax, s0.ay);
    for (let i = from; i <= to; i++) ctx.lineTo(segs[i].bx, segs[i].by);
  }

  function drawCar(ctx, api) {
    ctx.save(); ctx.translate(car.x, car.y); ctx.rotate(car.h);
    if (crashed) ctx.scale(Math.max(0.2, 1 - car.fall), Math.max(0.2, 1 - car.fall));
    ctx.save(); ctx.globalAlpha = 0.45 + Math.sin(api.time * 10) * 0.08; ctx.fillStyle = '#ff4fd8';
    ctx.beginPath(); ctx.ellipse(0, 0, 46, 28, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    if (cel.img(ctx, api.art.car, 0, 0, 80)) { ctx.restore(); return; }
    for (const [wx, wy] of [[-18, -17], [18, -17], [-18, 17], [18, 17]]) cel.rect(ctx, wx - 8, wy - 5, 16, 10, '#1a1030', { line: 2, depth: 0 }, 3);
    cel.rect(ctx, -30, -16, 60, 32, '#29e7ff', { line: 5, depth: 6, shade: '#12a6d6' }, 10);
    cel.rect(ctx, -6, -11, 20, 22, '#1a1030', { line: 3, depth: 0 }, 5);
    cel.rect(ctx, -4, -9, 8, 18, '#6b5cff', { line: 0, depth: 0 }, 3);
    cel.rect(ctx, -26, -6, 12, 12, '#ff4fd8', { line: 3, depth: 0 }, 3);
    cel.rect(ctx, 26, -13, 6, 8, '#fff7a0', { line: 2, depth: 0 }, 2);
    cel.rect(ctx, 26, 5, 6, 8, '#fff7a0', { line: 2, depth: 0 }, 2);
    cel.gloss(ctx, -14, -9, 10, 3, 0.7);
    ctx.restore();
  }

  function draw(ctx, api) {
    cel.sky(ctx, '#12072b', '#3c1468');
    const city = api.art.abyss, cityArt = city.complete && city.naturalWidth;
    if (cityArt) {
      // mirrored 2x2 tiling is seamless even though the picture itself is not
      const T = 520, px = car.x * 0.35, py = car.y * 0.35;
      const i0 = Math.floor(px / T), j0 = Math.floor(py / T);
      for (let i = i0; i <= i0 + Math.ceil(W / T) + 1; i++) for (let j = j0; j <= j0 + Math.ceil(H / T) + 1; j++) {
        ctx.save();
        ctx.translate(i * T - px + (i & 1 ? T : 0), j * T - py + (j & 1 ? T : 0));
        ctx.scale(i & 1 ? -1 : 1, j & 1 ? -1 : 1);
        ctx.drawImage(city, 0, 0, T, T);
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(14,6,36,0.42)'; ctx.fillRect(0, 0, W, H);
    }
    for (const s of (cityArt ? [] : stars)) {
      const x = ((s.x - car.x * s.z) % W + W) % W, y = ((s.y - car.y * s.z) % H + H) % H;
      ctx.fillStyle = '#fff'; ctx.fillRect(x, y, s.r, s.r);
    }
    // synthwave grid
    ctx.save(); ctx.strokeStyle = 'rgba(255,79,216,0.16)'; ctx.lineWidth = 2;
    const gx = ((-car.x * 0.5) % 80 + 80) % 80, gy = ((-car.y * 0.5) % 80 + 80) % 80;
    for (let x = gx; x < W; x += 80) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = gy; y < H; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.restore();

    const look = 90;
    const camX = car.x + Math.cos(car.vd) * look - W / 2, camY = car.y + Math.sin(car.vd) * look - H / 2;
    ctx.save(); ctx.translate(-camX, -camY);
    const from = Math.max(0, k - 3), to = Math.min(segs.length - 1, k + 6);
    ctx.lineJoin = 'miter'; ctx.miterLimit = 4; ctx.lineCap = 'square';
    if (cityArt) {
      // cruising drones and hover ships, halfway between the city and the track
      for (const fl of flyers) {
        // world position that lands on screen at fl - cam * 0.45 (slower than the track)
        cel.img(ctx, api.art[fl.art], fl.x + camX * 0.55, fl.y + camY * 0.55, fl.w, null, { rot: fl.art === 'drone' ? api.time * 0.6 : Math.atan2(fl.vy, fl.vx), alpha: 0.85 });
      }
      for (let i = from; i <= to; i++) for (const p of segs[i].props || []) {
        const bob = Math.sin(api.time * 1.6 + p.ph) * 6;
        const spin = p.kind === 'crystal' || p.kind === 'crystals' ? api.time * 0.8 + p.ph : p.kind === 'palm' ? p.rot + Math.sin(api.time * 0.9 + p.ph) * 0.08 : p.rot * 0.15;
        const size = { palm: 120, cone: 46, crystal: 34, crystals: 52, pad: 96, billboard: 110 }[p.kind];
        const glow = p.kind === 'pad' || p.kind === 'billboard' ? 0.75 + Math.sin(api.time * 4 + p.ph) * 0.25 : 1;
        cel.img(ctx, api.art[p.kind], p.x, p.y + bob, size, null, { rot: spin, alpha: glow });
      }
    }
    const stroke = (w, c, dy) => { ctx.save(); ctx.translate(0, dy || 0); ctx.beginPath(); trackPath(ctx, from, to); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); ctx.restore(); };
    stroke(HALF * 2 + 22, 'rgba(10,4,30,0.6)', 34);          // floating shadow
    stroke(HALF * 2 + 22, '#1a1030');
    stroke(HALF * 2 + 12, '#ff4fd8');
    stroke(HALF * 2 - 4, '#1a1030');
    stroke(HALF * 2 - 12, '#2a1d5c');
    ctx.save(); ctx.setLineDash([28, 24]); ctx.lineCap = 'butt'; stroke(6, '#ffe45e'); ctx.restore();
    // corner arrows
    for (let i = k; i < Math.min(segs.length - 1, k + 5); i++) {
      const s = segs[i], sign = cornerSign(i);
      const ox = s.bx - s.dx * (HALF + 70), oy = s.by - s.dy * (HALF + 70);
      ctx.save(); ctx.translate(ox, oy); ctx.rotate(s.ang + sign * Math.PI / 2);
      cel.poly(ctx, [[-14, -16], [14, 0], [-14, 16], [-6, 0]], '#29e7ff', { line: 4, depth: 3 });
      ctx.restore();
    }
    for (const s of skids) {
      ctx.save(); ctx.globalAlpha = Math.min(0.7, s.life / 1.6); ctx.fillStyle = '#0d0820';
      ctx.fillRect(s.x1 - 3, s.y1 - 3, 6, 6); ctx.fillRect(s.x2 - 3, s.y2 - 3, 6, 6); ctx.restore();
    }
    for (const p of fx) { ctx.save(); ctx.globalAlpha = p.life / p.max * 0.8; cel.circle(ctx, p.x, p.y, p.r * (1.5 - p.life / p.max), p.color, { line: 2, depth: 0 }); ctx.restore(); }
    drawCar(ctx, api);
    ctx.restore();

    if (api.state !== 'menu') {
      cel.text(ctx, `${Math.round(car.v * 0.36)} km/h`, W - 120, H - 36, 30, '#29e7ff');
      cel.text(ctx, `${api.t({ en: 'Corners', tr: 'Viraj' })}: ${corners}`, W - 140, 40, 26, '#ffe45e');
      if (lockSign && api.state === 'playing') cel.text(ctx, api.t({ en: 'DRIFT!', tr: 'YANLA!' }), W / 2, H - 60, 40, '#ff4fd8');
    }
    if (popup) cel.text(ctx, api.t(popup.text), W / 2, 130, 48, '#ffffff');
    if (api.state === 'playing' && corners < 2) {
      cel.text(ctx, api.t({ en: 'Hold to drift into the turn · Release to straighten', tr: 'Viraja girmek için basılı tut · Düzelmek için bırak' }), W / 2, H - 110, 24, '#ffffff');
    }
  }

  AG.create({
    id: 'drift',
    title: { en: 'Neon Drift King', tr: 'Neon Yanlama Kralı' },
    help: {
      en: 'Your car speeds straight ahead on a floating neon track.\nHold the button to drift into the next 90° corner (the blue arrows show which way), then let go when you line up with the road.\nSliding earns style points. Fly off the edge and it is over!',
      tr: 'Araban havada süzülen neon pistte dümdüz hızla ilerliyor.\nSonraki 90° virajda yanlamak için tuşa basılı tut (mavi oklar yönü gösterir), yola hizalanınca bırak.\nKaymak stil puanı kazandırır. Kenardan uçarsan oyun biter!'
    },
    controls: {
      en: 'Hold mouse / tap / Space to drift · Release to straighten out',
      tr: 'Yanlamak için fare / dokunma / Boşluk basılı tut · Düzelmek için bırak'
    },
    ambient: ['film-crystal-hum', 0.2],
    art: {
      abyss: 'art/abyss.webp', car: 'art/car.webp', drone: 'art/drone.webp', ship: 'art/ship.webp', palm: 'art/palm.webp',
      cone: 'art/cone.webp', crystal: 'art/crystal.webp', crystals: 'art/crystals.webp', pad: 'art/pad.webp', billboard: 'art/billboard.webp'
    },
    coinRate: 0.08, mastery: 900,
    upgrades: [
      { id: 'tyres', icon: '🛞', max: 4, cost: 35, name: { en: 'Wide Tyres', tr: 'Geniş Lastik' }, desc: { en: 'Wider track before you spin out', tr: 'Pistten çıkmadan önce daha geniş alan' } },
      { id: 'drift', icon: '💨', max: 4, cost: 30, name: { en: 'Drift Master', tr: 'Yanlama Ustası' }, desc: { en: '+25% drift points per level', tr: 'Seviye başına +%25 yanlama puanı' } },
      { id: 'bumper', icon: '🛡️', max: 2, cost: 90, grow: 2.2, name: { en: 'Neon Bumper', tr: 'Neon Tampon' }, desc: { en: 'Bounce back onto the track once per level', tr: 'Seviye başına bir kez piste geri döner' } }
    ],
    init, reset, update, draw
  });
})();
