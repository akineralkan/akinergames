/* Rocket Me Up! / Roketle Beni! */
(function () {
  const { W, H, cel, rand, clamp } = AG;
  const GY = H - 80;                 // screen y of the ground when the camera is at 0
  const ANCHOR = { x: 170, y: 78 };  // slingshot pouch (world coords, y up)
  const GRAV = 540, BOOST = 980, FUEL_USE = 24, POWER = 7.2, MAX_PULL = 150;

  let p, cans, cam, nextCan, maxY, aiming, drag, fx, stars, clouds, birds, msg;

  const sy = y => GY - (y - cam);
  const wy = s => GY - s + cam;

  let A, boostLoop, lastMark = 0;
  let fuelMax = 100, boostK = 1, powerK = POWER;   // set from the upgrades at the start of each run
  function init(api) {
    A = api;
    boostLoop = api.loop('fire-crackling-short', 0.35);
    stars = Array.from({ length: 90 }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(1, 3), ph: rand(0, 6) }));
  }

  function reset(api) {
    fuelMax = 100 + 25 * api.lvl('tank'); boostK = 1 + 0.1 * api.lvl('thrust'); powerK = POWER * (1 + 0.08 * api.lvl('sling'));
    p = { x: ANCHOR.x, y: ANCHOR.y, vx: 0, vy: 0, fuel: fuelMax, state: 'ready', boost: false, spin: 0 };
    cans = []; fx = []; birds = []; cam = 0; nextCan = 420; maxY = 0; aiming = false; drag = { x: 0, y: 0 }; msg = null;
    lastMark = 0;
    clouds = Array.from({ length: 14 }, (_, i) => ({ x: rand(0, W), y: 260 + i * 260 + rand(-60, 60), s: rand(0.5, 1.1) }));
  }

  function pullVec(px, py) {
    let dx = px - ANCHOR.x, dy = py - ANCHOR.y;
    const l = Math.hypot(dx, dy);
    if (l > MAX_PULL) { dx *= MAX_PULL / l; dy *= MAX_PULL / l; }
    return { x: dx, y: dy };
  }

  function down(x, y) {
    if (p.state !== 'ready') return;
    const w = wy(y);
    if (Math.hypot(x - p.x, w - p.y) < 90 || Math.hypot(x - ANCHOR.x, w - ANCHOR.y) < 110) {
      aiming = true; drag = pullVec(x, w);
      A.sfx('door-squeak-wood', { vol: 0.3, max: 700, rate: 1.3 });
    }
  }
  function move(x, y) { if (aiming) drag = pullVec(x, wy(y)); }
  function up() {
    if (!aiming) return;
    aiming = false;
    if (Math.hypot(drag.x, drag.y) < 25) { drag = { x: 0, y: 0 }; return; }
    p.vx = -drag.x * powerK; p.vy = -drag.y * powerK;
    if (p.vy < 200) p.vy = 200;
    p.x = ANCHOR.x + drag.x; p.y = ANCHOR.y + drag.y;
    p.state = 'flying';
    cel.burst(fx, p.x, sy(p.y), 14, ['#fff', '#ffd23f'], { max: 200 });
    A.sfx('bow-release-1', { vol: 0.7 });
    A.sfx('trailer-woosh', { vol: 0.55 });
    A.fx('cfxr-smoke-poof', ANCHOR.x, sy(ANCHOR.y), 140);
    A.fx('cfxr-lines-poof', p.x, sy(p.y), 160);
  }

  function update(dt, api) {
    if (p.state === 'ready') {
      if (aiming) { p.x = ANCHOR.x + drag.x; p.y = ANCHOR.y + drag.y; } else { p.x = ANCHOR.x; p.y = ANCHOR.y; }
      return;
    }
    const steer = (api.keys.has('ArrowRight') || api.keys.has('KeyD') ? 1 : 0) - (api.keys.has('ArrowLeft') || api.keys.has('KeyA') ? 1 : 0);
    let boostDir = 0;
    if (api.pointer.down) boostDir = clamp((api.pointer.x - p.x) / 220, -1, 1);
    p.boost = (api.pointer.down || api.keys.has('Space') || api.keys.has('ArrowUp') || api.keys.has('KeyW')) && p.fuel > 0;
    if (p.boost) {
      p.vy += BOOST * boostK * dt;
      p.vx += boostDir * 420 * dt;
      p.fuel = Math.max(0, p.fuel - FUEL_USE * dt);
      if (Math.random() < 0.8) fx.push({ x: p.x + rand(-6, 6), y: sy(p.y) + 30, vx: rand(-40, 40), vy: rand(120, 260), life: 0.4, max: 0.4, r: rand(5, 10), color: Math.random() < 0.5 ? '#ffd23f' : '#ff7a2f' });
    }
    p.vx += steer * 520 * dt;
    p.vx *= Math.pow(0.55, dt);
    p.vy -= GRAV * dt;
    p.vy = clamp(p.vy, -1400, 1500);
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.spin += p.vx * dt * 0.01;
    if (p.x < 26) { p.x = 26; p.vx = Math.abs(p.vx) * 0.6; }
    if (p.x > W - 26) { p.x = W - 26; p.vx = -Math.abs(p.vx) * 0.6; }

    // fuel cans
    while (nextCan < p.y + 1100) {
      const gold = Math.random() < 0.12;
      cans.push({ x: rand(60, W - 60), y: nextCan, taken: false, gold, bob: rand(0, 6) });
      nextCan += rand(150, 240) + Math.min(260, nextCan / 60);
      if (nextCan > 1500 && Math.random() < 0.35) birds.push({ x: Math.random() < 0.5 ? -40 : W + 40, y: nextCan + rand(-80, 80), dir: 0, hit: false, kind: Math.random() < 0.5 ? 'satellite' : 'asteroid' });
    }
    for (const c of cans) {
      if (!c.taken && Math.hypot(c.x - p.x, c.y - p.y) < 42) {
        c.taken = true;
        A.sfx(c.gold ? 'level-up' : 'item-pickup', { vol: 0.6 });
        A.fx(c.gold ? 'cfxr3-hit-magical-stars-rainbow' : 'cfxr2-pickup-magic-star', c.x, sy(c.y), c.gold ? 240 : 110);
        p.fuel = Math.min(fuelMax, p.fuel + (c.gold ? fuelMax : 35));
        api.addCoins(c.gold ? 5 : 1);
        if (c.gold) { p.vy = Math.max(p.vy, 0) + 500; msg = { t: 1, text: { en: 'TURBO!', tr: 'TURBO!' } }; }
        cel.burst(fx, c.x, sy(c.y), 12, c.gold ? ['#ffd23f', '#fff'] : ['#ff5a5a', '#fff', '#ffd23f']);
      }
    }
    // birds (space junk higher up) knock you down
    for (const b of birds) {
      if (!b.dir) b.dir = b.x < 0 ? 1 : -1;
      b.x += b.dir * 170 * dt;
      if (!b.hit && Math.hypot(b.x - p.x, b.y - p.y) < 40) {
        b.hit = true; p.vy = Math.min(p.vy, -150); p.fuel = Math.max(0, p.fuel - 20);
        A.sfx('punch-hit', { vol: 0.6, max: 700 });
        A.fx('cfxr3-hit-misc-a', p.x, sy(p.y), 150);
        cel.burst(fx, p.x, sy(p.y), 16, ['#fff', '#9aa']);
        msg = { t: 1, text: { en: 'BONK!', tr: 'BONK!' } };
      }
    }
    cans = cans.filter(c => c.y > cam - 300 && !(c.taken && c.y < p.y - 600));
    birds = birds.filter(b => b.x > -80 && b.x < W + 80 && b.y > cam - 300);

    maxY = Math.max(maxY, p.y);
    api.setScore(maxY / 10);
    const target = Math.max(0, p.y - 260);
    cam += (target - cam) * Math.min(1, dt * 5);
    if (msg) { msg.t -= dt; if (msg.t <= 0) msg = null; }
    boostLoop.set(p.boost, 0.35);
    const mark = Math.floor(p.y / 500);
    if (mark > lastMark) {
      lastMark = mark;
      api.sfx('crystal-ping-1', { vol: 0.45 });
      api.fx('cfxr2-pickup-magic-stars', W - 52, sy(mark * 500), 130);
    }
    if (p.y <= 22 && p.vy < 0) {
      p.y = 22; cel.burst(fx, p.x, sy(p.y), 24, ['#fff', '#c9a66b', '#8bd35a'], { max: 320 });
      boostLoop.set(false);
      api.sfx('heavy-impacts', { vol: 0.7, max: 1400 });
      api.fx('cfxr2-ground-hit-alt-debris-lit', p.x, sy(p.y) + 6, 240);
      api.end();
    }
  }

  function drawPlayer(ctx, x, y, api) {
    const art = api.art;
    if (art.astroFly.complete && art.astroFly.naturalWidth) {
      // generated astronaut: a pose per moment, the looping flame strip under the jetpack, a little squash and tilt
      const falling = p.state === 'flying' && !p.boost && p.vy < -260;
      const pose = p.state === 'ready' && !aiming ? art.astroReady : falling ? art.astroTumble : art.astroFly;
      const rot = falling ? p.spin * 4 + api.time * 3 : clamp(p.vx / 900, -0.5, 0.5);
      const bob = p.state === 'ready' && !aiming ? Math.sin(api.time * 6) * 3 : 0;
      const sq = p.boost ? 1 + Math.sin(api.time * 40) * 0.03 : 1;
      if (p.boost) cel.img(ctx, art.flame, x - Math.sin(rot) * 18, y + Math.cos(rot) * 18, 30, 62 + Math.random() * 10, { frame: api.time * 16, rot, ay: 0 });
      cel.img(ctx, pose, x, y + bob, 66 / sq, null, { rot });
      return;
    }
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(p.spin) * 0.5);
    if (p.boost) cel.poly(ctx, [[-12, 18], [12, 18], [0, 44 + Math.random() * 12]], '#ff9f1c', { line: 4, depth: 3 });
    cel.rect(ctx, -14, 4, 28, 20, '#ff7a2f', { line: 4, depth: 4 }, 6);             // jetpack
    cel.circle(ctx, 0, -4, 22, '#ffffff', { line: 5, depth: 6, shade: '#c9d4f0' });  // helmet
    cel.rect(ctx, -14, -14, 28, 17, '#2d6cdf', { line: 4, depth: 4 }, 8);            // visor
    cel.gloss(ctx, -6, -9, 6, 3, 0.8);
    ctx.restore();
  }

  function draw(ctx, api) {
    const alt = clamp(cam / 3400, 0, 1);
    const skyTop = AG.mixHex('#5cc3ff', '#0b0a2e', alt), skyBot = AG.mixHex('#d6f4ff', '#2a1656', alt);
    cel.sky(ctx, skyTop, skyBot);
    // deep space fades in with height, slowly drifting and breathing (Ken Burns)
    const spaceK = clamp((alt - 0.18) / 0.6, 0, 1);
    let spaceArt = false;
    if (spaceK > 0) {
      ctx.save();
      const z = 1.08 + Math.sin(api.time * 0.07) * 0.03;
      ctx.translate(W / 2 + Math.sin(api.time * 0.05) * 14, H / 2 + clamp((cam - 1200) * 0.012, 0, 50));
      ctx.scale(z, z);
      spaceArt = cel.cover(ctx, api.art.space, -W / 2, -H / 2, W, H, { alpha: spaceK });
      ctx.restore();
    }
    // stars fade in
    if (alt > 0.15) {
      ctx.save(); ctx.globalAlpha = (alt - 0.15) / 0.85;
      for (const s of stars) {
        const yy = (s.y + cam * 0.05) % H;
        cel.star(ctx, s.x, yy, s.r * 2.2, s.r, 4, '#fff7c2', { line: 0, depth: 0 });
      }
      ctx.restore();
    }
    // planet in the distance
    const ringY = 120 + (3600 - cam) * 0.08;
    if (!spaceArt && ringY > -200 && ringY < H + 200) {
      cel.circle(ctx, 780, ringY, 70, '#ff8ac2', { line: 5, depth: 16 });
      ctx.save(); ctx.strokeStyle = AG.INK; ctx.lineWidth = 10; ctx.beginPath(); ctx.ellipse(780, ringY, 120, 24, -0.2, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 5; ctx.stroke(); ctx.restore();
    }
    for (const c of clouds) {
      const yy = sy(c.y * 0.9 + cam * 0.1);
      if (yy < -80 || yy > H + 80) continue;
      const cx = ((c.x + api.time * 12 * c.s) % (W + 300) + W + 300) % (W + 300) - 150;   // clouds drift sideways
      if (!cel.img(ctx, api.art.cloud, cx, yy, 190 * c.s, null, { alpha: alt > 0.4 ? 0.55 : 1 })) cel.cloud(ctx, cx, yy, c.s, alt > 0.4 ? '#cdbaff' : '#ffffff');
    }
    // ground
    const g = sy(0);
    const meadow = api.art.launch;
    const meadowArt = meadow.complete && meadow.naturalWidth;
    if (g < H + 10 && meadowArt) {
      const mw = 1075, mh = 600, mt = g - 471;               // the image's grass line sits on the ground line
      ctx.drawImage(meadow, (W - mw) / 2, mt, mw, mh);
      if (mt + mh < H) { ctx.fillStyle = '#4f9a2c'; ctx.fillRect(0, mt + mh, W, H - mt - mh); }
      if (mt > -140) {
        const fade = ctx.createLinearGradient(0, mt, 0, mt + 140);
        fade.addColorStop(0, AG.mixHex(skyTop, skyBot, clamp(mt / H, 0, 1)));
        fade.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = fade; ctx.fillRect(0, mt - 1, W, 141);
      }
    }
    if (g < H + 10) {
      if (!meadowArt) {
        cel.rect(ctx, -20, g, W + 40, 200, '#7ed957', { line: 6, depth: 0 });
        ctx.fillStyle = '#5bb83a'; ctx.fillRect(-20, g + 24, W + 40, 200);
        for (let i = 0; i < 9; i++) cel.circle(ctx, 60 + i * 115, g + 4, 18, '#93e86b', { line: 4, depth: 5 });
      }
      // launch pad sign
      cel.rect(ctx, 620, g - 70, 130, 50, '#ffd23f', { line: 5, depth: 6 }, 10);
      cel.text(ctx, api.t({ en: 'SPACE ↑', tr: 'UZAY ↑' }), 685, g - 45, 24, '#ffffff');
      cel.rect(ctx, 678, g - 22, 14, 24, '#8b5a2b', { line: 4, depth: 3 });
    }
    // altitude markers
    for (let m = Math.ceil(cam / 500) * 500; m < cam + H + 100; m += 500) {
      if (m <= 0) continue;
      const yy = sy(m);
      cel.rect(ctx, W - 92, yy - 14, 80, 28, 'rgba(255,255,255,0.85)', { line: 3, depth: 0 }, 12);
      cel.text(ctx, `${m / 10} m`, W - 52, yy, 18, '#2d6cdf', { line: 3 });
    }
    // slingshot
    const ax = ANCHOR.x, ay = sy(ANCHOR.y);
    // the generated slingshot stands on the ground; its prong tips hold the band
    const slingArt = cel.img(ctx, api.art.sling, ax, sy(0) + 4, 84, 114, { ay: 1 });
    const tipY = slingArt ? sy(0) - 100 : ay - 6;
    if (!slingArt) {
      cel.line(ctx, ax, sy(0), ax, ay + 30, '#a5682a', 14);
      cel.line(ctx, ax, ay + 30, ax - 28, ay - 6, '#a5682a', 12);
      cel.line(ctx, ax, ay + 30, ax + 28, ay - 6, '#a5682a', 12);
    }
    if (p.state === 'ready') {
      const px = p.x, py = sy(p.y);
      ctx.save(); ctx.strokeStyle = '#ff5a8a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ax - 30, tipY); ctx.lineTo(px, py + 10); ctx.lineTo(ax + 30, tipY); ctx.stroke(); ctx.restore();
      if (aiming) {
        let x = p.x, y = p.y, vx = -drag.x * powerK, vy = Math.max(200, -drag.y * powerK);
        for (let i = 0; i < 16; i++) {
          x += vx * 0.07; y += vy * 0.07; vy -= GRAV * 0.07;
          ctx.save(); ctx.globalAlpha = 1 - i / 16;
          cel.circle(ctx, x, sy(y), 6, '#ffffff', { line: 3, depth: 0 }); ctx.restore();
        }
      } else if (api.state === 'playing') {
        const bob = Math.sin(api.time * 5) * 6;
        cel.text(ctx, api.t({ en: 'Pull back & release!', tr: 'Geri çek ve bırak!' }), ax + 160, ay - 90 + bob, 26, '#ffd23f');
      }
    }
    // cans
    for (const c of cans) {
      if (c.taken) continue;
      const yy = sy(c.y) + Math.sin(api.time * 3 + c.bob) * 6;
      if (yy < -40 || yy > H + 40) continue;
      const tilt = Math.sin(api.time * 2 + c.bob) * 0.25;
      if (c.gold) {   // a pulsing halo marks the turbo can
        ctx.save(); ctx.globalAlpha = 0.35 + Math.sin(api.time * 6 + c.bob) * 0.15; ctx.fillStyle = '#fff3a8';
        ctx.beginPath(); ctx.arc(c.x, yy, 34 + Math.sin(api.time * 6) * 4, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      if (cel.img(ctx, c.gold ? api.art.canGold : api.art.can, c.x, yy, 42, null, { rot: tilt })) continue;
      ctx.save(); ctx.translate(c.x, yy); ctx.rotate(tilt);
      cel.rect(ctx, -14, -20, 28, 40, c.gold ? '#ffd23f' : '#ff4d4d', { line: 4, depth: 6 }, 6);
      cel.rect(ctx, -6, -28, 12, 8, '#8a8fa8', { line: 3, depth: 2 }, 2);
      cel.text(ctx, c.gold ? '★' : 'F', 0, 2, 20, '#fff', { line: 4 });
      ctx.restore();
    }
    for (const b of birds) {
      const yy = sy(b.y);
      if (yy < -40 || yy > H + 40) continue;
      if (cel.img(ctx, api.art[b.kind] || api.art.asteroid, b.x, yy, b.kind === 'satellite' ? 74 : 56, null, { rot: api.time * (b.hit ? 8 : 1.5) * (b.dir || 1) })) continue;
      ctx.save(); ctx.translate(b.x, yy); ctx.scale(b.dir || 1, 1); ctx.rotate(api.time * (b.hit ? 8 : 1.5));
      cel.poly(ctx, [[-22, -10], [18, -16], [24, 8], [-10, 18]], '#9aa3b8', { line: 4, depth: 5 });
      ctx.restore();
    }
    if (p.state === 'flying' && Math.abs(p.vy) > 650) {
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineCap = 'round'; ctx.lineWidth = 3;
      const k = clamp((Math.abs(p.vy) - 650) / 700, 0, 1);
      ctx.globalAlpha = 0.3 + 0.5 * k;
      for (let i = 0; i < 7; i++) {
        const lx = (i * 137 + 41) % W, ly = ((i * 211 + api.time * 900) % (H + 200)) - 100;
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + 60 + 80 * k); ctx.stroke();
      }
      ctx.restore();
    }
    drawPlayer(ctx, p.x, sy(p.y), api);
    cel.particles(ctx, fx, 1 / 60);

    if (api.state !== 'menu') {
      // fuel gauge
      cel.rect(ctx, 20, 76, 200, 30, '#2b2050', { line: 4, depth: 0 }, 14);
      if (p.fuel > 0) cel.rect(ctx, 24, 80, 192 * p.fuel / fuelMax, 22, p.fuel > fuelMax * 0.3 ? '#5de2a5' : '#ff5a5a', { line: 0, depth: 5 }, 11);
      cel.text(ctx, api.t({ en: 'FUEL', tr: 'YAKIT' }), 120, 92, 18, '#ffffff', { line: 4 });
      cel.text(ctx, `${Math.max(0, Math.floor(p.y / 10))} m`, W / 2, 40, 34, '#ffffff');
    }
    if (msg) cel.text(ctx, api.t(msg.text), W / 2, 120 - (1 - msg.t) * 30, 48, '#ffd23f');
  }

  AG.create({
    id: 'rocket',
    title: { en: 'Rocket Me Up!', tr: 'Roketle Beni!' },
    help: {
      en: 'Drag the little astronaut back in the slingshot and let go.\nHold to fire the booster, steer toward the pointer, and grab fuel cans (★ cans give turbo).\nHow high can you go before you fall back down?',
      tr: 'Minik astronotu sapanda geri çek ve bırak.\nRoketi ateşlemek için basılı tut, imlece doğru yönlen ve yakıt bidonlarını topla (★ bidonlar turbo verir).\nYere düşmeden ne kadar yükselebilirsin?'
    },
    controls: {
      en: 'Drag & release to launch · Hold a finger, the mouse or Space to boost; it steers toward your finger · Arrows or A/D also steer',
      tr: 'Fırlatmak için sürükle ve bırak · Roket için parmağını, fareyi ya da Boşluğu basılı tut; parmağına doğru döner · Oklar veya A/D ile de yön verilir'
    },
    ambient: ['wind-howling-night', 0.12],
    art: {
      launch: 'art/launch.webp', space: 'art/space.webp', cloud: 'art/cloud.webp', sling: 'art/sling.webp',
      astroFly: 'art/astro-fly.webp', astroTumble: 'art/astro-tumble.webp', astroReady: 'art/astro-ready.webp',
      flame: { src: 'art/flame.webp', frames: 4 }, can: 'art/can.webp', canGold: 'art/can-gold.webp',
      satellite: 'art/satellite.webp', asteroid: 'art/asteroid.webp'
    },
    coinRate: 0.05, mastery: 1500,
    upgrades: [
      { id: 'tank', icon: '⛽', max: 5, cost: 30, name: { en: 'Bigger Tank', tr: 'Büyük Depo' }, desc: { en: '+25% fuel per level', tr: 'Seviye başına +%25 yakıt' } },
      { id: 'thrust', icon: '🔥', max: 5, cost: 40, name: { en: 'Turbo Booster', tr: 'Turbo Roket' }, desc: { en: '+10% booster thrust per level', tr: 'Seviye başına +%10 itiş gücü' } },
      { id: 'sling', icon: '🪃', max: 5, cost: 25, name: { en: 'Stretchy Sling', tr: 'Esnek Sapan' }, desc: { en: '+8% launch power per level', tr: 'Seviye başına +%8 fırlatma gücü' } }
    ],
    init, reset, update, draw, down, move, up
  });
})();
