/* Lava Floor Jumper / Lav Zemini Zıplayışı
   A vertical climber in a volcano: hop up floating stone pillars while the lava rises from below.
   Tap the left or right half of the screen to hop to the pillar marked on that side (the marker and the dotted arc
   show exactly where you will land). Every pillar sinks once you stand on it; jetpacks fly you up for a moment;
   cracked pillars, fire spouts and falling rocks join in as you climb, and the lava keeps speeding up. */
(function () {
  const { W, H, cel, rand, clamp, pick, lerp } = AG;
  const INK = AG.INK;
  const FOOT = 350;                                   // screen y of the player's feet when the camera has settled
  const HOP_T = 0.34, BASE_REACH = 150, REACH_X = 330, DROP = 90, JET_V = 560;
  const CAP = 16, SHAFT = 30;                         // pillar cap and shaft height (px)
  const VENT_CYCLE = 3.8, VENT_IDLE = 2.2, VENT_WARN = 0.9;
  const SIDE = { L: '#4cc9f0', R: '#ff6fb5' }, DANGER = '#ff3b3b';
  const L = {
    tapL: { en: 'TAP LEFT', tr: 'SOLA DOKUN' }, tapR: { en: 'TAP RIGHT', tr: 'SAĞA DOKUN' },
    clickL: { en: 'CLICK LEFT', tr: 'SOLA TIKLA' }, clickR: { en: 'CLICK RIGHT', tr: 'SAĞA TIKLA' },
    hint: { en: 'Hop to the marked pillar on that side!', tr: 'O taraftaki işaretli sütuna zıpla!' },
    hint2: { en: 'Pillars sink once you stand on them!', tr: 'Bastığın sütunlar batmaya başlar!' },
    gem: { en: '+5 GEM!', tr: '+5 MÜCEVHER!' },
    jet: { en: 'JETPACK!', tr: 'JETPAK!' },
    streak: n => ({ en: `HOT STREAK x${n}!`, tr: `ATEŞLİ SERİ x${n}!` }),
    streakHud: n => ({ en: `STREAK x${n}`, tr: `SERİ x${n}` }),
    close: { en: 'CLOSE CALL!', tr: 'KIL PAYI!' },
    shield: { en: 'HEAT SHIELD!', tr: 'ISI KALKANI!' },
    lava: { en: 'LAVA', tr: 'LAV' },
    cracked: { en: 'CRACKED PILLARS!', tr: 'ÇATLAK SÜTUNLAR!' },
    cracked2: { en: 'They sink fast', tr: 'Hızlı batarlar' },
    fire: { en: 'FIRE SPOUTS!', tr: 'ATEŞ FIŞKIRIKLARI!' },
    fire2: { en: 'Red marker = it will erupt', tr: 'Kırmızı işaret = fışkıracak' },
    rocks: { en: 'FALLING ROCKS!', tr: 'DÜŞEN KAYALAR!' },
    rocks2: { en: 'Hop away from the red ring', tr: 'Kırmızı halkadan zıplayıp kaç' },
    melted: { en: 'INTO THE LAVA!', tr: 'LAVA DÜŞTÜN!' },
    burnt: { en: 'TOASTED!', tr: 'KAVRULDUN!' },
    crushed: { en: 'BONK! A ROCK!', tr: 'BONK! KAYA!' }
  };

  let A, lavaLoop, jetLoop, beatLoop, stars, embers;
  let lavaK = 1, reach = BASE_REACH, jetDur = 2, magR = 0, coinP = 0.3, shields = 0, shieldMax = 0;   // upgrades
  let p, pillars, pickups, rocks, pops, fx, bubbles, crusts, cam, lava, T, maxY, bonus, rowY, prevRow;
  let nextJet, nextRock, lastMile, streak, shake, flash, tapFx, hops, buffered, tgt, cause, frameDt, closeT;
  let announced, banner, nopeT, idSeq, lastSizzle;

  const sy = y => FOOT - (y - cam);
  const visible = y => { const s = sy(y); return s > -80 && s < H + 80; };
  const pop = (x, y, text, color, size, life) => pops.push({ x, y, text, color: color || '#fff', size: size || 26, t: life || 1, max: life || 1 });
  const burst = (x, y, n, colors, o) => cel.burst(fx, x, -y, n, colors, o);   // particles live in flipped world space
  function hash(i, s) {
    let h = Math.imul(i | 0, 374761393) ^ Math.imul(s | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function ventState(q, t) {
    const ph = (t + q.vent) % VENT_CYCLE;
    return ph < VENT_IDLE ? 'idle' : ph < VENT_IDLE + VENT_WARN ? 'warn' : 'erupt';
  }
  const sinkDelay = q => q.start ? 1.8 : q.crack ? 0.22 : 0.7 - 0.35 * clamp(maxY / 12000, 0, 1);

  function init(api) {
    A = api;
    lavaLoop = api.loop('fire-crackling-short', 0);
    jetLoop = api.loop('fire-crackling-short', 0.5);
    beatLoop = api.loop('heartbeat', 0.5);
    stars = Array.from({ length: 60 }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(1.2, 2.8), ph: rand(0, 6) }));
    embers = Array.from({ length: 34 }, () => ({ x: rand(0, W), y: rand(0, H), v: rand(25, 80), r: rand(1.5, 3.5), ph: rand(0, 6) }));
    api.debug = () => ({ p, tgt, lava, pillars, pickups, rocks, shields, T, maxY, bonus, streak, hops, cause });
  }

  function mk(x, top, w) {
    return { id: idSeq++, x, top, w, stood: false, standT: 0, vy: 0, crack: false, vent: null, gone: false,
      seed: rand(0, 1000), lastVent: 'idle', sinking: false, smash: false, start: false };
  }

  function reset(api) {
    // Rule 2: every upgrade is read here, once per run
    const cool = api.lvl('cool'), boots = api.lvl('boots'), mag = api.lvl('magnet');
    lavaK = 1 - 0.07 * cool;
    reach = BASE_REACH + 22 * boots;
    jetDur = 2.0 + 0.5 * boots;
    magR = mag ? 70 + 45 * mag : 0;
    coinP = 0.11 + 0.05 * mag;
    shields = shieldMax = api.lvl('shield');
    pillars = []; pickups = []; rocks = []; pops = []; fx = []; bubbles = []; idSeq = 0;
    crusts = Array.from({ length: 8 }, () => ({ x: rand(0, W), d: rand(36, 170), w: rand(28, 70), v: rand(-16, 16) }));
    const base = mk(480, 0, 240); base.start = true;
    pillars.push(base);
    prevRow = [base]; rowY = 0; maxY = 0;
    nextJet = 420; nextRock = 2; lastMile = 0;
    while (rowY < 1500) genRow();
    p = { x: 480, y: 0, mode: 'stand', on: base, hop: null, face: 1, sq: 0, jetT: 0, jetStart: 0, inv: 0, landT: -9, shieldFly: false, dvy: 0 };
    cam = 0; lava = { y: -260 - 30 * cool, v: 0 };
    T = 0; bonus = 0; streak = 0; shake = 0; flash = 0; tapFx = null; hops = 0; buffered = null; tgt = { L: null, R: null };
    cause = ''; frameDt = 0; closeT = -9; announced = {}; banner = null; nopeT = { L: 0, R: 0 }; lastSizzle = 0;
    computeTargets();
  }

  /* one row of pillars above the last; every pillar of the row below can reach one of them with a level-0 hop */
  function genRow() {
    const diff = clamp(rowY / 12000, 0, 1);
    const y = rowY + rand(72, 100) + diff * rand(8, 28);
    const r = Math.random();
    const n = r < 0.3 * (1 - diff) ? 3 : r < 0.3 * (1 - diff) + 0.15 + 0.3 * diff ? 1 : 2;
    const wMin = 86 - 16 * diff, wMax = 120 - 22 * diff;
    const reachable = (a, b) => { const dx = Math.abs(b.x - a.x); return dx >= 40 && dx <= REACH_X - 30 && b.top - a.top <= BASE_REACH - 16; };
    const clear = (x, w, top, row) => !row.some(q => Math.abs(q.x - x) < (q.w + w) / 2 + 70) &&
      !pillars.some(q => !q.gone && q.top < top && q.top > top - 150 && Math.abs(q.x - x) < (q.w + w) / 2 + 26);
    let best = null;
    for (let tries = 0; tries < 60 && !best; tries++) {
      const row = [];
      for (let i = 0; i < n * 3 && row.length < n; i++) {
        const w = rand(wMin, wMax), x = rand(64 + w / 2, 876 - w / 2), top = y + rand(-14, 14);
        if (clear(x, w, top, row)) row.push({ x, w, top });
      }
      if (row.length && prevRow.every(a => row.some(b => reachable(a, b)))) best = row;
    }
    if (!best) {   // rare fallback: give every pillar below its own way up
      best = [];
      for (const a of prevRow) {
        if (best.some(b => reachable(a, b))) continue;
        for (const dir of Math.random() < 0.5 ? [1, -1] : [-1, 1]) {
          const w = wMin, x = a.x + dir * 170;
          if (x - w / 2 < 64 || x + w / 2 > 876 || best.some(q => Math.abs(q.x - x) < (q.w + w) / 2 + 20)) continue;
          best.push({ x, w, top: y }); break;
        }
      }
      if (!best.length) best.push({ x: 480, w: wMin, top: y });
    }
    const made = best.map(b => mk(b.x, b.top, b.w));
    const m = y / 10;
    for (const q of made) if (m > 60 && Math.random() < 0.1 + 0.14 * diff) q.crack = true;
    if (m > 120 && made.length >= 2 && Math.random() < 0.22 + 0.2 * diff) { const q = pick(made); q.vent = rand(0, VENT_CYCLE); q.crack = false; }
    if (y > nextJet) {
      const c = made.filter(q => q.vent == null);
      if (c.length) { const q = pick(c); q.hasJet = true; pickups.push({ kind: 'jet', q, x: q.x, y: q.top + 30, bob: rand(0, 6) }); nextJet = y + rand(2300, 3300); }
    }
    for (const q of made) {
      if (q.hasJet || q.vent != null || Math.random() > coinP) continue;
      pickups.push({ kind: Math.random() < 0.1 ? 'gem' : 'coin', q, x: q.x, y: q.top + 30, bob: rand(0, 6) });
    }
    pillars.push(...made);
    prevRow = made; rowY = y;
  }

  /* the pillar a new hop starts from: the one you stand on, or the one you are hopping to */
  const baseOf = () => p.mode === 'hop' ? p.hop.tgt : p.mode === 'stand' ? p.on : null;
  /* each side's target: the highest pillar on that side within hop reach (shown with a marker and a dotted arc) */
  function computeTargets() {
    tgt.L = tgt.R = null;
    const b = baseOf();
    if (!b) return;
    for (const q of pillars) {
      if (q === b || q.gone || q.top < lava.y + 10) continue;
      const dx = q.x - b.x, dy = q.top - b.top;
      if (Math.abs(dx) < 24 || Math.abs(dx) > REACH_X || dy > reach || dy < -DROP) continue;
      const s = dx < 0 ? 'L' : 'R', c = tgt[s];
      if (!c || q.top > c.top + 6 || (Math.abs(q.top - c.top) <= 6 && Math.abs(dx) < Math.abs(c.x - b.x))) tgt[s] = q;
    }
  }
  const hopDur = (b, q) => HOP_T + Math.abs(q.x - b.x) / 3000;
  const hopArc = (b, q) => 46 + Math.max(0, q.top - b.top) * 0.35;
  function danger(q, eta) {
    return (q.vent != null && ventState(q, T + eta) !== 'idle') || rocks.some(r => r.q === q && !r.done);
  }

  function hop(side) {
    if (p.mode === 'hop') { buffered = side; return; }
    if (p.mode !== 'stand') return;
    const q = tgt[side];
    if (!q) { nopeT[side] = 0.4; A.sfx('sfx-wood-thud-error', { vol: 0.25, max: 400 }); return; }
    streak = T - p.landT < 0.5 ? streak + 1 : 1;
    if (streak % 10 === 0) {
      A.addCoins(1); bonus += 10;
      pop(p.x, p.y + 100, A.t(L.streak(streak)), '#ffd23f', 30, 1.2);
      A.sfx('magic-chimes', { vol: 0.4, max: 1200 });
      A.fx('cfxr2-pickup-magic-stars', p.x, sy(p.y) - 60, 150);
    }
    const b = p.on;
    startHop(q, hopDur(b, q), hopArc(b, q));
    hops++;
    A.sfx('trailer-woosh-quick', { vol: 0.22, rate: 1.25, max: 500 });
    burst(p.x, p.y, 6, ['#e6dcf2', '#9c8fae'], { max: 120, g: -400, rmax: 5 });
  }
  function startHop(q, dur, arc, extra) {
    p.hop = Object.assign({ x0: p.x, y0: p.y, tgt: q, t: 0, dur, arc }, extra || {});
    p.mode = 'hop'; p.on = null; p.sq = -0.3;
    if (Math.abs(q.x - p.x) > 4) p.face = q.x < p.x ? -1 : 1;
  }

  function land(q) {
    p.mode = 'stand'; p.on = q; p.x = q.x; p.y = q.top; p.hop = null; p.landT = T; p.sq = 0.4;
    if (!q.stood) { q.stood = true; q.standT = T; }
    A.sfx('footsteps-stone', { vol: 0.4, max: 260, rate: rand(0.95, 1.15), voices: 3 });
    burst(q.x, q.top, 8, ['#e6dcf2', '#b8aac8'], { max: 150, g: -500, rmax: 5 });
    if (q.vent != null && ventState(q, T) === 'erupt') { hurt('fire'); return; }
    if (q.top - lava.y < 80 && T - closeT > 2) {
      closeT = T; bonus += 10;
      pop(q.x, q.top + 110, A.t(L.close), '#ff9f1c', 30, 1.1);
      A.sfx('crystal-ping-1', { vol: 0.4, rate: 1.3 });
    }
    computeTargets();
    if (buffered) { const s = buffered; buffered = null; hop(s); }
  }

  function startJet(shield) {
    p.mode = 'jet'; p.jetT = shield ? 1.0 : jetDur; p.on = null; p.hop = null; p.shieldFly = !!shield; p.jetStart = T; buffered = null;
    if (shield) return;
    const lane = clamp(p.x, 200, 760), n = Math.round(jetDur * 1.5);
    for (let i = 0; i < n; i++) pickups.push({ kind: 'coin', q: null, air: true, x: lane + Math.sin(i * 1.3) * 10, y: p.y + 170 + i * (JET_V * jetDur - 220) / n, bob: rand(0, 6) });
    pop(p.x, p.y + 110, A.t(L.jet), '#7df9ff', 38, 1.3);
    A.sfx('rpg-item-jingle', { vol: 0.5 });
    A.sfx('trailer-whoosh-epic', { vol: 0.35, max: 1400 });
    A.fx('cfxr-lines-poof', p.x, sy(p.y) - 30, 220);
    shake = 5;
  }
  function jetLanding() {
    let best = null, bs = 1e9;
    for (const q of pillars) {
      if (q.gone || q.sinking) continue;
      const dy = p.y - q.top;
      if (dy < 20 || dy > 320 || q.top < lava.y + 80) continue;
      if (q.vent != null && ventState(q, T + 0.5) !== 'idle') continue;
      const s = Math.abs(q.x - p.x) + dy * 0.4;
      if (s < bs) { bs = s; best = q; }
    }
    return best;
  }

  function collect(c) {
    c.dead = true;
    const sx = c.x, s = sy(c.y);
    if (c.kind === 'jet') { bonus += 20; startJet(false); return; }
    if (c.kind === 'gem') {
      A.addCoins(5); bonus += 25;
      pop(c.x, c.y + 30, A.t(L.gem), '#ff7ac8', 30, 1.1);
      A.sfx('magic-wand-glitter', { vol: 0.5, max: 1200 });
      A.fx('cfxr3-hit-magical-stars-rainbow', sx, s, 170);
      burst(c.x, c.y, 12, ['#ff4fa3', '#fff', '#ffd23f'], { max: 220 });
      return;
    }
    A.addCoins(1); bonus += 5;
    pop(c.x, c.y + 26, '+1', '#ffd23f', 24, 0.8);
    A.sfx('item-pickup', { vol: 0.4, rate: rand(1, 1.2), voices: 5 });
    A.fx('cfxr2-pickup-magic-star', sx, s, 90);
    burst(c.x, c.y, 7, ['#ffd23f', '#fff6a8'], { max: 160 });
  }

  function hurt(kind) {
    if (p.mode === 'dead' || p.inv > 0 || p.mode === 'jet') return;
    const s = sy(p.y);
    if (shields > 0) {   // second chance: the heat shield bounces you out and pushes the lava back
      shields--;
      lava.y = Math.min(lava.y - 120, p.y - 230);
      p.inv = 2.2; startJet(true);
      pop(p.x, p.y + 120, A.t(L.shield), '#7df9ff', 42, 1.6);
      A.sfx('sfx-shield-block', { vol: 0.75 });
      A.sfx('magic-smite', { vol: 0.4, max: 1500 });
      A.fx('cfxr3-fire-shield-a', p.x, s - 24, 220);
      A.fx('cfxr-lava-splash', p.x, Math.min(H - 20, s + 10), 240);
      burst(p.x, p.y + 20, 22, ['#7df9ff', '#ffffff', '#4cc9f0'], { max: 320, rmax: 9 });
      shake = 12; flash = 0.5;
      return;
    }
    p.mode = 'dead'; cause = kind; p.deadT = 1.25; p.hop = null; p.on = null; buffered = null;
    shake = 14;
    A.sfx('sfx-player-hurt', { vol: 0.55 });
    if (kind === 'lava') {
      p.dvy = -40;
      A.sfx('splash-3', { vol: 0.6 }); A.sfx('sfx-cooking-sizzle', { vol: 0.5, max: 1500 });
      A.fx('cfxr-lava-splash', p.x, Math.min(H - 20, sy(lava.y) - 20), 280);
      burst(p.x, lava.y + 10, 24, ['#ffd23f', '#ff7a1a', '#ff3b1a'], { min: 120, max: 380, g: 900, rmax: 9 });
    } else if (kind === 'fire') {
      p.dvy = 520;
      A.sfx('trailer-boom', { vol: 0.45, max: 1200 });
      A.fx('cfxr3-fire-explosion-b', p.x, s - 30, 220);
    } else {
      p.dvy = -150;
      A.fx('cfxr3-hit-misc-a', p.x, s - 30, 180);
    }
  }

  function announce(key, a, b) {
    if (announced[key]) return;
    announced[key] = true;
    banner = { a, b, t: 2.6 };
    A.sfx('thunder-far-rolling', { vol: 0.35, max: 1800 });
  }

  function down(x) {
    if (T < 0.15) return;                 // the tap that started the run
    const s = x < W / 2 ? 'L' : 'R';
    tapFx = { s, t: 0.2, x: x, y: A.pointer.y };
    hop(s);
  }
  function keyDown(code) {
    if (code === 'ArrowLeft' || code === 'KeyA') hop('L');
    else if (code === 'ArrowRight' || code === 'KeyD') hop('R');
    else if (code === 'ArrowUp' || code === 'KeyW') {
      const a = tgt.L, b = tgt.R;
      hop(a && (!b || a.top >= b.top) ? 'L' : 'R');
    }
  }

  function update(dt, api) {
    frameDt = dt; T += dt;
    shake = Math.max(0, shake - dt * 30); flash = Math.max(0, flash - dt);
    if (tapFx && (tapFx.t -= dt) <= 0) tapFx = null;
    nopeT.L = Math.max(0, nopeT.L - dt); nopeT.R = Math.max(0, nopeT.R - dt);
    for (const po of pops) po.t -= dt;
    pops = pops.filter(po => po.t > 0);
    if (banner && (banner.t -= dt) <= 0) banner = null;
    while (rowY < Math.max(p.y, maxY) + 1500) genRow();
    const diff = clamp(maxY / 12000, 0, 1);

    // lava: steady at first, faster every second; it catches up when it falls far behind
    const gap = p.y - lava.y;
    const tt = Math.max(0, T - 1.5);
    if (tt > 0) {
      let v = (30 + 0.6 * tt + 0.016 * tt * tt) * lavaK;
      if (gap > 380) v += (gap - 380) * 1.6;
      lava.v = v; lava.y += v * dt;
    }

    // pillars: stood-on ones tremble, then sink; anything under the lava melts away
    for (const q of pillars) {
      if (q.gone) continue;
      if (q.stood) {
        const age = T - q.standT, vmax = (q.crack ? 2 : 1) * (40 + 40 * diff);
        if (age > sinkDelay(q)) {
          if (!q.sinking) {
            q.sinking = true;
            if (visible(q.top)) A.sfx('sfx-pickaxe-stone', { vol: 0.16, max: 400, rate: 0.8, voices: 3 });
          }
          q.vy = Math.min(q.smash ? 460 : vmax, q.vy + (q.smash ? 1000 : vmax * 2.5) * dt);
          q.top -= q.vy * dt;
          if (Math.random() < dt * 14) burst(q.x + rand(-q.w / 2, q.w / 2), q.top - CAP - SHAFT, 1, ['#9c8fae', '#6d5f84'], { min: 10, max: 50, g: 600, rmax: 4 });
        }
      }
      if (q.top < lava.y - 4) {
        q.gone = true;
        if (visible(q.top) && T - lastSizzle > 0.4) {
          lastSizzle = T;
          A.sfx('sfx-cooking-sizzle', { vol: 0.25, max: 800, voices: 2 });
          A.fx('cfxr-smoke-poof', q.x, Math.min(H - 10, sy(lava.y) - 10), 110);
        }
      }
      if (q.vent != null) {
        const s = ventState(q, T);
        if (s !== q.lastVent) {
          q.lastVent = s;
          if (s === 'erupt' && visible(q.top)) {
            A.sfx('trailer-woosh', { vol: 0.28, max: 800, voices: 3 });
            A.fx('cfxr3-hit-fire-a-ground', q.x, sy(q.top) - 20, 130);
          }
        }
      }
    }
    pillars = pillars.filter(q => !q.gone);

    // the player
    if (p.inv > 0) p.inv -= dt;
    p.sq += (0 - p.sq) * Math.min(1, dt * 10);
    if (p.mode === 'stand') {
      p.x = p.on.x; p.y = p.on.top;
      if (p.on.vent != null && ventState(p.on, T) === 'erupt') hurt('fire');
    } else if (p.mode === 'hop') {
      const h = p.hop;
      h.t += dt / h.dur;
      const k = Math.min(1, h.t);
      p.x = lerp(h.x0, h.tgt.x, k); p.y = lerp(h.y0, h.tgt.top, k) + h.arc * 4 * k * (1 - k);
      if (h.t >= 1) land(h.tgt);
    } else if (p.mode === 'jet') {
      p.jetT -= dt;
      const ramp = Math.min(1, 0.35 + (T - p.jetStart) * 3);
      p.y += JET_V * ramp * dt * (p.shieldFly ? 0.8 : 1);
      p.x += (clamp(p.x, 200, 760) - p.x) * Math.min(1, dt * 6);
      if (Math.random() < 0.9) { burst(p.x - p.face * 24 + rand(-5, 5), p.y + 14, 1, ['#ffd23f', '#ff7a2f', '#fff3b0'], { min: 0, max: 40, rmin: 4, rmax: 9 }); fx[fx.length - 1].vy = rand(160, 300); }
      if (p.jetT <= 0) {
        const q = jetLanding();
        if (q) { startHop(q, 0.5, 30, { jet: true }); computeTargets(); } else p.jetT = 0.1;
      }
    } else if (p.mode === 'dead') {
      p.deadT -= dt;
      p.dvy -= 900 * dt;
      p.y = Math.max(lava.y - 30, p.y + p.dvy * dt);
      if (p.deadT <= 0) { api.end(); return; }
    }
    if ((p.mode === 'stand' || p.mode === 'hop') && p.y <= lava.y + 2) hurt('lava');
    if (p.mode === 'stand' || p.mode === 'hop') computeTargets();

    // pickups: coins, gems and jetpacks (the Coin Magnet pulls coins in)
    const cx = p.x, cy = p.y + 24;
    for (const c of pickups) {
      if (c.dead) continue;
      if (c.q) { if (c.q.gone) { c.dead = true; continue; } c.x = c.q.x; c.y = c.q.top + 30; }
      if (p.mode === 'dead') continue;
      const d = Math.hypot(c.x - cx, c.y - cy);
      if (c.kind !== 'jet' && magR && d < magR && !c.pull) { c.pull = true; c.q = null; }
      if (c.pull) { const k = Math.min(1, dt * 12); c.x += (cx - c.x) * k; c.y += (cy - c.y) * k; }
      if (d < (c.kind === 'jet' ? 30 : 36)) collect(c);
    }
    pickups = pickups.filter(c => !c.dead && c.y > lava.y - 40);

    // falling rocks: aimed at the pillar you stand on (or are hopping to), with a red ring as the warning
    if (maxY > 2200) {
      announce('rocks', L.rocks, L.rocks2);
      nextRock -= dt;
      const q = baseOf();
      if (nextRock <= 0 && q && !q.start && visible(q.top) && !rocks.some(r => r.q === q)) {
        nextRock = rand(3.6, 5.8) - 1.6 * diff;
        rocks.push({ q, t: 0, warn: 1.3, dx: rand(-8, 8), done: false, spin: rand(0, 6) });
        A.sfx('sfx-pickaxe-stone', { vol: 0.3, rate: 0.6, max: 700 });
      }
    }
    for (const r of rocks) {
      r.t += dt;
      if (!r.done && r.t >= r.warn) {
        r.done = true;
        const q = r.q;
        q.smash = true; q.stood = true; q.standT = T - 5; q.crack = true;
        if (visible(q.top)) {
          shake = Math.max(shake, 9);
          A.sfx('heavy-impacts', { vol: 0.55, max: 1100 });
          A.fx('cfxr2-ground-hit-alt-debris-lit', q.x, sy(q.top) - 10, 200);
          burst(q.x, q.top + 10, 16, ['#8a6a4a', '#6d5f84', '#ffb347'], { max: 300, g: 800, rmax: 8 });
        }
        if ((p.mode === 'stand' && p.on === q) || (p.mode === 'hop' && p.hop.tgt === q && p.hop.t > 0.6)) hurt('rock');
      }
    }
    rocks = rocks.filter(r => r.t < r.warn + 0.7 && !r.q.gone);

    if (maxY > 600) announce('cracked', L.cracked, L.cracked2);
    if (maxY > 1200) announce('fire', L.fire, L.fire2);

    // score: height climbed + pickups; a coin for every 100 m
    if (p.mode !== 'dead') maxY = Math.max(maxY, p.y);
    api.setScore(Math.floor(maxY / 10) + bonus);
    const mile = Math.floor(maxY / 1000);
    if (mile > lastMile) {
      lastMile = mile;
      api.addCoins(1);
      pop(p.x, p.y + 130, `${mile * 100} m!`, '#ffffff', 40, 1.3);
      api.sfx('crystal-ping-1', { vol: 0.45 });
      api.fx('cfxr2-pickup-magic-stars', W / 2, 40, 160);
    }

    const target = p.mode === 'jet' ? p.y + 70 : p.mode === 'dead' ? cam : Math.max(p.y - 80, Math.min(p.y, lava.y + H - 40 - FOOT));
    cam += (target - cam) * Math.min(1, dt * 5);

    const g2 = p.y - lava.y;
    lavaLoop.set(true, clamp(0.5 - g2 / 900, 0.06, 0.5));
    jetLoop.set(p.mode === 'jet', 0.5);
    beatLoop.set(g2 < 150 && p.mode !== 'dead' && p.mode !== 'jet', 0.55);
  }

  /* ---------- drawing ---------- */
  function drawWall(ctx, par, side, color, rim, seed) {
    const o = cam * par, step = 80;
    const i0 = Math.floor((o - FOOT - 100) / step), i1 = Math.ceil((o + H - FOOT + 100) / step);
    const pts = [];
    for (let i = i0; i <= i1; i++) {
      const wdt = 50 + hash(i, seed) * 80 + (hash(i >> 2, seed + 7) * 50);
      pts.push([side < 0 ? wdt : W - wdt, FOOT + o - i * step]);
    }
    const edge = side < 0 ? -20 : W + 20;
    const poly = [[edge, pts[0][1]], ...pts, [edge, pts[pts.length - 1][1]]];
    cel.poly(ctx, poly, color, { line: 5, depth: 0 });
    ctx.save(); ctx.strokeStyle = rim; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.beginPath(); pts.forEach((q, k) => k ? ctx.lineTo(q[0] - side * 5, q[1]) : ctx.moveTo(q[0] - side * 5, q[1])); ctx.stroke();
    // glowing veins in the rock
    ctx.strokeStyle = 'rgba(255,120,40,0.55)'; ctx.lineWidth = 3;
    for (let k = 0; k < pts.length - 1; k++) {
      const i = i0 + k;
      if (hash(i, seed + 3) > 0.35) continue;
      const x = side < 0 ? pts[k][0] * 0.45 : W - (W - pts[k][0]) * 0.45, y = pts[k][1];
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 10 * side, y - 18); ctx.lineTo(x - 6 * side, y - 34); ctx.lineTo(x + 4 * side, y - 52); ctx.stroke();
    }
    ctx.restore();
  }

  function drawBack(ctx, dt) {
    const alt = clamp(cam / 14000, 0, 1);
    cel.sky(ctx, AG.mixHex('#2a0c2c', '#0d0a26', alt), AG.mixHex('#7c1d14', '#45163f', alt));
    if (alt > 0.25) {
      ctx.save(); ctx.globalAlpha = (alt - 0.25) / 0.75;
      for (const s of stars) cel.star(ctx, s.x, (s.y + cam * 0.03) % H, s.r * 2.2, s.r, 4, '#fff7c2', { line: 0, depth: 0 }, T + s.ph);
      ctx.restore();
    }
    // a distant glow from the volcano's heart
    const g = ctx.createRadialGradient(W / 2, H + 120, 40, W / 2, H + 120, 620);
    g.addColorStop(0, 'rgba(255,120,40,0.35)'); g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    drawWall(ctx, 0.3, -1, '#43163a', 'rgba(255,140,60,0.45)', 11);
    drawWall(ctx, 0.3, 1, '#43163a', 'rgba(255,140,60,0.45)', 23);
    // embers drifting up
    for (const e of embers) {
      e.y -= e.v * dt; e.x += Math.sin(T * 1.7 + e.ph) * 12 * dt;
      if (e.y < -10) { e.y = H + 10; e.x = rand(0, W); }
      ctx.save(); ctx.globalAlpha = 0.55 + 0.45 * Math.sin(T * 6 + e.ph);
      ctx.fillStyle = e.r > 2.6 ? '#ffd23f' : '#ff8a2a';
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    drawWall(ctx, 0.65, -1, '#24091f', 'rgba(255,150,70,0.7)', 5);
    drawWall(ctx, 0.65, 1, '#24091f', 'rgba(255,150,70,0.7)', 9);
    // height signs every 50 m on the left wall
    for (let m = Math.ceil((cam - FOOT) / 500) * 500; m < cam + H; m += 500) {
      if (m <= 0) continue;
      const y = sy(m);
      cel.rect(ctx, 8, y - 15, 70, 30, '#ffd9a8', { line: 3, depth: 4 }, 8);
      cel.text(ctx, `${m / 10} m`, 43, y, 17, '#8a3a12', { line: 3, ink: '#fff6e0' });
    }
  }

  function drawFlame(ctx, x, base, hgt, wdt) {
    const layer = (k, color) => {
      const pts = [], n = 7, hh = hgt * k;
      for (let i = 0; i <= n; i++) { const f = i / n; pts.push([x - wdt * k * (1 - f * 0.85) + Math.sin(T * 22 + f * 5) * 4, base - hh * f]); }
      pts.push([x + Math.sin(T * 30) * 5, base - hh - 10]);
      for (let i = n; i >= 0; i--) { const f = i / n; pts.push([x + wdt * k * (1 - f * 0.85) + Math.sin(T * 19 + f * 6) * 4, base - hh * f]); }
      cel.poly(ctx, pts, color, { line: k > 0.9 ? 4 : 0, depth: 0 });
    };
    layer(1, '#ff5a1a'); layer(0.72, '#ffa62b'); layer(0.42, '#fff3b0');
  }

  function drawPillar(ctx, q) {
    const top = sy(q.top);
    if (top > H + 80 || top < -100) return;
    let x = q.x;
    if (q.stood && T - q.standT > sinkDelay(q) - 0.35) x += Math.sin(T * 55 + q.seed) * 1.8;
    const hw = q.w / 2, sh = hw - 7, yb = top + CAP + SHAFT;
    const pts = [[x - sh, top + CAP - 3], [x + sh, top + CAP - 3], [x + sh, yb]];
    const jag = [];
    for (let k = 1; k < 6; k++) jag.push([x + sh - 2 * sh * k / 6, yb + (k % 2 ? 16 : 5) + (hash(q.id, k) * 8)]);
    pts.push(...jag, [x - sh, yb]);
    const heat = clamp(1 - (q.top - lava.y) / 520, 0.15, 0.95);
    cel.poly(ctx, pts, q.crack ? '#86708a' : '#7a6c94', { line: 4, depth: 7, shade: q.crack ? '#5e4b62' : '#584a72' });
    ctx.save(); ctx.lineCap = 'round';
    // lava light on the broken underside
    ctx.strokeStyle = `rgba(255,140,50,${heat})`; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x + sh - 3, yb); jag.forEach(j => ctx.lineTo(j[0], j[1] - 3)); ctx.lineTo(x - sh + 3, yb); ctx.stroke();
    // flutes
    ctx.globalAlpha = 0.3; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    for (const f of [-0.5, 0, 0.5]) { ctx.beginPath(); ctx.moveTo(x + sh * f, top + CAP + 2); ctx.lineTo(x + sh * f, yb - 4); ctx.stroke(); }
    ctx.restore();
    // cracks: pre-cracked pillars and any pillar that is sinking
    if (q.crack || q.sinking) {
      ctx.save(); ctx.lineJoin = 'round';
      const c = [[x - sh * 0.3, top + CAP], [x + sh * 0.1, top + CAP + 10], [x - sh * 0.15, top + CAP + 20], [x + sh * 0.3, yb + 4]];
      ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); c.forEach((v, k) => k ? ctx.lineTo(v[0], v[1]) : ctx.moveTo(v[0], v[1])); ctx.stroke();
      ctx.strokeStyle = q.crack ? '#ff8a2a' : '#c9bde0'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }
    cel.rect(ctx, x - hw, top, q.w, CAP, q.start ? '#c2a77e' : '#a99bc4', { line: 4, depth: 4 }, 6);
    ctx.save(); ctx.globalAlpha = 0.45; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - hw + 9, top + 4); ctx.lineTo(x + hw * 0.3, top + 4); ctx.stroke(); ctx.restore();
    if (q.vent != null) {
      const s = ventState(q, T);
      const glow = s === 'idle' ? '#5a1a1a' : s === 'warn' ? (Math.sin(T * 30) > 0 ? '#ff7a1a' : '#ffd23f') : '#ffd23f';
      cel.ellipse(ctx, x, top + 5, 17, 5, 0, glow, { line: 3, depth: 0 });
      if (s === 'warn') {
        const ph = (T + q.vent) % VENT_CYCLE - VENT_IDLE;
        for (let k = 0; k < 3; k++) {
          const f = ((ph * 1.6 + k / 3) % 1);
          ctx.save(); ctx.globalAlpha = 0.8 * (1 - f);
          cel.circle(ctx, x + Math.sin(k * 2 + T * 3) * 8, top - 8 - f * 50, 6 + f * 10, '#9b8aa8', { line: 3, depth: 0 });
          ctx.restore();
        }
      } else if (s === 'erupt') drawFlame(ctx, x, top + 4, 150 + Math.sin(T * 17) * 10, 20);
    }
  }

  function drawPickup(ctx, c) {
    const y = sy(c.y) + Math.sin(T * 3 + c.bob) * 4;
    if (y < -40 || y > H + 40) return;
    if (c.kind === 'coin') {
      const s = 0.25 + 0.75 * Math.abs(Math.cos(T * 4 + c.bob));
      cel.ellipse(ctx, c.x, y, 13 * s, 13, 0, '#ffd23f', { line: 4, depth: 3, shade: '#e0a400' });
      if (s > 0.5) cel.ellipse(ctx, c.x, y, 5 * s, 6, 0, '#fff1a6', { line: 2, depth: 0 });
    } else if (c.kind === 'gem') {
      cel.poly(ctx, [[c.x, y - 17], [c.x + 14, y - 4], [c.x, y + 15], [c.x - 14, y - 4]], '#ff4fa3', { line: 4, depth: 5, shade: '#c22a7a' });
      cel.gloss(ctx, c.x - 4, y - 6, 4, 2.5, 0.8);
    } else {
      ctx.save(); ctx.globalAlpha = 0.35 + 0.25 * Math.sin(T * 6);
      cel.circle(ctx, c.x, y, 30, '#7df9ff', { line: 0, depth: 0 }); ctx.restore();
      cel.poly(ctx, [[c.x - 20, y - 4], [c.x - 32, y + 10], [c.x - 18, y + 8]], '#c7d2e8', { line: 3, depth: 0 });
      cel.poly(ctx, [[c.x + 20, y - 4], [c.x + 32, y + 10], [c.x + 18, y + 8]], '#c7d2e8', { line: 3, depth: 0 });
      cel.rect(ctx, c.x - 19, y - 18, 18, 30, '#ff4d5e', { line: 4, depth: 4 }, 7);
      cel.rect(ctx, c.x + 1, y - 18, 18, 30, '#ff4d5e', { line: 4, depth: 4 }, 7);
      cel.rect(ctx, c.x - 15, y + 11, 10, 7, '#ffd23f', { line: 3, depth: 0 }, 2);
      cel.rect(ctx, c.x + 5, y + 11, 10, 7, '#ffd23f', { line: 3, depth: 0 }, 2);
      cel.gloss(ctx, c.x - 13, y - 9, 3, 6, 0.6);
    }
  }

  function arrow(ctx, x, y, dir, size, color) {
    const s = size;
    cel.poly(ctx, [[x + dir * s, y], [x - dir * s * 0.55, y - s * 0.8], [x - dir * s * 0.55, y + s * 0.8]], color, { line: 3, depth: 0 });
  }

  function drawMarkers(ctx) {
    const b = baseOf();
    if (!b) return;
    for (const side of ['L', 'R']) {
      const q = tgt[side];
      if (!q) continue;
      const eta = (p.mode === 'hop' ? (1 - p.hop.t) * p.hop.dur : 0) + hopDur(b, q);
      const bad = danger(q, eta), col = bad ? DANGER : SIDE[side];
      const arc = hopArc(b, q), x0 = b.x, y0 = b.top, n = 12;
      ctx.save();
      for (let i = 1; i < n; i++) {
        const k = i / n, x = lerp(x0, q.x, k), y = sy(lerp(y0, q.top, k) + arc * 4 * k * (1 - k)) - 20;
        ctx.globalAlpha = 0.85;
        cel.circle(ctx, x, y, 4, col, { line: 2, depth: 0 });
      }
      ctx.restore();
      const my = sy(q.top) - 36 - Math.abs(Math.sin(T * 5)) * 6;
      cel.poly(ctx, [[q.x - 9, my + 14], [q.x + 9, my + 14], [q.x, my + 26]], col, { line: 3, depth: 0 });
      cel.circle(ctx, q.x, my, 20, col, { line: 4, depth: 4 });
      if (bad) cel.text(ctx, '!', q.x, my + 1, 26, '#ffffff', { line: 4 });
      else arrow(ctx, q.x, my, side === 'L' ? -1 : 1, 11, '#ffffff');
    }
  }

  function drawRock(ctx, r) {
    const q = r.q, top = sy(q.top);
    if (!r.done) {   // warning ring on the pillar + a dashed drop line
      const pulse = 0.6 + 0.4 * Math.sin(T * 18);
      ctx.save(); ctx.globalAlpha = pulse;
      ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(q.x, top + 2, q.w / 2 + 8, 11, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = DANGER; ctx.lineWidth = 4; ctx.stroke();
      ctx.setLineDash([8, 10]); ctx.strokeStyle = 'rgba(255,80,60,0.7)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(q.x + r.dx, 0); ctx.lineTo(q.x + r.dx, top - 30); ctx.stroke();
      ctx.restore();
    }
    const fall = clamp((r.t - (r.warn - 0.5)) / 0.5, 0, 1);
    if (fall <= 0 || r.done) return;
    const y = lerp(-60, top - 18, fall * fall);
    ctx.save(); ctx.globalAlpha = 0.85;
    drawFlame(ctx, q.x + r.dx, y - 10, -60, 16);
    ctx.restore();
    ctx.save(); ctx.translate(q.x + r.dx, y); ctx.rotate(r.spin + T * 5);
    cel.poly(ctx, [[-22, -6], [-12, -22], [10, -20], [24, -4], [16, 18], [-8, 20], [-22, 10]], '#8a6a4a', { line: 4, depth: 6, shade: '#5f4530' });
    cel.circle(ctx, -4, -6, 5, '#6e5238', { line: 2, depth: 0 });
    cel.circle(ctx, 8, 7, 4, '#6e5238', { line: 2, depth: 0 });
    ctx.restore();
  }

  function drawPlayer(ctx) {
    const x = p.x, y = sy(p.y);
    if (y < -80 || y > H + 80) return;
    const burnt = p.mode === 'dead' && cause === 'fire';
    ctx.save(); ctx.translate(x, y);
    if (p.mode === 'hop') ctx.rotate(p.face * 0.18 * Math.sin(Math.PI * Math.min(1, p.hop.t)));
    if (p.mode === 'dead') ctx.rotate(Math.sin(T * 14) * 0.4);
    const sx = 1 + p.sq * 0.45, syk = 1 - p.sq * 0.45;
    ctx.scale(p.face * sx, syk);
    if (p.mode === 'jet') {
      cel.rect(ctx, -32, -44, 15, 28, '#ff4d5e', { line: 4, depth: 3 }, 6);
      drawFlame(ctx, -24, -14, -(34 + Math.sin(T * 40) * 8), 8);
    }
    cel.ellipse(ctx, -8, -3, 8, 5, 0, burnt ? '#3a2a2a' : '#ff9f1c', { line: 3, depth: 2 });
    cel.ellipse(ctx, 9, -3, 8, 5, 0, burnt ? '#3a2a2a' : '#ff9f1c', { line: 3, depth: 2 });
    const up = p.mode === 'hop' || p.mode === 'jet' || p.mode === 'dead';
    cel.line(ctx, -16, -24, up ? -26 : -24, up ? -40 : -14, burnt ? '#3a3a3a' : '#2fae9f', 5);
    cel.circle(ctx, 0, -24, 20, burnt ? '#3a3a3a' : '#34c6b4', { line: 5, depth: 6 });
    cel.ellipse(ctx, 4, -17, 10, 8, 0, burnt ? '#555' : '#dffcf4', { line: 0, depth: 0 });
    cel.line(ctx, 15, -24, up ? 26 : 23, up ? -40 : -14, burnt ? '#3a3a3a' : '#2fae9f', 5);
    // goggles
    cel.circle(ctx, 3, -29, 7, '#ffffff', { line: 3, depth: 0 });
    cel.circle(ctx, 14, -29, 6, '#ffffff', { line: 3, depth: 0 });
    if (p.mode === 'dead') { cel.text(ctx, 'x', 3, -29, 12, INK, { line: 0 }); cel.text(ctx, 'x', 14, -29, 11, INK, { line: 0 }); }
    else { cel.circle(ctx, 5, -29, 2.6, INK, { line: 0, depth: 0 }); cel.circle(ctx, 15.5, -29, 2.4, INK, { line: 0, depth: 0 }); }
    // miner's helmet with a lamp
    cel.shape(ctx, c => { c.moveTo(-21, -36); c.arc(0, -36, 21, Math.PI, 0); c.closePath(); }, '#ffd23f', { line: 4, depth: 4, shade: '#e0a400' });
    cel.rect(ctx, -24, -39, 48, 7, '#ffb703', { line: 3, depth: 0 }, 3);
    cel.circle(ctx, 15, -46, 5, '#fff7c2', { line: 3, depth: 0 });
    ctx.restore();
    if (p.inv > 0 || (shields > 0 && p.mode !== 'dead')) {
      ctx.save(); ctx.globalAlpha = p.inv > 0 ? 0.55 + 0.3 * Math.sin(T * 20) : 0.22;
      ctx.strokeStyle = '#7df9ff'; ctx.lineWidth = p.inv > 0 ? 5 : 3;
      ctx.beginPath(); ctx.arc(x, y - 26, 34, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
  }

  function drawLava(ctx, dt) {
    const ly = sy(lava.y);
    if (ly < H + 220) {
      const g = ctx.createLinearGradient(0, ly - 230, 0, ly);
      g.addColorStop(0, 'rgba(255,110,30,0)'); g.addColorStop(1, 'rgba(255,160,50,0.5)');
      ctx.fillStyle = g; ctx.fillRect(0, ly - 230, W, 232);
    }
    if (ly > H + 24) return;
    const wave = x => ly + Math.sin(x * 0.021 + T * 2.3) * 5 + Math.sin(x * 0.053 - T * 3.4) * 3;
    const surf = off => { ctx.beginPath(); for (let x = -10; x <= W + 10; x += 20) x === -10 ? ctx.moveTo(x, wave(x) + off) : ctx.lineTo(x, wave(x) + off); };
    ctx.save();
    ctx.beginPath(); ctx.moveTo(-10, H + 30);
    for (let x = -10; x <= W + 10; x += 20) ctx.lineTo(x, wave(x));
    ctx.lineTo(W + 10, H + 30); ctx.closePath();
    const lg = ctx.createLinearGradient(0, ly, 0, ly + 280);
    lg.addColorStop(0, '#ffe45c'); lg.addColorStop(0.14, '#ff9a1f'); lg.addColorStop(0.42, '#ff5a14'); lg.addColorStop(0.72, '#c41f0c'); lg.addColorStop(1, '#6e0c0c');
    ctx.fillStyle = lg; ctx.fill();
    ctx.clip();
    for (const c of crusts) {
      c.x += c.v * dt;
      if (c.x < -90) c.x = W + 90; if (c.x > W + 90) c.x = -90;
      cel.ellipse(ctx, c.x, ly + c.d, c.w, c.w * 0.3, 0, '#a8200e', { line: 3, depth: 0 });
      ctx.save(); ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(c.x, ly + c.d, c.w * 0.7, c.w * 0.16, 0, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
    ctx.save(); ctx.lineJoin = 'round';
    surf(0); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
    surf(8); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,248,190,0.85)'; ctx.stroke();
    ctx.restore();
    if (dt > 0 && Math.random() < dt * 7) bubbles.push({ x: rand(20, W - 20), t: 0, life: rand(0.5, 1.2), r: rand(6, 15) });
    for (const b of bubbles) {
      b.t += dt;
      const k = Math.min(1, b.t / b.life), r = b.r * k, y = wave(b.x) + 3 - r * 0.6;
      cel.circle(ctx, b.x, y, Math.max(1, r), '#ffb347', { line: 3, depth: 3, shade: '#ff7a1a' });
      if (r > 5) cel.gloss(ctx, b.x - r * 0.35, y - r * 0.35, r * 0.25, r * 0.15, 0.7);
      if (b.t >= b.life) cel.burst(fx, b.x, y - FOOT - cam, 5, ['#ffd23f', '#ff7a1a'], { min: 60, max: 180, g: 700, rmax: 5 });
    }
    bubbles = bubbles.filter(b => b.t < b.life);
  }

  /* heat shimmer: copy thin strips of the frame just above the lava back onto it with a wavy sideways offset */
  function shimmer(ctx) {
    const ly = sy(lava.y), top = Math.max(0, ly - 150), bot = Math.min(H, ly - 2);
    if (bot - top < 8) return;
    const c = ctx.canvas, k = c.width / W;
    for (let y = top; y < bot; y += 6) {
      const f = 1 - (ly - y) / 150, dx = Math.sin(y * 0.09 + T * 7) * 3.4 * f;
      if (Math.abs(dx) < 0.3) continue;
      ctx.drawImage(c, 0, Math.floor(y * k), c.width, Math.ceil(6 * k), dx, y, W, 6);
    }
  }

  function drawHud(ctx, api) {
    const gap = p.y - lava.y;
    if (api.state !== 'menu') {
      cel.text(ctx, `${Math.floor(maxY / 10)} m`, W / 2, 38, 40, '#ffffff');
      if (streak >= 3 && T - p.landT < 0.6) cel.text(ctx, api.t(L.streakHud(streak)), W / 2, 74, 22, '#ffb703');
      for (let i = 0; i < shieldMax; i++) {
        const x = W - 40 - i * 40, on = i < shields;
        cel.shape(ctx, c => { c.moveTo(x, 22); c.lineTo(x + 15, 28); c.lineTo(x + 13, 46); c.lineTo(x, 56); c.lineTo(x - 13, 46); c.lineTo(x - 15, 28); c.closePath(); },
          on ? '#7df9ff' : '#4a3a5a', { line: 4, depth: 4 });
      }
    }
    // distance-to-lava meter (right edge): the lava fill rises as it gets closer
    const x0 = 904, y0 = 104, hh = 280, frac = clamp(gap / 600, 0, 1);
    cel.text(ctx, api.t(L.lava), x0 + 16, y0 - 18, 18, '#ff9f1c', { line: 4 });
    cel.rect(ctx, x0, y0, 32, hh, '#2b1030', { line: 4, depth: 0 }, 16);
    const fy = y0 + 4 + (hh - 8) * frac;
    if (fy < y0 + hh - 6) {
      ctx.save(); ctx.beginPath(); cel.rr(ctx, x0 + 4, y0 + 4, 24, hh - 8, 12); ctx.clip();
      const g = ctx.createLinearGradient(0, fy, 0, y0 + hh);
      g.addColorStop(0, '#ffe45c'); g.addColorStop(0.3, '#ff7a1a'); g.addColorStop(1, '#c41f0c');
      ctx.fillStyle = g; ctx.fillRect(x0, fy, 32, y0 + hh - fy);
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, fy); ctx.lineTo(x0 + 32, fy); ctx.stroke();
      ctx.restore();
    }
    cel.circle(ctx, x0 + 16, y0 + 4, 11, '#34c6b4', { line: 3, depth: 3 });
    cel.rect(ctx, x0 + 6, y0 - 6, 20, 6, '#ffd23f', { line: 2, depth: 0 }, 3);
    const close = gap < 150, mid = gap < 300;
    const lbl = `${Math.max(0, Math.round(gap / 10))} m`;
    const pulse = close ? 1 + 0.12 * Math.sin(T * 12) : 1;
    ctx.save(); ctx.translate(x0 + 16, y0 + hh + 24); ctx.scale(pulse, pulse);
    cel.rect(ctx, -38, -16, 76, 32, close ? DANGER : mid ? '#ff9f1c' : '#5de2a5', { line: 4, depth: 4 }, 14);
    cel.text(ctx, lbl, 0, 1, 20, '#ffffff', { line: 4 });
    ctx.restore();

    if (api.state === 'playing' && p.mode !== 'dead') {
      // side badges: what each half of the screen will do
      for (const side of ['L', 'R']) {
        const q = tgt[side], dir = side === 'L' ? -1 : 1, nope = nopeT[side] > 0;
        const bx = side === 'L' ? 58 : W - 58, by = H - 50 + (nope ? Math.sin(T * 60) * 4 : 0);
        const bad = q && danger(q, hopDur(baseOf() || q, q));
        const col = !q || p.mode === 'jet' ? '#5a4a6a' : bad ? DANGER : SIDE[side];
        cel.circle(ctx, bx, by, 30, nope ? DANGER : col, { line: 5, depth: 5 });
        if (q || p.mode === 'jet') arrow(ctx, bx, by, dir, 14, '#ffffff');
        else cel.text(ctx, '✕', bx, by + 1, 26, '#ffffff', { line: 4 });
      }
      if (tapFx) {
        ctx.save(); ctx.globalAlpha = 0.12 * tapFx.t / 0.2; ctx.fillStyle = '#ffffff';
        ctx.fillRect(tapFx.s === 'L' ? 0 : W / 2, 0, W / 2, H);
        ctx.globalAlpha = tapFx.t / 0.2; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(tapFx.x, tapFx.y, 50 - tapFx.t * 150, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      if (hops < 3) {
        const touch = api.pointer.type !== 'mouse', bob = Math.sin(T * 5) * 5;
        ctx.save(); ctx.globalAlpha = 0.3; ctx.setLineDash([10, 12]); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(W / 2, 96); ctx.lineTo(W / 2, H - 90); ctx.stroke(); ctx.restore();
        cel.text(ctx, api.t(touch ? L.tapL : L.clickL), W * 0.25, 470 + bob, 32, SIDE.L);
        cel.text(ctx, api.t(touch ? L.tapR : L.clickR), W * 0.75 - 30, 470 + bob, 32, SIDE.R);
        cel.text(ctx, api.t(hops < 1 ? L.hint : L.hint2), W / 2, 130, 26, '#ffffff');
      }
    }
    for (const po of pops) {
      const k = po.t / po.max, y = sy(po.y) - (1 - k) * 46;
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 2.5);
      cel.text(ctx, po.text, clamp(po.x, 120, W - 140), y, po.size * (1 + 0.25 * Math.max(0, k - 0.8) * 5), po.color);
      ctx.restore();
    }
    if (banner) {
      const k = banner.t, s = k > 2.4 ? 1 + (k - 2.4) * 2 : 1;
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 2); ctx.translate(W / 2, 126); ctx.scale(s, s);
      cel.text(ctx, api.t(banner.a), 0, 0, 44, '#ffd23f');
      cel.text(ctx, api.t(banner.b), 0, 38, 24, '#ffffff');
      ctx.restore();
    }
    if (p.mode === 'dead') {
      const t = cause === 'fire' ? L.burnt : cause === 'rock' ? L.crushed : L.melted;
      cel.text(ctx, api.t(t), W / 2, 230, 56, '#ff7a1a');
    }
    // heat vignette when the lava is close
    if (api.state === 'playing' && gap < 180 && p.mode !== 'jet') {
      const k = (1 - gap / 180) * (0.6 + 0.4 * Math.sin(T * 8));
      const g = ctx.createRadialGradient(W / 2, H / 2, 220, W / 2, H / 2, 620);
      g.addColorStop(0, 'rgba(255,40,0,0)'); g.addColorStop(1, `rgba(255,40,0,${0.5 * k})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if (flash > 0) { ctx.save(); ctx.globalAlpha = flash * 0.8; ctx.fillStyle = '#c9fbff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }

  function draw(ctx, api) {
    const dt = api.state === 'playing' ? frameDt : 0;
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake), rand(-shake, shake));
    drawBack(ctx, api.state === 'menu' ? 1 / 60 : dt);
    for (const q of pillars) drawPillar(ctx, q);
    for (const c of pickups) drawPickup(ctx, c);
    if (api.state === 'playing' && (p.mode === 'stand' || p.mode === 'hop')) drawMarkers(ctx);
    drawPlayer(ctx);
    for (const r of rocks) drawRock(ctx, r);
    ctx.save(); ctx.translate(0, FOOT + cam); cel.particles(ctx, fx, dt); ctx.restore();
    drawLava(ctx, api.state === 'menu' ? 1 / 60 : dt);
    ctx.restore();
    shimmer(ctx);
    drawHud(ctx, api);
  }

  AG.create({
    id: 'lava',
    title: { en: 'Lava Floor Jumper', tr: 'Lav Zemini Zıplayışı' },
    help: {
      en: 'The floor is lava, and it is rising! Hop up the floating stone pillars before it catches you.\nTap the left or right half of the screen to hop to the pillar marked on that side. Every pillar sinks once you stand on it, so keep moving.\nGrab coins and gems, ride jetpacks up, and watch for cracked pillars, fire spouts and falling rocks. How high can you climb?',
      tr: 'Zemin lav ve yükseliyor! Seni yakalamadan yüzen taş sütunlara zıplayarak tırman.\nO taraftaki işaretli sütuna zıplamak için ekranın sol ya da sağ yarısına dokun. Üstüne bastığın her sütun batmaya başlar, o yüzden durma.\nAltınları ve mücevherleri topla, jetpaklerle yüksel; çatlak sütunlara, ateş fışkırıklarına ve düşen kayalara dikkat et. Ne kadar yükseğe çıkabilirsin?'
    },
    controls: {
      en: 'Tap the left or right half of the screen to hop to the marked pillar on that side · Mouse: click a half · Arrows / A-D also hop, ↑ hops to the higher side',
      tr: 'O taraftaki işaretli sütuna zıplamak için ekranın sol ya da sağ yarısına dokun · Fare: bir yarıya tıkla · Oklar / A-D ile de zıplanır, ↑ daha yüksek tarafa zıplar'
    },
    ambient: ['potion-bubbles', 0.2],
    coinRate: 0.012, mastery: 4000,
    upgrades: [
      { id: 'cool', icon: '🧊', max: 5, cost: 30, name: { en: 'Cooler Lava', tr: 'Serin Lav' }, desc: { en: 'Lava rises 7% slower and starts lower per level', tr: 'Seviye başına lav %7 daha yavaş yükselir ve daha aşağıdan başlar' } },
      { id: 'boots', icon: '👢', max: 4, cost: 45, name: { en: 'Rocket Boots', tr: 'Roket Botlar' }, desc: { en: 'Higher hops that can skip pillars, and +0.5 s jetpack flight per level', tr: 'Seviye başına sütun atlayabilen daha yüksek zıplayışlar ve +0,5 sn jetpak uçuşu' } },
      { id: 'magnet', icon: '🧲', max: 4, cost: 35, name: { en: 'Coin Magnet', tr: 'Altın Mıknatısı' }, desc: { en: 'Pull in coins from nearby pillars, and more coins appear', tr: 'Yakındaki sütunlardan altınları çek, daha çok altın çıksın' } },
      { id: 'shield', icon: '🛡️', max: 2, cost: 85, grow: 2.2, name: { en: 'Heat Shield', tr: 'Isı Kalkanı' }, desc: { en: 'Once per level each run: bounces you out of lava, fire or a rock hit', tr: 'Her seviye, turda bir kez: seni lavdan, ateşten ya da kaya darbesinden fırlatıp kurtarır' } }
    ],
    init, reset, update, draw, down, keyDown
  });
})();
