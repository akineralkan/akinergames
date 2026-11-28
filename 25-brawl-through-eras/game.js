/* Brawl Through Eras / Çağlar Boyu Kapışma
   A single-lane base war. Train troops that march down the lane and fight whatever they meet, earn gold and XP from
   kills, evolve from the Stone Age to the Space Age and smash the enemy base. A run is a chain of stages that get
   tougher (the enemy evolves faster and hits harder) until your own base falls. */
(function () {
  const { W, H, cel, rand, clamp, pick } = AG;
  const INK = cel.INK;
  const tx = o => AG.tx(o);

  /* ---------- layout (960x600 game px) ---------- */
  const GY = 400;                          // the lane: every unit stands on this line
  const PB = 120, EB = 840;                // front edges of your base (left) and the enemy base (right)
  const PANEL_Y = 434;                     // the button bar starts here
  const BTN_Y = 476, BTN_W = 146, BTN_H = 116, BTN_GAP = 8, BTN_X0 = 22;
  const FFB = { x: 882, y: 10, w: 66, h: 54 };
  const QMAX = 5, FIELD_MAX = 12, FF_KEY = 'ag-eras-ff', USC = 1.14;
  const TEAM = ['#3d8bff', '#ff4b4b'], TEAM_L = ['#a6d0ff', '#ffb0a8'];

  /* ---------- the five eras ---------- */
  const EM = [1, 1.8, 3.2, 5.6, 10];       // HP and damage of an era's troops
  const CM = [1, 1.7, 2.8, 4.6, 7.5];      // gold prices (and income) of an era
  const EVO = [180, 600, 1100, 1700];      // XP to evolve out of each era
  const KINDS = ['melee', 'ranged', 'tank'];
  const KIND = {
    melee: { cost: 15, hp: 62, dmg: 10, rate: 0.85, range: 4, speed: 70, w: 30, train: 1.1, xp: 15 },
    ranged: { cost: 25, hp: 38, dmg: 8, rate: 1.15, range: 200, speed: 64, w: 28, train: 1.4, xp: 18 },
    tank: { cost: 70, hp: 250, dmg: 18, rate: 1.45, range: 4, speed: 50, w: 62, train: 2.8, xp: 45 }
  };
  const TANK_H = [70, 66, 56, 54, 100];
  const ERAS = [
    { name: { en: 'Stone Age', tr: 'Taş Devri' },
      units: [{ en: 'Clubber', tr: 'Sopacı' }, { en: 'Slinger', tr: 'Sapancı' }, { en: 'Mammoth', tr: 'Mamut' }],
      special: { en: 'Boulders', tr: 'Kaya Yağmuru' }, turret: { en: 'Catapult', tr: 'Mancınık' } },
    { name: { en: 'Knight Age', tr: 'Şövalye Çağı' },
      units: [{ en: 'Knight', tr: 'Şövalye' }, { en: 'Archer', tr: 'Okçu' }, { en: 'Ram', tr: 'Koçbaşı' }],
      special: { en: 'Arrow Rain', tr: 'Ok Yağmuru' }, turret: { en: 'Crossbow', tr: 'Arbalet' } },
    { name: { en: 'Musket Age', tr: 'Tüfek Çağı' },
      units: [{ en: 'Pikeman', tr: 'Mızrakçı' }, { en: 'Musketeer', tr: 'Tüfekçi' }, { en: 'Cannon', tr: 'Top' }],
      special: { en: 'Barrage', tr: 'Top Ateşi' }, turret: { en: 'Fort Gun', tr: 'Kale Topu' } },
    { name: { en: 'Modern Age', tr: 'Modern Çağ' },
      units: [{ en: 'Trooper', tr: 'Kalkancı' }, { en: 'Rifleman', tr: 'Nişancı' }, { en: 'Tank', tr: 'Tank' }],
      special: { en: 'Airstrike', tr: 'Hava Akını' }, turret: { en: 'Machine Gun', tr: 'Makineli' } },
    { name: { en: 'Space Age', tr: 'Uzay Çağı' },
      units: [{ en: 'Blade Bot', tr: 'Kılıç Bot' }, { en: 'Blaster', tr: 'Lazer Bot' }, { en: 'Mech', tr: 'Dev Robot' }],
      special: { en: 'Orbit Laser', tr: 'Uzay Lazeri' }, turret: { en: 'Laser Turret', tr: 'Lazer Taret' } }
  ];
  const ERA_SHOT = ['rock', 'arrow', 'ball', 'bullet', 'laser'];
  const TANK_SHOT = [null, null, 'shell', 'shell', 'laser'];
  const SHOT = { rock: { v: 430, arc: 46 }, arrow: { v: 560, arc: 38 }, ball: { v: 780, arc: 8 }, bullet: { v: 1150, arc: 0 },
    laser: { v: 1250, arc: 0 }, shell: { v: 620, arc: 34 } };
  // turret slots on each era's base, relative to (0, GY), drawn facing right
  const TSLOT = [[[92, -150], [22, -172]], [[104, -122], [56, -188]], [[110, -144], [86, -144]], [[96, -132], [32, -170]], [[112, -40], [56, -106]]];
  const TURRET_COST = [100, 240], TURRET_RANGE = 330, SPECIAL_CD = 36, SPECIAL_DMG = 62;
  const GROUND = ['#c98a4a', '#6fbf4a', '#cfab6e', '#6b6b78', '#4b3c7a'];

  const T = {
    stage: { en: 'STAGE {n}', tr: 'BÖLÜM {n}' },
    stageSub: { en: 'Smash the enemy base!', tr: 'Düşman üssünü yık!' },
    clear: { en: 'STAGE CLEAR!', tr: 'BÖLÜM TAMAM!' },
    clearSub: { en: 'On to a tougher battlefield...', tr: 'Sıradaki savaş alanı daha zorlu...' },
    evolve: { en: 'EVOLVE', tr: 'ÇAĞ ATLA' },
    evolveGo: { en: 'EVOLVE!', tr: 'ÇAĞ ATLA!' },
    maxEra: { en: 'TOP ERA', tr: 'SON ÇAĞ' },
    turret: { en: 'Turret', tr: 'Taret' },
    ready: { en: 'READY!', tr: 'HAZIR!' },
    full: { en: 'Queue full!', tr: 'Sıra dolu!' },
    noGold: { en: 'Need more gold!', tr: 'Daha çok altın lazım!' },
    noXp: { en: 'Need more XP!', tr: 'Daha çok XP lazım!' },
    wait: { en: 'Recharging...', tr: 'Doluyor...' },
    maxT: { en: 'MAX', tr: 'TAM' },
    lastStand: { en: 'LAST STAND!', tr: 'SON DİRENİŞ!' },
    lastSub: { en: 'Your base rises again!', tr: 'Üssün yeniden ayağa kalktı!' },
    fell: { en: 'YOUR BASE FELL!', tr: 'ÜSSÜN YIKILDI!' },
    enemyEvo: { en: 'Enemy evolved: {era}', tr: 'Düşman çağ atladı: {era}' },
    nextEra: { en: 'Enemy evolves in {s}s', tr: 'Düşman {s} sn sonra çağ atlar' },
    incoming: { en: 'INCOMING!', tr: 'DİKKAT!' },
    reinf: { en: 'Enemy reinforcements!', tr: 'Düşmana takviye geliyor!' },
    you: { en: 'YOU', tr: 'SEN' },
    foe: { en: 'ENEMY', tr: 'DÜŞMAN' },
    hint: { en: 'Tap a troop button to train it!', tr: 'Asker yetiştirmek için bir düğmeye dokun!' },
    hintEvo: { en: 'Tap EVOLVE: a whole new age!', tr: 'ÇAĞ ATLA\'ya dokun: yepyeni bir çağ!' },
    coin: { en: '+{n} coin', tr: '+{n} altın' },
    xp: { en: 'XP', tr: 'XP' }
  };
  const fill = (o, k, v) => tx(o).replace(k, v);

  let A, ff = false, dbgSpeed = 1, bgCache = {}, lastDraw = 0, rdt = 1 / 60;
  // upgrades (read every run)
  let incomeK = 1, startGold = 150, wallsK = 1, freeTurret = 0, bountyK = 1, scoreK = 1, lastStands = 0;
  // run state
  let stage, phase, phaseT, stT, gold, xp, pEra, eEra, eMax, eSM, overT, eIncomeK, eGold, ePlan, eEvoT, eEvoClock, eSpecCd;
  let units, corpses, shots, strikes, parts, pops, banner, queue, trainT, eQueue, eTrainT, base, turrets, tState;
  let spCd, shake, evoFlash, pAcc, btnPulse, hintT, hintEvoT, evoSeen, stats, fallT;

  /* ---------- small helpers ---------- */
  const lastSnd = {};
  function sfx(name, o, gap) {
    const now = performance.now();
    if (now - (lastSnd[name] || 0) < (gap == null ? 70 : gap)) return;
    lastSnd[name] = now;
    A.sfx(name, o);
  }
  function fx(id, x, y, size, o) { return A.fx(id, x, y, size, o); }
  function pop(text, x, y, color, size, o) {
    pops.push(Object.assign({ text, x, y, color: color || '#ffffff', size: size || 30, t: 0, dur: 1, vy: -50 }, o || {}));
    if (pops.length > 36) pops.shift();
  }
  function setBanner(text, sub, color, dur) { banner = { text, sub, color: color || '#ffd23f', t: 0, dur: dur || 2.2 }; }
  function pts(n) {
    pAcc += n * scoreK;
    const f = Math.floor(pAcc);
    if (f > 0) { pAcc -= f; A.addScore(f); }
  }
  const unitCost = (k, e) => Math.round(KIND[k].cost * CM[e]);
  const turretCost = () => turrets[0] >= 2 ? 0 : Math.round(TURRET_COST[turrets[0]] * CM[pEra]);
  const income = () => 3 * CM[pEra] * incomeK * (1 + 0.08 * (stage - 1));
  const canEvolve = () => pEra < 4 && xp >= EVO[pEra];
  const btnRect = i => ({ x: BTN_X0 + i * (BTN_W + BTN_GAP), y: BTN_Y, w: BTN_W, h: BTN_H });
  const inRect = (x, y, r, pad) => x >= r.x - (pad || 0) && x <= r.x + r.w + (pad || 0) && y >= r.y - (pad || 0) && y <= r.y + r.h + (pad || 0);
  const uHeight = u => (u.kind === 'tank' ? TANK_H[u.era] : u.era === 4 ? 80 : 74) * USC;
  function burst(x, y, n, colors, o) { cel.burst(parts, x, y, n, colors, o); if (parts.length > 260) parts.splice(0, parts.length - 260); }
  function limb(ctx, x1, y1, x2, y2, color, w) {
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = w + 5;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.restore();
  }
  function fitText(ctx, str, x, y, maxW, size, color, o) {
    ctx.save(); ctx.font = `${size}px ${cel.FONT}`;
    const w = ctx.measureText(str).width; ctx.restore();
    if (w > maxW) size = Math.max(10, Math.floor(size * maxW / w));
    cel.text(ctx, str, x, y, size, color, o);
  }
  function coin(ctx, x, y, r) {
    cel.circle(ctx, x, y, r, '#ffd23f', { line: 3, depth: r * 0.3, shade: '#e0a400' });
    cel.circle(ctx, x, y, r * 0.45, '#ffe680', { line: 1.5, depth: 0 });
  }
  const fmt = n => AG.fmt(n);

  /* ---------- lifecycle ---------- */
  function init(api) {
    A = api;
    try { ff = localStorage.getItem(FF_KEY) === '1'; } catch (_) { ff = false; }
    if (document.fonts && document.fonts.load) document.fonts.load('12px "Luckiest Guy"').catch(() => {});
    api.debug = () => ({ phase, stage, gold, xp, pEra, eEra, stT, nP: units[0].length, nE: units[1].length,
      baseP: base[0].hp / base[0].max, baseE: base[1].hp / base[1].max, queue: queue.length, spCd, turrets: turrets[0],
      stats, lastStands, ff, evoReady: canEvolve(), costs: KINDS.map(k => unitCost(k, pEra)), turretCost: turretCost(),
      btn: btnRect, FFB, field: FIELD_MAX });
    api.setSpeed = v => { dbgSpeed = v; };
  }

  function reset(api) {
    // Rule 2: every upgrade is read here, once per run
    incomeK = 1 + 0.12 * api.lvl('war-chest');
    startGold = 150 + 45 * api.lvl('war-chest');
    wallsK = 1 + 0.15 * api.lvl('walls');
    freeTurret = api.lvl('walls') >= 2 ? 1 : 0;
    bountyK = 1 + 0.15 * api.lvl('bounty');
    scoreK = 1 + 0.08 * api.lvl('bounty');
    lastStands = api.lvl('last-stand');
    pEra = 0; xp = 0; gold = startGold; stage = 0; turrets = [freeTurret, 0];
    base = [{ hp: 1, max: 1, hit: 0 }, { hp: 1, max: 1, hit: 0 }];
    stats = { kills: 0, lost: 0, stagesWon: 0, evolves: 0, saves: 0, specials: 0, trained: 0, dmg: 0 };
    parts = []; pops = []; spCd = 12; shake = 0; evoFlash = 0; pAcc = 0; btnPulse = [0, 0, 0, 0, 0, 0];
    hintT = 0; hintEvoT = 0; evoSeen = false; queue = []; trainT = 0; fallT = 0;
    startStage(1);
  }

  function startStage(n) {
    stage = n; phase = 'fight'; phaseT = 0; stT = 0;
    units = [[], []]; corpses = []; shots = []; strikes = [];
    // the enemy starts an age behind you (at best) and can climb to the stage number's age
    eEra = Math.max(0, Math.min(4, pEra - 1, n - 2)); eMax = Math.min(4, n);
    overT = 0;
    eSM = 1 + 0.13 * (n - 1);
    eIncomeK = 1 + 0.16 * (n - 1);
    eEvoT = Math.max(30, 70 - 10 * (n - 1)); eEvoClock = eEvoT;
    eSpecCd = n >= 3 ? 34 : Infinity;
    eGold = 40 * CM[eEra]; ePlan = null; eQueue = []; eTrainT = 0;
    const emax = 1100 * EM[eEra] * (1 + 0.3 * (n - 1));
    base[1] = { hp: emax, max: emax, hit: 0 };
    if (n === 1) { const m = 1400 * wallsK * EM[pEra]; base[0] = { hp: m, max: m, hit: 0 }; }
    else {
      base[0].hp = Math.min(base[0].max, base[0].hp + base[0].max * 0.35);
      gold += 60 * n * CM[pEra];
    }
    turrets[1] = n >= 4 ? 2 : n >= 2 ? 1 : 0;
    tState = [[{ cd: 0.5, kick: 0, ang: 0 }, { cd: 0.9, kick: 0, ang: 0 }], [{ cd: 1, kick: 0, ang: 0 }, { cd: 1.4, kick: 0, ang: 0 }]];
    queue = []; trainT = 0;
    setBanner(fill(T.stage, '{n}', n), tx(T.stageSub), '#ffd23f', 2.2);
  }

  /* ---------- player commands ---------- */
  function press(i) {
    if (phase !== 'fight') return;
    btnPulse[i] = 1;
    const b = btnRect(i), bx = b.x + b.w / 2;
    if (i < 3) {
      const k = KINDS[i], c = unitCost(k, pEra);
      if (queue.length >= QMAX) { pop(tx(T.full), bx, BTN_Y - 16, '#ffb0a8', 22, { dur: 0.9 }); sfx('sfx-wood-thud-error', { vol: 0.35 }); return; }
      if (gold < c) { pop(tx(T.noGold), bx, BTN_Y - 16, '#ffb0a8', 22, { dur: 0.9 }); sfx('sfx-wood-thud-error', { vol: 0.35 }); return; }
      gold -= c; queue.push({ kind: k, era: pEra });
      hintT = 99;
      sfx('sfx-ui-click', { vol: 0.4 }, 40);
      sfx('sfx-coin-bag', { vol: 0.18, max: 300 }, 120);
    } else if (i === 3) {
      if (turrets[0] >= 2) { pop(tx(T.maxT), bx, BTN_Y - 16, '#ffffff', 22, { dur: 0.8 }); return; }
      const c = turretCost();
      if (gold < c) { pop(tx(T.noGold), bx, BTN_Y - 16, '#ffb0a8', 22, { dur: 0.9 }); sfx('sfx-wood-thud-error', { vol: 0.35 }); return; }
      gold -= c; turrets[0]++;
      const [sx, sy] = TSLOT[pEra][turrets[0] - 1];
      sfx('hammering-2', { vol: 0.45, max: 900 }); sfx('anvil-strike-1', { vol: 0.35 });
      fx('cfxr-smoke-poof', sx, GY + sy - 10, 120);
      burst(sx, GY + sy - 10, 14, ['#ffd23f', '#ffffff', '#b8b4c4'], { max: 220 });
      pop(tx(T.turret) + '!', sx + 30, GY + sy - 46, '#7df9ff', 28);
    } else if (i === 4) {
      if (spCd > 0) { pop(tx(T.wait), bx, BTN_Y - 16, '#e0c9ff', 22, { dur: 0.8 }); sfx('sfx-ui-click-soft', { vol: 0.3 }); return; }
      useSpecial(0);
      spCd = SPECIAL_CD;
    } else if (i === 5) {
      if (pEra >= 4) { pop(tx(T.maxEra), bx, BTN_Y - 16, '#ffffff', 22, { dur: 0.8 }); return; }
      if (!canEvolve()) { pop(tx(T.noXp), bx - 20, BTN_Y - 16, '#e0c9ff', 22, { dur: 0.9 }); sfx('sfx-wood-thud-error', { vol: 0.3 }); return; }
      evolve();
    }
  }

  function evolve() {
    xp -= EVO[pEra]; pEra++;
    const k = EM[pEra] / EM[pEra - 1];
    base[0].max *= k; base[0].hp *= k;
    spCd = 0; evoFlash = 0.8; shake = 10; stats.evolves++; hintEvoT = 99;
    setBanner(tx(ERAS[pEra].name).toUpperCase(), '', '#7df9ff', 2.4);
    A.addCoins(2);
    pop(fill(T.coin, '{n}', 2), 200, GY - 230, '#ffd23f', 26, { dur: 1.4 });
    sfx('level-up', { vol: 0.55 }); sfx('film-choir-swell', { vol: 0.35, max: 2200 }); sfx('trailer-sparkle-flourish', { vol: 0.4, max: 1600 });
    fx('cfxr4-teleporter-rings-upwards-hdr-purple', 64, GY - 60, 260);
    fx('cfxr3-hit-magical-stars-rainbow', 70, GY - 120, 320, { delay: 120 });
    burst(64, GY - 90, 40, ['#7df9ff', '#ffd23f', '#ffffff', '#b35cff'], { max: 380, rmax: 10 });
  }

  function toggleFF() {
    ff = !ff;
    try { localStorage.setItem(FF_KEY, ff ? '1' : '0'); } catch (_) { /* private mode */ }
    sfx('trailer-woosh-quick', { vol: 0.35, max: 500 });
    pop(ff ? '×2' : '×1', FFB.x + FFB.w / 2, FFB.y + FFB.h + 24, '#ffd23f', 28, { dur: 0.7, vy: 0 });
  }

  function down(x, y, api) {
    if (api.time < 0.25) return;                    // the tap that started the run
    if (inRect(x, y, FFB, 8)) { toggleFF(); return; }
    if (y >= BTN_Y - 8) {
      const i = Math.floor((x - BTN_X0 + BTN_GAP / 2) / (BTN_W + BTN_GAP));
      if (i >= 0 && i < 6) press(i);
    }
  }
  function keyDown(code) {
    const m = /^Digit([1-6])$/.exec(code);
    if (m) press(+m[1] - 1);
    else if (code === 'KeyE') press(5);
    else if (code === 'KeyQ') press(4);
    else if (code === 'KeyF') toggleFF();
  }

  /* ---------- units ---------- */
  function makeUnit(s, kind, era) {
    const k = KIND[kind], sm = s ? eSM * (overT || 1) : 1;
    const range = kind === 'tank' && TANK_SHOT[era] ? 110 : k.range;
    const hp = k.hp * EM[era] * sm;
    return { side: s, dir: s ? -1 : 1, kind, era, w: k.w, x: s ? EB - k.w / 2 - 2 : PB + k.w / 2 + 2, dy: rand(-4, 4),
      hp, max: hp, dmg: k.dmg * EM[era] * sm, rate: k.rate * rand(0.94, 1.06), range, speed: k.speed * rand(0.94, 1.06),
      cd: 0.35, atk: 0, walk: rand(0, 6), flash: 0, moving: false, cost: k.cost * CM[era], xp: k.xp * (1 + 0.9 * era),
      dead: false, hop: 0, sm };
  }
  function canSpawn(s, kind) {
    const L = units[s];
    if (L.length >= FIELD_MAX) return false;
    // a foe standing at the gate blockades it: nothing can march out until the gate is cleared
    const f = units[1 - s][0];
    if (f && (s === 0 ? f.x - f.w / 2 < PB + 44 : f.x + f.w / 2 > EB - 44)) return false;
    if (!L.length) return true;
    const last = L[L.length - 1], need = KIND[kind].w + 4;
    return s === 0 ? last.x - last.w / 2 >= PB + need : last.x + last.w / 2 <= EB - need;
  }
  function spawn(s, kind, era) {
    const u = makeUnit(s, kind, era);
    units[s].push(u);
    burst(u.x, GY - 6, 8, ['#ffffff', GROUND[s ? eEra : pEra]], { max: 140, rmax: 6 });
    if (s === 0) { stats.trained++; sfx('footsteps-stone', { vol: 0.25, max: 400 }, 150); }
  }

  function hurtUnit(v, dmg, by) {
    if (v.dead) return;
    v.hp -= dmg; v.flash = 0.1;
    if (by === 0) { pts(Math.min(dmg, Math.max(0, v.hp + dmg)) / (EM[v.era] * v.sm) / 10); stats.dmg += dmg; }
    if (v.hp <= 0) killUnit(v, by);
  }
  function killUnit(v, by) {
    v.dead = true;
    corpses.push({ u: v, t: 0 });
    const top = GY - uHeight(v) * 0.5;
    burst(v.x, top, v.kind === 'tank' ? 22 : 12, [TEAM[v.side], '#ffffff', v.era === 4 ? '#c8d0de' : '#ffd23f'], { max: 240, g: 500 });
    if (v.kind === 'tank') { fx('cfxr2-explosion-lit-omni', v.x, top, 150); sfx('trailer-boom', { vol: 0.35, max: 700 }, 150); shake = Math.max(shake, 5); }
    else if (v.era === 4) sfx('anvil-strike-1', { vol: 0.25, rate: 1.3 }, 120);
    if (by === 0) {
      const g = Math.round(v.cost * 0.55 * bountyK);
      gold += g; xp += v.xp * bountyK; stats.kills++;
      pts(4 + 2 * v.era);
      pop(`+${g}`, v.x, top - 34, '#ffd23f', 24, { dur: 0.8, vy: -60 });
      sfx('punch-hit', { vol: 0.32, rate: rand(0.9, 1.15) }, 90);
      if (stats.kills % 15 === 0) {
        A.addCoins(1);
        pop(fill(T.coin, '{n}', 1), v.x, top - 64, '#ffe680', 24, { dur: 1.2 });
        sfx('item-pickup', { vol: 0.4 });
        fx('cfxr2-pickup-magic-star', v.x, top - 40, 100);
      }
      if (!evoSeen && canEvolve()) { evoSeen = true; hintEvoT = 0; sfx('magic-chimes', { vol: 0.45, max: 1500 }); }
    } else if (by === 1) {
      eGold += v.cost * 0.3; stats.lost++;
      sfx('sfx-player-hurt', { vol: 0.22, rate: rand(0.95, 1.2) }, 140);
    }
  }
  function hurtBase(s, dmg) {
    const b = base[s];
    if (b.hp <= 0) return;
    const d = Math.min(dmg, b.hp);
    b.hp -= dmg; b.hit = 0.14;
    if (s === 1) { pts(d / b.max * (150 + 40 * (stage - 1))); xp += d / b.max * 120 * bountyK; stats.dmg += d; sfx('sfx-pickaxe-stone', { vol: 0.25 }, 160); }
    else { shake = Math.max(shake, 3); sfx('heavy-impacts', { vol: 0.25, max: 500 }, 260); }
  }

  function meleeHitSound(e) {
    switch (e) {
      case 0: return sfx('punch-hit', { vol: 0.28, rate: rand(0.8, 1) }, 90);
      case 1: return sfx('sfx-sword-hit-body', { vol: 0.25 }, 110);
      case 2: return sfx('film-sword-hit', { vol: 0.22, max: 500 }, 120);
      case 3: return sfx('punch-hit', { vol: 0.28, rate: 1.2 }, 90);
      default: return sfx('sword-clash-slide', { vol: 0.2, max: 400, rate: 1.4 }, 120);
    }
  }
  function shotSound(type) {
    switch (type) {
      case 'rock': return sfx('trailer-woosh-quick', { vol: 0.18, max: 300, rate: 1.4 }, 120);
      case 'arrow': return sfx('bow-release-1', { vol: 0.22 }, 110);
      case 'ball': return sfx('trailer-boom', { vol: 0.16, max: 260, rate: 1.9 }, 110);
      case 'bullet': return sfx('trailer-boom', { vol: 0.13, max: 180, rate: 2.6 }, 80);
      case 'shell': return sfx('trailer-boom', { vol: 0.28, max: 520, rate: 1.2 }, 160);
      default: return sfx('magic-spell-cast', { vol: 0.14, max: 350, rate: 1.5 }, 110);
    }
  }

  function fireShot(type, s, x, y, target, dmg) {
    const tx0 = target === 'base' ? (s === 0 ? EB + 40 : PB - 40) : target.x;
    const ty0 = target === 'base' ? GY - 80 : GY - uHeight(target) * 0.5;
    const d = Math.hypot(tx0 - x, ty0 - y);
    shots.push({ type, side: s, x0: x, y0: y, x, y, tx: tx0, ty: ty0, target, dmg, t: 0, dur: Math.max(0.08, d / SHOT[type].v), arc: SHOT[type].arc * Math.min(1, d / 220), ang: 0 });
    shotSound(type);
    if (type === 'ball' || type === 'bullet' || type === 'shell') burst(x, y, 4, ['#ffffff', '#ffe680'], { max: 90, rmax: 5, life: 0.35 });
  }

  function updateSide(s, dt) {
    const L = units[s], foes = units[1 - s], foe = foes[0];
    for (let i = 0; i < L.length; i++) {
      const u = L[i], ahead = i > 0 ? L[i - 1] : null;
      u.cd = Math.max(0, u.cd - dt); u.atk = Math.max(0, u.atk - dt); u.flash = Math.max(0, u.flash - dt);
      const myFront = u.x + u.dir * u.w / 2;
      const gapBase = s === 0 ? EB - myFront : myFront - PB;
      const gapFoe = foe ? (s === 0 ? (foe.x - foe.w / 2) - myFront : myFront - (foe.x + foe.w / 2)) : Infinity;
      const useFoe = foe && gapFoe <= gapBase;
      const gap = useFoe ? gapFoe : gapBase;
      const inRange = gap <= u.range;
      u.moving = false;
      if (inRange) {
        if (u.cd <= 0) attack(u, useFoe ? foe : 'base');
      } else {
        const gapAhead = ahead ? (s === 0 ? (ahead.x - ahead.w / 2) - myFront : myFront - (ahead.x + ahead.w / 2)) : Infinity;
        // with no foe on the field the whole army crowds the gate, so a siege uses every troop
        const room = Math.min(gapAhead - (useFoe ? 5 : -u.w * 0.7), gap - u.range * 0.5);
        if (room > 0.2) {
          const step = Math.min(u.speed * dt, room);
          u.x += u.dir * step; u.moving = true; u.walk += step * 0.16;
        }
      }
    }
  }
  function attack(u, target) {
    u.cd = u.rate; u.atk = 0.3;
    const ranged = u.kind === 'ranged' || (u.kind === 'tank' && TANK_SHOT[u.era]);
    if (ranged) {
      const type = u.kind === 'tank' ? TANK_SHOT[u.era] : ERA_SHOT[u.era];
      const h = uHeight(u);
      fireShot(type, u.side, u.x + u.dir * u.w * 0.5, GY - h * (u.kind === 'tank' ? 0.62 : 0.56), target, u.dmg);
    } else {
      const hx = u.x + u.dir * (u.w / 2 + 6), hy = GY - uHeight(u) * 0.5;
      if (target === 'base') hurtBase(1 - u.side, u.dmg); else hurtUnit(target, u.dmg, u.side);
      burst(hx, hy, u.kind === 'tank' ? 9 : 5, ['#ffffff', '#ffe680', TEAM_L[u.side]], { max: 170, rmax: 5, life: 0.4 });
      if (u.kind === 'tank') { sfx('heavy-impacts', { vol: 0.3, max: 450 }, 200); shake = Math.max(shake, 2.5); }
      else meleeHitSound(u.era);
    }
  }

  function updateShots(dt) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const p = shots[i];
      p.t += dt;
      if (p.target !== 'base' && !p.target.dead) p.tx = p.target.x;
      const k = Math.min(1, p.t / p.dur);
      const nx = p.x0 + (p.tx - p.x0) * k, ny = p.y0 + (p.ty - p.y0) * k - Math.sin(k * Math.PI) * p.arc;
      p.ang = Math.atan2(ny - p.y, nx - p.x);
      p.x = nx; p.y = ny;
      if (k < 1) continue;
      shots.splice(i, 1);
      if (p.target === 'base') hurtBase(1 - p.side, p.dmg);
      else if (!p.target.dead) hurtUnit(p.target, p.dmg, p.side);
      else continue;
      if (p.type === 'shell') { fx('cfxr3-hit-misc-f-smoke', p.x, p.y, 90); burst(p.x, p.y, 10, ['#ffd23f', '#ff7a2f', '#ffffff'], { max: 200 }); sfx('heavy-impacts', { vol: 0.22, max: 400 }, 180); }
      else burst(p.x, p.y, 5, p.type === 'laser' ? [TEAM_L[p.side], '#ffffff'] : ['#ffffff', '#ffe680'], { max: 150, rmax: 5, life: 0.4 });
    }
  }

  function updateTurrets(dt) {
    for (let s = 0; s < 2; s++) {
      const e = s ? eEra : pEra, foes = units[1 - s], foe = foes[0];
      for (let i = 0; i < turrets[s]; i++) {
        const st = tState[s][i], [lx, ly] = TSLOT[e][i];
        st.cd = Math.max(0, st.cd - dt); st.kick = Math.max(0, st.kick - dt * 4);
        const wx = s ? W - lx : lx, wy = GY + ly - 14;
        if (!foe) { st.ang += (0 - st.ang) * Math.min(1, dt * 3); continue; }
        const gap = s === 0 ? foe.x - foe.w / 2 - PB : EB - (foe.x + foe.w / 2);
        const tgtY = GY - uHeight(foe) * 0.5;
        const want = Math.atan2(tgtY - wy, Math.abs(foe.x - wx));
        st.ang += (clamp(want, -0.9, 0.9) - st.ang) * Math.min(1, dt * 8);
        if (gap > TURRET_RANGE || st.cd > 0) continue;
        st.cd = 1.05; st.kick = 1;
        const dmg = 10 * EM[e] * (s ? eSM : 1);
        const mx = wx + (s ? -1 : 1) * Math.cos(st.ang) * 24, my = wy + Math.sin(st.ang) * 24;
        fireShot(e === 2 ? 'ball' : ERA_SHOT[e], s, mx, my, foe, dmg);
      }
    }
  }

  /* ---------- era specials ---------- */
  function useSpecial(s) {
    const e = s ? eEra : pEra, dir = s ? -1 : 1, foes = units[1 - s];
    const dmg = SPECIAL_DMG * EM[e] * (s ? eSM : 1);
    const pickX = () => foes.length && Math.random() < 0.75 ? clamp(pick(foes).x + rand(-30, 30), PB + 20, EB - 20)
      : (s ? rand(PB + 30, 560) : rand(400, EB - 30));
    if (s === 0) stats.specials++;
    switch (e) {
      case 0:
        for (let i = 0; i < 7; i++) strikes.push({ type: 'boulder', side: s, x: pickX(), y: -60 - i * 75, vx: 0, vy: 120, dmg, r: 56, rot: rand(0, 6), size: rand(20, 27) });
        sfx('film-earth-impact', { vol: 0.4, max: 1400 }); sfx('thunder-far-rolling', { vol: 0.25, max: 1800 });
        break;
      case 1:
        for (let i = 0; i < 26; i++) strikes.push({ type: 'arrow', side: s, x: pickX() - dir * 50, y: -30 - i * 24, vx: dir * 130, vy: 720, dmg: dmg * 0.34, r: 30 });
        sfx('arrow-whoosh-twang', { vol: 0.5 }); sfx('bow-release-1', { vol: 0.4 }, 0);
        break;
      case 2:
        for (let i = 0; i < 8; i++) strikes.push({ type: 'ball', side: s, x0: s ? W - 70 : 70, y0: GY - 190, x: s ? W - 70 : 70, y: GY - 190, tx: pickX(), t: -i * 0.17, dur: 0.85, dmg, r: 54 });
        sfx('trailer-taiko', { vol: 0.4, max: 1500 });
        break;
      case 3:
        strikes.push({ type: 'plane', side: s, x: s ? W + 140 : -140, y: 96, drop: s ? 820 : 140 });
        sfx('trailer-whoosh-epic', { vol: 0.5, max: 2200 });
        break;
      default:
        strikes.push({ type: 'laser', side: s, x: s ? EB - 10 : PB + 10, x0: s ? EB - 10 : PB + 10, x1: s ? PB + 10 : EB - 10, t: -0.45, dur: 2.2, dps: dmg * 3.4 });
        sfx('film-crystal-hum', { vol: 0.45, max: 2600 }); sfx('magic-smite', { vol: 0.45 });
    }
    if (s === 1) {
      pop(tx(T.incoming), 330, 180, '#ff6b6b', 46, { dur: 1.4, vy: -10 });
      sfx('sfx-choir-sting', { vol: 0.25, max: 1200 });
    }
  }
  function explode(x, s, dmg, r, big) {
    for (const u of units[1 - s]) if (!u.dead && Math.abs(u.x - x) < r + u.w / 2) hurtUnit(u, dmg, s);
    burst(x, GY - 14, big ? 18 : 6, ['#ffd23f', '#ff7a2f', '#ffffff', '#8d8578'], { max: big ? 320 : 160, g: 600 });
    if (big) shake = Math.max(shake, 7);
  }
  function updateStrikes(dt) {
    for (let i = strikes.length - 1; i >= 0; i--) {
      const k = strikes[i];
      if (k.type === 'boulder' || k.type === 'arrow' || k.type === 'bomb') {
        k.vy += (k.type === 'arrow' ? 600 : 1500) * dt; k.x += (k.vx || 0) * dt; k.y += k.vy * dt;
        if (k.rot != null) k.rot += dt * 5;
        if (k.y >= GY - 12) {
          strikes.splice(i, 1);
          if (k.type === 'arrow') { explode(k.x, k.side, k.dmg, k.r, false); sfx('sfx-axe-chop-wood', { vol: 0.12, rate: 1.6 }, 60); }
          else {
            explode(k.x, k.side, k.dmg, k.r, true);
            fx(k.type === 'bomb' ? 'cfxr2-explosion-lit-omni' : 'cfxr2-ground-hit-alt-debris-lit', k.x, GY - 30, k.type === 'bomb' ? 190 : 170);
            sfx(k.type === 'bomb' ? 'trailer-boom-impact' : 'heavy-impacts', { vol: 0.4, max: 900 }, 120);
          }
        }
      } else if (k.type === 'ball') {
        k.t += dt;
        if (k.t < 0) continue;
        const q = Math.min(1, k.t / k.dur);
        k.x = k.x0 + (k.tx - k.x0) * q; k.y = k.y0 + (GY - 14 - k.y0) * q - Math.sin(q * Math.PI) * 150;
        if (q >= 1) {
          strikes.splice(i, 1);
          explode(k.x, k.side, k.dmg, k.r, true);
          fx('cfxr3-fire-explosion-b', k.x, GY - 34, 170);
          sfx('trailer-boom', { vol: 0.4, max: 900 }, 110);
        }
      } else if (k.type === 'plane') {
        const dir = k.side ? -1 : 1;
        k.x += dir * 640 * dt;
        if ((dir > 0 && k.x >= k.drop && k.drop < EB - 20) || (dir < 0 && k.x <= k.drop && k.drop > PB + 20)) {
          strikes.push({ type: 'bomb', side: k.side, x: k.x, y: k.y + 16, vx: dir * 220, vy: 0, dmg: SPECIAL_DMG * EM[3] * (k.side ? eSM : 1), r: 54 });
          k.drop += dir * 88;
          sfx('trailer-woosh-quick', { vol: 0.2, max: 300 }, 90);
        }
        if (k.x > W + 200 || k.x < -200) strikes.splice(i, 1);
      } else if (k.type === 'laser') {
        k.t += dt;
        if (k.t < 0) continue;
        const q = Math.min(1, k.t / k.dur);
        k.x = k.x0 + (k.x1 - k.x0) * q;
        for (const u of units[1 - k.side]) if (!u.dead && Math.abs(u.x - k.x) < 42 + u.w / 2) hurtUnit(u, k.dps * dt, k.side);
        if (Math.random() < 0.5) burst(k.x + rand(-20, 20), GY - 8, 1, [TEAM_L[k.side], '#ffffff'], { max: 200, g: 300 });
        shake = Math.max(shake, 2);
        if (q >= 1) { strikes.splice(i, 1); fx('cfxr2-magic-explosion-lit-blue', k.x, GY - 40, 160); }
      }
    }
  }

  /* ---------- enemy AI ---------- */
  function enemyAI(dt) {
    // overtime: a stage that drags on brings enemy reinforcements, so a stalemate always breaks
    if (stT > 100) {
      if (!overT) { overT = 1; pop(tx(T.reinf), W / 2 + 120, 150, '#ff9a8a', 32, { dur: 2.4, vy: -8 }); sfx('warrior-drums', { vol: 0.4, max: 2500 }); }
      const x = stT - 100; overT = 1 + x * 0.008 + x * x * 0.0001;
    }
    eGold += 4.6 * CM[eEra] * eIncomeK * dt;
    if (!ePlan) {
      const r = Math.random(), tw = stT > 20 ? Math.min(0.32, 0.12 + 0.04 * stage) : 0;
      ePlan = r < tw ? 'tank' : r < tw + 0.34 ? 'ranged' : 'melee';
    }
    const threat = units[0].length && units[0][0].x > EB - 280;
    if (threat && !units[1].length && !eQueue.length) ePlan = 'melee';
    const c = unitCost(ePlan, eEra);
    if (eGold >= c && eQueue.length < 2) { eGold -= c; eQueue.push(ePlan); ePlan = null; }
    if (eQueue.length) {
      eTrainT += dt;
      if (eTrainT >= KIND[eQueue[0]].train && canSpawn(1, eQueue[0])) { spawn(1, eQueue.shift(), eEra); eTrainT = 0; }
    }
    if (stage >= 3) {
      eSpecCd -= dt;
      if (eSpecCd <= 0 && units[0].length >= 3) { useSpecial(1); eSpecCd = Math.max(30, 55 - 4 * (stage - 3)); }
    }
    if (eEra < eMax) {
      eEvoClock -= dt;
      if (eEvoClock <= 0) {
        eEra++; eEvoClock = eEvoT;
        const k = EM[eEra] / EM[eEra - 1];
        base[1].max *= k; base[1].hp *= k;
        pop(fill(T.enemyEvo, '{era}', tx(ERAS[eEra].name)), W / 2 + 120, 150, '#ff9a8a', 30, { dur: 2.2, vy: -8 });
        sfx('trailer-hit-horns', { vol: 0.4, max: 2000 });
        fx('cfxr4-teleporter-rings-upwards-hdr-purple', W - 64, GY - 60, 240);
        burst(W - 64, GY - 90, 26, ['#ff4b4b', '#ffd23f', '#ffffff'], { max: 300 });
      }
    }
  }

  /* ---------- stage end / run end ---------- */
  function winStage() {
    phase = 'clear'; phaseT = 3; stats.stagesWon++;
    A.addScore(Math.round(250 * stage * scoreK));
    const c = 2 + stage;
    A.addCoins(c);
    setBanner(tx(T.clear), tx(T.clearSub) + '  ' + fill(T.coin, '{n}', c), '#ffd23f', 2.8);
    for (const u of units[1]) { u.dead = true; corpses.push({ u, t: 0 }); }
    units[1] = []; shots = []; strikes = strikes.filter(k => k.side === 0 && k.type === 'plane');
    shake = 16;
    sfx('trailer-boom-impact', { vol: 0.55 }, 0); sfx('film-fanfare-trumpets', { vol: 0.45, max: 3000 }); sfx('tavern-crowd-1', { vol: 0.25, max: 2400 });
    fx('cfxr2-explosion-lit-omni', W - 64, GY - 90, 300);
    fx('cfxr3-fire-explosion-b', W - 40, GY - 150, 240, { delay: 250 });
    fx('cfxr2-explosion-lit-omni', W - 90, GY - 40, 260, { delay: 500 });
    fx('cfxr4-falling-stars', W / 2, 120, 800, { hold: 2000, delay: 300 });
    burst(W - 64, GY - 100, 50, ['#ffd23f', '#ff7a2f', '#ffffff', '#8d8578'], { max: 420, g: 500, rmax: 11 });
  }
  function lastStand() {
    lastStands--; stats.saves++;
    base[0].hp = base[0].max * 0.5;
    for (const u of units[1]) if (u.x < PB + 380) hurtUnit(u, u.max * 3, 0);
    shots = shots.filter(p => p.side === 0);
    setBanner(tx(T.lastStand), tx(T.lastSub), '#7df9ff', 2.4);
    shake = 14; evoFlash = 0.5;
    sfx('sfx-heal', { vol: 0.6 }, 0); sfx('film-holy-burst', { vol: 0.5, max: 2500 }); sfx('sfx-shield-block', { vol: 0.5 }, 0);
    fx('cfxr4-wave-explosion-purple', PB + 120, GY - 60, 560);
    fx('cfxr3-hit-magical-stars-rainbow', 60, GY - 110, 300, { delay: 100 });
    fx('cfxr2-pickup-heart', 60, GY - 200, 120, { delay: 300 });
    burst(70, GY - 100, 44, ['#7df9ff', '#ffffff', '#ffd23f'], { max: 420, rmax: 10 });
  }
  function loseRun() {
    phase = 'fall'; phaseT = 2; fallT = 0;
    base[0].hp = 0;
    setBanner(tx(T.fell), '', '#ff6b6b', 2.2);
    shake = 18;
    sfx('trailer-deep-impact', { vol: 0.6 }, 0); sfx('heavy-impacts', { vol: 0.5 }, 0);
    fx('cfxr2-explosion-lit-omni', 64, GY - 90, 300);
    fx('cfxr3-fire-explosion-b', 40, GY - 150, 240, { delay: 300 });
    fx('cfxr3-smoke-column-black', 60, GY - 120, 260, { delay: 600, hold: 1400 });
    burst(64, GY - 100, 50, ['#8d8578', '#ff7a2f', '#ffffff', '#ffd23f'], { max: 420, g: 500, rmax: 11 });
  }

  /* ---------- the loop ---------- */
  function update(dt, api) {
    const t = dt * (ff ? 2 : 1) * dbgSpeed;
    const n = Math.max(1, Math.ceil(t / 0.025));
    for (let i = 0; i < n && api.state === 'playing'; i++) step(t / n, api);
    rdt = dt * (ff ? 2 : 1) * dbgSpeed;
    shake = Math.max(0, shake - dt * 30);
    evoFlash = Math.max(0, evoFlash - dt);
    for (let i = 0; i < 6; i++) btnPulse[i] = Math.max(0, btnPulse[i] - dt * 5);
  }

  function step(dt, api) {
    stT += dt; hintT += dt; hintEvoT += dt;
    for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t += dt; p.y += p.vy * dt; if (p.t >= p.dur) pops.splice(i, 1); }
    if (banner) { banner.t += dt; if (banner.t >= banner.dur) banner = null; }
    for (let i = corpses.length - 1; i >= 0; i--) { corpses[i].t += dt; if (corpses[i].t > 0.7) corpses.splice(i, 1); }
    base[0].hit = Math.max(0, base[0].hit - dt); base[1].hit = Math.max(0, base[1].hit - dt);
    if (phase === 'clear') {
      phaseT -= dt;
      for (const u of units[0]) { u.hop += dt * 9; u.moving = false; u.atk = Math.max(0, u.atk - dt); }
      updateStrikes(dt);
      if (phaseT <= 0) startStage(stage + 1);
      return;
    }
    if (phase === 'fall') {
      phaseT -= dt; fallT += dt;
      for (const s of [0, 1]) updateSide(s, dt * 0.3);
      if (Math.random() < dt * 5) burst(rand(0, 120), GY - rand(20, 170), 8, ['#8d8578', '#ff7a2f', '#ffd23f'], { max: 220, g: 400 });
      if (phaseT <= 0) api.end();
      return;
    }
    gold += income() * dt;
    spCd = Math.max(0, spCd - dt);
    // your barracks: one troop at a time, in the order you tapped
    if (queue.length) {
      trainT += dt;
      const q = queue[0];
      if (trainT >= KIND[q.kind].train && canSpawn(0, q.kind)) { spawn(0, q.kind, q.era); queue.shift(); trainT = 0; }
      else trainT = Math.min(trainT, KIND[q.kind].train);
    }
    enemyAI(dt);
    updateTurrets(dt);
    updateSide(0, dt); updateSide(1, dt);
    updateShots(dt);
    updateStrikes(dt);
    for (const s of [0, 1]) {
      units[s] = units[s].filter(u => !u.dead);
      units[s].sort(s === 0 ? (a, b) => b.x - a.x : (a, b) => a.x - b.x);
    }
    if (base[1].hp <= 0) { winStage(); return; }
    if (base[0].hp <= 0) { if (lastStands > 0) lastStand(); else loseRun(); }
  }

  /* ---------- drawing: troops ---------- */
  function drawHuman(ctx, u) {
    const e = u.era, s = u.side, team = TEAM[s];
    const k = u.atk > 0 ? 1 - u.atk / 0.3 : 0, sw = Math.sin(k * Math.PI);
    const a = u.moving ? Math.sin(u.walk) * 0.55 : 0, bob = u.moving ? Math.abs(Math.cos(u.walk)) * 2.5 : 0;
    const robot = e === 4, O = { line: 3.5, depth: 4 };
    const skin = '#f2b483';
    const pants = ['#e9a877', '#8d93a6', '#f1efe6', '#5f6b34', '#7d8699'][e];
    const shoe = ['#c98a5a', '#5a5f70', '#2b2340', '#3a3324', '#4d5466'][e];
    // legs
    const hipY = -20 - bob;
    limb(ctx, -3, hipY, -3 - Math.sin(a) * 11, -4, cel.shade(pants, 0.8), 7);
    cel.ellipse(ctx, -3 - Math.sin(a) * 11 + 2, -3, 6, 3.6, 0, shoe, { line: 2.5, depth: 0 });
    limb(ctx, 3, hipY, 3 + Math.sin(a) * 11, -4, pants, 7);
    cel.ellipse(ctx, 3 + Math.sin(a) * 11 + 2, -3, 6, 3.6, 0, shoe, { line: 2.5, depth: 0 });
    ctx.save(); ctx.translate(0, -bob);
    // torso
    const knight = e === 1 && u.kind === 'melee';
    const torso = robot ? '#c8d0de' : knight ? '#b9bfcc' : e === 3 ? '#6f7d3c' : team;
    cel.rect(ctx, -12, -46, 24, 28, torso, O, 8);
    if (e === 0) { for (const [px, py] of [[-5, -38], [4, -32], [-2, -25]]) cel.circle(ctx, px, py, 2.6, cel.shade(team, 0.62), { line: 0, depth: 0 }); limb(ctx, -11, -24, 11, -27, '#8a5a2b', 2); }
    else if (knight) cel.rect(ctx, -7, -44, 14, 26, team, { line: 3, depth: 3 }, 3);
    else if (e === 1) limb(ctx, -11, -26, 11, -26, '#6b4423', 2.5);
    else if (e === 2) { limb(ctx, -10, -44, 9, -22, '#f6f1e3', 2.5); limb(ctx, 9, -44, -10, -22, '#f6f1e3', 2.5); }
    else if (e === 3) cel.rect(ctx, -9, -44, 18, 20, team, { line: 3, depth: 3 }, 4);
    else { cel.circle(ctx, 0, -33, 6, team, { line: 2.5, depth: 0 }); cel.gloss(ctx, -2, -35, 2.5, 1.5, 0.8); }
    // knight's round shield sits on the body, in team colour
    if (knight) { cel.circle(ctx, -3, -31, 10, team, O); cel.circle(ctx, -3, -31, 3.5, '#ffd23f', { line: 2, depth: 0 }); }
    // head
    if (robot) {
      cel.rect(ctx, -9, -70, 22, 20, '#d9dfeb', O, 6);
      cel.rect(ctx, -1, -65, 14, 7, team, { line: 2.5, depth: 0 }, 3);
      cel.gloss(ctx, 3, -63, 4, 1.4, 0.8);
      limb(ctx, 1, -70, -1, -78, '#8a93a8', 2);
      cel.circle(ctx, -1, -80, 3.2, team, { line: 2, depth: 0 });
    } else {
      cel.circle(ctx, 2, -58, 12, skin, O);
      if (!knight) {
        cel.circle(ctx, 7.5, -59, 3.4, '#ffffff', { line: 2, depth: 0 });
        ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(8.7, -59, 1.7, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(4, -64.5); ctx.lineTo(11, -62.5); ctx.stroke(); ctx.restore();
      }
      if (e === 0) cel.poly(ctx, [[-10, -57], [-12, -68], [-5, -66], [-3, -74], [3, -68], [9, -73], [13, -64], [13, -61], [6, -65], [-2, -63], [-7, -52]], '#6b3d1f', { line: 3, depth: 3 });
      else if (knight) {
        cel.circle(ctx, 2, -59, 13, '#c9ced9', O);
        cel.rect(ctx, 5, -62, 10, 3.6, INK, { line: 0, depth: 0 }, 1.5);
        cel.ellipse(ctx, -5, -74, 10, 4.2, -0.4, team, { line: 3, depth: 2 });
      } else if (e === 1) cel.poly(ctx, [[-12, -55], [-8, -70], [4, -73], [14, -65], [10, -63], [0, -67], [-6, -51]], team, { line: 3, depth: 3 });
      else if (e === 2) cel.poly(ctx, [[-14, -65], [2, -78], [17, -65], [8, -67], [2, -64], [-6, -67]], '#2b2a4a', { line: 3, depth: 3 });
      else if (e === 3) {
        cel.shape(ctx, c => { c.moveTo(-12, -60); c.arc(2, -60, 14, Math.PI, 0); c.closePath(); }, '#5f6b34', O);
        limb(ctx, -13, -60, 17, -60, '#4a5428', 2.5);
      }
    }
    // front arm + weapon
    const sleeve = robot ? '#aab3c5' : e === 0 ? skin : knight ? '#b9bfcc' : e === 3 ? '#6f7d3c' : team;
    if (u.kind === 'melee') {
      if (e === 2) {                                         // the pike thrusts straight ahead
        const th = sw * 14;
        limb(ctx, 2, -40, 12, -36, sleeve, 6);
        limb(ctx, -16 + th, -38, 42 + th, -40, '#9c6a35', 4);
        cel.poly(ctx, [[42 + th, -45], [56 + th, -40], [42 + th, -35]], '#d9dfeb', { line: 2.5, depth: 0 });
      } else {
        const ang = -1.15 + 1.75 * sw;
        ctx.save(); ctx.translate(2, -40); ctx.rotate(ang);
        limb(ctx, 0, 0, 13, 0, sleeve, 6);
        if (e === 0) { limb(ctx, 12, 0, 32, 0, '#8a5a2b', 5.5); cel.circle(ctx, 34, 0, 7.5, '#9c6a35', { line: 3, depth: 3 }); }
        else if (e === 1) { limb(ctx, 14, 0, 40, 0, '#eef2fa', 4.5); limb(ctx, 14, -6, 14, 6, '#c9a23a', 3); }
        else if (e === 3) limb(ctx, 13, 0, 31, 0, '#2b2a3a', 5);
        else {
          ctx.save(); ctx.globalAlpha = 0.35; limb(ctx, 14, 0, 46, 0, TEAM_L[s], 12); ctx.restore();
          limb(ctx, 14, 0, 46, 0, TEAM_L[s], 5); limb(ctx, 10, 0, 15, 0, '#5d6470', 5);
        }
        ctx.restore();
      }
      if (e === 3) {                                         // the riot shield, in front of everything
        cel.rect(ctx, 12, -60, 11, 54, '#d6e6f2', { line: 3.5, depth: 3 }, 4);
        cel.rect(ctx, 13.5, -40, 8, 6, team, { line: 0, depth: 0 }, 2);
        cel.gloss(ctx, 16, -52, 2, 6, 0.7);
      }
    } else {
      const r = sw * 4;
      if (e === 0) {                                         // sling whirls over the head, snaps forward to throw
        const ang = u.atk > 0 ? -2.3 + 2.4 * k : -2.1 + Math.sin(u.walk * 0.6 + u.x * 0.01) * 0.25;
        ctx.save(); ctx.translate(2, -42); ctx.rotate(ang);
        limb(ctx, 0, 0, 13, 0, sleeve, 6);
        ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(26, 3); ctx.stroke();
        if (u.cd < u.rate * 0.7) cel.circle(ctx, 27, 3, 4.5, '#9a958c', { line: 2.5, depth: 1.5 });
        ctx.restore();
      } else if (e === 1) {                                  // bow
        limb(ctx, 2, -40, 16, -40, sleeve, 6);
        ctx.save(); ctx.lineCap = 'round';
        ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(10, -40, 16, -1.1, 1.1); ctx.stroke();
        ctx.strokeStyle = '#a8743c'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(10, -40, 16, -1.1, 1.1); ctx.stroke();
        const pull = u.cd < u.rate * 0.6 ? 9 : 2;
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(10 + 16 * Math.cos(-1.1), -40 + 16 * Math.sin(-1.1)); ctx.lineTo(16 - pull, -40); ctx.lineTo(10 + 16 * Math.cos(1.1), -40 + 16 * Math.sin(1.1)); ctx.stroke();
        if (u.cd < u.rate * 0.6) limb(ctx, 16 - pull, -40, 32 - pull, -40, '#d9c7a0', 1.5);
        ctx.restore();
      } else if (e === 2 || e === 3) {                       // musket / rifle
        const stock = e === 2 ? '#7a4c25' : '#3a3f4d', barrel = e === 2 ? '#5d6470' : '#2a2d36';
        limb(ctx, 2, -40, 12 - r, -38, sleeve, 6);
        limb(ctx, -8 - r, -36, 16 - r, -39, stock, 5);
        limb(ctx, 12 - r, -39.5, (e === 2 ? 40 : 34) - r, -40.5, barrel, 3);
        if (e === 3) cel.rect(ctx, 6 - r, -38, 5, 8, '#2a2d36', { line: 2, depth: 0 }, 1);
        if (u.atk > 0.16) cel.star(ctx, (e === 2 ? 44 : 38) - r, -40, 9, 4, 5, '#ffe680', { line: 2.5, depth: 0 }, u.atk * 20);
      } else {                                               // arm blaster
        cel.rect(ctx, 2 - r, -45, 26, 10, '#aab3c5', { line: 3, depth: 3 }, 4);
        cel.circle(ctx, 29 - r, -40, 4.5, TEAM_L[s], { line: 2.5, depth: 0 });
        if (u.atk > 0.16) cel.circle(ctx, 32 - r, -40, 8, TEAM_L[s], { line: 2.5, depth: 0 });
      }
    }
    ctx.restore();
  }

  function flag(ctx, x, y, h, s) {
    limb(ctx, x, y, x, y - h, '#6b4423', 2.5);
    cel.poly(ctx, [[x, y - h], [x + 20, y - h + 6], [x, y - h + 13]], TEAM[s], { line: 2.5, depth: 2 });
  }

  function drawTank(ctx, u) {
    const e = u.era, s = u.side, team = TEAM[s], O = { line: 3.5, depth: 5 };
    const k = u.atk > 0 ? 1 - u.atk / 0.3 : 0, sw = Math.sin(k * Math.PI);
    const roll = u.moving ? u.walk : 0;
    if (e === 0) {                                           // woolly mammoth with a team saddle
      const lunge = sw * 7;
      for (const [lx, ph] of [[-20, 0], [-8, 2], [10, 1], [22, 3]]) {
        const off = u.moving ? Math.sin(roll + ph) * 4 : 0;
        cel.rect(ctx, lx - 5 + off, -24, 11, 24, lx < 0 ? '#6e4630' : '#7d5238', { line: 3, depth: 3 }, 4);
      }
      ctx.save(); ctx.translate(lunge * 0.4, 0);
      cel.ellipse(ctx, 0, -40, 34, 23, 0, '#8a5a3c', O);
      for (let i = 0; i < 4; i++) limb(ctx, -22 + i * 12, -24, -25 + i * 12, -18, '#6e4630', 2);
      cel.rect(ctx, -16, -64, 26, 10, team, { line: 3, depth: 3 }, 3);
      flag(ctx, -12, -62, 22, s);
      ctx.translate(lunge, lunge * 0.3);
      cel.circle(ctx, 28, -44, 16, '#946244', O);
      cel.ellipse(ctx, 21, -44, 8, 11, 0.2, '#7d5238', { line: 3, depth: 2 });
      limb(ctx, 38, -40, 44, -16, '#946244', 7);
      cel.poly(ctx, [[33, -33], [52, -26], [56, -32], [50, -28]], '#fff6e0', { line: 2.5, depth: 0 });
      cel.circle(ctx, 32, -49, 3, '#ffffff', { line: 1.5, depth: 0 });
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(33, -49, 1.5, 0, 7); ctx.fill();
      ctx.restore();
    } else if (e === 1) {                                    // battering ram on wheels
      const th = sw * 16;
      limb(ctx, -14 + th, -30, 38 + th, -30, '#8a5a2b', 9);
      cel.rect(ctx, 34 + th, -37, 10, 14, '#8d93a6', { line: 3, depth: 2 }, 3);
      cel.rect(ctx, -30, -44, 56, 24, '#a0703a', O, 4);
      cel.poly(ctx, [[-34, -44], [30, -44], [18, -66], [-22, -66]], team, O);
      limb(ctx, -18, -54, 14, -54, cel.shade(team, 0.7), 2);
      for (const wx of [-17, 13]) {
        ctx.save(); ctx.translate(wx, -11); ctx.rotate(roll * 0.4);
        cel.circle(ctx, 0, 0, 11, '#6b4423', { line: 3.5, depth: 3 });
        limb(ctx, -7, 0, 7, 0, '#4a2f17', 2); limb(ctx, 0, -7, 0, 7, '#4a2f17', 2);
        ctx.restore();
      }
    } else if (e === 2) {                                    // field cannon
      const rc = sw * -6;
      cel.poly(ctx, [[-30, -10], [8, -18], [12, -10], [-26, -2]], '#7a4c25', O);
      ctx.save(); ctx.translate(rc, 0);
      ctx.save(); ctx.translate(-2, -26); ctx.rotate(-0.12);
      cel.rect(ctx, -18, -8, 52, 16, '#33333f', O, 7);
      cel.rect(ctx, 30, -10, 7, 20, '#4a4a58', { line: 3, depth: 0 }, 3);
      cel.gloss(ctx, 4, -3, 12, 2, 0.35);
      ctx.restore(); ctx.restore();
      ctx.save(); ctx.translate(-4, -14); ctx.rotate(roll * 0.3);
      cel.circle(ctx, 0, 0, 14, '#8a5a2b', { line: 3.5, depth: 3 });
      for (let i = 0; i < 3; i++) { const q = i * Math.PI / 3; limb(ctx, -Math.cos(q) * 10, -Math.sin(q) * 10, Math.cos(q) * 10, Math.sin(q) * 10, '#5a3a1c', 2); }
      ctx.restore();
      flag(ctx, -26, -8, 38, s);
      if (u.atk > 0.18) cel.star(ctx, 44, -30, 12, 5, 6, '#ffe680', { line: 2.5, depth: 0 }, u.atk * 10);
    } else if (e === 3) {                                    // tank
      const rc = sw * -6;
      cel.rect(ctx, -36, -20, 72, 20, '#3d4048', O, 10);
      for (let i = 0; i < 5; i++) cel.circle(ctx, -26 + i * 13, -9, 5, '#6b6f7a', { line: 2.5, depth: 0 });
      ctx.save(); ctx.strokeStyle = '#2a2c33'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]); ctx.lineDashOffset = -roll * 6;
      ctx.beginPath(); ctx.moveTo(-30, -19); ctx.lineTo(30, -19); ctx.stroke(); ctx.restore();
      cel.poly(ctx, [[-34, -20], [36, -20], [30, -36], [-30, -36]], '#6f7d3c', O);
      cel.circle(ctx, -12, -28, 5, team, { line: 2.5, depth: 0 });
      flag(ctx, -24, -36, 30, s);
      cel.rect(ctx, 6 + rc, -49, 36, 7, '#55602d', { line: 3, depth: 0 }, 3);
      cel.rect(ctx, -16, -52, 30, 17, '#66743a', O, 7);
      cel.rect(ctx, -9, -57, 10, 6, '#55602d', { line: 2.5, depth: 0 }, 2);
      if (u.atk > 0.18) cel.star(ctx, 47 + rc, -45, 12, 5, 6, '#ffe680', { line: 2.5, depth: 0 }, u.atk * 10);
    } else {                                                 // mech walker
      const st = u.moving ? Math.sin(roll) * 0.4 : 0, rc = sw * -5;
      for (const [hx, ph, col] of [[-8, 0, '#7d8699'], [8, Math.PI, '#9aa3b6']]) {
        const q = st * Math.cos(ph);
        const kx = hx + Math.sin(q) * 12, ky = -26, fx2 = hx + Math.sin(q) * 20;
        limb(ctx, hx, -46, kx + 6, ky, col, 9); limb(ctx, kx + 6, ky, fx2, -5, col, 8);
        cel.rect(ctx, fx2 - 10, -8, 22, 8, '#5d6470', { line: 3, depth: 0 }, 3);
      }
      cel.rect(ctx, -24, -86, 46, 40, '#c8d0de', O, 12);
      cel.rect(ctx, -8, -80, 26, 16, team, { line: 3, depth: 3 }, 6);
      cel.gloss(ctx, 0, -76, 6, 2.2, 0.8);
      cel.rect(ctx, -18, -58, 34, 6, team, { line: 2.5, depth: 0 }, 3);
      cel.rect(ctx, 8 + rc, -66, 34, 13, '#9aa3b6', { line: 3, depth: 3 }, 5);
      cel.circle(ctx, 43 + rc, -59.5, 5, TEAM_L[s], { line: 2.5, depth: 0 });
      if (u.atk > 0.16) cel.circle(ctx, 47 + rc, -59.5, 10, TEAM_L[s], { line: 2.5, depth: 0 });
      limb(ctx, -16, -86, -18, -98, '#8a93a8', 2.5); cel.circle(ctx, -18, -100, 3.5, team, { line: 2, depth: 0 });
    }
  }

  function drawUnit(ctx, u, x, y, sc, rot, alpha) {
    ctx.save(); ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.scale(u.dir * sc, sc);
    if (alpha < 1) ctx.globalAlpha = Math.max(0, alpha);
    if (u.flash > 0) ctx.filter = 'brightness(1.9)';
    if (u.kind === 'tank') drawTank(ctx, u); else drawHuman(ctx, u);
    ctx.restore();
  }

  /* ---------- drawing: bases and turrets ---------- */
  function drawTurret(ctx, e, x, y, ang, kick, s) {
    const mount = ['#8c6b4a', '#8a8f9e', '#7a4c25', '#5d6470', '#aab3c5'][e];
    cel.rect(ctx, x - 16, y - 13, 32, 15, mount, { line: 3.5, depth: 3 }, 4);
    ctx.save(); ctx.translate(x, y - 14); ctx.rotate(ang);
    const r = -kick * 6;
    if (e === 0) { limb(ctx, -6 + r, 0, 18 + r, -4, '#9c6a35', 6); cel.circle(ctx, 21 + r, -7, 6.5, '#9a958c', { line: 2.5, depth: 2 }); }
    else if (e === 1) {
      limb(ctx, -8 + r, 0, 22 + r, 0, '#8a5a2b', 6);
      ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(10 + r, 0, 13, -1.3, 1.3); ctx.stroke();
      ctx.strokeStyle = '#c9a23a'; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
    } else if (e === 2) cel.rect(ctx, -8 + r, -7, 34, 14, '#33333f', { line: 3.5, depth: 3 }, 6);
    else if (e === 3) { cel.rect(ctx, -10 + r, -7, 20, 14, '#4a5060', { line: 3, depth: 3 }, 4); limb(ctx, 8 + r, 0, 32 + r, 0, '#2a2d36', 3.5); }
    else { cel.circle(ctx, 0, 0, 10, '#d9dfeb', { line: 3, depth: 3 }); limb(ctx, 6 + r, 0, 24 + r, 0, '#9aa3b6', 5); cel.circle(ctx, 25 + r, 0, 4.5, TEAM_L[s], { line: 2, depth: 0 }); }
    cel.circle(ctx, 0, 0, 4.5, '#ffd23f', { line: 2.5, depth: 0 });
    ctx.restore();
  }

  function drawBase(ctx, s, e, api) {
    const b = base[s];
    ctx.save();
    if (s === 1) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    ctx.translate(b.hit > 0 ? rand(-3, 3) : 0, GY);
    const sink = s === 0 && phase === 'fall' ? Math.min(1, fallT / 1.6) : s === 1 && phase === 'clear' ? Math.min(1, (3 - phaseT) / 1.4) : 0;
    if (sink > 0) { ctx.translate(0, sink * 60); ctx.rotate(-sink * 0.12); }
    const O = { line: 5, depth: 10 }, team = TEAM[s], t = api.time;
    if (e === 0) {
      cel.poly(ctx, [[-12, 4], [-12, -150], [12, -172], [52, -182], [86, -160], [106, -132], [120, -90], [128, -40], [130, 4]], '#8f7d6c', O);
      ctx.save(); ctx.strokeStyle = cel.shade('#8f7d6c', 0.65); ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(20, -140); ctx.lineTo(34, -120); ctx.lineTo(28, -100); ctx.moveTo(70, -150); ctx.lineTo(80, -130); ctx.stroke(); ctx.restore();
      cel.shape(ctx, c => { c.moveTo(40, 4); c.quadraticCurveTo(42, -70, 76, -72); c.quadraticCurveTo(110, -70, 112, 4); c.closePath(); }, '#2b1f2a', { line: 4, depth: 0 });
      cel.poly(ctx, [[56, -64], [62, -48], [68, -66]], '#8f7d6c', { line: 2.5, depth: 0 });
      cel.poly(ctx, [[82, -70], [88, -52], [94, -68]], '#8f7d6c', { line: 2.5, depth: 0 });
      limb(ctx, 124, -54, 120, -92, '#8a5a2b', 5);
      const fl = Math.sin(t * 13) * 2;
      cel.poly(ctx, [[112, -94], [120, -118 + fl], [128, -94]], '#ff7a2f', { line: 3, depth: 0 });
      cel.poly(ctx, [[116, -95], [120, -108 - fl], [124, -95]], '#ffd23f', { line: 0, depth: 0 });
      cel.circle(ctx, 4, -14, 15, '#a08f7c', { line: 4, depth: 5 });
      flag(ctx, 56, -180, 40, s);
    } else if (e === 1) {
      cel.rect(ctx, -10, -186, 90, 190, '#c2bccd', O);
      for (let i = 0; i < 4; i++) cel.rect(ctx, -10 + i * 25, -202, 15, 18, '#c2bccd', { line: 4, depth: 4 });
      cel.rect(ctx, 74, -122, 54, 126, '#b0a9bd', O);
      for (let i = 0; i < 2; i++) cel.rect(ctx, 80 + i * 30, -136, 16, 16, '#b0a9bd', { line: 4, depth: 4 });
      ctx.save(); ctx.strokeStyle = cel.shade('#c2bccd', 0.75); ctx.lineWidth = 2.5;
      for (let r = 0; r < 6; r++) { ctx.beginPath(); ctx.moveTo(-6, -160 + r * 28); ctx.lineTo(72, -160 + r * 28); ctx.stroke(); }
      ctx.restore();
      cel.shape(ctx, c => { c.moveTo(84, 4); c.lineTo(84, -50); c.arc(102, -50, 18, Math.PI, 0); c.lineTo(120, 4); c.closePath(); }, '#8a5a2b', { line: 4, depth: 4 });
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(90 + i * 12, -60); ctx.lineTo(90 + i * 12, 2); ctx.stroke(); } ctx.restore();
      cel.shape(ctx, c => { c.moveTo(24, -128); c.lineTo(24, -150); c.arc(32, -150, 8, Math.PI, 0); c.lineTo(40, -128); c.closePath(); }, INK, { line: 0, depth: 0 });
      cel.poly(ctx, [[10, -110], [44, -110], [44, -58], [27, -70], [10, -58]], team, { line: 4, depth: 4 });
      cel.circle(ctx, 27, -90, 7, '#ffd23f', { line: 3, depth: 0 });
      flag(ctx, 14, -202, 40, s);
    } else if (e === 2) {
      cel.rect(ctx, -10, -134, 140, 138, '#c9744c', O, 4);
      ctx.save(); ctx.strokeStyle = cel.shade('#c9744c', 0.72); ctx.lineWidth = 2;
      for (let r = 0; r < 7; r++) { const y = -120 + r * 18; ctx.beginPath(); ctx.moveTo(-6, y); ctx.lineTo(126, y); ctx.stroke();
        for (let c = 0; c < 7; c++) { const x = -2 + c * 20 + (r % 2) * 10; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 18); ctx.stroke(); } }
      ctx.restore();
      cel.rect(ctx, -14, -148, 148, 16, '#e0d2b0', { line: 4, depth: 4 }, 3);
      cel.rect(ctx, 6, -198, 66, 52, '#d58a5e', O, 3);
      cel.poly(ctx, [[-2, -196], [39, -228], [80, -196]], '#5a6d8f', { line: 4.5, depth: 6 });
      cel.rect(ctx, 30, -186, 18, 24, INK, { line: 0, depth: 0 }, 3);
      cel.circle(ctx, 104, -78, 14, '#2b2340', { line: 4, depth: 0 });
      limb(ctx, 104, -78, 126, -80, '#33333f', 7);
      cel.rect(ctx, 40, -56, 34, 60, '#7a4c25', { line: 4, depth: 4 }, 4);
      flag(ctx, 39, -226, 38, s);
    } else if (e === 3) {
      cel.poly(ctx, [[-10, 4], [-10, -134], [100, -134], [128, -64], [128, 4]], '#9aa1a8', O);
      cel.rect(ctx, 4, -174, 64, 42, '#8a9198', O, 4);
      cel.rect(ctx, 56, -108, 52, 13, INK, { line: 0, depth: 0 }, 4);
      cel.rect(ctx, -10, -44, 112, 11, team, { line: 3, depth: 0 });
      ctx.save(); ctx.strokeStyle = cel.shade('#9aa1a8', 0.75); ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-6, -120 + i * 22); ctx.lineTo(96, -120 + i * 22); ctx.stroke(); } ctx.restore();
      limb(ctx, 60, -174, 60, -236, '#5d6470', 3);
      cel.circle(ctx, 60, -238, 4.5, Math.sin(t * 4) > 0 ? '#ff4b4b' : '#7a2020', { line: 2, depth: 0 });
      for (let i = 0; i < 4; i++) cel.ellipse(ctx, 104 + (i % 2) * 14, -6 - Math.floor(i / 2) * 13, 12, 7, 0, '#cdb27a', { line: 3, depth: 3 });
      flag(ctx, 14, -174, 36, s);
    } else {
      cel.shape(ctx, c => { c.moveTo(-12, -36); c.arc(56, -36, 68, Math.PI, 0); c.closePath(); }, '#a8ecff', { line: 5, depth: 12, shade: '#7fd0ec' });
      ctx.save(); ctx.strokeStyle = 'rgba(26,16,48,0.35)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(56, -36, 44, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(56, -104); ctx.lineTo(56, -36); ctx.stroke(); ctx.restore();
      cel.gloss(ctx, 26, -78, 14, 6, 0.6);
      cel.rect(ctx, -14, -40, 148, 44, '#7d8699', { line: 5, depth: 8 }, 6);
      cel.rect(ctx, -10, -24, 140, 8, team, { line: 2.5, depth: 0 }, 3);
      for (let i = 0; i < 5; i++) cel.circle(ctx, 4 + i * 28, -32, 3.5, Math.sin(t * 5 + i) > 0 ? TEAM_L[s] : team, { line: 2, depth: 0 });
      limb(ctx, 98, -76, 110, -112, '#8a93a8', 3);
      cel.ellipse(ctx, 112, -116, 14, 6, -0.6, '#d9dfeb', { line: 3, depth: 2 });
      flag(ctx, 0, -40, 50, s);
    }
    for (let i = 0; i < turrets[s]; i++) {
      const [x, y] = TSLOT[e][i], st = tState[s][i];
      drawTurret(ctx, e, x, y, st.ang, st.kick, s);
    }
    ctx.restore();
  }

  /* ---------- drawing: era backdrops (cached) ---------- */
  function paintBg(c, e) {
    const g = c.createLinearGradient(0, 0, 0, GY);
    const sky = [['#ffae60', '#ffe6a6'], ['#66c2ff', '#d8f2ff'], ['#8ccff2', '#f7ead0'], ['#ff8f70', '#ffd59e'], ['#140f3a', '#45297c']][e];
    g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]);
    c.fillStyle = g; c.fillRect(0, 0, W, PANEL_Y);
    const hill = (pts, col, line) => cel.shape(c, cc => { cc.moveTo(-20, GY + 10); for (const [x, y] of pts) cc.lineTo(x, y); cc.lineTo(W + 20, GY + 10); cc.closePath(); }, col, { line: line == null ? 4 : line, depth: 0 });
    const curvy = (y0, amp, f, ph, col) => { const pts = []; for (let x = -20; x <= W + 20; x += 20) pts.push([x, y0 + Math.sin(x * f + ph) * amp]); hill(pts, col); };
    if (e === 0) {
      cel.circle(c, 690, 110, 50, '#fff3b0', { line: 0, depth: 0 });
      cel.poly(c, [[360, 340], [500, 160], [548, 160], [700, 340]], '#b07a8a', { line: 4, depth: 0 });
      cel.poly(c, [[500, 160], [548, 160], [560, 180], [538, 172], [524, 188], [510, 172], [492, 176]], '#ff6a3d', { line: 3.5, depth: 0 });
      cel.cloud(c, 528, 120, 0.55, '#e4cfd3'); cel.cloud(c, 590, 72, 0.42, '#efdde0');
      cel.poly(c, [[130, 340], [215, 220], [245, 220], [330, 340]], '#c08f8f', { line: 4, depth: 0 });
      curvy(330, 12, 0.012, 1, '#e3a95f');
      for (const px of [180, 430, 760, 880]) {
        limb(c, px, 340, px + 10, 268, '#8a5a2b', 7);
        for (let i = 0; i < 5; i++) { const a = -2.6 + i * 0.55; cel.ellipse(c, px + 10 + Math.cos(a) * 24, 266 + Math.sin(a) * 14, 26, 7, a, '#5aa83a', { line: 3, depth: 0 }); }
      }
      curvy(365, 8, 0.02, 3, '#d69a55');
    } else if (e === 1) {
      cel.cloud(c, 170, 110, 0.7); cel.cloud(c, 520, 70, 0.55); cel.cloud(c, 800, 130, 0.65);
      curvy(300, 26, 0.008, 0.5, '#a6dc8a');
      cel.rect(c, 600, 214, 46, 70, '#8fb3d9', { line: 3.5, depth: 0 });
      for (let i = 0; i < 3; i++) cel.rect(c, 600 + i * 17, 204, 12, 12, '#8fb3d9', { line: 3, depth: 0 });
      cel.rect(c, 646, 240, 40, 44, '#8fb3d9', { line: 3.5, depth: 0 });
      curvy(345, 16, 0.013, 2, '#78c95e');
      for (const px of [90, 320, 470, 740, 900]) { cel.rect(c, px - 5, 330, 10, 30, '#7a4c25', { line: 3, depth: 0 }); cel.circle(c, px, 318, 24, '#4f9e3e', { line: 3.5, depth: 6 }); }
      curvy(372, 6, 0.03, 1, '#6cbd52');
    } else if (e === 2) {
      cel.cloud(c, 240, 90, 0.6); cel.cloud(c, 700, 120, 0.5);
      cel.rect(c, -10, 258, W + 20, 60, '#4b9fd6', { line: 3.5, depth: 0 });
      c.save(); c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.globalAlpha = 0.6;
      for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(60 + i * 110, 280 + (i % 2) * 14, 10, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); } c.restore();
      cel.poly(c, [[540, 260], [620, 260], [610, 272], [550, 272]], '#7a4c25', { line: 3, depth: 0 });
      limb(c, 580, 260, 580, 214, '#5a3a1c', 2.5);
      cel.poly(c, [[583, 216], [608, 240], [583, 254]], '#f6f1e3', { line: 2.5, depth: 0 });
      curvy(320, 14, 0.01, 4, '#cdbb7d');
      for (const px of [200, 760]) {
        cel.poly(c, [[px - 18, 340], [px - 10, 260], [px + 10, 260], [px + 18, 340]], '#e9dcc0', { line: 3.5, depth: 0 });
        c.save(); c.translate(px, 262); c.rotate(0.4);
        for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); cel.rect(c, -4, 0, 8, 38, '#f6f1e3', { line: 2.5, depth: 0 }); }
        c.restore();
      }
      curvy(362, 8, 0.02, 2, '#b8c86e');
    } else if (e === 3) {
      cel.circle(c, 220, 200, 60, '#ffe7a6', { line: 0, depth: 0 });
      let x = -10;
      while (x < W + 10) {
        const w = 40 + (x * 7 % 50), h = 90 + ((x * 13) % 140);
        cel.rect(c, x, 340 - h, w, h + 20, x % 3 ? '#7a6a9e' : '#6b5b8e', { line: 3.5, depth: 0 });
        c.fillStyle = '#ffe680';
        for (let wy = 340 - h + 12; wy < 330; wy += 20) for (let wx = x + 7; wx < x + w - 8; wx += 13) if ((wx * 3 + wy) % 7 < 4) c.fillRect(wx, wy, 6, 8);
        x += w + 6;
      }
      curvy(368, 4, 0.02, 0, '#8a8a96');
    } else {
      for (let i = 0; i < 80; i++) { const sx = (i * 137) % W, sy = (i * 71) % 300, r = 1 + (i % 3); cel.star(c, sx, sy, r * 2, r * 0.8, 4, '#fff7c2', { line: 0, depth: 0 }); }
      cel.circle(c, 700, 130, 52, '#ff8ac2', { line: 4, depth: 14 });
      c.save(); c.strokeStyle = INK; c.lineWidth = 10; c.beginPath(); c.ellipse(700, 130, 92, 20, -0.25, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = '#ffd23f'; c.lineWidth = 5; c.stroke(); c.restore();
      cel.circle(c, 200, 90, 22, '#c9c3e8', { line: 3.5, depth: 6 });
      curvy(320, 20, 0.009, 1, '#5b3f9e');
      for (const [cx, cy] of [[160, 340], [420, 330], [690, 345]]) cel.ellipse(c, cx, cy, 30, 8, 0, '#47307f', { line: 3, depth: 0 });
      for (const px of [300, 560, 860]) cel.poly(c, [[px - 10, 362], [px, 318], [px + 10, 362]], '#7df9ff', { line: 3, depth: 4 });
      curvy(366, 8, 0.02, 2, '#47307f');
    }
    // the lane itself
    cel.rect(c, -10, GY - 4, W + 20, PANEL_Y - GY + 14, GROUND[e], { line: 5, depth: 0 });
    c.fillStyle = cel.shade(GROUND[e], 0.82); c.fillRect(0, GY + 14, W, PANEL_Y - GY - 14);
    if (e === 0) for (let i = 0; i < 14; i++) cel.ellipse(c, 30 + i * 70, GY + 16 + (i % 2) * 6, 7, 4, 0, '#a8744a', { line: 2, depth: 0 });
    else if (e === 1) for (let i = 0; i < 24; i++) cel.poly(c, [[15 + i * 40, GY + 2], [20 + i * 40, GY - 8], [25 + i * 40, GY + 2]], '#4f9e3e', { line: 2, depth: 0 });
    else if (e === 2) for (let i = 0; i < 12; i++) cel.ellipse(c, 40 + i * 80, GY + 18, 14, 4, 0, '#b8935a', { line: 0, depth: 0 });
    else if (e === 3) { c.fillStyle = '#f6f1e3'; for (let i = 0; i < 12; i++) c.fillRect(20 + i * 82, GY + 13, 40, 5); }
    else { c.save(); c.strokeStyle = '#7df9ff'; c.globalAlpha = 0.5; c.lineWidth = 2; for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(i * 82, GY + 4); c.lineTo(i * 82, PANEL_Y); c.stroke(); } c.restore(); }
  }
  function bgFor(e) {
    if (bgCache[e]) return bgCache[e];
    const cv = document.createElement('canvas'), sc = 1.5;
    cv.width = W * sc; cv.height = PANEL_Y * sc;
    const c = cv.getContext('2d'); c.scale(sc, sc);
    paintBg(c, e);
    return (bgCache[e] = cv);
  }

  /* ---------- drawing: shots and strikes ---------- */
  function drawShot(ctx, p) {
    ctx.save(); ctx.translate(p.x, p.y);
    if (p.type === 'rock') cel.circle(ctx, 0, 0, 5.5, '#9a958c', { line: 2.5, depth: 2 });
    else if (p.type === 'arrow') { ctx.rotate(p.ang); limb(ctx, -12, 0, 10, 0, '#d9c7a0', 2); cel.poly(ctx, [[10, -4], [17, 0], [10, 4]], '#c9ced9', { line: 2, depth: 0 }); }
    else if (p.type === 'ball') cel.circle(ctx, 0, 0, 4.5, '#2b2340', { line: 2, depth: 0 });
    else if (p.type === 'bullet') { ctx.rotate(p.ang); limb(ctx, -10, 0, 4, 0, '#ffe680', 2.5); }
    else if (p.type === 'shell') { cel.circle(ctx, 0, 0, 7, '#33333f', { line: 2.5, depth: 2 }); }
    else { ctx.rotate(p.ang); ctx.globalAlpha = 0.5; limb(ctx, -18, 0, 8, 0, TEAM_L[p.side], 8); ctx.globalAlpha = 1; limb(ctx, -16, 0, 6, 0, '#ffffff', 3); }
    ctx.restore();
  }
  function drawStrike(ctx, k, api) {
    if (k.type === 'boulder') {
      ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(k.rot);
      cel.poly(ctx, Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4, r = k.size * (i % 2 ? 0.86 : 1); return [Math.cos(a) * r, Math.sin(a) * r]; }), '#9a8a78', { line: 4, depth: 6 });
      limb(ctx, -6, -4, 4, 6, '#7a6a58', 1.5);
      ctx.restore();
      if (k.y < GY - 40) { ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(k.x, GY - 2, 26 * clamp((k.y + 200) / (GY + 200), 0.2, 1), 6, 0, 0, 7); ctx.fill(); ctx.restore(); }
    } else if (k.type === 'arrow') {
      if (k.y < -10) return;
      const a = Math.atan2(k.vy, k.vx);
      ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(a);
      limb(ctx, -18, 0, 10, 0, '#d9c7a0', 2.2); cel.poly(ctx, [[10, -4.5], [18, 0], [10, 4.5]], '#c9ced9', { line: 2, depth: 0 });
      cel.poly(ctx, [[-18, 0], [-24, -5], [-14, 0], [-24, 5]], TEAM[k.side], { line: 1.5, depth: 0 });
      ctx.restore();
    } else if (k.type === 'ball') {
      if (k.t < 0) return;
      cel.circle(ctx, k.x, k.y, 9, '#2b2340', { line: 3, depth: 3 }); cel.gloss(ctx, k.x - 3, k.y - 3, 3, 1.6, 0.6);
    } else if (k.type === 'bomb') {
      ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(Math.atan2(k.vy, k.vx));
      cel.ellipse(ctx, 0, 0, 13, 7, 0, '#3d4048', { line: 3, depth: 3 });
      cel.poly(ctx, [[-12, 0], [-20, -7], [-20, 7]], '#6b6f7a', { line: 2.5, depth: 0 });
      ctx.restore();
    } else if (k.type === 'plane') {
      ctx.save(); ctx.translate(k.x, k.y); ctx.scale(k.side ? -1 : 1, 1);
      cel.poly(ctx, [[-6, -2], [10, -2], [-14, -30], [-24, -30]], '#8a93a8', { line: 3, depth: 0 });
      cel.ellipse(ctx, 0, 0, 46, 11, 0, '#aab3c5', { line: 4, depth: 5 });
      cel.poly(ctx, [[-40, -4], [-50, -24], [-36, -24], [-28, -6]], TEAM[k.side], { line: 3, depth: 2 });
      cel.poly(ctx, [[-6, 4], [10, 4], [-14, 30], [-24, 30]], '#9aa3b6', { line: 3, depth: 0 });
      cel.ellipse(ctx, 24, -4, 10, 5, 0, '#a8ecff', { line: 2.5, depth: 0 });
      cel.circle(ctx, -10, 0, 4, TEAM[k.side], { line: 2, depth: 0 });
      ctx.restore();
    } else if (k.type === 'laser') {
      if (k.t < 0) {   // targeting dot before the beam lands
        ctx.save(); ctx.globalAlpha = 0.5 + 0.5 * Math.sin(api.time * 30);
        cel.circle(ctx, k.x, GY - 6, 10, TEAM_L[k.side], { line: 3, depth: 0 }); ctx.restore();
        return;
      }
      const wob = Math.sin(api.time * 40) * 3;
      ctx.save();
      ctx.globalAlpha = 0.35; ctx.fillStyle = TEAM_L[k.side]; ctx.fillRect(k.x - 34 - wob, 0, 68 + wob * 2, GY);
      ctx.globalAlpha = 1;
      cel.rect(ctx, k.x - 16, -10, 32, GY + 4, TEAM_L[k.side], { line: 4, depth: 0 }, 10);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(k.x - 6, 0, 12, GY - 4);
      ctx.restore();
      cel.ellipse(ctx, k.x, GY - 2, 40 + wob, 10, 0, '#ffffff', { line: 3, depth: 0 });
    }
  }

  /* ---------- drawing: HUD and button bar ---------- */
  function drawIcon(ctx, i, x, y, avail) {
    if (i < 3) {
      const u = { side: 0, dir: 1, kind: KINDS[i], era: pEra, w: KIND[KINDS[i]].w, x: 0, walk: 0, atk: 0, cd: 0, rate: 1, moving: false, flash: 0 };
      const sc = i === 2 ? (pEra === 4 ? 0.5 : 0.62) : 0.66;
      drawUnit(ctx, u, x - (i === 2 ? 4 : 6), y + 30, sc, 0, avail ? 1 : 0.85);
    } else if (i === 3) {
      ctx.save(); ctx.translate(x - 4, y + 18);
      drawTurret(ctx, pEra, 0, 0, -0.35, 0, 0);
      ctx.restore();
    } else if (i === 4) {
      if (pEra === 0) cel.poly(ctx, Array.from({ length: 8 }, (_, k) => { const a = k * Math.PI / 4, r = 20 * (k % 2 ? 0.85 : 1); return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }), '#9a8a78', { line: 3.5, depth: 5 });
      else if (pEra === 1) for (let k = -1; k <= 1; k++) { limb(ctx, x + k * 12 - 6, y - 18, x + k * 12 + 4, y + 14, '#d9c7a0', 2.5); cel.poly(ctx, [[x + k * 12, y + 12], [x + k * 12 + 6, y + 22], [x + k * 12 + 9, y + 10]], '#c9ced9', { line: 2, depth: 0 }); }
      else if (pEra === 2) { cel.circle(ctx, x, y + 2, 17, '#2b2340', { line: 3.5, depth: 4 }); limb(ctx, x + 10, y - 12, x + 16, y - 20, '#8a5a2b', 2); cel.star(ctx, x + 18, y - 22, 7, 3, 5, '#ffd23f', { line: 2, depth: 0 }, api0Time()); }
      else if (pEra === 3) { ctx.save(); ctx.translate(x, y); ctx.scale(0.55, 0.55); drawStrike(ctx, { type: 'plane', side: 0, x: 0, y: 0 }, A); ctx.restore(); }
      else { cel.rect(ctx, x - 10, y - 4, 20, 38, TEAM_L[0], { line: 3, depth: 0 }, 6); cel.circle(ctx, x, y - 14, 13, '#d9dfeb', { line: 3, depth: 3 }); cel.rect(ctx, x - 26, y - 19, 14, 10, '#3d8bff', { line: 2.5, depth: 0 }, 2); cel.rect(ctx, x + 12, y - 19, 14, 10, '#3d8bff', { line: 2.5, depth: 0 }, 2); }
    } else {
      const n = Math.min(4, pEra + 1);
      cel.poly(ctx, [[x, y - 24], [x + 20, y - 2], [x + 9, y - 2], [x + 9, y + 20], [x - 9, y + 20], [x - 9, y - 2], [x - 20, y - 2]], avail ? '#ffffff' : '#cfc8e0', { line: 3.5, depth: 4 });
      cel.text(ctx, String(n + 1), x, y + 6, 18, avail ? '#ffb703' : '#8f86a8', { line: 3 });
    }
  }
  const api0Time = () => (A ? A.time * 6 : 0);

  function drawButtons(ctx, api) {
    const t = api.time;
    const cols = ['#ff8a5c', '#4fcf8d', '#ffc23e', '#6fa8ff', '#c58cff', '#ffd23f'];
    for (let i = 0; i < 6; i++) {
      const b = btnRect(i);
      let avail, label, sub, subCol = '#ffffff', glow = false;
      if (i < 3) {
        const c = unitCost(KINDS[i], pEra);
        avail = gold >= c && queue.length < QMAX;
        label = tx(ERAS[pEra].units[i]); sub = fmt(c);
        subCol = gold >= c ? '#ffe680' : '#ff9a9a';
      } else if (i === 3) {
        const c = turretCost();
        avail = turrets[0] < 2 && gold >= c;
        label = `${tx(T.turret)} ${turrets[0]}/2`; sub = turrets[0] >= 2 ? tx(T.maxT) : fmt(c);
        subCol = turrets[0] >= 2 ? '#ffffff' : gold >= c ? '#ffe680' : '#ff9a9a';
      } else if (i === 4) {
        avail = spCd <= 0; glow = avail;
        label = tx(ERAS[pEra].special); sub = avail ? tx(T.ready) : `${Math.ceil(spCd)}s`;
      } else {
        avail = canEvolve(); glow = avail;
        label = pEra >= 4 ? tx(T.maxEra) : avail ? tx(T.evolveGo) : tx(T.evolve);
        sub = pEra >= 4 ? '★' : `${Math.floor(Math.min(100, 100 * xp / EVO[pEra]))}%`;
      }
      const pulse = btnPulse[i], k = 1 - pulse * 0.08 + (glow ? Math.sin(t * 6) * 0.025 : 0);
      ctx.save(); ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.scale(k, k); ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2));
      if (glow) { ctx.save(); ctx.globalAlpha = 0.35 + 0.25 * Math.sin(t * 6); cel.rect(ctx, b.x - 6, b.y - 6, b.w + 12, b.h + 12, '#fff3b0', { line: 0, depth: 0 }, 20); ctx.restore(); }
      const col = avail ? cols[i] : '#5d5578';
      cel.rect(ctx, b.x, b.y, b.w, b.h, col, { line: 4.5, depth: 7 }, 16);
      ctx.save(); ctx.globalAlpha = 0.22; ctx.fillStyle = '#ffffff'; ctx.fillRect(b.x + 10, b.y + 6, b.w - 20, 5); ctx.restore();
      // XP fills the Evolve button from the bottom; the cooldown drains the special
      if (i === 5 && pEra < 4 && !avail) {
        const f = clamp(xp / EVO[pEra], 0, 1);
        ctx.save(); ctx.beginPath(); cel.rr(ctx, b.x + 3, b.y + 3, b.w - 6, b.h - 6, 13); ctx.clip();
        ctx.fillStyle = '#b35cff'; ctx.fillRect(b.x, b.y + b.h - (b.h - 6) * f - 3, b.w, b.h); ctx.restore();
      }
      if (i === 4 && !avail) {
        const f = clamp(spCd / SPECIAL_CD, 0, 1);
        ctx.save(); ctx.beginPath(); cel.rr(ctx, b.x + 3, b.y + 3, b.w - 6, b.h - 6, 13); ctx.clip();
        ctx.fillStyle = 'rgba(26,16,48,0.35)'; ctx.fillRect(b.x, b.y, b.w, (b.h) * f); ctx.restore();
      }
      drawIcon(ctx, i, b.x + b.w / 2, b.y + 34, avail);
      fitText(ctx, label, b.x + b.w / 2, b.y + 79, b.w - 14, 20, '#ffffff', { line: 4 });
      if (i < 4 && sub !== tx(T.maxT)) {
        ctx.save(); ctx.font = `20px ${cel.FONT}`; const sw = ctx.measureText(sub).width; ctx.restore();
        coin(ctx, b.x + b.w / 2 - sw / 2 - 8, b.y + 101, 8);
        cel.text(ctx, sub, b.x + b.w / 2 + 8, b.y + 102, 20, subCol, { line: 4 });
      } else cel.text(ctx, sub, b.x + b.w / 2, b.y + 102, 20, i === 4 && avail ? '#fff3b0' : '#ffffff', { line: 4 });
      cel.text(ctx, String(i + 1), b.x + 14, b.y + 16, 14, 'rgba(255,255,255,0.75)', { line: 3 });
      ctx.restore();
    }
  }

  function drawPanel(ctx, api) {
    cel.rect(ctx, -10, PANEL_Y, W + 20, H - PANEL_Y + 20, '#2c2150', { line: 5, depth: 0 });
    ctx.fillStyle = '#3b2e6a'; ctx.fillRect(0, PANEL_Y + 3, W, 5);
    // gold
    cel.rect(ctx, 18, 440, 206, 30, '#fff7dd', { line: 3.5, depth: 3 }, 15);
    coin(ctx, 36, 455, 10);
    cel.text(ctx, fmt(gold), 52, 456, 22, '#ffb703', { align: 'left', line: 4 });
    cel.text(ctx, `+${Math.round(income())}/s`, 214, 457, 15, '#8a7a50', { align: 'right', line: 0 });
    // the training queue
    for (let i = 0; i < QMAX; i++) {
      const x = 236 + i * 40, q = queue[i];
      cel.rect(ctx, x, 440, 34, 30, q ? '#ffffff' : '#3b2e6a', { line: 3, depth: q ? 3 : 0 }, 8);
      if (q) {
        const col = ['#ff8a5c', '#4fcf8d', '#ffc23e'][KINDS.indexOf(q.kind)];
        cel.circle(ctx, x + 17, 455, 9, col, { line: 2.5, depth: 2 });
        cel.text(ctx, ['⚔', '➶', '⛨'][KINDS.indexOf(q.kind)], x + 17, 456, 12, '#ffffff', { line: 2.5 });
        if (i === 0) {
          const f = clamp(trainT / KIND[q.kind].train, 0, 1);
          ctx.fillStyle = INK; ctx.fillRect(x + 4, 466, 26, 4);
          ctx.fillStyle = '#5de2a5'; ctx.fillRect(x + 4, 466, 26 * f, 4);
        }
      }
    }
    // XP towards the next era
    const x0 = 444, w = 498;
    cel.rect(ctx, x0, 440, w, 30, '#3b2e6a', { line: 3.5, depth: 0 }, 15);
    const f = pEra >= 4 ? 1 : clamp(xp / EVO[pEra], 0, 1);
    if (f > 0.02) cel.rect(ctx, x0 + 3, 443, (w - 6) * f, 24, canEvolve() ? '#ffd23f' : '#b35cff', { line: 0, depth: 4 }, 12);
    const xpLabel = pEra >= 4 ? `${tx(ERAS[4].name)} · ★` : `${tx(T.xp)} ${Math.floor(xp)} / ${EVO[pEra]}  ➜  ${tx(ERAS[pEra + 1].name)}`;
    fitText(ctx, xpLabel, x0 + w / 2, 456, w - 24, 18, '#ffffff', { line: 4 });
    drawButtons(ctx, api);
  }

  function hpBar(ctx, x, y, w, s, label, sub) {
    const b = base[s], f = clamp(b.hp / b.max, 0, 1);
    cel.rect(ctx, x, y, w, 24, '#2b2050', { line: 3.5, depth: 0 }, 12);
    if (f > 0.01) cel.rect(ctx, x + 3, y + 3, (w - 6) * f, 18, b.hit > 0 ? '#ffffff' : f > 0.35 ? TEAM[s] : '#ff9f1c', { line: 0, depth: 4 }, 9);
    cel.text(ctx, `${label} ${fmt(Math.max(0, b.hp))}`, x + w / 2, y + 13, 16, '#ffffff', { line: 3.5 });
    fitText(ctx, sub, x + w / 2, y + 38, w, 15, '#ffffff', { line: 3.5 });
  }

  function draw(ctx, api) {
    // the world (shakes)
    ctx.save();
    if (shake > 0.2) ctx.translate(rand(-shake, shake), rand(-shake, shake) * 0.6);
    ctx.drawImage(bgFor(pEra), 0, 0, W, PANEL_Y);
    drawBase(ctx, 0, pEra, api);
    drawBase(ctx, 1, eEra, api);
    const all = units[0].concat(units[1]).sort((a, b) => a.dy - b.dy);
    for (const u of all) { ctx.save(); ctx.globalAlpha = 0.22; ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(u.x, GY + 1 + u.dy, u.w * 0.55, 5, 0, 0, 7); ctx.fill(); ctx.restore(); }
    for (const c of corpses) { const q = c.t / 0.7; drawUnit(ctx, c.u, c.u.x - c.u.dir * q * 10, GY + c.u.dy + q * 10, USC, -c.u.dir * q * 1.3, 1 - q); }
    for (const u of all) {
      const hop = phase === 'clear' && u.side === 0 ? Math.abs(Math.sin(u.hop)) * 10 : 0;
      drawUnit(ctx, u, u.x, GY + u.dy - hop, USC, 0, 1);
    }
    for (const u of all) {
      if (u.hp >= u.max) continue;
      const bw = Math.min(44, u.w + 8), by = GY + u.dy - uHeight(u) - 10;
      ctx.fillStyle = INK; ctx.fillRect(u.x - bw / 2 - 2, by - 2, bw + 4, 8);
      ctx.fillStyle = u.side ? '#ff6b6b' : '#5de2a5'; ctx.fillRect(u.x - bw / 2, by, bw * clamp(u.hp / u.max, 0, 1), 4);
    }
    for (const p of shots) drawShot(ctx, p);
    for (const k of strikes) drawStrike(ctx, k, api);
    cel.particles(ctx, parts, rdt);
    ctx.restore();

    // floating text
    for (const p of pops) {
      const k = p.t / p.dur, a = k > 0.7 ? (1 - k) / 0.3 : 1, sc = k < 0.12 ? 0.6 + k / 0.12 * 0.4 : 1;
      ctx.save(); ctx.globalAlpha = clamp(a, 0, 1); ctx.translate(p.x, p.y); ctx.scale(sc, sc);
      cel.text(ctx, p.text, 0, 0, p.size, p.color);
      ctx.restore();
    }
    // top HUD: both bases' health, the stage, fast-forward
    if (api.state !== 'menu') {
      hpBar(ctx, 16, 74, 210, 0, tx(T.you), tx(ERAS[pEra].name));
      const sub = eEra < eMax && phase === 'fight' ? fill(T.nextEra, '{s}', Math.max(0, Math.ceil(eEvoClock))) : tx(ERAS[eEra].name);
      hpBar(ctx, W - 226, 74, 210, 1, tx(T.foe), sub);
      cel.rect(ctx, W / 2 + 20, 16, 160, 40, '#ffffff', { line: 4, depth: 5 }, 20);
      cel.text(ctx, fill(T.stage, '{n}', stage), W / 2 + 100, 37, 24, '#ff7a2f');
      cel.rect(ctx, FFB.x, FFB.y, FFB.w, FFB.h, ff ? '#ffd23f' : '#ffffff', { line: 4, depth: 5 }, 16);
      const cx = FFB.x + FFB.w / 2, cy = FFB.y + FFB.h / 2 - (ff ? 5 : 0);
      cel.poly(ctx, [[cx - 20, cy - 12], [cx - 2, cy], [cx - 20, cy + 12]], ff ? '#ff7a2f' : '#8f86a8', { line: 3, depth: 0 });
      cel.poly(ctx, [[cx, cy - 12], [cx + 18, cy], [cx, cy + 12]], ff ? '#ff7a2f' : '#8f86a8', { line: 3, depth: 0 });
      if (ff) cel.text(ctx, '×2', cx, FFB.y + FFB.h - 8, 14, '#ffffff', { line: 3 });
    }
    drawPanel(ctx, api);
    // hints for a first-time player
    if (api.state === 'playing' && hintT < 8 && !queue.length && !units[0].length) {
      const bob = Math.sin(api.time * 6) * 6;
      cel.text(ctx, tx(T.hint), 250, 368 + bob, 26, '#ffffff');
    }
    if (api.state === 'playing' && canEvolve() && hintEvoT < 6 && stats.evolves === 0) {
      const b = btnRect(5), bob = Math.sin(api.time * 6) * 6;
      fitText(ctx, tx(T.hintEvo), b.x - 120, 368 + bob, 440, 26, '#ffd23f');
    }
    if (banner) {
      const k = banner.t / banner.dur, a = k > 0.8 ? (1 - k) / 0.2 : 1, sc = k < 0.1 ? 0.5 + k * 5 : 1;
      ctx.save(); ctx.globalAlpha = clamp(a, 0, 1); ctx.translate(W / 2, 210); ctx.scale(sc, sc);
      fitText(ctx, banner.text, 0, 0, W - 80, 60, banner.color);
      if (banner.sub) fitText(ctx, banner.sub, 0, 50, W - 80, 26, '#ffffff');
      ctx.restore();
    }
    if (evoFlash > 0) { ctx.save(); ctx.globalAlpha = Math.min(0.7, evoFlash); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }

  AG.create({
    id: 'eras',
    title: { en: 'Brawl Through Eras', tr: 'Çağlar Boyu Kapışma' },
    help: {
      en: 'Train troops with the buttons at the bottom: they march down the lane and fight whatever they meet, and ranged troops shoot from behind.\nKills pay gold and XP. Fill the XP bar and EVOLVE, from cavemen all the way to space robots.\nSmash the enemy base to clear the stage. Every stage is tougher, and the run ends when your base falls.',
      tr: 'Alttaki düğmelerle asker yetiştir: yol boyunca yürür, karşılarına çıkanla savaşırlar; menzilli askerler arkadan ateş eder.\nÖldürmeler altın ve XP getirir. XP çubuğunu doldur ve ÇAĞ ATLA: mağara adamlarından uzay robotlarına kadar!\nBölümü geçmek için düşman üssünü yık. Her bölüm daha zorlu; üssün yıkılınca tur biter.'
    },
    controls: {
      en: 'Tap the buttons to train troops, build a turret, fire the era special and evolve · Tap ▶▶ to fast-forward · Keys 1-6 and F also work',
      tr: 'Asker yetiştirmek, taret kurmak, çağın özel saldırısı ve çağ atlamak için düğmelere dokun · Hızlandırmak için ▶▶ simgesine dokun · 1-6 ve F tuşları da çalışır'
    },
    ambient: ['warrior-drums', 0.08],
    coinRate: 0.008,
    mastery: 11000,
    upgrades: [
      { id: 'war-chest', icon: '💰', max: 5, cost: 30, name: { en: 'War Chest', tr: 'Savaş Sandığı' },
        desc: { en: '+45 starting gold and +12% gold income per level', tr: 'Seviye başına +45 başlangıç altını ve +%12 altın geliri' } },
      { id: 'walls', icon: '🏰', max: 4, cost: 40, name: { en: 'Thick Walls', tr: 'Kalın Surlar' },
        desc: { en: '+15% base HP per level; from Lv 2 every run starts with a free turret', tr: 'Seviye başına üsse +%15 can; 2. seviyeden itibaren her tura bedava bir taretle başla' } },
      { id: 'bounty', icon: '⭐', max: 5, cost: 35, name: { en: 'War Fame', tr: 'Savaş Şöhreti' },
        desc: { en: '+15% gold and XP from kills and +8% score per level', tr: 'Seviye başına öldürmelerden +%15 altın ve XP, +%8 skor' } },
      { id: 'last-stand', icon: '🛡️', max: 2, cost: 85, grow: 2.2, name: { en: 'Last Stand', tr: 'Son Direniş' },
        desc: { en: 'Once per level each run, your falling base heals to 50% and blasts nearby foes', tr: 'Her turda seviye başına bir kez, yıkılan üssün %50 cana döner ve yakındaki düşmanları savurur' } }
    ],
    init, reset, update, draw, down, keyDown
  });
})();
