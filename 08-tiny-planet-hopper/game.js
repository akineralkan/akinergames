/* Tiny Planet Hopper / Minik Gezegen Zıpzıpı */
(function () {
  const { W, H, cel, rand, clamp, pick } = AG;
  const K = 4.6e6, LEAP = 470, FOOT = 13;
  const COLORS = ['#5de2a5', '#ff7bb8', '#ffd166', '#4cc9f0', '#b388ff', '#ff9f1c'];
  const PLANET_ART = ['pGreen', 'pCandy', 'pDesert', 'pOcean', 'pCrystal', 'pLava'];
  const FAR = ['ufo', 'rocket', 'satellite', 'asteroid', 'giant', 'jelly', 'comet', 'asteroid'];
  const WRAP_W = 2400, WRAP_H = 1600;
  let far = [];   // slow far-away space traffic (parallax layer)

  let planets, hop, cam, fx, dust, stars, popup, trail, hops, lastPlanet, flyT;

  let A, pathLen = 40, dustReach = 30, dustPts = 2, beacons = 0;   // upgrades
  const scrX = x => x - cam.x + W / 2, scrY = y => y - cam.y + H / 2;
  function init(api) {
    A = api;
    stars = Array.from({ length: 120 }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(1, 2.8), z: rand(0.05, 0.3) }));
    far = FAR.map((art, i) => ({ art, x: (i + Math.random() * 0.6) * WRAP_W / FAR.length, y: rand(0, WRAP_H), w: art === 'giant' ? 110 : art === 'comet' ? 70 : rand(44, 62),
      vx: art === 'comet' ? -90 : rand(-14, 14), vy: art === 'comet' ? 30 : rand(-8, 8), spin: art === 'asteroid' ? rand(-0.6, 0.6) : 0, ph: rand(0, 6) }));
  }

  function makePlanet(x, y, r) {
    return {
      x, y, r, spin: (Math.random() < 0.5 ? -1 : 1) * rand(0.7, 1.5), rot: rand(0, 6), color: pick(COLORS),
      ring: Math.random() < 0.3, visited: false,
      craters: Array.from({ length: 3 }, () => ({ a: rand(0, 6), d: rand(0.2, 0.6), s: rand(0.12, 0.22) }))
    };
  }
  function genPlanets() {
    while (planets.length < hops + 6) {
      const p = planets[planets.length - 1];
      const r = rand(34, 66);
      let ang = rand(-0.8, 0.8) - clamp(p.y / 700, -0.6, 0.6);
      const d = p.r + r + rand(150, 250) + Math.min(80, planets.length * 3);
      const np = makePlanet(p.x + Math.cos(ang) * d, p.y + Math.sin(ang) * d, r);
      planets.push(np);
      for (let i = 1; i <= 3; i++) {
        const t = i / 4;
        dust.push({ x: p.x + (np.x - p.x) * t + rand(-30, 30), y: p.y + (np.y - p.y) * t - Math.sin(t * Math.PI) * 70, got: false });
      }
    }
  }

  function reset(api) {
    pathLen = 40 + 15 * api.lvl('path'); dustReach = 30 + 18 * api.lvl('dust'); dustPts = 2 + api.lvl('dust'); beacons = api.lvl('beacon');
    planets = [makePlanet(0, 0, 64)];
    planets[0].visited = true;
    dust = []; fx = []; trail = []; popup = null; hops = 0; flyT = 0;
    genPlanets();
    hop = { on: planets[0], a: -Math.PI / 2, x: 0, y: -64 - FOOT, vx: 0, vy: 0 };
    lastPlanet = planets[0];
    cam = { x: 200, y: 0 };
  }

  function leapVel() {
    const p = hop.on, ca = Math.cos(hop.a), sa = Math.sin(hop.a);
    const tang = p.spin * (p.r + FOOT) * 0.7;
    return { vx: ca * LEAP - sa * tang, vy: sa * LEAP + ca * tang };
  }
  function leap() {
    if (!hop.on) return;
    A.sfx('trailer-woosh', { vol: 0.5, rate: 1.15 });
    A.fx('cfxr-smoke-poof', scrX(hop.x), scrY(hop.y), 90);
    const v = leapVel();
    lastPlanet = hop.on; hop.on = null; hop.vx = v.vx; hop.vy = v.vy; flyT = 0;
    cel.burst(fx, hop.x, hop.y, 10, ['#ffffff', '#ffd23f'], { max: 180 });
  }

  function gravity(x, y, ignore) {
    let ax = 0, ay = 0;
    for (const p of planets) {
      if (p === ignore) continue;
      const dx = p.x - x, dy = p.y - y, d2 = dx * dx + dy * dy;
      if (d2 > 640000) continue;
      const d = Math.sqrt(d2), a = Math.min(1600, K * (p.r / 50) * (p.r / 50) / d2);
      ax += dx / d * a; ay += dy / d * a;
    }
    return { ax, ay };
  }

  function update(dt, api) {
    for (const p of planets) p.rot += p.spin * dt;
    if (hop.on) {
      hop.a += hop.on.spin * dt;
      hop.x = hop.on.x + Math.cos(hop.a) * (hop.on.r + FOOT);
      hop.y = hop.on.y + Math.sin(hop.a) * (hop.on.r + FOOT);
    } else {
      flyT += dt;
      const steps = 3;
      for (let s = 0; s < steps && !hop.on; s++) {
        const h = dt / steps;
        const g = gravity(hop.x, hop.y, flyT < 0.25 ? lastPlanet : null);
        hop.vx += g.ax * h; hop.vy += g.ay * h;
        hop.x += hop.vx * h; hop.y += hop.vy * h;
        for (const p of planets) {
          const d = Math.hypot(hop.x - p.x, hop.y - p.y);
          if (d < p.r + FOOT && !(p === lastPlanet && flyT < 0.25)) {
            hop.on = p; hop.a = Math.atan2(hop.y - p.y, hop.x - p.x);
            api.sfx('sfx-shield-block', { vol: 0.25, rate: 1.3 });
            api.fx('cfxr2-ground-hit-contrast', scrX(hop.x), scrY(hop.y), 90);
            cel.burst(fx, hop.x, hop.y, 12, [p.color, '#ffffff'], { max: 200 });
            if (!p.visited) {
              p.visited = true; hops++; api.addScore(10);
              api.sfx('crystal-ping-1', { vol: 0.5, rate: 0.9 + (hops % 5) * 0.1 });
              api.fx('cfxr2-pickup-magic-stars', scrX(p.x), scrY(p.y) - p.r, 150);
              if (hops % 5 === 0) {
                popup = { t: 1.2, text: { en: `${hops} PLANETS!`, tr: `${hops} GEZEGEN!` } };
                api.sfx('level-up', { vol: 0.55 });
                api.fx('cfxr3-hit-magical-stars-rainbow', scrX(p.x), scrY(p.y), 340);
              }
              genPlanets();
            }
            break;
          }
        }
      }
      if (Math.random() < 0.7) trail.push({ x: hop.x, y: hop.y, life: 0.7 });
      let near = Infinity;
      for (const p of planets) near = Math.min(near, Math.hypot(hop.x - p.x, hop.y - p.y) - p.r);
      if ((near > 700 || flyT > 7) && beacons > 0) { // Rescue Beacon upgrade: warp back to the last planet
        beacons--;
        hop.on = lastPlanet; hop.a = -Math.PI / 2; hop.vx = hop.vy = 0; flyT = 0;
        hop.x = lastPlanet.x; hop.y = lastPlanet.y - lastPlanet.r - FOOT;
        popup = { t: 1.3, text: { en: 'RESCUE BEACON!', tr: 'KURTARMA İŞARETİ!' } };
        api.sfx('magic-chimes', { vol: 0.4, max: 1400 });
        api.fx('cfxr4-teleporter-rings-upwards-hdr-purple', scrX(hop.x), scrY(hop.y), 160, { hold: 900 });
      } else if (near > 700 || flyT > 7) {
        popup = { t: 2, text: { en: 'LOST IN SPACE!', tr: 'UZAYDA KAYBOLDUN!' } };
        api.sfx('cave-reverb-drop', { vol: 0.5, max: 2500 });
        api.fx('cfxr4-falling-stars', W / 2, H / 2, 700, { hold: 1800 });
        api.end();
      }
    }
    for (const d of dust) {
      if (!d.got && Math.hypot(d.x - hop.x, d.y - hop.y) < dustReach) {
        d.got = true; api.addScore(dustPts); api.addCoins(1);
        api.sfx('sfx-coin-bag', { vol: 0.35, rate: 1.3 });
        api.fx('cfxr2-pickup-magic-star', scrX(d.x), scrY(d.y), 70); cel.burst(fx, d.x, d.y, 6, ['#ffd23f', '#fff'], { max: 120 }); }
    }
    for (const t of trail) t.life -= dt;
    trail = trail.filter(t => t.life > 0);
    cam.x += (hop.x + 140 - cam.x) * Math.min(1, dt * 3);
    cam.y += (hop.y - cam.y) * Math.min(1, dt * 3);
    if (popup) { popup.t -= dt; if (popup.t <= 0) popup = null; }
    for (const o of far) { o.x += o.vx * dt; o.y += o.vy * dt; }
  }

  function down(x, y, api) { if (api.time > 0.1) leap(); }
  function keyDown(code) { if (code === 'Space' || code === 'ArrowUp') leap(); }

  function drawPlanet(ctx, p, api) {
    const pull = p.r * 2.6;
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 2; ctx.setLineDash([6, 10]);
    ctx.beginPath(); ctx.arc(p.x, p.y, pull, p.rot * 0.3, p.rot * 0.3 + Math.PI * 2); ctx.stroke(); ctx.restore();
    if (p.ring) { ctx.save(); ctx.lineWidth = 12; ctx.strokeStyle = AG.INK; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 1.7, p.r * 0.42, -0.35, Math.PI, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 6; ctx.strokeStyle = '#ffd23f'; ctx.stroke(); ctx.restore(); }
    const art = api.art[PLANET_ART[COLORS.indexOf(p.color)]];
    const drawn = art && cel.img(ctx, art, p.x, p.y, p.r * 2.08, p.r * 2.08, { rot: p.rot });
    if (!drawn) cel.circle(ctx, p.x, p.y, p.r, p.color, { line: 6, depth: p.r * 0.28 });
    ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, p.r - 3, 0, Math.PI * 2); ctx.clip();
    for (const c of (drawn ? [] : p.craters)) {
      const a = c.a + p.rot;
      cel.circle(ctx, p.x + Math.cos(a) * p.r * c.d, p.y + Math.sin(a) * p.r * c.d, p.r * c.s, cel.shade(p.color, 0.8), { line: 3, depth: 0 });
    }
    ctx.restore();
    // a little flag on every planet you have visited
    if (p.visited) {
      const a = p.rot + 1.2, fx0 = p.x + Math.cos(a) * p.r, fy0 = p.y + Math.sin(a) * p.r;
      const fx1 = p.x + Math.cos(a) * (p.r + 26), fy1 = p.y + Math.sin(a) * (p.r + 26);
      cel.line(ctx, fx0, fy0, fx1, fy1, '#ffffff', 3);
      ctx.save(); ctx.translate(fx1, fy1); ctx.rotate(a + Math.PI / 2);
      cel.poly(ctx, [[0, 0], [16, 5], [0, 10]], '#ff3b5c', { line: 3, depth: 0 }); ctx.restore();
    }
    if (p.ring) { ctx.save(); ctx.lineWidth = 12; ctx.strokeStyle = AG.INK; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 1.7, p.r * 0.42, -0.35, 0, Math.PI); ctx.stroke(); ctx.lineWidth = 6; ctx.strokeStyle = '#ffd23f'; ctx.stroke(); ctx.restore(); }
    if (!drawn) cel.gloss(ctx, p.x - p.r * 0.4, p.y - p.r * 0.45, p.r * 0.22, p.r * 0.1, 0.55);
  }

  function drawHopper(ctx, api) {
    const ang = hop.on ? hop.a + Math.PI / 2 : Math.atan2(hop.vy, hop.vx) + Math.PI / 2;
    if (api.art.alien.naturalWidth) {
      ctx.save(); ctx.translate(hop.x, hop.y); ctx.rotate(ang);
      if (api.state === 'over') cel.img(ctx, api.art.alienScared, 0, 0, 44, null, { rot: api.time * 5 });
      else if (hop.on) {
        // squash and stretch while riding the spinning planet
        const sq = 1 + Math.sin(api.time * 10) * 0.06;
        cel.img(ctx, api.art.alien, 0, FOOT + 2, 40 / sq, 46 * sq, { ay: 1 });
      } else cel.img(ctx, api.art.alienLeap, 0, 0, 50, null, { rot: Math.sin(api.time * 9) * 0.15 });
      ctx.restore();
      return;
    }
    ctx.save(); ctx.translate(hop.x, hop.y); ctx.rotate(ang);
    const sq = hop.on ? 1 + Math.sin(api.time * 10) * 0.05 : 1.1;
    ctx.scale(1 / sq, sq);
    cel.line(ctx, 0, -12, 4, -24, '#1a1030', 3);
    cel.circle(ctx, 5, -26, 4, '#ffd23f', { line: 2, depth: 0 });
    cel.ellipse(ctx, 0, 0, 12, 14, 0, '#9df27a', { line: 4, depth: 4 });
    cel.circle(ctx, 0, -3, 6, '#ffffff', { line: 3, depth: 0 });
    ctx.fillStyle = '#1a1030'; ctx.beginPath(); ctx.arc(1, -3, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function draw(ctx, api) {
    cel.sky(ctx, '#0b0a2e', '#2d1458');
    const sp = api.art.space, spaceArt = sp.complete && sp.naturalWidth;
    if (spaceArt) {
      // mirrored tiles of the nebula drift by at a tenth of the camera speed
      const T = 640, px = cam.x * 0.1, py = cam.y * 0.1;
      const i0 = Math.floor(px / T), j0 = Math.floor(py / T);
      for (let i = i0; i <= i0 + Math.ceil(W / T) + 1; i++) for (let j = j0; j <= j0 + Math.ceil(H / T) + 1; j++) {
        ctx.save(); ctx.translate(i * T - px + (i & 1 ? T : 0), j * T - py + (j & 1 ? T : 0));
        ctx.scale(i & 1 ? -1 : 1, j & 1 ? -1 : 1); ctx.drawImage(sp, 0, 0, T, T); ctx.restore();
      }
      ctx.fillStyle = 'rgba(8,6,30,0.45)'; ctx.fillRect(0, 0, W, H);   // dim the nebula so the path and planets read
      for (const o of far) {
        const x = ((o.x - cam.x * 0.3) % WRAP_W + WRAP_W) % WRAP_W - 200, y = ((o.y - cam.y * 0.3) % WRAP_H + WRAP_H) % WRAP_H - 200;
        if (x < -150 || x > W + 150 || y < -150 || y > H + 150) continue;
        cel.img(ctx, api.art[o.art], x, y + Math.sin(api.time + o.ph) * 8, o.w, null, { rot: o.spin ? api.time * o.spin : Math.sin(api.time * 0.7 + o.ph) * 0.12, alpha: 0.8 });
      }
    }
    for (const s of stars) {
      const x = ((s.x - cam.x * s.z) % W + W) % W, y = ((s.y - cam.y * s.z) % H + H) % H;
      ctx.fillStyle = '#fff7c2'; ctx.fillRect(x, y, s.r, s.r);
    }
    // nebula blobs
    ctx.save(); ctx.globalAlpha = spaceArt ? 0 : 0.18;
    cel.circle(ctx, ((200 - cam.x * 0.08) % (W + 400) + W + 400) % (W + 400) - 200, 160, 150, '#ff4fd8', { line: 0, depth: 0 });
    cel.circle(ctx, ((700 - cam.x * 0.06) % (W + 400) + W + 400) % (W + 400) - 200, 430, 190, '#29e7ff', { line: 0, depth: 0 });
    ctx.restore();

    ctx.save(); ctx.translate(W / 2 - cam.x, H / 2 - cam.y);
    for (const t of trail) { ctx.save(); ctx.globalAlpha = t.life; ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(t.x, t.y, 4 * t.life + 1, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    for (const p of planets) if (Math.abs(p.x - cam.x) < W && Math.abs(p.y - cam.y) < H) drawPlanet(ctx, p, api);
    for (const d of dust) if (!d.got) {
      const spin = Math.cos(api.time * 3 + d.x * 0.01);   // coin-like spin
      if (!cel.img(ctx, api.art.stardust, d.x, d.y + Math.sin(api.time * 2.5 + d.y) * 4, 28 * Math.max(0.2, Math.abs(spin)), 28)) cel.star(ctx, d.x, d.y, 11, 5, 5, '#ffd23f', { line: 3, depth: 0 }, api.time * 2);
    }
    // predicted leap while standing on a planet
    if (hop.on && api.state === 'playing') {
      const v = leapVel();
      let x = hop.x, y = hop.y, vx = v.vx, vy = v.vy;
      ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.6)';
      for (let i = 0; i < pathLen; i++) {
        const g = gravity(x, y, i < 6 ? hop.on : null);
        vx += g.ax * 0.025; vy += g.ay * 0.025; x += vx * 0.025; y += vy * 0.025;
        if (i % 3 === 0) { ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill(); }
        let hit = false;
        for (const p of planets) if (p !== hop.on && Math.hypot(x - p.x, y - p.y) < p.r + FOOT) hit = true;
        if (hit) break;
      }
      ctx.restore();
    }
    drawHopper(ctx, api);
    cel.particles(ctx, fx, 1 / 60);
    ctx.restore();

    if (api.state !== 'menu') cel.text(ctx, `🪐 ${hops}`, W - 70, 36, 30, '#5de2a5');
    if (popup) cel.text(ctx, api.t(popup.text), W / 2, 120, 46, '#ffffff');
    if (api.state === 'playing' && hops === 0) cel.text(ctx, api.t({ en: 'Tap to leap when the dotted path points to a planet', tr: 'Noktalı yol bir gezegeni gösterince zıplamak için dokun' }), W / 2, H - 40, 24, '#ffd23f');
  }

  AG.create({
    id: 'planet',
    title: { en: 'Tiny Planet Hopper', tr: 'Minik Gezegen Zıpzıpı' },
    help: {
      en: 'Your little alien rides the surface of a spinning mini-planet.\nTap to leap off. Every planet pulls you in with its gravity, so curve your jump around them to slingshot to the next one.\nThe dotted line shows where you would fly. Grab stardust on the way and do not drift off into deep space!',
      tr: 'Minik uzaylın dönen bir minik gezegenin yüzeyinde duruyor.\nZıplamak için dokun. Her gezegen seni yerçekimiyle çeker; bir sonrakine sapan gibi fırlamak için zıplayışını onların etrafında kıvır.\nNoktalı çizgi nereye uçacağını gösterir. Yolda yıldız tozu topla ve derin uzaya sürüklenme!'
    },
    controls: { en: 'Tap / click / Space to leap', tr: 'Zıplamak için dokun / tıkla / Boşluk' },
    ambient: ['cavern-lonely-dark', 0.15],
    art: {
      space: 'art/space.webp', stardust: 'art/stardust.webp', alien: 'art/alien.webp', alienLeap: 'art/alien-leap.webp', alienScared: 'art/alien-scared.webp',
      pGreen: 'art/p-green.webp', pCandy: 'art/p-candy.webp', pDesert: 'art/p-desert.webp', pOcean: 'art/p-ocean.webp', pCrystal: 'art/p-crystal.webp', pLava: 'art/p-lava.webp',
      ufo: 'art/ufo.webp', rocket: 'art/rocket.webp', satellite: 'art/satellite.webp', asteroid: 'art/asteroid.webp', giant: 'art/giant.webp', jelly: 'art/jelly.webp', comet: 'art/comet.webp'
    },
    coinRate: 0.15, mastery: 400,
    upgrades: [
      { id: 'path', icon: '🔭', max: 4, cost: 30, name: { en: 'Star Chart', tr: 'Yıldız Haritası' }, desc: { en: 'Longer leap preview per level', tr: 'Seviye başına daha uzun sıçrayış önizlemesi' } },
      { id: 'dust', icon: '✨', max: 4, cost: 35, name: { en: 'Stardust Magnet', tr: 'Yıldız Tozu Mıknatısı' }, desc: { en: 'Grab stardust from further, +1 point each', tr: 'Tozu daha uzaktan topla, her biri +1 puan' } },
      { id: 'beacon', icon: '📡', max: 2, cost: 80, grow: 2.2, name: { en: 'Rescue Beacon', tr: 'Kurtarma İşareti' }, desc: { en: 'Warp back once per level when lost', tr: 'Kaybolunca seviye başına bir kez geri ışınlan' } }
    ],
    init, reset, update, draw, down, keyDown
  });
})();
