/* Grapple Hook Hero / Kanca Kahramanı */
(function () {
  const { W, H, cel, rand, clamp, lerp } = AG;
  const G = 1500, HOOK_SPEED = 2800, MIN_ROPE = 80, REEL = 70, MAX_SPEED = 1500;
  const LEDGE_Y = 420, LEDGE_END = 250, START_X = 60, RUN_SPEED = 300;
  const SAVE_Y = 600, DEATH_Y = 670, M_PX = 20;   // 20 world px = 1 metre

  let A;
  let reach = 320, gripBonus = 0, magR = 30, magLvl = 0, styleK = 1, balloons = 0;   // set from the upgrades every run
  let hero, rocks, pickups, chasms, fx, pops, hook, hooked, rope, cam, maxX, style, combo, airT;
  let genX, genCount, nextChasm, shakeT, msg, dying, needFresh, cooldown, balloonT, latches, nextMile, scarf, hintT, dust;

  const diff = () => clamp((maxX - START_X) / 14000, 0, 1);
  const meters = () => Math.max(0, Math.floor((maxX - START_X) / M_PX));

  function init(api) {
    A = api;
    dust = Array.from({ length: 40 }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(1.5, 3.5), s: rand(0.2, 0.6), ph: rand(0, 6) }));
    // read-only view of the run for tools and tests
    api.peek = () => ({ hero, hooked: !!hooked, hook: !!hook, anchor: hooked ? { x: hooked.x, y: hooked.y } : null,
      target: target(hooked), grip: hooked ? hooked.grip : 0, balloons, combo, meters: meters(), style, dying: dying > 0 });
  }

  function reset(api) {
    reach = 320 + 45 * api.lvl('rope');
    gripBonus = 0.4 * api.lvl('grip');
    magLvl = api.lvl('magnet'); magR = 30 + 20 * magLvl; styleK = 1 + 0.1 * magLvl;
    balloons = api.lvl('balloon');
    hero = { x: START_X, y: LEDGE_Y, vx: RUN_SPEED, vy: 0, ground: true, run: 0, rot: 0 };
    rocks = []; pickups = []; chasms = []; fx = []; pops = [];
    hook = null; hooked = null; rope = { len: 0 };
    cam = { x: hero.x - 300, y: 0 }; maxX = START_X; style = 0; combo = 0; airT = 0;
    shakeT = 0; msg = null; dying = 0; needFresh = true; cooldown = 0; balloonT = 0; latches = 0; nextMile = 100; hintT = 0;
    scarf = Array.from({ length: 7 }, () => ({ x: hero.x, y: hero.y - 14 }));
    genX = 470; genCount = 0; nextChasm = 9;
    addRock(470, 230, 40, false);
    gen();
  }

  /* ---------- world generation ---------- */
  function addRock(x, y, r, move) {
    const k = diff();
    const top = [[-r, -0.15 * r], [-0.7 * r, -0.42 * r], [-0.2 * r, -0.52 * r], [0.35 * r, -0.5 * r], [0.85 * r, -0.38 * r], [r * 1.05, -0.1 * r]];
    const bot = [[0.8 * r, 0.3 * r], [0.5 * r, rand(0.6, 0.8) * r], [0.12 * r, rand(1.2, 1.45) * r], [-0.25 * r, rand(0.85, 1.05) * r], [-0.6 * r, rand(0.5, 0.7) * r], [-0.92 * r, 0.22 * r]];
    const cracks = Array.from({ length: 4 }, (_, i) => {
      let cx = rand(-0.5, 0.5) * r, cy = -0.4 * r; const pts = [[cx, cy]];
      for (let j = 0; j < 3; j++) { cx += rand(-0.3, 0.3) * r; cy += rand(0.25, 0.4) * r; pts.push([cx, cy]); }
      return pts;
    });
    const rock = { x, y, bx: x, by: y, r, pts: top.concat(bot), cracks, state: 'solid', used: false, grip: 0, gripMax: 1,
      move: move ? { a: rand(25, 55 + 20 * k), w: rand(0.9, 1.6 + k), ph: rand(0, 6), side: Math.random() < 0.3 } : null,
      vy: 0, rot: 0, tufts: Array.from({ length: 3 }, () => rand(-0.6, 0.6) * r) };
    rocks.push(rock);
    return rock;
  }

  function coinArc(a, b, gems) {
    const x1 = a.x + 70, y1 = a.y + 175, x2 = b.x - 70, y2 = b.y + 175;
    if (x2 - x1 < 60) return;
    const n = gems ? 5 : 3 + (Math.random() < 0.4 ? 1 : 0);
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      const gem = gems ? i === Math.ceil(n / 2) || Math.random() < 0.35 : Math.random() < 0.08;
      pickups.push({ x: lerp(x1, x2, t), y: lerp(y1, y2, t) - 4 * t * (1 - t) * 130, gem, taken: false, bob: rand(0, 6) });
    }
  }

  function gen() {
    while (genX < hero.x + W * 1.8) {
      const k = diff();
      const prev = rocks[rocks.length - 1];
      genCount++;
      let gap = rand(165, 225) + k * rand(50, 150);
      let isChasm = false;
      if (genCount >= nextChasm) { isChasm = true; gap += rand(230, 300) + k * 60; nextChasm = genCount + Math.round(rand(6, 9)); }
      const x = genX + gap, y = clamp(rand(130, 290) + k * rand(-30, 30) + (isChasm ? -40 : 0), 100, 320);
      const r = rand(31, 41) - 8 * k;
      const rock = addRock(x, y, r, !isChasm && k > 0.12 && Math.random() < 0.15 + 0.45 * k);
      if (isChasm) { chasms.push({ x0: prev.x + 60, x1: x - 60, done: false }); coinArc(prev, rock, true); }
      else if (Math.random() < 0.55) coinArc(prev, rock, false);
      genX = x;
    }
  }

  /* ---------- hook ---------- */
  function target(exclude) {
    if (!hero) return null;
    let best = null, bs = 1e9;
    for (const r of rocks) {
      if (r.state !== 'solid' || r.used || r === exclude) continue;
      const dx = r.x - hero.x, dy = r.y - hero.y;
      if (dx < -50 || dy > 40) continue;          // ahead of (or right above) the hero, never below
      const d = Math.hypot(dx, dy);
      if (d > reach || d < 55) continue;
      const s = d - dx * 0.3;
      if (s < bs) { bs = s; best = r; }
    }
    return best;
  }

  function fireHook() {
    if (hook || hooked || dying || cooldown > 0) return false;
    const t = target(null);
    if (!t) return false;
    hook = { x: hero.x, y: hero.y - 10, rock: t };
    A.sfx('sfx-fishing-cast', { vol: 0.45, rate: 1.3, max: 500 });
    return true;
  }

  function latch(rock, api) {
    hook = null; hooked = rock; rock.used = true; latches++;
    const k = diff();
    rock.gripMax = rock.grip = Math.max(0.95, 1.75 - 0.6 * k) + gripBonus;
    rope.len = clamp(Math.hypot(hero.x - rock.x, hero.y - rock.y), MIN_ROPE, reach + 30);
    hero.ground = false;
    api.sfx('arrow-whoosh-twang', { vol: 0.4, rate: 1.2, max: 700 });
    api.fx('cfxr2-sparks-hit-omni', rock.x - cam.x, rock.y - cam.y, 90);
    cel.burst(fx, rock.x, rock.y, 6, ['#ffe14d', '#ffffff', '#c98b4a'], { max: 160 });
    if (airT >= 1) {
      const pts = Math.floor(airT * 25 * styleK * (1 + 0.2 * combo));
      style += pts;
      pop(hero.x, hero.y - 50, { en: `BIG AIR +${pts}`, tr: `UZUN UÇUŞ +${pts}` }, '#7df9ff', 30);
      api.sfx('magic-wand-glitter', { vol: 0.35, max: 900 });
    }
    airT = 0;
  }

  function release(api) {
    if (!hooked) return;
    const a = hooked; hooked = null;
    const sp = Math.hypot(hero.vx, hero.vy);
    // a well-timed release: swinging forward and up, past the rock, with real speed
    if (hero.x > a.x + 15 && hero.vx > 150 && hero.vy < -80 && sp > 380) {
      combo++;
      const boost = Math.min(MAX_SPEED / sp, 1.1);
      hero.vx *= boost; hero.vy *= boost;
      const pts = Math.floor(15 * Math.min(combo, 8) * styleK);
      style += pts;
      pop(hero.x, hero.y - 40, { en: `PERFECT! x${combo}`, tr: `MÜKEMMEL! x${combo}` }, '#ffe14d', 30 + Math.min(combo, 6) * 2);
      api.sfx('trailer-woosh-quick', { vol: 0.5, max: 700 });
      api.sfx('crystal-ping-1', { vol: 0.3, rate: Math.min(2, 0.9 + combo * 0.1) });
      api.fx('cfxr-lines-poof', hero.x - cam.x, hero.y - cam.y, 120);
      cel.burst(fx, hero.x, hero.y, 10, ['#ffe14d', '#ffffff'], { max: 220 });
      if (combo > 0 && combo % 5 === 0) { api.addCoins(2); api.sfx('rpg-item-jingle', { vol: 0.4, max: 1400 }); }
    } else api.sfx('trailer-woosh', { vol: 0.25, rate: 1.3, max: 500 });
  }

  function crumble(rock, api) {
    rock.state = 'falling'; rock.vy = -40;
    const sx = rock.x - cam.x, sy = rock.y - cam.y;
    cel.burst(fx, rock.x, rock.y, 14, ['#b5653a', '#8a4a2a', '#f2c27b'], { max: 220, g: 900, rmax: 9 });
    if (rock === hooked) {
      hooked = null; combo = 0; shakeT = 0.3; needFresh = true;   // holding through a crumble does not auto-grab: press again
      pop(hero.x, hero.y - 50, { en: 'CRUMBLED!', tr: 'UFALANDI!' }, '#ff6b5e', 30);
      api.sfx('heavy-impacts', { vol: 0.55, max: 1100 });
      api.fx('cfxr2-ground-hit-alt-debris-lit', sx, sy, 170);
    } else if (sx > -60 && sx < W + 60) {
      api.sfx('sfx-pickaxe-stone', { vol: 0.25, rate: 0.8, max: 600 });
      api.fx('cfxr3-hit-misc-f-smoke-only', sx, sy, 110);
    }
  }

  function pop(x, y, text, color, size) { pops.push({ x, y, text, color, size: size || 28, t: 1.1 }); }

  /* ---------- input: hold = hook, let go = fly ---------- */
  function down(x, y, api) {
    if (api.time < 0.2) return;
    needFresh = false;
    fireHook();
  }

  /* ---------- loop ---------- */
  function step(h) {
    hero.vy += G * h;
    if (hooked && rope.len > MIN_ROPE) {          // reeling in while you hold speeds the swing up
      const old = rope.len;
      rope.len = Math.max(MIN_ROPE, rope.len - REEL * h);
      const d = Math.hypot(hero.x - hooked.x, hero.y - hooked.y);
      if (d >= old - 1) { const k = Math.min(1.02, old / rope.len); hero.vx *= k; hero.vy *= k; }
    }
    hero.x += hero.vx * h; hero.y += hero.vy * h;
    if (hooked) {
      const dx = hero.x - hooked.x, dy = hero.y - hooked.y, d = Math.hypot(dx, dy);
      if (d > rope.len) {
        const nx = dx / d, ny = dy / d;
        hero.x = hooked.x + nx * rope.len; hero.y = hooked.y + ny * rope.len;
        const vr = hero.vx * nx + hero.vy * ny;
        if (vr > 0) { hero.vx -= vr * nx; hero.vy -= vr * ny; }
      }
    }
    if (hero.ground) {
      if (hero.x < LEDGE_END) { hero.y = LEDGE_Y; hero.vy = 0; hero.vx = RUN_SPEED; }
      else { hero.ground = false; hero.vy = -480; A.sfx('sfx-chainmail-rustle', { vol: 0.3 }); }
    }
    const sp = Math.hypot(hero.vx, hero.vy);
    if (sp > MAX_SPEED) { hero.vx *= MAX_SPEED / sp; hero.vy *= MAX_SPEED / sp; }
  }

  function update(dt, api) {
    cooldown = Math.max(0, cooldown - dt);
    hintT += dt;
    if (!api.held()) needFresh = false;

    // hold to hook: a press fires at once (down), a held finger grabs the next rock as soon as one is in reach
    if (!dying) {
      if (api.held() && !needFresh && !hook && !hooked && api.time > 0.2) fireHook();
      if (!api.held()) { if (hooked) release(api); if (hook) hook = null; }
    }

    // the hook flies to its rock
    if (hook) {
      const r = hook.rock, dx = r.x - hook.x, dy = r.y - hook.y, d = Math.hypot(dx, dy), s = HOOK_SPEED * dt;
      if (r.state !== 'solid') hook = null;
      else if (d <= s) {
        if (Math.hypot(hero.x - r.x, hero.y - r.y) <= reach * 1.2) latch(r, api);
        else { hook = null; cooldown = 0.15; api.sfx('sfx-wood-thud-error', { vol: 0.25, max: 300 }); }
      } else { hook.x += dx / d * s; hook.y += dy / d * s; }
    }

    const n = 4;
    for (let i = 0; i < n; i++) step(dt / n);
    if (!hooked && !hero.ground) airT += dt;
    hero.run += dt * 12;

    // rocks: bob, count down their grip, crumble and fall
    for (const r of rocks) {
      if (r.state === 'solid') {
        if (r.move) {
          const o = Math.sin(api.time * r.move.w + r.move.ph) * r.move.a;
          if (r.move.side) r.x = r.bx + o; else r.y = r.by + o;
        }
        if (r.used) { r.grip -= dt; if (r.grip <= 0) crumble(r, api); }
      } else { r.vy += G * 0.7 * dt; r.y += r.vy * dt; r.rot += dt * 1.6; }
    }
    rocks = rocks.filter(r => r.x > cam.x - 300 && r.y < cam.y + H + 400);

    // pickups along the swing arcs (the magnet pulls them in)
    for (const p of pickups) {
      if (p.taken) continue;
      const d = Math.hypot(p.x - hero.x, p.y - hero.y);
      if (magLvl > 0 && d < magR * 2.4) { p.x += (hero.x - p.x) / d * 520 * dt; p.y += (hero.y - p.y) / d * 520 * dt; }
      if (d < magR) {
        p.taken = true;
        api.addCoins(p.gem ? 3 : 1);
        style += p.gem ? 30 : 5;
        api.sfx(p.gem ? 'crystal-ping-1' : 'item-pickup', { vol: p.gem ? 0.5 : 0.4, rate: p.gem ? 1.2 : 1 });
        api.fx(p.gem ? 'cfxr2-pickup-magic-stars' : 'cfxr2-pickup-magic-star', p.x - cam.x, p.y - cam.y, p.gem ? 130 : 80);
        cel.burst(fx, p.x, p.y, 6, p.gem ? ['#7df9ff', '#ffffff', '#c77dff'] : ['#ffd23f', '#ffffff'], { max: 160 });
        if (p.gem) pop(p.x, p.y - 20, { en: '+3', tr: '+3' }, '#7df9ff', 24);
      }
    }
    pickups = pickups.filter(p => !p.taken && p.x > cam.x - 100);

    // chasms cleared
    for (const c of chasms) {
      if (!c.done && hero.x > c.x1 + 40 && !dying) {
        c.done = true;
        const pts = Math.floor(100 * styleK);
        style += pts; api.addCoins(2);
        msg = { t: 1.4, text: { en: `CHASM CLEARED! +${pts}`, tr: `UÇURUM GEÇİLDİ! +${pts}` }, color: '#ffe14d' };
        api.sfx('trailer-whoosh-epic', { vol: 0.4, max: 1600 });
        api.fx('cfxr3-hit-magical-stars-rainbow', hero.x - cam.x, hero.y - cam.y, 200);
      }
    }
    chasms = chasms.filter(c => c.x1 > cam.x - 200);

    // the abyss: a safety balloon or the end
    if (!dying && hero.y > SAVE_Y && balloons > 0) {
      balloons--; balloonT = 1.4; hooked = null; hook = null; combo = 0; airT = 0;
      hero.vy = -1050; hero.vx = Math.max(hero.vx, 380);
      msg = { t: 1.5, text: { en: 'SAFETY BALLOON!', tr: 'KURTARMA BALONU!' }, color: '#ff8fb1' };
      api.sfx('sfx-shield-block', { vol: 0.55 });
      api.sfx('magic-chimes', { vol: 0.4, max: 1600 });
      api.fx('cfxr2-pickup-heart', hero.x - cam.x, Math.min(H - 40, hero.y - cam.y), 170);
      api.fx('cfxr-magic-poof', hero.x - cam.x, Math.min(H - 60, hero.y - cam.y - 50), 150);
      cel.burst(fx, hero.x, hero.y, 18, ['#ff5d8f', '#ffffff', '#ffd23f'], { max: 260 });
      shakeT = 0.25;
    }
    if (!dying && hero.y > DEATH_Y) {
      dying = 0.9; hooked = null; hook = null;
      msg = { t: 2, text: { en: 'INTO THE ABYSS!', tr: 'UÇURUMA DÜŞTÜN!' }, color: '#ff6b5e' };
      api.sfx('trailer-woosh', { vol: 0.5, rate: 0.6 });
      api.sfx('sfx-player-hurt', { vol: 0.5 });
      api.fx('cfxr3-hit-misc-f-smoke', hero.x - cam.x, H - 40, 240);
      shakeT = 0.35;
    }
    if (dying) { dying -= dt; if (dying <= 0) { api.end(); return; } }
    balloonT = Math.max(0, balloonT - dt);

    // score: distance plus style
    if (!dying) maxX = Math.max(maxX, hero.x);
    api.setScore(Math.floor((maxX - START_X) / 8) + style);
    if (meters() >= nextMile) {
      api.addCoins(2);
      pop(hero.x, hero.y - 60, { en: `${nextMile} m!`, tr: `${nextMile} m!` }, '#ffffff', 34);
      api.sfx('ui-ping', { vol: 0.4 });
      nextMile += 100;
    }
    gen();

    // camera: smooth, looks ahead in the direction of travel, rises when you fly high
    if (!dying) {
      const tx = hero.x - 300 + clamp(hero.vx * 0.25, -120, 200), ty = clamp(hero.y - 330, -700, 0);
      cam.x += (tx - cam.x) * Math.min(1, dt * 4);
      cam.y += (ty - cam.y) * Math.min(1, dt * 3);
    }
    // scarf trails behind
    scarf[0].x = hero.x; scarf[0].y = hero.y - 12;
    for (let i = 1; i < scarf.length; i++) {
      const a = scarf[i], b = scarf[i - 1];
      a.x += (b.x - a.x) * 0.45 - 1.5; a.y += (b.y - a.y) * 0.45 + 0.6;
    }
    hero.rot = hooked ? Math.atan2(hooked.y - hero.y, hooked.x - hero.x) + Math.PI / 2
      : hero.ground ? 0 : clamp(hero.vx * 0.0005, -0.5, 0.5) + clamp(hero.vy * 0.0004, -0.4, 0.4);
    shakeT = Math.max(0, shakeT - dt);
    if (msg) { msg.t -= dt; if (msg.t <= 0) msg = null; }
    for (const p of pops) { p.t -= dt; p.y -= 40 * dt; }
    pops = pops.filter(p => p.t > 0);
  }

  /* ---------- drawing ---------- */
  const noise = (x, s) => Math.sin(x * 0.011 + s) * 38 + Math.sin(x * 0.027 + s * 2.1) * 20 + Math.sin(x * 0.0053 + s * 0.7) * 55;

  function drawBackground(ctx, api) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#4a2d7a'); g.addColorStop(0.55, '#e0607e'); g.addColorStop(1, '#ffb36b');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // sun
    const sy = 330 - cam.y * 0.05;
    cel.circle(ctx, 700, sy, 92, '#ffe08a', { line: 0, depth: 14, shade: '#ffc56b' });
    ctx.save(); ctx.globalAlpha = 0.25; cel.circle(ctx, 700, sy, 124, '#fff2c0', { line: 0, depth: 0 }); ctx.restore();
    // clouds
    for (let i = 0; i < 4; i++) {
      const x = ((i * 330 - cam.x * 0.08) % (W + 400) + W + 400) % (W + 400) - 200;
      cel.cloud(ctx, x, 90 + i * 37 - cam.y * 0.1, 0.55 + (i % 2) * 0.2, '#ffd9e0');
    }
    // far mesas (flat-topped, stepped)
    layer(ctx, 0.12, '#9a4f86', 330, 1.3, true);
    // mid canyon spires
    layer(ctx, 0.4, '#b9583f', 420, 4.1, false);
    // floating dust
    ctx.save(); ctx.fillStyle = '#fff3d6';
    for (const d of dust) {
      const x = ((d.x - cam.x * d.s) % W + W) % W, y = ((d.y - cam.y * d.s + Math.sin(api.time + d.ph) * 10) % H + H) % H;
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(api.time * 2 + d.ph);
      ctx.beginPath(); ctx.arc(x, y, d.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function layer(ctx, par, color, base, seed, flat) {
    const ox = cam.x * par, oy = -cam.y * par * 0.6;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(-10, H + 10);
    for (let x = -10; x <= W + 30; x += flat ? 20 : 26) {
      let h = noise(x + ox, seed);
      if (flat) h = Math.round(h / 34) * 34;
      else h += Math.abs(Math.sin((x + ox) * 0.05 + seed)) * 40;
      ctx.lineTo(x, base - h + oy);
    }
    ctx.lineTo(W + 30, H + 10); ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = AG.INK; ctx.stroke();
    // a lighter rim for the cel look
    ctx.clip();
    ctx.translate(-5, -5); ctx.fillStyle = cel.shade(color, 0.8);
    ctx.beginPath(); ctx.moveTo(-10, H + 10);
    for (let x = -10; x <= W + 30; x += flat ? 20 : 26) {
      let h = noise(x + ox + 30, seed);
      if (flat) h = Math.round(h / 34) * 34; else h += Math.abs(Math.sin((x + ox + 30) * 0.05 + seed)) * 40;
      ctx.lineTo(x, base - h + oy + 40);
    }
    ctx.lineTo(W + 30, H + 10); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawAbyss(ctx, api) {
    const top = 560 - cam.y;
    if (top > H + 20) return;
    const g = ctx.createLinearGradient(0, top - 70, 0, top + 90);
    g.addColorStop(0, 'rgba(42,16,48,0)'); g.addColorStop(0.45, 'rgba(42,16,48,0.85)'); g.addColorStop(1, '#1a0a20');
    ctx.fillStyle = g; ctx.fillRect(0, top - 70, W, H - top + 90);
    // jagged rocks at the bottom of the canyon
    ctx.save();
    ctx.beginPath(); ctx.moveTo(-10, H + 20);
    for (let x = -10; x <= W + 40; x += 36) {
      const wx = x + cam.x, i = Math.floor(wx / 36);
      ctx.lineTo(x, top + 22 + ((i * 7919) % 5) * 9 - ((i % 2) ? 26 : 0));
    }
    ctx.lineTo(W + 40, H + 20); ctx.closePath();
    ctx.fillStyle = '#2b1236'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#120612'; ctx.stroke();
    ctx.restore();
    // mist wisps
    ctx.save(); ctx.globalAlpha = 0.28; ctx.fillStyle = '#c9a3ff';
    for (let i = 0; i < 6; i++) {
      const x = ((i * 210 - cam.x * 0.7 + api.time * 30 * (i % 2 ? 1 : -1)) % (W + 300) + W + 300) % (W + 300) - 150;
      ctx.beginPath(); ctx.ellipse(x, top + 40 + (i % 3) * 14, 120, 16, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function rockPath(r) {
    return c => {
      c.moveTo(r.pts[0][0], r.pts[0][1]);
      for (let i = 1; i < r.pts.length; i++) c.lineTo(r.pts[i][0], r.pts[i][1]);
      c.closePath();
    };
  }

  function drawRock(ctx, r, api, tgt, next) {
    const frac = r.used ? clamp(r.grip / r.gripMax, 0, 1) : 1;
    const shake = r.used && r.state === 'solid' ? (1 - frac) * 4 : 0;
    ctx.save();
    ctx.translate(r.x + rand(-shake, shake), r.y + rand(-shake, shake));
    if (r.state === 'falling') { ctx.rotate(r.rot); ctx.globalAlpha = clamp(1 - r.vy / 1400, 0.2, 1); }
    cel.shape(ctx, rockPath(r), r.used ? '#a9603c' : '#c46e43', { line: 5, depth: 9, shade: '#86452b' });
    // grass cap
    cel.shape(ctx, c => { c.moveTo(-r.r, -0.15 * r.r); c.quadraticCurveTo(-0.6 * r.r, -0.62 * r.r, 0, -0.56 * r.r); c.quadraticCurveTo(0.7 * r.r, -0.6 * r.r, r.r * 1.05, -0.1 * r.r); c.quadraticCurveTo(0, -0.22 * r.r, -r.r, -0.15 * r.r); c.closePath(); }, '#8fd14f', { line: 4, depth: 4, shade: '#5fa83a' });
    for (const t of r.tufts) cel.poly(ctx, [[t - 5, -0.48 * r.r], [t, -0.75 * r.r], [t + 5, -0.48 * r.r]], '#a7e35f', { line: 3, depth: 0 });
    // stripes in the rock
    ctx.save(); ctx.strokeStyle = 'rgba(255,220,170,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-0.6 * r.r, 0.15 * r.r); ctx.lineTo(0.6 * r.r, 0.2 * r.r); ctx.moveTo(-0.3 * r.r, 0.5 * r.r); ctx.lineTo(0.35 * r.r, 0.55 * r.r); ctx.stroke(); ctx.restore();
    // cracks grow as the grip runs out
    if (r.used) {
      const show = Math.ceil((1 - frac) * 4.2);
      ctx.save(); ctx.strokeStyle = AG.INK; ctx.lineWidth = 3; ctx.lineJoin = 'round';
      for (let i = 0; i < Math.min(show, r.cracks.length); i++) {
        const c = r.cracks[i]; ctx.beginPath(); ctx.moveTo(c[0][0], c[0][1]); for (let j = 1; j < c.length; j++) ctx.lineTo(c[j][0], c[j][1]); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
    if (r.state !== 'solid') return;
    // grip timer ring on the rock you hang from
    if (r === hooked) {
      const col = frac > 0.5 ? '#5de2a5' : frac > 0.25 ? '#ffd23f' : '#ff5a5a';
      ctx.save(); ctx.lineCap = 'round';
      ctx.strokeStyle = AG.INK; ctx.lineWidth = 11; ctx.beginPath(); ctx.arc(r.x, r.y, r.r + 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.stroke();
      ctx.restore();
    }
    // the rock the hook will grab: a bright pulsing ring, so touch players know what they will get
    if (r === tgt || r === next) {
      const main = r === tgt, pulse = Math.sin(api.time * 9) * 4;
      ctx.save();
      ctx.globalAlpha = main ? 1 : 0.55;
      ctx.lineWidth = main ? 10 : 7; ctx.strokeStyle = AG.INK;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r + 24 + pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = main ? 5 : 3.5; ctx.strokeStyle = main ? '#ffe14d' : '#ffffff';
      ctx.setLineDash([14, 9]); ctx.lineDashOffset = -api.time * 40; ctx.stroke();
      ctx.restore();
      if (main) {
        const y = r.y - r.r - 46 + Math.sin(api.time * 6) * 5;
        cel.poly(ctx, [[r.x - 13, y - 10], [r.x + 13, y - 10], [r.x, y + 8]], '#ffe14d', { line: 4, depth: 3 });
      }
    }
  }

  function drawPickup(ctx, p, api) {
    const y = p.y + Math.sin(api.time * 3 + p.bob) * 5;
    if (p.gem) {
      ctx.save(); ctx.translate(p.x, y); ctx.rotate(Math.sin(api.time * 2 + p.bob) * 0.2);
      cel.poly(ctx, [[0, -16], [13, -4], [0, 16], [-13, -4]], '#5ee7ff', { line: 4, depth: 5, shade: '#2fa8d8' });
      cel.poly(ctx, [[0, -16], [5, -4], [0, 16], [-5, -4]], '#c9f9ff', { line: 0, depth: 0 });
      ctx.restore();
    } else {
      const sx = Math.abs(Math.cos(api.time * 3 + p.bob));
      ctx.save(); ctx.translate(p.x, y); ctx.scale(Math.max(0.25, sx), 1);
      cel.circle(ctx, 0, 0, 11, '#ffd23f', { line: 4, depth: 4, shade: '#e0a400' });
      cel.circle(ctx, 0, 0, 5, '#ffe680', { line: 2, depth: 0 });
      ctx.restore();
    }
  }

  function drawHero(ctx, api) {
    // scarf
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(scarf[0].x, scarf[0].y); for (const s of scarf) ctx.lineTo(s.x, s.y);
    ctx.strokeStyle = AG.INK; ctx.lineWidth = 14; ctx.stroke();
    ctx.strokeStyle = '#ff4d5e'; ctx.lineWidth = 7; ctx.stroke();
    ctx.restore();
    // safety balloon pulling you up
    if (balloonT > 0) {
      const bx = hero.x + 6, by = hero.y - 92;
      ctx.save(); ctx.strokeStyle = AG.INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(hero.x, hero.y - 20); ctx.quadraticCurveTo(bx - 10, by + 40, bx, by + 34); ctx.stroke(); ctx.restore();
      cel.ellipse(ctx, bx, by, 28, 34, 0, '#ff5d8f', { line: 5, depth: 8 });
      cel.poly(ctx, [[bx - 6, by + 40], [bx + 6, by + 40], [bx, by + 32]], '#ff5d8f', { line: 3, depth: 0 });
      cel.gloss(ctx, bx - 10, by - 12, 7, 11, 0.7);
    }
    ctx.save(); ctx.translate(hero.x, hero.y); ctx.rotate(hero.rot);
    const legSwing = hero.ground ? Math.sin(hero.run) * 6 : hooked ? 3 : -4;
    cel.rect(ctx, -9 + legSwing * 0.5, 8, 8, 14, '#3a2b4c', { line: 3, depth: 0 }, 3);
    cel.rect(ctx, 2 - legSwing * 0.5, 8, 8, 14, '#3a2b4c', { line: 3, depth: 0 }, 3);
    // arm holding the rope (straight up toward the rock) or swinging
    if (hooked || hook) cel.line(ctx, 4, -2, 2, -28, '#ffcf9e', 5);
    else cel.line(ctx, 6, 0, 16, 8 + Math.sin(hero.run) * 4, '#ffcf9e', 5);
    cel.rect(ctx, -12, -8, 24, 20, '#2d9cdb', { line: 4, depth: 5 }, 8);       // tunic
    cel.rect(ctx, -12, 3, 24, 5, '#8b5a2b', { line: 0, depth: 0 });             // belt
    cel.circle(ctx, 0, -19, 13, '#ffcf9e', { line: 4, depth: 4, shade: '#e8a878' });   // head
    cel.shape(ctx, c => { c.moveTo(-13, -19); c.arc(0, -19, 13, Math.PI, Math.PI * 2); c.lineTo(13, -22); c.quadraticCurveTo(0, -27, -13, -19); c.closePath(); }, '#6b3e26', { line: 3, depth: 0 });   // hair
    cel.rect(ctx, -13, -24, 26, 6, '#3a2b4c', { line: 0, depth: 0 }, 3);       // goggle strap
    cel.circle(ctx, 5, -21, 6, '#6ec9ff', { line: 3, depth: 0 });               // goggles
    cel.circle(ctx, -5, -21, 6, '#6ec9ff', { line: 3, depth: 0 });
    cel.gloss(ctx, 3, -23, 2.5, 1.5, 0.9);
    ctx.save(); ctx.strokeStyle = AG.INK; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(1, -12, 4, 0.2, Math.PI - 0.2); ctx.stroke(); ctx.restore();
    ctx.restore();
  }

  function drawRope(ctx) {
    let ex = null, ey = null;
    if (hooked) { ex = hooked.x; ey = hooked.y; } else if (hook) { ex = hook.x; ey = hook.y; }
    if (ex === null) return;
    const hx = hero.x + Math.sin(hero.rot) * 26, hy = hero.y - Math.cos(hero.rot) * 26;
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = AG.INK; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = '#e0a060'; ctx.lineWidth = 4; ctx.stroke();
    ctx.restore();
    // the claw
    const a = Math.atan2(ey - hy, ex - hx);
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
    cel.poly(ctx, [[-6, -7], [10, -12], [4, 0], [10, 12], [-6, 7]], '#c7d0e0', { line: 3, depth: 3 });
    ctx.restore();
  }

  function draw(ctx, api) {
    if (!hero) return;
    drawBackground(ctx, api);
    const sh = shakeT > 0 ? shakeT * 26 : 0;
    ctx.save();
    ctx.translate(-cam.x + rand(-sh, sh), -cam.y + rand(-sh, sh));
    // start ledge
    if (LEDGE_END - cam.x > -40) {
      cel.shape(ctx, c => { c.moveTo(-600, LEDGE_Y + 22); c.lineTo(LEDGE_END + 10, LEDGE_Y + 22); c.lineTo(LEDGE_END - 20, LEDGE_Y + 90); c.lineTo(LEDGE_END - 50, 700); c.lineTo(-600, 700); c.closePath(); }, '#c46e43', { line: 5, depth: 12, shade: '#86452b' });
      cel.rect(ctx, -600, LEDGE_Y + 12, LEDGE_END + 620, 16, '#8fd14f', { line: 4, depth: 4, shade: '#5fa83a' }, 6);
      cel.rect(ctx, 40, LEDGE_Y - 46, 70, 40, '#f2c27b', { line: 4, depth: 5 }, 6);
      cel.text(ctx, '→', 75, LEDGE_Y - 26, 30, '#ffffff', { line: 5 });
      cel.rect(ctx, 70, LEDGE_Y - 8, 10, 22, '#8b5a2b', { line: 3, depth: 0 });
    }
    // chasm warnings
    for (const c of chasms) {
      if (c.done) continue;
      const mx = (c.x0 + c.x1) / 2, y = 470 + Math.sin(api.time * 4) * 4;
      cel.rect(ctx, mx - 78, y - 22, 156, 44, '#ffd23f', { line: 4, depth: 5 }, 10);
      cel.text(ctx, api.t({ en: '⚠ CHASM', tr: '⚠ UÇURUM' }), mx, y, 22, '#ff5a3a', { line: 4 });
    }
    for (const p of pickups) if (p.x > cam.x - 30 && p.x < cam.x + W + 30) drawPickup(ctx, p, api);
    const tgt = !hooked && !hook && !dying ? target(null) : null;
    const next = hooked ? target(hooked) : null;
    for (const r of rocks) if (r.x > cam.x - 80 && r.x < cam.x + W + 80) drawRock(ctx, r, api, tgt, next);
    // aim line to the target
    if (tgt && api.state === 'playing') {
      ctx.save(); ctx.fillStyle = 'rgba(255,240,150,0.85)';
      const dx = tgt.x - hero.x, dy = tgt.y - hero.y, d = Math.hypot(dx, dy), n = Math.floor(d / 22);
      for (let i = 1; i < n; i++) { ctx.beginPath(); ctx.arc(hero.x + dx * i / n, hero.y + dy * i / n, 3.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    } else if (!hooked && !hook && !dying && api.state === 'playing' && !hero.ground) {
      // nothing in reach: show how far the rope goes
      ctx.save(); ctx.globalAlpha = 0.35; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.setLineDash([8, 10]);
      ctx.beginPath(); ctx.arc(hero.x, hero.y, reach, -Math.PI * 0.95, 0.15); ctx.stroke(); ctx.restore();
    }
    drawRope(ctx);
    // speed lines
    const sp = Math.hypot(hero.vx, hero.vy);
    if (sp > 850 && !hero.ground) {
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      const ux = hero.vx / sp, uy = hero.vy / sp;
      for (let i = 0; i < 4; i++) {
        const o = (i - 1.5) * 12, sx = hero.x - ux * (34 + i * 6) - uy * o, sy = hero.y - uy * (34 + i * 6) + ux * o;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - ux * 40, sy - uy * 40); ctx.stroke();
      }
      ctx.restore();
    }
    drawHero(ctx, api);
    // well-timed release window: the hero sparkles
    if (hooked && hero.x > hooked.x + 15 && hero.vx > 150 && hero.vy < -80) cel.star(ctx, hero.x + 24, hero.y - 30, 11, 5, 4, '#ffe14d', { line: 3, depth: 0 }, api.time * 6);
    cel.particles(ctx, fx, 1 / 60);
    ctx.restore();
    for (const p of pops) {   // popups stay on screen even when the camera runs ahead
      ctx.save(); ctx.globalAlpha = clamp(p.t * 2, 0, 1);
      cel.text(ctx, api.t(p.text), clamp(p.x - cam.x, 150, W - 150), clamp(p.y - cam.y, 110, H - 60), p.size, p.color);
      ctx.restore();
    }
    drawAbyss(ctx, api);

    // danger glow when you are falling toward the abyss
    if (!hooked && !dying && hero.y - cam.y > 430 && api.state === 'playing' && !hero.ground) {
      const a = clamp((hero.y - cam.y - 430) / 150, 0, 1) * (0.55 + 0.25 * Math.sin(api.time * 14));
      const g = ctx.createLinearGradient(0, H - 160, 0, H);
      g.addColorStop(0, 'rgba(255,60,60,0)'); g.addColorStop(1, `rgba(255,60,60,${a})`);
      ctx.fillStyle = g; ctx.fillRect(0, H - 160, W, 160);
    }

    if (api.state === 'menu') return;
    // HUD: distance, combo, balloons
    cel.text(ctx, `${meters()} m`, W / 2, 40, 36, '#ffffff');
    if (combo > 1) cel.text(ctx, api.t({ en: `COMBO x${combo}`, tr: `KOMBO x${combo}` }), W / 2, 80, 26, '#ffe14d');
    for (let i = 0; i < balloons; i++) {
      const bx = W - 40 - i * 46, by = 38;
      cel.ellipse(ctx, bx, by, 15, 18, 0, '#ff5d8f', { line: 4, depth: 4 });
      cel.line(ctx, bx, by + 18, bx + 2, by + 32, '#ffffff', 1);
    }
    // first-run hints
    if (latches === 0 && !dying) {
      const touch = api.pointer.type !== 'mouse';
      const txt = touch ? { en: 'Hold your finger down to hook the glowing rock!', tr: 'Parlayan kayaya kanca atmak için parmağını basılı tut!' }
        : { en: 'Hold the mouse button (or Space) to hook the glowing rock!', tr: 'Parlayan kayaya kanca atmak için fareyi (ya da Boşluğu) basılı tut!' };
      cel.text(ctx, api.t(txt), W / 2, 150 + Math.sin(api.time * 4) * 5, 26, '#ffffff');
    } else if (latches === 1 && hooked) {
      cel.text(ctx, api.t({ en: 'Let go on the upswing to fly!', tr: 'Yukarı savrulurken bırak ve uç!' }), W / 2, 150 + Math.sin(api.time * 4) * 5, 28, '#ffe14d');
    }
    if (msg) cel.text(ctx, api.t(msg.text), W / 2, 210 - (1 - Math.min(1, msg.t)) * 26, 46, msg.color);
  }

  AG.create({
    id: 'grapple',
    title: { en: 'Grapple Hook Hero', tr: 'Kanca Kahramanı' },
    help: {
      en: 'Swing across a crumbling canyon! Hold to fire your hook at the glowing rock and swing on the rope, then let go to fly.\nLet go on the upswing for a PERFECT release: more speed and a growing combo. Rocks crumble a moment after you grab them, so keep moving.\nGrab coins and gems along the arcs, leap the big chasms, and never fall into the abyss!',
      tr: 'Ufalanan bir kanyonun üzerinden savrul! Parlayan kayaya kanca atmak için basılı tut, ipte sallan, sonra bırak ve uç.\nYukarı savrulurken bırakırsan MÜKEMMEL bir atılış yaparsın: daha fazla hız ve büyüyen bir kombo. Kayalar tutunduktan kısa süre sonra ufalanır, durma.\nYaylardaki altınları ve mücevherleri topla, büyük uçurumları aş ve sakın boşluğa düşme!'
    },
    controls: {
      en: 'Hold a finger, the mouse button or Space to hook and swing · Release to let go and fly',
      tr: 'Kanca atıp sallanmak için parmağını, fareyi ya da Boşluğu basılı tut · Bırakıp uçmak için parmağını kaldır'
    },
    ambient: ['wind-howling-night', 0.1],
    coinRate: 0.025, mastery: 4500,
    upgrades: [
      { id: 'rope', icon: '🪢', max: 5, cost: 30, name: { en: 'Longer Rope', tr: 'Uzun Halat' }, desc: { en: 'Hook rocks from further away', tr: 'Kayalara daha uzaktan kanca at' } },
      { id: 'grip', icon: '🧤', max: 5, cost: 35, name: { en: 'Iron Grip', tr: 'Demir Pençe' }, desc: { en: 'Rocks hold +0.4 s longer before they crumble', tr: 'Kayalar ufalanmadan önce +0,4 sn daha dayanır' } },
      { id: 'magnet', icon: '🧲', max: 5, cost: 40, name: { en: 'Gem Magnet', tr: 'Mücevher Mıknatısı' }, desc: { en: 'Pull in coins from further away, +10% style points', tr: 'Altınları daha uzaktan çek, +%10 stil puanı' } },
      { id: 'balloon', icon: '🎈', max: 2, cost: 80, grow: 2.2, name: { en: 'Safety Balloon', tr: 'Kurtarma Balonu' }, desc: { en: 'Lifts you out of the abyss once per level', tr: 'Seviye başına bir kez seni uçurumdan çıkarır' } }
    ],
    init, reset, update, draw, down
  });
})();
