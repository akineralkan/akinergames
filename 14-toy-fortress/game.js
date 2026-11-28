/* Toy Fortress / Oyuncak Kalesi
   Tower defense on a bedroom desk: build wind-up soldiers, rubber-band turrets and glue traps beside a path of
   rulers and books, and stop the paper monsters before they reach the toy-block fortress. */
(function () {
  const { W, H, cel, rand, clamp, pick } = AG;
  const INK = cel.INK;

  /* ---------- the path (rulers across, book stacks down) ---------- */
  const PATH = [[-50, 170], [250, 170], [250, 440], [520, 440], [520, 190], [760, 190], [760, 470], [856, 470]];
  const SEGS = [];
  let LEN = 0;
  for (let i = 0; i < PATH.length - 1; i++) {
    const [x1, y1] = PATH[i], [x2, y2] = PATH[i + 1], len = Math.hypot(x2 - x1, y2 - y1);
    SEGS.push({ x1, y1, x2, y2, len, d0: LEN, ux: (x2 - x1) / len, uy: (y2 - y1) / len, a: Math.atan2(y2 - y1, x2 - x1) });
    LEN += len;
  }
  function posAt(d, off) {
    let s = SEGS[SEGS.length - 1];
    for (const g of SEGS) if (d <= g.d0 + g.len) { s = g; break; }
    const t = d - s.d0, o = off || 0;
    return { x: s.x1 + s.ux * t - s.uy * o, y: s.y1 + s.uy * t + s.ux * o, a: s.a };
  }
  const SLOTS = [[165, 255], [165, 385], [330, 255], [440, 360], [385, 525], [600, 105], [600, 275], [680, 385], [840, 270], [70, 262]]
    .map(([x, y]) => ({ x, y }));
  const FORT = { x: 900, y: 470 };
  const NEXT_BTN = { x: 16, y: 526, w: 232, h: 62 }, SPEED_BTN = { x: 258, y: 526, w: 66, h: 62 };

  /* ---------- toys and paper monsters ---------- */
  const TOYS = {
    soldier: { cost: 40, up: [35, 60], range: 125, rate: 1.7, dmg: 9, short: { en: 'Soldier', tr: 'Asker' },
      name: { en: 'Wind-up Soldier', tr: 'Kurmalı Asker' } },
    band: { cost: 60, up: [50, 85], range: 180, rate: 0.72, dmg: 26, short: { en: 'Band', tr: 'Lastik' },
      name: { en: 'Rubber-band Turret', tr: 'Lastik Taret' } },
    glue: { cost: 50, up: [40, 70], range: 100, rate: 0, dmg: 0, short: { en: 'Glue', tr: 'Tutkal' },
      name: { en: 'Glue Trap', tr: 'Tutkal Tuzağı' } }
  };
  const LV_DMG = [1, 1.65, 2.6], LV_RANGE = [1, 1.12, 1.25], LV_RATE = [1, 1.15, 1.35];
  const GLUE_SLOW = [0.4, 0.52, 0.64], GLUE_DPS = [4, 10, 20];
  const FOES = {
    blob: { hp: 30, speed: 62, r: 20, pay: 5, pts: 10, hurt: 1 },
    plane: { hp: 17, speed: 120, r: 18, pay: 4, pts: 8, hurt: 1 },
    frog: { hp: 60, speed: 72, r: 22, pay: 7, pts: 15, hurt: 2 },
    boss: { hp: 480, speed: 30, r: 42, pay: 40, pts: 150, hurt: 5 }
  };
  const PAPER = ['#ffffff', '#e3ecff', '#ffd6e8', '#bfe3ff', '#fff3b0'];
  const BOOKS = ['#e63946', '#3a86ff', '#2a9d8f', '#8338ec', '#fb8500', '#06a77d', '#ff5d8f'];

  let A, bgCan = null;
  let rangeK = 1, rateK = 1, bountyK = 1, scoreK = 1;   // set from the upgrades every run
  let buttons, lives, shields, wave, queue, spawnT, buildT, foes, toys, shots, fx, floats, menu, shake, fast, dying, banner;
  let kills, cleared, waveInfo, fortHit, hintT, speedDemo;

  function init(api) {
    A = api;
    if (document.fonts && document.fonts.load) document.fonts.load('12px "Luckiest Guy"').then(() => { bgCan = null; }).catch(() => {});
    api.debug = () => ({ buttons, lives, shields, wave, queue: queue.length, buildT, foes, toys, menu, dying, kills, cleared, opts: menu ? menuOpts() : [], SLOTS, NEXT_BTN, SPEED_BTN, fast }); }

  function reset(api) {
    // Rule 2: every upgrade read once per run
    buttons = 100 + 30 * api.lvl('stash');
    rangeK = 1 + 0.08 * api.lvl('spring'); rateK = 1 + 0.1 * api.lvl('spring');
    bountyK = 1 + 0.15 * api.lvl('bounty'); scoreK = 1 + 0.1 * api.lvl('bounty');
    shields = api.lvl('eraser');
    lives = 12; wave = 0; queue = []; spawnT = 0; buildT = 15; foes = []; toys = new Array(SLOTS.length).fill(null);
    shots = []; fx = []; floats = []; menu = null; shake = 0; fast = false; dying = 0; banner = null;
    kills = 0; cleared = 0; waveInfo = {}; fortHit = 0; hintT = 0; speedDemo = 0;
  }

  /* ---------- waves ---------- */
  const hpMul = w => Math.pow(1.19, w - 1) * (1 + 0.06 * (w - 1));
  function makeWave(w) {
    const boss = w % 5 === 0, rush = w >= 6 && w % 4 === 2;
    let n = Math.round(5 + w * 1.6);
    if (boss) n = Math.round(n * 0.6);
    const list = [];
    for (let i = 0; i < n; i++) {
      const r = Math.random();
      let k = 'blob';
      if (rush || (w >= 2 && r < 0.26)) k = 'plane';
      else if (w >= 3 && r < 0.26 + 0.16 + 0.01 * w) k = 'frog';
      list.push(k);
    }
    if (rush) for (let i = 0; i < 4; i++) list.push('plane');
    if (boss) list.splice(Math.floor(list.length / 2), 0, 'boss');
    const pace = Math.max(0.55, 1 - 0.03 * w);
    return list.map(k => ({ k, gap: (k === 'plane' ? 0.5 : k === 'boss' ? 1.8 : 0.9) * pace }));
  }
  function startWave() {
    wave++;
    queue = makeWave(wave); spawnT = 0.2;
    waveInfo[wave] = { left: queue.length, done: false, leaked: false };
    const boss = wave % 5 === 0, rush = wave >= 6 && wave % 4 === 2;
    banner = { t: 1.8, max: 1.8, title: { en: `WAVE ${wave}`, tr: `DALGA ${wave}` },
      sub: boss ? { en: 'Boss: the Paper Dragon!', tr: 'Patron: Kâğıt Ejderha!' } : rush ? { en: 'Paper plane rush!', tr: 'Kâğıt uçak akını!' } :
        wave === 2 ? { en: 'Paper planes are fast!', tr: 'Kâğıt uçaklar hızlı!' } : wave === 3 ? { en: 'Origami frogs hop in!', tr: 'Origami kurbağalar zıplıyor!' } : null };
    A.sfx(boss ? 'monster-roar' : 'sfx-scroll-unroll', { vol: boss ? 0.45 : 0.5, max: 1400 });
    if (boss) { A.sfx('warrior-drums', { vol: 0.35, max: 2600 }); shake = Math.max(shake, 8); }
    A.fx('cfxr-lines-poof', 40, 170, 180);
  }
  function callNext() {
    if (queue.length || dying) { A.sfx('sfx-wood-thud-error', { vol: 0.35 }); return; }
    const bonus = Math.ceil(buildT);
    if (bonus > 0 && wave > 0) {
      buttons += bonus;
      floats.push({ x: NEXT_BTN.x + NEXT_BTN.w / 2, y: NEXT_BTN.y - 14, text: `+${bonus}`, color: '#7fe3ff', t: 1, btn: true });
      A.sfx('item-pickup', { vol: 0.4 });
    }
    A.sfx('sfx-ui-click', { vol: 0.5 });
    menu = null;
    startWave();
  }
  function spawn(k) {
    const F = FOES[k], hp = Math.round(F.hp * hpMul(wave));
    foes.push({ k, w: wave, d: 0, off: k === 'boss' ? 0 : rand(-10, 10), hp, max: hp, r: F.r, speed: F.speed * rand(0.95, 1.05),
      slow: 0, flash: 0, hop: rand(0, 6), a: 0, seed: Array.from({ length: 9 }, () => rand(0.78, 1.12)), spin: 0 });
  }

  /* ---------- combat ---------- */
  function toyStats(t) {
    const T = TOYS[t.kind], l = t.lvl - 1;
    return { range: T.range * LV_RANGE[l] * rangeK, rate: T.rate * LV_RATE[l] * rateK, dmg: T.dmg * LV_DMG[l],
      slow: GLUE_SLOW[l], dps: GLUE_DPS[l] * (1 + 0.1 * (wave - 1)) * rateK, bounce: l };
  }
  function gluePoints(t, s) {   // where the glue smears the path, for drawing
    const pts = [], sl = SLOTS[t.slot];
    for (let d = 0; d < LEN; d += 16) { const p = posAt(d); if (Math.hypot(p.x - sl.x, p.y - sl.y) < s.range) pts.push({ x: p.x + rand(-6, 6), y: p.y + rand(-6, 6), r: rand(14, 22) }); }
    return pts;
  }
  function hurt(f, dmg) {
    if (f.hp <= 0) return;
    f.hp -= dmg; f.flash = 0.08;
    if (f.hp <= 0) kill(f);
  }
  function kill(f) {
    const F = FOES[f.k];
    const pay = Math.max(1, Math.round(F.pay * (1 + 0.06 * (f.w - 1)) * bountyK));
    buttons += pay; kills++;
    A.addScore(F.pts * scoreK * (1 + 0.05 * (f.w - 1)));
    floats.push({ x: f.x, y: f.y - 20, text: `+${pay}`, color: '#7fe3ff', t: 0.9, btn: true });
    cel.burst(fx, f.x, f.y, f.k === 'boss' ? 30 : 10, PAPER, { max: f.k === 'boss' ? 380 : 220, rmax: 7 });
    A.sfx('sfx-page-turn', { vol: 0.4, rate: rand(1.1, 1.6), max: 380, voices: 5 });
    if (f.k === 'boss') {
      A.addCoins(3);
      A.sfx('trailer-boom', { vol: 0.5, max: 1500 });
      A.sfx('rpg-item-jingle', { vol: 0.5 });
      A.fx('cfxr3-hit-magical-stars-rainbow', f.x, f.y, 300);
      A.fx('cfxr-smoke-poof', f.x, f.y, 200);
      floats.push({ x: f.x, y: f.y - 60, text: A.t({ en: 'DRAGON TORN! +3 coins', tr: 'EJDERHA YIRTILDI! +3 altın' }), color: '#ffd23f', t: 1.6, big: true });
      shake = Math.max(shake, 12);
    } else A.fx('cfxr-smoke-poof', f.x, f.y, 70);
    waveGone(f);
  }
  function waveGone(f) {
    const wi = waveInfo[f.w];
    if (!wi) return;
    wi.left--;
    if (wi.left <= 0 && !wi.done) {
      wi.done = true; cleared++;
      A.addScore(30 * f.w);
      const wb = Math.round((8 + 2 * f.w) * bountyK);
      buttons += wb;
      floats.push({ x: NEXT_BTN.x + NEXT_BTN.w / 2, y: NEXT_BTN.y - 40, text: `+${wb}`, color: '#7fe3ff', t: 1.2, btn: true });
      A.sfx('crystal-ping-1', { vol: 0.45 });
      if (!wi.leaked && f.w >= 2) {
        A.addCoins(1);
        floats.push({ x: W / 2, y: 120, text: A.t({ en: `Wave ${f.w} perfect! +1 coin`, tr: `Dalga ${f.w} kusursuz! +1 altın` }), color: '#ffd23f', t: 1.6, big: true });
        A.fx('cfxr2-pickup-magic-stars', W / 2, 120, 160);
      } else floats.push({ x: W / 2, y: 120, text: A.t({ en: `Wave ${f.w} cleared!`, tr: `Dalga ${f.w} temizlendi!` }), color: '#ffffff', t: 1.4, big: true });
    }
  }
  function leak(f) {
    f.hp = 0;
    const wi = waveInfo[f.w];
    if (wi) wi.leaked = true;
    if (shields > 0) {
      shields--;
      A.sfx('sfx-shield-block', { vol: 0.65 });
      A.sfx('magic-wand-glitter', { vol: 0.45, max: 1200 });
      A.fx('cfxr-magic-poof', FORT.x - 40, FORT.y, 200);
      A.fx('cfxr3-hit-light-a-air', FORT.x - 40, FORT.y - 10, 160);
      cel.burst(fx, FORT.x - 40, FORT.y, 18, ['#ff8fb1', '#ffffff', '#7fc8ff'], { max: 260 });
      floats.push({ x: FORT.x - 120, y: FORT.y - 90, text: A.t({ en: 'ERASER SHIELD!', tr: 'SİLGİ KALKANI!' }), color: '#ff8fb1', t: 1.6, big: true });
      shake = Math.max(shake, 6);
    } else {
      lives = Math.max(0, lives - FOES[f.k].hurt);
      fortHit = 0.5; shake = Math.max(shake, 10);
      A.sfx('sfx-player-hurt', { vol: 0.55 });
      A.sfx('heavy-impacts', { vol: 0.4, max: 500 });
      A.fx('cfxr2-hit-contrast', FORT.x - 30, FORT.y - 10, 150);
      cel.burst(fx, FORT.x - 30, FORT.y, 12, ['#e63946', '#ffd23f', '#3a86ff'], { max: 240 });
      floats.push({ x: FORT.x - 40, y: FORT.y - 80, text: `-${FOES[f.k].hurt} ♥`, color: '#ff4d6d', t: 1.1, big: true });
      if (lives <= 0 && !dying) {
        dying = 1.4; menu = null;
        banner = { t: 1.4, max: 1.4, title: { en: 'FORTRESS FALLEN!', tr: 'KALE DÜŞTÜ!' }, sub: null };
        A.sfx('trailer-boom', { vol: 0.6, max: 1600 });
        A.fx('cfxr2-explosion-lit-omni', FORT.x, FORT.y - 20, 320);
        cel.burst(fx, FORT.x, FORT.y - 30, 30, ['#e63946', '#ffd23f', '#3a86ff', '#ffffff'], { max: 420, rmax: 10 });
      }
    }
    waveGone(f);
  }

  function step(dt, api) {
    shake = Math.max(0, shake - dt * 30);
    fortHit = Math.max(0, fortHit - dt);
    hintT += dt;
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    for (const p of floats) { p.t -= dt; p.y -= 34 * dt; }
    floats = floats.filter(p => p.t > 0);
    if (dying) {
      dying -= dt;
      if (dying <= 0) { dying = 0; api.end(); }
      return;
    }
    // spawning / build time
    if (queue.length) {
      spawnT -= dt;
      if (spawnT <= 0) { const q = queue.shift(); spawn(q.k); spawnT = queue.length ? queue[0].gap : 0; if (!queue.length) buildT = 9; }
    } else {
      buildT -= dt;
      if (buildT <= 0) startWave();
    }
    // glue slows and nibbles
    for (const f of foes) { f.slow = 0; f.flash = Math.max(0, f.flash - dt); }
    for (const t of toys) {
      if (!t) continue;
      const s = toyStats(t), sl = SLOTS[t.slot];
      t.anim += dt;
      if (t.kind === 'glue') {
        for (const f of foes) if (Math.hypot(f.x - sl.x, f.y - sl.y) < s.range + f.r * 0.4) {
          f.slow = Math.max(f.slow, f.k === 'boss' ? s.slow * 0.5 : s.slow);
          hurt(f, s.dps * dt);
        }
        if (Math.random() < dt * 0.5 && foes.some(f => f.slow > 0)) A.sfx('potion-bubbles', { vol: 0.12, max: 400, rate: 1.4, voices: 2 });
      }
    }
    foes = foes.filter(f => f.hp > 0);
    // move the monsters
    for (const f of foes) {
      let mult = 1;
      if (f.k === 'frog') { f.hop += dt * 5; const s = Math.sin(f.hop); mult = s > 0 ? 0.15 + 1.75 * s : 0.12; }
      f.d += f.speed * mult * (1 - f.slow) * dt;
      f.spin += f.speed * mult * (1 - f.slow) * dt / f.r;
      const p = posAt(f.d, f.off);
      f.x = p.x; f.y = p.y;
      let da = p.a - f.a; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      f.a += da * Math.min(1, dt * 8);
      if (f.d >= LEN) leak(f);
    }
    foes = foes.filter(f => f.hp > 0);
    // toys shoot at the monster furthest along the path
    for (const t of toys) {
      if (!t || t.kind === 'glue') continue;
      const s = toyStats(t), sl = SLOTS[t.slot];
      t.cd -= dt;
      let tgt = null;
      for (const f of foes) if (Math.hypot(f.x - sl.x, f.y - sl.y) < s.range + f.r * 0.5 && (!tgt || f.d > tgt.d)) tgt = f;
      if (tgt) {
        const want = Math.atan2(tgt.y - sl.y, tgt.x - sl.x);
        let da = want - t.ang; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        t.ang += da * Math.min(1, dt * 14);
        if (t.cd <= 0) {
          t.cd = 1 / s.rate; t.fired = 0.12;
          const mx = sl.x + Math.cos(t.ang) * 30, my = sl.y - 8 + Math.sin(t.ang) * 30;
          if (t.kind === 'soldier') {
            shots.push({ kind: 'cork', x: mx, y: my, tgt, dmg: s.dmg, sp: 640, hits: [], left: 0, life: 1.2 });
            A.sfx('bow-release-1', { vol: 0.16, rate: rand(1.7, 2.1), max: 220, voices: 3 });
            cel.burst(fx, mx, my, 3, ['#ffffff', '#ffd23f'], { max: 90, life: 0.3, rmax: 4 });
          } else {
            shots.push({ kind: 'band', x: mx, y: my, tgt, dmg: s.dmg, sp: 560, hits: [], left: s.bounce, life: 1.6 });
            A.sfx('arrow-whoosh-twang', { vol: 0.22, rate: rand(1.2, 1.4), max: 450, voices: 3 });
          }
        }
      }
      t.fired = Math.max(0, (t.fired || 0) - dt);
    }
    // corks and rubber bands home in
    for (const b of shots) {
      b.life -= dt; b.spin = (b.spin || 0) + dt * 14;
      if (b.tgt && b.tgt.hp <= 0) b.tgt = null;
      if (!b.tgt) { b.life = Math.min(b.life, 0.15); b.x += (b.vx || 0) * dt; b.y += (b.vy || 0) * dt; continue; }
      const dx = b.tgt.x - b.x, dy = b.tgt.y - b.y, dd = Math.hypot(dx, dy);
      if (dd < b.tgt.r * 0.7 + 6) {
        const f = b.tgt;
        b.hits.push(f);
        hurt(f, b.dmg);
        cel.burst(fx, b.x, b.y, b.kind === 'band' ? 5 : 3, b.kind === 'band' ? ['#ff4d6d', '#ffffff'] : ['#c98b52', '#ffffff'], { max: 140, life: 0.35, rmax: 4 });
        if (b.kind === 'band') A.sfx('punch-hit', { vol: 0.18, rate: 1.6, max: 200, voices: 3 });
        if (b.left > 0) {
          let nx = null, nd = 160;
          for (const o of foes) if (o.hp > 0 && !b.hits.includes(o)) { const q = Math.hypot(o.x - f.x, o.y - f.y); if (q < nd) { nd = q; nx = o; } }
          if (nx) { b.left--; b.tgt = nx; b.dmg *= 0.8; continue; }
        }
        b.life = 0; continue;
      }
      b.vx = dx / dd * b.sp; b.vy = dy / dd * b.sp;
      b.x += b.vx * dt; b.y += b.vy * dt;
    }
    shots = shots.filter(b => b.life > 0);
    foes = foes.filter(f => f.hp > 0);
  }
  function update(dt, api) {
    step(dt, api);
    if (fast && !dying && api.state === 'playing') step(dt, api);
  }

  /* ---------- the radial picker ---------- */
  function menuOpts() {
    if (!menu) return [];
    const sl = SLOTS[menu.slot], t = toys[menu.slot];
    const below = sl.y < 300, cx = clamp(sl.x, 124, 836), R = 94;
    const angs = t ? [-35, 35] : [-60, 0, 60];
    const list = t ? [{ act: 'up' }, { act: 'sell' }] : [{ act: 'build', kind: 'soldier' }, { act: 'build', kind: 'band' }, { act: 'build', kind: 'glue' }];
    return list.map((o, i) => {
      const a = (below ? 90 : -90) + angs[i] * (below ? -1 : 1), r = a * Math.PI / 180;
      o.x = cx + Math.cos(r) * R; o.y = sl.y + Math.sin(r) * R;
      if (o.act === 'build') { o.cost = TOYS[o.kind].cost; o.ok = buttons >= o.cost; }
      if (o.act === 'up') { o.cost = t.lvl < 3 ? TOYS[t.kind].up[t.lvl - 1] : 0; o.ok = t.lvl < 3 && buttons >= o.cost; o.max = t.lvl >= 3; }
      if (o.act === 'sell') { o.cost = Math.floor(t.spent * 0.6); o.ok = true; }
      return o;
    });
  }
  function doOpt(o) {
    const sl = SLOTS[menu.slot];
    if (!o.ok) {
      A.sfx('sfx-wood-thud-error', { vol: 0.45 });
      floats.push({ x: o.x, y: o.y - 50, text: o.max ? A.t({ en: 'Max level!', tr: 'En üst seviye!' }) : A.t({ en: 'Need more buttons', tr: 'Daha çok düğme lazım' }), color: '#ffffff', t: 1 });
      return;
    }
    if (o.act === 'build') {
      buttons -= o.cost;
      const t = { kind: o.kind, slot: menu.slot, lvl: 1, cd: 0.3, ang: -Math.PI / 2, anim: 0, spent: o.cost };
      if (t.kind === 'glue') t.glue = gluePoints(t, toyStats(t));
      toys[menu.slot] = t;
      A.sfx('hammering-2', { vol: 0.4, max: 380 });
      A.sfx('door-squeak-wood', { vol: 0.25, rate: 2, max: 400 });
      A.fx('cfxr-lines-poof', sl.x, sl.y, 130);
      cel.burst(fx, sl.x, sl.y, 12, ['#ffd23f', '#ffffff', '#7fe3ff'], { max: 200 });
      menu = null;
    } else if (o.act === 'up') {
      const t = toys[menu.slot];
      buttons -= o.cost; t.spent += o.cost; t.lvl++;
      if (t.kind === 'glue') t.glue = gluePoints(t, toyStats(t));
      A.sfx('level-up', { vol: 0.4, max: 900 });
      A.fx('cfxr2-pickup-magic-stars', sl.x, sl.y - 10, 150);
      floats.push({ x: sl.x, y: sl.y - 46, text: A.t({ en: `Level ${t.lvl}!`, tr: `Seviye ${t.lvl}!` }), color: '#ffd23f', t: 1 });
      if (t.lvl >= 3) menu = null;
    } else if (o.act === 'sell') {
      buttons += o.cost;
      toys[menu.slot] = null;
      A.sfx('sfx-coin-bag', { vol: 0.4, max: 700 });
      A.fx('cfxr-smoke-poof', sl.x, sl.y, 110);
      floats.push({ x: sl.x, y: sl.y - 30, text: `+${o.cost}`, color: '#7fe3ff', t: 1, btn: true });
      menu = null;
    }
  }
  const inRect = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  function down(x, y, api) {
    if (api.time < 0.15 || dying) return;
    if (menu) {
      for (const o of menuOpts()) if (Math.hypot(x - o.x, y - o.y) < 46) { doOpt(o); return; }
    }
    if (inRect(x, y, NEXT_BTN)) { callNext(); return; }
    if (inRect(x, y, SPEED_BTN)) { fast = !fast; speedDemo = 0.6; api.sfx('sfx-ui-click-soft', { vol: 0.5 }); return; }
    let hit = -1, hd = 48;
    SLOTS.forEach((s, i) => { const d = Math.hypot(x - s.x, y - s.y); if (d < hd) { hd = d; hit = i; } });
    if (hit >= 0 && !(menu && menu.slot === hit)) { menu = { slot: hit, t: 0 }; api.sfx('sfx-ui-click-soft', { vol: 0.45 }); return; }
    menu = null;
  }
  function keyDown(code) {
    if (code === 'KeyN') callNext();
    if (code === 'KeyF') { fast = !fast; speedDemo = 0.6; }
  }

  /* ---------- drawing: the desk (cached) ---------- */
  function seeded(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function paintDesk(g) {
    const r = seeded(7);
    for (let i = 0; i < 9; i++) {
      const y = i * 70;
      g.fillStyle = i % 2 ? '#c88b50' : '#bd8046'; g.fillRect(0, y, W, 70);
      g.fillStyle = 'rgba(70,35,12,0.45)'; g.fillRect(0, y, W, 3);
      g.fillRect(((i * 337) % 700) + 120, y, 3, 70);
      g.strokeStyle = 'rgba(95,52,20,0.22)'; g.lineWidth = 2;
      for (let k = 0; k < 6; k++) { const cx = r() * W, cy = y + 18 + r() * 34; g.beginPath(); g.ellipse(cx, cy, 60 + r() * 90, 5 + r() * 6, 0, 0, Math.PI * 2); g.stroke(); }
    }
    // lamp light and vignette
    let gr = g.createRadialGradient(780, 40, 20, 780, 40, 560);
    gr.addColorStop(0, 'rgba(255,236,170,0.42)'); gr.addColorStop(1, 'rgba(255,236,170,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    gr = g.createRadialGradient(W / 2, H / 2, 260, W / 2, H / 2, 640);
    gr.addColorStop(0, 'rgba(40,18,6,0)'); gr.addColorStop(1, 'rgba(40,18,6,0.4)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // desk clutter
    g.save(); g.translate(470, 82); g.rotate(-0.12);
    cel.rect(g, -32, -30, 64, 60, '#fff07a', { line: 4, depth: 5 }, 3);
    cel.rect(g, -32, -30, 64, 12, '#ffe14a', { line: 0, depth: 0 }, 0);
    cel.star(g, 0, 6, 15, 7, 5, '#ff8fb1', { line: 3, depth: 0 });
    g.restore();
    g.save(); g.translate(470, 588); g.rotate(-0.04);
    cel.rect(g, -120, -11, 210, 22, '#ffcf3f', { line: 4, depth: 5 }, 3);
    cel.poly(g, [[90, -11], [124, 0], [90, 11]], '#f2c99a', { line: 4, depth: 0 });
    cel.poly(g, [[114, -4], [124, 0], [114, 4]], '#333', { line: 2, depth: 0 });
    cel.rect(g, -146, -11, 28, 22, '#ff8fb1', { line: 4, depth: 4 }, 5);
    cel.rect(g, -124, -12, 10, 24, '#b8c0d0', { line: 3, depth: 0 }, 1);
    g.restore();
    [['#e63946', 720, 568, 0.3], ['#3a86ff', 760, 580, -0.2], ['#06a77d', 805, 566, 0.1]].forEach(([c, x, y, a]) => {
      g.save(); g.translate(x, y); g.rotate(a);
      cel.rect(g, -26, -7, 46, 14, c, { line: 3, depth: 4 }, 4); cel.poly(g, [[20, -7], [32, 0], [20, 7]], c, { line: 3, depth: 0 });
      g.restore();
    });
    g.save(); g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(40, 470); g.lineTo(40, 500); g.arc(52, 500, 12, Math.PI, 0, true); g.lineTo(64, 462); g.arc(55, 462, 9, 0, Math.PI, true); g.lineTo(46, 494); g.stroke();
    g.strokeStyle = '#c9d2e3'; g.lineWidth = 3; g.stroke(); g.restore();
    // the path: book stacks down, rulers across, a big book on every corner
    for (let i = 0; i < SEGS.length; i++) {
      const s = SEGS[i];
      if (s.ux !== 0) continue;
      const x = s.x1, ya = Math.min(s.y1, s.y2), yb = Math.max(s.y1, s.y2);
      for (let y = ya; y < yb;) {
        const h = Math.min(yb - y, 38 + r() * 24), j = r() * 6 - 3, c = BOOKS[Math.floor(r() * BOOKS.length)];
        cel.rect(g, x - 33 + j, y, 66, h - 2, c, { line: 4, depth: 6 }, 4);
        cel.rect(g, x + 25 + j, y + 3, 6, h - 8, '#fff6dc', { line: 2, depth: 0 }, 1);
        cel.rect(g, x - 16 + j, y + h / 2 - 8, 30, 14, cel.mixHex(c, '#ffffff', 0.55), { line: 2, depth: 0 }, 2);
        y += h;
      }
    }
    const RULERS = ['#ffd65a', '#9fdcff', '#b6ea7a', '#ffb3c7'];
    let ri = 0;
    for (const s of SEGS) {
      if (s.uy !== 0) continue;
      const y = s.y1, xa = Math.max(-20, Math.min(s.x1, s.x2)), xb = Math.max(s.x1, s.x2), col = RULERS[ri++ % RULERS.length];
      cel.rect(g, xa, y - 29, xb - xa, 58, col, { line: 5, depth: 6 }, 4);
      g.save(); g.strokeStyle = 'rgba(26,16,48,0.85)'; g.lineWidth = 2; g.beginPath();
      for (let x = xa + 8, k = 0; x < xb - 4; x += 10, k++) { const l = k % 10 === 0 ? 17 : k % 5 === 0 ? 12 : 7; g.moveTo(x, y - 27); g.lineTo(x, y - 27 + l); }
      g.stroke();
      g.fillStyle = 'rgba(26,16,48,0.8)'; g.font = `12px ${cel.FONT}`; g.textAlign = 'center';
      for (let x = xa + 8, k = 0; x < xb - 14; x += 100, k++) if (k) g.fillText(String(k * 10), x, y - 2);
      g.restore();
    }
    for (let i = 1; i < PATH.length - 1; i++) {
      const [x, y] = PATH[i], c = BOOKS[(i * 3) % BOOKS.length];
      cel.rect(g, x - 39, y - 39, 78, 78, c, { line: 5, depth: 8 }, 6);
      cel.rect(g, x - 39, y - 39, 12, 78, cel.shade(c, 0.8), { line: 3, depth: 0 }, 3);
      cel.rect(g, x - 18, y - 14, 44, 24, cel.mixHex(c, '#ffffff', 0.6), { line: 3, depth: 0 }, 3);
      cel.star(g, x + 4, y - 2, 7, 3, 5, c, { line: 2, depth: 0 });
    }
    // the waste-paper bin the monsters crawl out of
    cel.circle(g, 22, 170, 58, '#6b7a99', { line: 5, depth: 10 });
    cel.circle(g, 22, 170, 46, '#2b3045', { line: 4, depth: 0 });
    g.save(); g.strokeStyle = 'rgba(160,175,205,0.5)'; g.lineWidth = 2;
    for (let a = 0; a < 12; a++) { g.beginPath(); g.moveTo(22 + Math.cos(a / 2) * 47, 170 + Math.sin(a / 2) * 47); g.lineTo(22 + Math.cos(a / 2) * 57, 170 + Math.sin(a / 2) * 57); g.stroke(); }
    g.restore();
    for (let k = 0; k < 5; k++) { const a = k * 1.3, rr = 14 + (k % 2) * 8; drawCrumple(g, 22 + Math.cos(a) * 20, 170 + Math.sin(a) * 20, rr, k, '#e9e4d6'); }
  }
  function drawCrumple(ctx, x, y, r, rot, color, o) {
    const pts = [];
    for (let i = 0; i < 9; i++) { const a = rot + i * Math.PI * 2 / 9, k = 0.82 + ((i * 7 + 3) % 5) * 0.07; pts.push([x + Math.cos(a) * r * k, y + Math.sin(a) * r * k]); }
    cel.poly(ctx, pts, color, o || { line: 3, depth: 4 });
  }

  /* ---------- drawing: toys ---------- */
  function drawButtonIcon(ctx, x, y, r) {
    cel.circle(ctx, x, y, r, '#4cc9f0', { line: Math.max(2, r * 0.25), depth: r * 0.3, shade: '#2a8fb8' });
    ctx.save(); ctx.fillStyle = INK;
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.beginPath(); ctx.arc(x + dx * r * 0.28, y + dy * r * 0.28, Math.max(1.2, r * 0.13), 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  function drawSoldier(ctx, x, y, ang, lvl, anim, fired, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const face = Math.cos(ang) < 0 ? -1 : 1;
    cel.ellipse(ctx, 0, 14, 26, 12, 0, '#4caf50', { line: 4, depth: 4 });
    ctx.scale(face, 1);
    const kw = Math.cos(anim * 5);   // the wind-up key turns
    cel.rect(ctx, -22, -24, 10, 5, '#c9a227', { line: 3, depth: 0 }, 2);
    cel.ellipse(ctx, -24, -21.5, 3 + 6 * Math.abs(kw), 8, 0, '#ffd23f', { line: 3, depth: 2 });
    cel.rect(ctx, -9, -4, 7, 18, '#2b3a8c', { line: 3, depth: 2 }, 2);
    cel.rect(ctx, 2, -4, 7, 18, '#2b3a8c', { line: 3, depth: 2 }, 2);
    cel.rect(ctx, -12, -30, 24, 28, '#e63946', { line: 4, depth: 5 }, 6);
    ctx.save(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-10, -27); ctx.lineTo(10, -6); ctx.moveTo(10, -27); ctx.lineTo(-10, -6); ctx.stroke(); ctx.restore();
    for (let i = 1; i < lvl; i++) cel.poly(ctx, [[-12, -22 + i * 6], [-6, -26 + i * 6], [0, -22 + i * 6]], '#ffd23f', { line: 2, depth: 0 });
    cel.circle(ctx, 0, -38, 10, '#ffd9b3', { line: 4, depth: 3 });
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(4, -38, 1.8, 0, Math.PI * 2); ctx.arc(-2, -38, 1.8, 0, Math.PI * 2); ctx.fill();
    cel.rect(ctx, -10, -66, 20, 26, '#1d1b33', { line: 4, depth: 4 }, 7);
    cel.circle(ctx, 0, -66, 5, '#ffd23f', { line: 3, depth: 0 });
    let la = Math.atan2(Math.sin(ang), Math.cos(ang) * face);
    la = clamp(la, -1.2, 1.2);
    ctx.save(); ctx.translate(4, -18); ctx.rotate(la); ctx.translate(fired > 0 ? -3 : 0, 0);
    cel.rect(ctx, 0, -3.5, 26, 7, '#8b5a2b', { line: 3, depth: 2 }, 2);
    cel.rect(ctx, 20, -2.5, 16, 5, '#8a8fa8', { line: 3, depth: 0 }, 1);
    if (fired > 0) cel.star(ctx, 42, 0, 9, 4, 5, '#ffd23f', { line: 2, depth: 0 });
    ctx.restore();
    ctx.restore();
  }
  function drawBand(ctx, x, y, ang, lvl, cdK, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    cel.rect(ctx, -24, -16, 48, 40, '#c98b52', { line: 4, depth: 6 }, 8);
    for (let i = 1; i < lvl; i++) cel.star(ctx, -24 + i * 16, 18, 6, 3, 5, '#ffd23f', { line: 2, depth: 0 });
    ctx.translate(0, -4); ctx.rotate(ang);
    const pull = 16 * clamp(1 - cdK, 0, 1);
    cel.rect(ctx, -26, -6, 30, 12, '#ffcf3f', { line: 4, depth: 3 }, 3);
    cel.rect(ctx, -32, -6, 8, 12, '#ff8fb1', { line: 3, depth: 0 }, 3);
    cel.line(ctx, 2, 0, 24, -15, '#ffcf3f', 7);
    cel.line(ctx, 2, 0, 24, 15, '#ffcf3f', 7);
    cel.circle(ctx, 25, -15, 5, '#ff8fb1', { line: 3, depth: 0 });
    cel.circle(ctx, 25, 15, 5, '#ff8fb1', { line: 3, depth: 0 });
    ctx.save(); ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(25, -15); ctx.lineTo(20 - pull, 0); ctx.lineTo(25, 15);
    ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = '#ff4d6d'; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.restore();
    if (pull > 8) cel.circle(ctx, 20 - pull, 0, 5, '#ff4d6d', { line: 3, depth: 0 });
    ctx.restore();
  }
  function drawGlue(ctx, x, y, lvl, anim, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    cel.ellipse(ctx, 0, 14, 28, 12, 0, '#eef3ff', { line: 3, depth: 4, shade: '#c6d2ee' });
    const sq = 1 + 0.06 * Math.sin(anim * 4);
    ctx.save(); ctx.scale(sq, 2 - sq);
    cel.rect(ctx, -14, -30, 28, 42, '#ffffff', { line: 4, depth: 6, shade: '#d5dcef' }, 10);
    cel.rect(ctx, -14, -18, 28, 15, '#3a86ff', { line: 3, depth: 0 }, 2);
    cel.shape(ctx, c => { c.moveTo(0, -16); c.quadraticCurveTo(6, -9, 0, -6); c.quadraticCurveTo(-6, -9, 0, -16); c.closePath(); }, '#ffffff', { line: 2, depth: 0 });
    cel.poly(ctx, [[-9, -30], [9, -30], [0, -50]], '#ff8c1a', { line: 4, depth: 3 });
    ctx.restore();
    for (let i = 1; i < lvl; i++) cel.star(ctx, -14 + i * 9, 22, 5, 2.5, 5, '#ffd23f', { line: 2, depth: 0 });
    const dp = (anim * 0.9) % 1;
    if (dp < 0.6) cel.circle(ctx, 0, -50 + dp * 30, 3 + dp * 3, '#ffffff', { line: 2, depth: 0 });
    ctx.restore();
  }
  function drawToy(ctx, t, x, y, s) {
    const T = TOYS[t.kind];
    if (t.kind === 'soldier') drawSoldier(ctx, x, y, t.ang, t.lvl, t.anim, t.fired || 0, s);
    else if (t.kind === 'band') drawBand(ctx, x, y, t.ang, t.lvl, t.cd * T.rate * LV_RATE[t.lvl - 1] * rateK, s);
    else drawGlue(ctx, x, y, t.lvl, t.anim, s);
  }

  /* ---------- drawing: paper monsters ---------- */
  function drawFoe(ctx, f, time) {
    const white = f.flash > 0;
    ctx.save(); ctx.translate(f.x, f.y);
    if (f.k === 'blob') {
      const pts = f.seed.map((k, i) => { const a = f.spin + i * Math.PI * 2 / 9; return [Math.cos(a) * f.r * k, Math.sin(a) * f.r * k]; });
      cel.poly(ctx, pts, white ? '#ffffff' : '#efe9d8', { line: 4, depth: 6, shade: '#c9c0a8' });
      ctx.save(); ctx.strokeStyle = 'rgba(26,16,48,0.45)'; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i < 3; i++) { const a = f.spin * 1 + i * 2.1; ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4); ctx.lineTo(Math.cos(a + 0.5) * f.r * 0.8, Math.sin(a + 0.5) * f.r * 0.8); }
      ctx.stroke(); ctx.restore();
      eyes(ctx, -7, -4, 7, -4, 5, true);
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-6, 7); ctx.lineTo(-2, 4); ctx.lineTo(2, 7); ctx.lineTo(6, 4); ctx.stroke(); ctx.restore();
    } else if (f.k === 'plane') {
      ctx.rotate(f.a + Math.sin(time * 9 + f.hop) * 0.08);
      cel.poly(ctx, [[26, 0], [-18, -20], [-9, 0], [-18, 20]], white ? '#ffffff' : '#cfe6ff', { line: 4, depth: 5, shade: '#9fc3ec' });
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(24, 0); ctx.lineTo(-9, 0); ctx.stroke();
      ctx.strokeStyle = 'rgba(58,134,255,0.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-6, -13); ctx.lineTo(10, -6); ctx.moveTo(-6, 13); ctx.lineTo(10, 6); ctx.stroke(); ctx.restore();
      ctx.rotate(-f.a);
      eyes(ctx, -4, -6, 5, -6, 4, true);
    } else if (f.k === 'frog') {
      const lift = Math.max(0, Math.sin(f.hop)) * 12;
      ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(0, 6, 18, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.translate(0, -lift); ctx.rotate(f.a);
      const c = white ? '#ffffff' : '#6fd36a';
      cel.poly(ctx, [[-14, -10], [-24, -20], [-20, -4]], c, { line: 3, depth: 0 });
      cel.poly(ctx, [[-14, 10], [-24, 20], [-20, 4]], c, { line: 3, depth: 0 });
      cel.poly(ctx, [[22, 0], [6, -18], [-16, -12], [-22, 0], [-16, 12], [6, 18]], c, { line: 4, depth: 6, shade: '#43a046' });
      ctx.save(); ctx.strokeStyle = 'rgba(26,16,48,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(-22, 0); ctx.moveTo(6, -18); ctx.lineTo(-4, 0); ctx.lineTo(6, 18); ctx.stroke(); ctx.restore();
      cel.circle(ctx, 12, -9, 6, '#ffffff', { line: 3, depth: 0 }); cel.circle(ctx, 12, 9, 6, '#ffffff', { line: 3, depth: 0 });
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(14, -9, 2.6, 0, Math.PI * 2); ctx.arc(14, 9, 2.6, 0, Math.PI * 2); ctx.fill();
    } else {
      const flap = 1 + 0.3 * Math.sin(time * 6);
      ctx.rotate(f.a);
      const c = white ? '#ffffff' : '#ff6f9f', dark = '#d94a7c';
      cel.poly(ctx, [[-8, -6], [-30, -62 * flap], [-46, -50 * flap], [-30, -8]], cel.mixHex(c, '#ffd23f', 0.25), { line: 4, depth: 6 });
      cel.poly(ctx, [[-8, 6], [-30, 62 * flap], [-46, 50 * flap], [-30, 8]], cel.mixHex(c, '#ffd23f', 0.25), { line: 4, depth: 6 });
      cel.poly(ctx, [[-36, 0], [-74, -14], [-62, 0], [-74, 14]], c, { line: 4, depth: 4, shade: dark });
      cel.poly(ctx, [[40, 0], [10, -20], [-40, -10], [-40, 10], [10, 20]], c, { line: 5, depth: 8, shade: dark });
      cel.poly(ctx, [[66, 0], [42, -16], [32, 0], [42, 16]], c, { line: 4, depth: 5, shade: dark });
      cel.poly(ctx, [[40, -12], [30, -28], [34, -10]], '#ffd23f', { line: 3, depth: 0 });
      cel.poly(ctx, [[40, 12], [30, 28], [34, 10]], '#ffd23f', { line: 3, depth: 0 });
      cel.circle(ctx, 48, -6, 4.5, '#ffd23f', { line: 2.5, depth: 0 }); cel.circle(ctx, 48, 6, 4.5, '#ffd23f', { line: 2.5, depth: 0 });
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(49, -6, 1.8, 0, Math.PI * 2); ctx.arc(49, 6, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    if (f.slow > 0) {
      ctx.save(); ctx.globalAlpha = 0.85;
      cel.circle(ctx, f.x - 6, f.y + f.r * 0.5, 5, '#ffffff', { line: 2, depth: 0 });
      cel.circle(ctx, f.x + 5, f.y + f.r * 0.6, 3.5, '#ffffff', { line: 2, depth: 0 });
      ctx.restore();
    }
    if (f.hp < f.max || f.k === 'boss') {
      const w = f.k === 'boss' ? 90 : 38, y0 = f.y - f.r - (f.k === 'boss' ? 30 : 14);
      cel.rect(ctx, f.x - w / 2, y0, w, 9, '#1a1030', { line: 2, depth: 0 }, 4);
      cel.rect(ctx, f.x - w / 2 + 2, y0 + 2, (w - 4) * clamp(f.hp / f.max, 0, 1), 5, f.hp / f.max > 0.4 ? '#5de2a5' : '#ff5a5a', { line: 0, depth: 0 }, 2);
    }
  }
  function eyes(ctx, x1, y1, x2, y2, r, angry) {
    cel.circle(ctx, x1, y1, r, '#ffffff', { line: 2.5, depth: 0 }); cel.circle(ctx, x2, y2, r, '#ffffff', { line: 2.5, depth: 0 });
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x1 + 1, y1 + 1, r * 0.45, 0, Math.PI * 2); ctx.arc(x2 + 1, y2 + 1, r * 0.45, 0, Math.PI * 2); ctx.fill();
    if (angry) { ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x1 - r, y1 - r - 2); ctx.lineTo(x1 + r, y1 - r + 1); ctx.moveTo(x2 + r, y2 - r - 2); ctx.lineTo(x2 - r, y2 - r + 1); ctx.stroke(); ctx.restore(); }
  }

  function drawFort(ctx) {
    const wob = fortHit > 0 ? Math.sin(fortHit * 60) * 4 * fortHit * 2 : 0;
    ctx.save(); ctx.translate(FORT.x + wob, FORT.y);
    ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(4, 34, 62, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    cel.rect(ctx, -22, -34, 44, 66, '#ffd23f', { line: 5, depth: 7 }, 3);
    cel.shape(ctx, c => { c.moveTo(-13, 32); c.lineTo(-13, 4); c.arc(0, 4, 13, Math.PI, 0); c.lineTo(13, 32); c.closePath(); }, '#5a3a22', { line: 4, depth: 0 });
    for (const [x, c, l] of [[-56, '#e63946', 'A'], [22, '#3a86ff', 'B']]) {
      cel.rect(ctx, x, -60, 34, 92, c, { line: 5, depth: 7 }, 3);
      for (let k = 0; k < 3; k++) cel.rect(ctx, x + k * 12, -72, 10, 14, c, { line: 4, depth: 3 }, 2);
      cel.rect(ctx, x + 6, -40, 22, 22, '#ffffff', { line: 3, depth: 0 }, 3);
      cel.text(ctx, l, x + 17, -29, 18, c, { line: 3 });
    }
    for (let k = 0; k < 4; k++) cel.rect(ctx, -22 + k * 11.5, -44, 9, 12, '#ffd23f', { line: 3, depth: 2 }, 2);
    cel.line(ctx, 39, -72, 39, -112, '#8b5a2b', 4);
    const wv = Math.sin(A.time * 6) * 5;
    cel.poly(ctx, [[41, -112], [72, -104 + wv * 0.4], [41, -94]], '#06d6a0', { line: 4, depth: 0 });
    ctx.restore();
  }

  function drawPill(ctx, x, y, w, h, color) { cel.rect(ctx, x, y, w, h, color || '#ffffff', { line: 4, depth: 5 }, h / 2); }
  function drawHeart(ctx, x, y, s, color) {
    cel.shape(ctx, c => { c.moveTo(x, y + s * 0.9); c.bezierCurveTo(x - s * 1.6, y - s * 0.1, x - s * 0.7, y - s * 1.3, x, y - s * 0.4); c.bezierCurveTo(x + s * 0.7, y - s * 1.3, x + s * 1.6, y - s * 0.1, x, y + s * 0.9); c.closePath(); }, color, { line: 3, depth: s * 0.25 });
  }
  function drawEraser(ctx, x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.3);
    cel.rect(ctx, -s, -s * 0.55, s * 2, s * 1.1, '#ff8fb1', { line: 3, depth: 3 }, 3);
    cel.rect(ctx, s * 0.1, -s * 0.55, s * 0.9, s * 1.1, '#7fc8ff', { line: 3, depth: 0 }, 2);
    ctx.restore();
  }

  function draw(ctx, api) {
    if (!bgCan) {
      bgCan = document.createElement('canvas'); bgCan.width = W * 2; bgCan.height = H * 2;
      const g = bgCan.getContext('2d'); g.scale(2, 2); paintDesk(g);
    }
    const time = api.time;
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake) * 0.6, rand(-shake, shake) * 0.6);
    ctx.drawImage(bgCan, 0, 0, W, H);
    // glue smears on the path
    for (const t of toys) if (t && t.glue) {
      ctx.save(); ctx.globalAlpha = 0.55;
      for (const p of t.glue) cel.circle(ctx, p.x, p.y, p.r, '#f4f8ff', { line: 0, depth: 0 });
      ctx.globalAlpha = 0.35;
      for (const p of t.glue) cel.circle(ctx, p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.3, '#ffffff', { line: 0, depth: 0 });
      ctx.restore();
    }
    // build slots
    SLOTS.forEach((s, i) => {
      if (toys[i]) return;
      const pulse = api.state === 'playing' && !queue.length ? 1 + 0.05 * Math.sin(time * 4 + i) : 1, sel = menu && menu.slot === i;
      ctx.save(); ctx.translate(s.x, s.y); ctx.scale(pulse, pulse);
      cel.circle(ctx, 0, 0, 32, sel ? 'rgba(255,240,150,0.75)' : 'rgba(255,255,255,0.35)', { line: 0, depth: 0 });
      ctx.save(); ctx.setLineDash([9, 7]); ctx.lineWidth = 4; ctx.strokeStyle = sel ? '#ffd23f' : 'rgba(26,16,48,0.7)';
      ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      cel.text(ctx, '+', 0, 2, 34, '#ffffff', { line: 6 });
      ctx.restore();
    });
    drawFort(ctx);
    // range of the selected toy
    if (menu && toys[menu.slot]) {
      const t = toys[menu.slot], sl = SLOTS[menu.slot], r = toyStats(t).range;
      ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3; ctx.setLineDash([12, 8]);
      ctx.beginPath(); ctx.arc(sl.x, sl.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    const sorted = foes.slice().sort((a, b) => a.y - b.y);
    for (const f of sorted) if (f.x != null) drawFoe(ctx, f, time);
    toys.forEach(t => { if (t) { const sl = SLOTS[t.slot]; drawToy(ctx, t, sl.x, sl.y + 4, 0.92 + 0.06 * t.lvl); } });
    for (const b of shots) {
      if (b.kind === 'cork') {
        const a = Math.atan2(b.vy || 0, b.vx || 1);
        cel.ellipse(ctx, b.x, b.y, 7, 4.5, a, '#c98b52', { line: 2.5, depth: 0 });
      } else {
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.spin);
        ctx.beginPath(); ctx.ellipse(0, 0, 10, 5, 0, 0, Math.PI * 2);
        ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = '#ff4d6d'; ctx.lineWidth = 3.5; ctx.stroke();
        ctx.restore();
      }
    }
    cel.particles(ctx, fx, 1 / 60);
    for (const p of floats) {
      ctx.save(); ctx.globalAlpha = clamp(p.t * 2.5, 0, 1);
      if (p.btn) { drawButtonIcon(ctx, p.x - 16, p.y, 8); cel.text(ctx, p.text, p.x + 8, p.y, 22, p.color); }
      else cel.text(ctx, p.text, clamp(p.x, 170, W - 170), p.y, p.big ? 30 : 22, p.color);
      ctx.restore();
    }
    ctx.restore();

    if (api.state === 'playing' || api.state === 'paused') drawHud(ctx, api, time);
    if (menu) drawMenu(ctx, api);
    if (banner) {
      const k = banner.t / banner.max, pop = k > 0.85 ? 1 + (k - 0.85) * 3 : 1;
      ctx.save(); ctx.globalAlpha = clamp(banner.t * 2, 0, 1); ctx.translate(W / 2, 236); ctx.scale(pop, pop);
      cel.text(ctx, api.t(banner.title), 0, 0, 64, banner.title.en.indexOf('FALLEN') >= 0 ? '#ff4d6d' : '#ffd23f');
      if (banner.sub) cel.text(ctx, api.t(banner.sub), 0, 52, 30, '#ffffff');
      ctx.restore();
    }
    if (api.state === 'playing' && wave === 0 && !toys.some(Boolean) && !menu) {
      cel.text(ctx, api.t({ en: 'Tap a + spot to build a toy!', tr: 'Oyuncak kurmak için bir + noktasına dokun!' }), 300, 110 + Math.sin(hintT * 4) * 6, api.lang === 'tr' ? 23 : 26, '#ffd23f');
    }
  }

  function drawHud(ctx, api, time) {
    // buttons (the in-run money), lives, eraser shields, wave
    drawPill(ctx, 566, 14, 132, 50);
    drawButtonIcon(ctx, 594, 39, 15);
    cel.text(ctx, String(buttons), 646, 40, 28, '#7fe3ff');
    drawPill(ctx, 708, 14, 108, 50);
    drawHeart(ctx, 734, 40, 13, lives <= 3 ? '#ff2d55' : '#ff4d6d');
    cel.text(ctx, String(lives), 778, 40, 28, lives <= 3 ? '#ff4d6d' : '#ffffff');
    for (let i = 0; i < shields; i++) drawEraser(ctx, 728 + i * 30, 76, 12);
    drawPill(ctx, 826, 14, 120, 50);
    cel.text(ctx, api.t({ en: `Wave ${Math.max(1, wave)}`, tr: `Dalga ${Math.max(1, wave)}` }), 886, 40, 24, '#ffd23f');
    // next wave / speed buttons
    const b = NEXT_BTN, busy = queue.length > 0;
    const ready = !busy && !dying;
    ctx.save(); if (ready) { const k = 1 + 0.03 * Math.sin(time * 6); ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.scale(k, k); ctx.translate(-b.x - b.w / 2, -b.y - b.h / 2); }
    cel.rect(ctx, b.x, b.y, b.w, b.h, ready ? '#06d6a0' : '#8a8fa8', { line: 5, depth: 7 }, 18);
    if (ready) {
      cel.poly(ctx, [[b.x + 18, b.y + 18], [b.x + 38, b.y + 31], [b.x + 18, b.y + 44]], '#ffffff', { line: 3, depth: 0 });
      cel.text(ctx, api.t({ en: 'NEXT WAVE', tr: 'SONRAKİ DALGA' }), b.x + 132, b.y + 22, api.lang === 'tr' ? 19 : 22, '#ffffff');
      const bonus = wave > 0 ? Math.ceil(buildT) : 0;
      cel.text(ctx, bonus > 0 ? api.t({ en: `now: +${bonus} buttons`, tr: `şimdi: +${bonus} düğme` }) : `${Math.ceil(buildT)}s`, b.x + 132, b.y + 45, 16, '#fff6b0', { line: 3 });
    } else cel.text(ctx, api.t({ en: `Wave ${wave}: ${queue.length + foes.length} left`, tr: `Dalga ${wave}: ${queue.length + foes.length} kaldı` }), b.x + b.w / 2, b.y + b.h / 2 + 1, 18, '#ffffff', { line: 3 });
    ctx.restore();
    const s = SPEED_BTN;
    cel.rect(ctx, s.x, s.y, s.w, s.h, fast ? '#ffd23f' : '#ffffff', { line: 5, depth: 7 }, 16);
    for (const dx of [0, 15]) cel.poly(ctx, [[s.x + 16 + dx, s.y + 15], [s.x + 31 + dx, s.y + 25], [s.x + 16 + dx, s.y + 35]], fast ? '#ff7a2f' : '#8a8fa8', { line: 3, depth: 0 });
    cel.text(ctx, fast ? 'x2' : 'x1', s.x + s.w / 2, s.y + 48, 16, fast ? '#ff7a2f' : '#5a5f78', { line: 3 });
  }

  function drawMenu(ctx, api) {
    const sl = SLOTS[menu.slot], t = toys[menu.slot], opts = menuOpts();
    for (const o of opts) cel.line(ctx, sl.x, sl.y, o.x, o.y, '#fff6b0', 4);
    cel.circle(ctx, sl.x, sl.y, 12, '#ffd23f', { line: 4, depth: 0 });
    for (const o of opts) {
      const ok = o.ok;
      cel.circle(ctx, o.x, o.y, 42, ok ? '#fff3c4' : '#c9c3d3', { line: 5, depth: 7, shade: ok ? '#f0d68a' : '#a8a1b5' });
      ctx.save(); if (!ok) ctx.globalAlpha = 0.55;
      if (o.act === 'build') drawToy(ctx, { kind: o.kind, lvl: 1, ang: -0.4, anim: api.time, cd: 0, fired: 0 }, o.x, o.y + (o.kind === 'soldier' ? 14 : 6), o.kind === 'soldier' ? 0.62 : 0.78);
      else if (o.act === 'up') cel.poly(ctx, [[o.x, o.y - 24], [o.x + 20, o.y - 2], [o.x + 9, o.y - 2], [o.x + 9, o.y + 18], [o.x - 9, o.y + 18], [o.x - 9, o.y - 2], [o.x - 20, o.y - 2]], o.max ? '#8a8fa8' : '#06d6a0', { line: 4, depth: 4 });
      else { drawButtonIcon(ctx, o.x - 8, o.y - 4, 13); drawButtonIcon(ctx, o.x + 10, o.y + 6, 11); }
      ctx.restore();
      const label = o.act === 'build' ? api.t(TOYS[o.kind].short) : o.act === 'up' ? api.t({ en: 'Upgrade', tr: 'Geliştir' }) : api.t({ en: 'Sell', tr: 'Sat' });
      ctx.save(); ctx.font = `16px ${cel.FONT}`; const lw = ctx.measureText(label).width + 20; ctx.restore();
      cel.rect(ctx, o.x - lw / 2, o.y - 56, lw, 24, '#3b2560', { line: 3, depth: 0 }, 12);
      cel.text(ctx, label, o.x, o.y - 43, 16, '#ffffff', { line: 3 });
      const ct = o.max ? api.t({ en: 'MAX', tr: 'TAM' }) : (o.act === 'sell' ? '+' : '') + o.cost;
      ctx.save(); ctx.font = `18px ${cel.FONT}`; const cw = ctx.measureText(ct).width + (o.max ? 20 : 40); ctx.restore();
      cel.rect(ctx, o.x - cw / 2, o.y + 30, cw, 26, '#ffffff', { line: 3, depth: 0 }, 13);
      if (!o.max) drawButtonIcon(ctx, o.x - cw / 2 + 14, o.y + 43, 8);
      cel.text(ctx, ct, o.x + (o.max ? 0 : 9), o.y + 44, 18, ok || o.act === 'sell' ? '#1d8fc4' : '#ff4d6d', { line: 3, ink: '#ffffff' });
    }
    if (t) {
      const info = `${api.t(TOYS[t.kind].name)} · ${api.t({ en: 'Lv', tr: 'Sv' })} ${t.lvl}`;
      const below = sl.y < 300, iy = below ? sl.y - 48 : sl.y + 50;
      cel.text(ctx, info, clamp(sl.x, 160, W - 160), iy, 20, '#ffffff', { line: 4 });
    }
  }

  AG.create({
    id: 'toyfort',
    title: { en: 'Toy Fortress', tr: 'Oyuncak Kalesi' },
    help: {
      en: 'Paper monsters crawl out of the bin and march along the rulers and books toward your toy-block fortress.\nTap a + spot to build a wind-up soldier (fast shots), a rubber-band turret (long range, bounces) or a glue trap (slows them). Tap a toy to upgrade or sell it.\nKills pay buttons to build more. Every monster that gets in costs lives: lose them all and the fortress falls!',
      tr: 'Kâğıt canavarlar çöp kutusundan çıkıp cetvellerin ve kitapların üstünden oyuncak blok kalene doğru yürüyor.\nBir + noktasına dokunup kurmalı asker (hızlı atış), lastik taret (uzun menzil, seken atış) ya da tutkal tuzağı (yavaşlatır) kur. Geliştirmek ya da satmak için bir oyuncağa dokun.\nHer avdan düğme kazanır, yeni oyuncak kurarsın. İçeri giren her canavar can götürür: hepsi biterse kale düşer!'
    },
    controls: {
      en: 'Tap a + spot to pick a toy · Tap a toy to upgrade or sell · Tap NEXT WAVE for a bonus, x2 to speed up (keys: N, F)',
      tr: 'Oyuncak seçmek için bir + noktasına dokun · Geliştirmek ya da satmak için oyuncağa dokun · Bonus için SONRAKİ DALGA, hızlandırmak için x2 düğmesine dokun (tuşlar: N, F)'
    },
    ambient: ['birds-1', 0.08],
    coinRate: 0.004, mastery: 30000,
    upgrades: [
      { id: 'stash', icon: '🫙', max: 5, cost: 25, name: { en: 'Button Jar', tr: 'Düğme Kavanozu' }, desc: { en: '+30 starting buttons per level', tr: 'Seviye başına +30 başlangıç düğmesi' } },
      { id: 'spring', icon: '⚙️', max: 5, cost: 40, name: { en: 'Tighter Springs', tr: 'Sıkı Yaylar' }, desc: { en: 'Toys reach 8% further and work 10% faster per level', tr: 'Oyuncaklar seviye başına %8 daha uzağa yetişir, %10 daha hızlı çalışır' } },
      { id: 'bounty', icon: '💰', max: 4, cost: 35, name: { en: 'Bounty Hunter', tr: 'Ödül Avcısı' }, desc: { en: '+15% buttons and +10% score per kill per level', tr: 'Seviye başına av başına +%15 düğme ve +%10 skor' } },
      { id: 'eraser', icon: '🧽', max: 2, cost: 80, grow: 2.2, name: { en: 'Eraser Shield', tr: 'Silgi Kalkanı' }, desc: { en: 'Rubs out the first monster that gets in, once per level', tr: 'İçeri giren ilk canavarı siler, seviye başına bir kez' } }
    ],
    init, reset, update, draw, down, keyDown
  });
})();
