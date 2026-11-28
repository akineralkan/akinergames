/* Fiesta Gladiators / Şenlik Gladyatörleri
   A turn-based arena gauntlet under papel-picado bunting. Each foe shows its next move in a bubble; answer with a
   Lollipop Swing, a Heavy Bonk, a crowd-pleasing Dance Taunt (full hype unlocks the Piñata Smash), a Rest or a Dodge.
   Win a duel, pick one of three perks, face a tougher and sillier foe. Losing ends the run; the shop's stats and
   silly gear (a bigger lollipop, a cape and sombrero, piñatas on your back) last forever. */
(function () {
  'use strict';
  const { W, H, cel, rand, clamp, lerp, pick } = AG;
  const INK = cel.INK;
  const GY = 466, PX = 290, OX = 670, REACH = 205;
  const BY = 488, BH = 104, BW = 180, BG = 8, BX0 = (W - (5 * BW + 4 * BG)) / 2;
  const FFB = { x: 882, y: 12, w: 64, h: 52 };
  const CARD = { y: 200, w: 270, h: 268, gap: 30 };
  const FIESTA = ['#ff5fa2', '#ff9f1c', '#ffd23f', '#3be37a', '#3fc7ff', '#b35cff', '#ff4d4d'];
  const SKINS = ['#ffcf9f', '#e8a87c', '#c68642', '#8d5524', '#f1c27d', '#ffdbac'];
  const FF_KEY = 'ag-fiesta-ff';

  const T = {
    you: { en: 'YOU', tr: 'SEN' },
    hype: { en: 'HYPE', tr: 'COŞKU' },
    duel: { en: 'DUEL', tr: 'DÜELLO' },
    encore: { en: 'ENCORE', tr: 'BİS' },
    vs: { en: 'VS', tr: 'VS' },
    wins: { en: 'wins', tr: 'galibiyet' },
    swing: { en: 'Swing', tr: 'Salla' },
    bonk: { en: 'Heavy Bonk', tr: 'Ağır Bonk' },
    taunt: { en: 'Dance Taunt', tr: 'Dans Şovu' },
    finisher: { en: 'PIÑATA SMASH', tr: 'PİNYATA EZ' },
    rest: { en: 'Rest', tr: 'Dinlen' },
    dodge: { en: 'Dodge', tr: 'Kaç' },
    dmg: { en: 'dmg', tr: 'hasar' },
    subTaunt: { en: '+{n} hype', tr: '+{n} coşku' },
    subFin: { en: 'never misses!', tr: 'asla ıskalamaz!' },
    subRest: { en: '+HP, +stamina', tr: '+can, +enerji' },
    subDodge: { en: 'counter a hit', tr: 'karşı saldırı' },
    need: { en: 'need {n}', tr: '{n} gerek' },
    yourMove: { en: 'YOUR MOVE!', tr: 'SIRA SENDE!' },
    tip: { en: 'The bubble shows the foe\'s next move', tr: 'Baloncuk rakibin sıradaki hamlesini gösterir' },
    tip2: { en: 'Dodge its attacks · Bonk its guard', tr: 'Saldırısından kaç · Kalkanına bonk vur' },
    pickPerk: { en: 'PICK A PERK!', tr: 'BİR AVANTAJ SEÇ!' },
    perkHint: { en: 'Tap a card', tr: 'Bir karta dokun' },
    blocked: { en: 'BLOCKED!', tr: 'BLOKLANDI!' },
    whiff: { en: 'WHIFF!', tr: 'ISKA!' },
    guardBreak: { en: 'GUARD BREAK!', tr: 'KALKAN KIRILDI!' },
    dizzy: { en: 'DIZZY!', tr: 'SERSEM!' },
    ole: { en: '¡OLÉ!', tr: '¡OLÉ!' },
    nothing: { en: 'Nothing to dodge!', tr: 'Kaçacak bir şey yok!' },
    noStam: { en: 'Not enough stamina!', tr: 'Yeterli enerji yok!' },
    charged: { en: 'CHARGED!', tr: 'GÜÇLENDİ!' },
    smash: { en: 'PIÑATA SMASH!', tr: 'PİNYATA EZİŞİ!' },
    save: { en: 'PIÑATA SAVE!', tr: 'PİNYATA KURTARDI!' },
    ko: { en: 'K.O.!', tr: 'NAKAVT!' },
    youWin: { en: 'YOU WIN!', tr: 'KAZANDIN!' },
    flawless: { en: 'FLAWLESS!', tr: 'KUSURSUZ!' },
    pinataKo: { en: 'PIÑATA K.O.!', tr: 'PİNYATA NAKAVTI!' },
    hypeFull: { en: 'HYPE FULL! Tap the piñata!', tr: 'COŞKU DOLU! Pinyataya dokun!' },
    tagGuard: { en: 'GUARD', tr: 'KALKAN' },
    tagCharged: { en: 'CHARGED', tr: 'GÜÇLÜ' },
    tagDizzy: { en: 'DIZZY', tr: 'SERSEM' },
    caught: { en: 'CAUGHT!', tr: 'YAKALANDIN!' },
    grabBroken: { en: 'GRAB BROKEN!', tr: 'KAPMA BOZULDU!' },
    noDodge: { en: 'grabs can\'t be dodged', tr: 'kapma kaçılmaz' },
    hitIt: { en: 'hit it first!', tr: 'önce sen vur!' },
    defeated: { en: 'Defeated by', tr: 'Seni yenen:' }
  };
  const HITS = [{ en: 'BONK!', tr: 'BONK!' }, { en: 'WHAM!', tr: 'GÜM!' }, { en: 'POW!', tr: 'PAT!' }, { en: 'SPLAT!', tr: 'ŞAP!' }, { en: 'THWACK!', tr: 'ŞLAK!' }];
  const BIG = [{ en: 'KA-BONK!', tr: 'KA-BONK!' }, { en: 'CRUNCH!', tr: 'KÜT!' }, { en: 'KABOOM!', tr: 'KABUM!' }];

  /* ---------- the gauntlet ---------- */
  const ROSTER = [
    { kind: 'pigeon', h: 162, hp: 1, atk: 1, col: '#e63946',
      name: { en: 'Señor Plumas', tr: 'Señor Plumas' }, title: { en: 'the Luchador Pigeon', tr: 'Maskeli Güreşçi Güvercin' },
      w: { jab: 45, heavy: 24, guard: 16, charge: 15, heal: 0 },
      mv: { jab: { en: 'Peck', tr: 'Gagala' }, heavy: { en: 'Wing Slam', tr: 'Kanat Çarpması' }, guard: { en: 'Feather Guard', tr: 'Tüy Kalkanı' }, charge: { en: 'Coo Strut', tr: 'Kabarma' } } },
    { kind: 'cactus', h: 192, hp: 1.1, atk: 0.95, col: '#4caf50',
      name: { en: 'Sir Spikesalot', tr: 'Şövalye Dikenoğlu' }, title: { en: 'the Grumpy Cactus Knight', tr: 'Huysuz Kaktüs Şövalye' },
      w: { jab: 26, heavy: 30, guard: 34, charge: 0, heal: 10 },
      mv: { jab: { en: 'Poke', tr: 'Dürt' }, heavy: { en: 'Needle Lunge', tr: 'İğne Hamlesi' }, guard: { en: 'Shield Up', tr: 'Kalkan' }, heal: { en: 'Water Sip', tr: 'Su Yudumu' } } },
    { kind: 'skeleton', h: 186, hp: 0.95, atk: 1.05, col: '#b35cff',
      name: { en: 'Bones Boogie', tr: 'Kemik Boogie' }, title: { en: 'the Disco Skeleton', tr: 'Disko İskeleti' },
      w: { jab: 32, heavy: 28, guard: 10, charge: 26, heal: 0, grab: 10 },
      mv: { jab: { en: 'Bony Jab', tr: 'Kemik Yumruk' }, heavy: { en: 'Disco Kick', tr: 'Disko Tekmesi' }, guard: { en: 'Bone Block', tr: 'Kemik Blok' }, charge: { en: 'Groove', tr: 'Ritim Tut' }, grab: { en: 'Bone Hug', tr: 'Kemik Sarılması' } } },
    { kind: 'baron', h: 196, hp: 1.05, atk: 1, col: '#d62828',
      name: { en: 'Baron Von Squawk', tr: 'Baron Fon Gıdak' }, title: { en: 'the Rubber-Chicken Baron', tr: 'Lastik Tavuklu Baron' },
      w: { jab: 34, heavy: 28, guard: 16, charge: 0, heal: 18, grab: 12 },
      mv: { jab: { en: 'Rubber Slap', tr: 'Lastik Tokat' }, heavy: { en: 'Chicken Wallop', tr: 'Tavuk Darbesi' }, guard: { en: 'Top Hat Guard', tr: 'Silindir Kalkanı' }, heal: { en: 'Corn Snack', tr: 'Mısır Atıştırma' }, grab: { en: 'Collar Grab', tr: 'Yaka Paça' } } },
    { kind: 'bull', h: 196, hp: 1, atk: 1.1, col: '#ff7eb6',
      name: { en: 'Toro Tutú', tr: 'Toro Tütü' }, title: { en: 'the Ballet Bull', tr: 'Balerin Boğa' },
      w: { jab: 28, heavy: 38, guard: 10, charge: 20, heal: 0, grab: 14 },
      mv: { jab: { en: 'Horn Poke', tr: 'Boynuz Dürtmesi' }, heavy: { en: 'Pirouette Charge', tr: 'Piruet Hücumu' }, guard: { en: 'Tutu Twirl', tr: 'Tütü Dönüşü' }, charge: { en: 'Hoof Scrape', tr: 'Toynak Eşeleme' }, grab: { en: 'Horn Hook', tr: 'Boynuz Kancası' } } },
    { kind: 'taco', h: 200, hp: 1.15, atk: 1.05, col: '#ffb703',
      name: { en: 'El Gran Taco', tr: 'Koca Tako' }, title: { en: 'the Fiesta Champion', tr: 'Şenlik Şampiyonu' },
      w: { jab: 28, heavy: 30, guard: 14, charge: 14, heal: 10, grab: 16 },
      mv: { jab: { en: 'Salsa Jab', tr: 'Salsa Yumruğu' }, heavy: { en: 'Shell Shock', tr: 'Kabuk Şoku' }, guard: { en: 'Crunch Guard', tr: 'Çıtır Kalkan' }, charge: { en: 'Hot Sauce', tr: 'Acı Sos' }, heal: { en: 'Guac Snack', tr: 'Guakamole' }, grab: { en: 'Taco Wrap', tr: 'Tako Dürümü' } } }
  ];
  const GEN_MV = { charge: { en: 'Power Up', tr: 'Güç Topla' }, heal: { en: 'Snack', tr: 'Atıştırma' }, guard: { en: 'Guard', tr: 'Kalkan' }, grab: { en: 'Grab', tr: 'Yakala' } };

  const PERKS = [
    { id: 'heal', icon: 'heart', col: '#ff5fa2', name: { en: 'Churro Break', tr: 'Churro Molası' }, desc: { en: 'Heal 35% of your HP right now', tr: 'Canının %35\'ini hemen doldur' } },
    { id: 'atk', icon: 'chili', col: '#ff4d4d', name: { en: 'Sugar Rush', tr: 'Şeker Coşkusu' }, desc: { en: '+15% damage for the rest of the run', tr: 'Tur boyunca +%15 hasar' } },
    { id: 'maraca', icon: 'maraca', col: '#ff9f1c', name: { en: 'Lucky Maraca', tr: 'Şanslı Marakas' }, desc: { en: 'Heavy Bonk hits 15% more often', tr: 'Ağır Bonk %15 daha sık isabet eder' } },
    { id: 'hat', icon: 'hat', col: '#b35cff', name: { en: 'Party Hat', tr: 'Parti Şapkası' }, desc: { en: 'Start every duel with 35 hype', tr: 'Her düelloya 35 coşkuyla başla' } },
    { id: 'poncho', icon: 'shield', col: '#3fc7ff', name: { en: 'Thick Poncho', tr: 'Kalın Panço' }, desc: { en: 'Take 12% less damage', tr: '%12 daha az hasar al' } },
    { id: 'agua', icon: 'bolt', col: '#ffd23f', name: { en: 'Agua Fresca', tr: 'Taze Şerbet' }, desc: { en: '+1 max stamina and a full refill', tr: '+1 enerji sınırı ve dolu enerji' } },
    { id: 'tooth', icon: 'coin', col: '#ffd23f', name: { en: 'Golden Tooth', tr: 'Altın Diş' }, desc: { en: '+3 coins for every win', tr: 'Her galibiyette +3 altın' } },
    { id: 'boots', icon: 'boot', col: '#3be37a', name: { en: 'Rubber Boots', tr: 'Lastik Çizme' }, desc: { en: 'Dodge costs 1 less stamina', tr: 'Kaçmak 1 daha az enerji harcar' } },
    { id: 'burrito', icon: 'heart', col: '#ff9f1c', name: { en: 'Hearty Burrito', tr: 'Doyurucu Burrito' }, desc: { en: '+25 max HP and heal 25', tr: '+25 en fazla can ve 25 can' } }
  ];

  let A;
  let muscle = 0, lungs = 0, charisma = 0, pinataMax = 0;
  let P, O, phase, flow, wait, duelIdx, wins, hype, hypeShow, hitStop, shake, ff, dbgSpeed = 1, clock = 0;
  let pops, confetti, banner, perkCards, crowd, waveX, waveAmp, cheerBurst, turnN, pressed, flashT;
  let atkK, maracaK, armorK, hatHype, toothCoins, boots, stats, lastDefeat, giantPinata, perkT, hypeFullSeen;

  const easeOut = u => 1 - (1 - u) * (1 - u);
  const easeIo = u => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  const tx = o => A.t(o);
  const fill = (o, n) => tx(o).replace('{n}', n);
  const sK = () => 1 + 0.15 * charisma;                     // style points multiplier
  const cK = () => 1 + 0.25 * charisma;                     // hype gain multiplier
  const atkOf = () => 10 * (1 + 0.12 * muscle) * atkK;
  const dodgeCost = () => boots ? 1 : 2;
  const bonkChance = () => Math.min(0.97, 0.72 + maracaK);
  const sfx = (n, o) => A.sfx(n, o);
  const fx = (id, x, y, size, o) => A.fx(id, x, y, size, o);

  /* ---------- fighters ---------- */
  function makePlayer() {
    const max = 100 + 15 * lungs, sm = 4 + lungs;
    return { kind: 'champ', dir: 1, x: PX, h: 172, hp: max, max, hpShow: max, stam: sm, stamMax: sm, anim: null, ph: 0, flash: 0, pin: pinataMax, dodging: false };
  }
  function makeOpp(i) {
    const R = ROSTER[i % ROSTER.length], loop = Math.floor(i / ROSTER.length);
    // every duel is tougher than the last: HP x1.2 and attack x1.25 per duel, shaped by the foe's personality
    const max = Math.round(52 * R.hp * Math.pow(1.2, i));
    return { kind: R.kind, def: R, loop, dir: -1, x: OX, h: R.h, hp: max, max, hpShow: max, atk: 7.5 * R.atk * Math.pow(1.25, i), anim: null, ph: 1.7,
      flash: 0, intent: null, last: null, charged: false, guarding: false, stun: false, hitThisTurn: false };
  }
  function anim(f, type, dur, o) { f.anim = Object.assign({ type, t: 0, dur, reach: REACH }, o || {}); }
  function headY(f) { return GY - f.h - 10; }

  function chooseIntent(o) {
    const w = Object.assign({}, o.def.w);
    let move;
    if (o.charged) move = Math.random() < 0.7 ? 'heavy' : o.def.w.grab && Math.random() < 0.4 ? 'grab' : 'jab';
    else {
      if (o.hp > o.max * 0.62) w.heal = 0;
      if (o.last && o.last !== 'jab') w[o.last] *= o.last === 'heavy' ? 0.5 : 0;   // never the same trick twice in a row
      if (P.stam <= 1) w.heavy *= 1.4;                                                // smells weakness
      if (w.grab && P.lastAct === 'dodge') w.grab *= 3;                               // reads a dodger
      if (o.loop > 0) { w.grab = (w.grab || 8) * 1.2; w.heavy *= 1.15; }
      if (hype >= 100) w.guard *= 0.4;
      if (turnN < 1 && duelIdx === 0) { w.heavy = 0; w.charge = 0; }                  // a gentle first move
      let sum = 0; for (const k in w) sum += w[k];
      let r = Math.random() * sum; move = 'jab';
      for (const k in w) { r -= w[k]; if (r <= 0 && w[k] > 0) { move = k; break; } }
    }
    const mult = o.charged ? 1.8 : 1;
    const dmg = move === 'jab' ? Math.round(o.atk * rand(0.9, 1.1) * mult) : move === 'heavy' ? Math.round(o.atk * 2.1 * rand(0.92, 1.08) * mult) : move === 'grab' ? Math.round(o.atk * 1.6 * rand(0.92, 1.08) * mult) : 0;
    return { move, dmg, name: (o.def.mv[move]) || GEN_MV[move] };
  }

  /* ---------- feedback helpers ---------- */
  function pop(text, x, y, color, size, o) {
    pops.push(Object.assign({ text, x, y, color: color || '#ffffff', size: size || 40, t: 0, dur: 1.0, rot: rand(-0.12, 0.12) }, o || {}));
  }
  function say(text, color, sub, dur) { banner = { text, sub, color: color || '#ffd23f', t: 0, dur: dur || 1.2 }; }
  function addConfetti(x, y, n, spread, up) {
    for (let i = 0; i < n; i++) {
      const a = rand(-Math.PI, 0) * (up ? 1 : 1), s = rand(120, spread || 520);
      confetti.push({ x: x + rand(-20, 20), y: y + rand(-10, 10), vx: Math.cos(a) * s * 0.8, vy: up ? Math.sin(a) * s - 120 : rand(20, 90),
        rot: rand(0, 6), vr: rand(-9, 9), w: rand(7, 13), h: rand(4, 8), c: pick(FIESTA), life: rand(1.6, 2.8) });
    }
  }
  function rainConfetti(n) {
    for (let i = 0; i < n; i++) confetti.push({ x: rand(0, W), y: rand(-60, 0), vx: rand(-40, 40), vy: rand(80, 200), rot: rand(0, 6), vr: rand(-8, 8), w: rand(7, 13), h: rand(4, 8), c: pick(FIESTA), life: rand(2.2, 3.4) });
  }
  function wave(amp) { waveX = -120; waveAmp = Math.max(waveAmp, amp || 1); }
  function addHype(n) {
    const was = hype;
    hype = clamp(hype + n * cK(), 0, 100);
    if (was < 100 && hype >= 100) {
      sfx('trailer-glissando', { vol: 0.45, max: 1500 });
      fx('cfxr3-hit-magical-stars-rainbow', W / 2, 108, 240);
      cheerBurst = 1; wave(1.3);
    }
  }
  function style(n, label, color) {
    const v = Math.round(n * sK());
    A.addScore(v); stats.style += v;
    if (label) pop(`${tx(label)} +${v}`, W / 2, 372, color || '#ffd23f', 30, { dur: 1.4 });
  }
  function coins(n, x, y) {
    A.addCoins(n);
    stats.coins += n;
    pop(`+${n}`, x, y, '#ffd23f', 30, { coin: true, dur: 1.2 });
    sfx('item-pickup', { vol: 0.45 });
  }
  // a whole duel's worth of foe HP is worth 100 points, however tough the foe
  function dmgScore(d) { O.scoreAcc = (O.scoreAcc || 0) + d * 100 / O.max; const n = Math.floor(O.scoreAcc); if (n > 0) { O.scoreAcc -= n; A.addScore(n); } }
  function hurt(f, d, opts) {
    d = Math.max(1, Math.round(d));
    f.hp = Math.max(0, f.hp - d);
    f.flash = 0.16;
    anim(f, 'hurt', 0.42);
    if (f === O) { dmgScore(d); stats.dealt += d; O.hitThisTurn = true; } else stats.taken += d;
    pop(`-${d}`, f.x + rand(-16, 16), headY(f) + 40, f === O ? '#ffffff' : '#ff4d6d', 34, { dur: 0.9, vy: -70 });
    if (opts && opts.text) pop(tx(opts.text), f.x - f.dir * 10, headY(f) - 10, opts.color || '#ffd23f', opts.size || 52, { dur: 0.85 });
  }

  /* ---------- turn flows (generators: yield = seconds to wait in fight time) ---------- */
  function run(gen) { flow = gen; wait = 0; }
  function* introFlow() {
    phase = 'intro';
    P.dodging = false;
    O.intent = null;
    anim(O, 'enter', 0.8);
    const R = O.def;
    say(`${tx(T.duel)} ${duelIdx + 1}`, '#ffd23f', `${tx(T.vs)} ${tx(R.name)}`, 1.6);
    sfx('church-bell-1', { vol: 0.4, max: 1100 });
    sfx('tavern-crowd-1', { vol: 0.35, max: 1600 });
    wave(0.8);
    yield 1.25;
    O.intent = chooseIntent(O);
    phase = 'choose';
  }

  function* turnFlow(act) {
    phase = 'act'; turnN++;
    const it = O.intent;
    O.guarding = it.move === 'guard';
    P.dodging = act === 'dodge';
    O.hitThisTurn = false;
    if (act === 'dodge') stats.dodges++;
    if (act === 'swing') yield* pSwing();
    else if (act === 'bonk') yield* pBonk(it);
    else if (act === 'taunt') yield* pTaunt(it);
    else if (act === 'finisher') yield* pFinisher();
    else if (act === 'rest') yield* pRest();
    else if (act === 'dodge') yield* pDodge(it);
    if (O.hp <= 0) { yield* winFlow(); return; }
    if (O.stun) {
      O.stun = false; O.charged = false;
      pop(tx(T.dizzy), O.x, headY(O) - 20, '#7df9ff', 44);
      fx('cfxr2-expression-stun-loop', O.x, headY(O) + 10, 120, { hold: 700 });
      sfx('magic-chimes', { vol: 0.35, max: 900 });
      yield 0.6;
    } else yield* oppMove(it);
    O.guarding = false; P.dodging = false;
    O.last = it.move; P.lastAct = act;
    if (P.hp <= 0) {
      if (P.pin > 0) yield* saveFlow();
      else { yield* loseFlow(); return; }
    }
    if (O.hp <= 0) { yield* winFlow(); return; }
    P.stam = Math.min(P.stamMax, P.stam + 1);
    O.intent = chooseIntent(O);
    phase = 'choose';
  }

  function* pSwing() {
    anim(P, 'swing', 0.5);
    sfx('sfx-sword-swing', { vol: 0.45, rate: rand(0.95, 1.1) });
    yield 0.25;
    let d = atkOf() * rand(0.9, 1.1);
    const hx = OX - 60, hy = GY - 100;
    if (O.guarding) {
      d *= 0.3;
      anim(O, 'block', 0.3);
      O.hp = Math.max(0, O.hp - Math.max(1, Math.round(d))); dmgScore(Math.round(d)); stats.dealt += Math.round(d);
      pop(tx(T.blocked), O.x, headY(O) - 6, '#7df9ff', 44);
      pop(`-${Math.max(1, Math.round(d))}`, O.x, headY(O) + 40, '#ffffff', 30, { vy: -70 });
      sfx('sfx-shield-block', { vol: 0.55 });
      fx('cfxr-sparks-impact', hx, hy, 140);
      hitStop = 0.05; shake = 4;
    } else {
      hurt(O, d, { text: pick(HITS), color: '#ffd23f' });
      sfx('punch-hit', { vol: 0.6, rate: rand(0.95, 1.1) });
      fx('cfxr2-hit', hx, hy, 150);
      hitStop = 0.07; shake = 7;
      addHype(5);
    }
    yield 0.3;
  }

  function* pBonk(it) {
    P.stam -= 2;
    anim(P, 'bonk', 0.72);
    sfx('trailer-woosh', { vol: 0.4, max: 700 });
    yield 0.4;
    const hx = OX - 50, hy = GY - 110;
    if (Math.random() < bonkChance()) {
      const breaks = it.move === 'guard' || it.move === 'charge';
      hurt(O, atkOf() * 2.2 * rand(0.92, 1.08), { text: pick(BIG), color: '#ff9f1c', size: 60 });
      if (breaks) {
        O.stun = true; O.guarding = false;
        pop(tx(T.guardBreak), O.x, headY(O) - 64, '#7df9ff', 34, { dur: 1.2 });
        sfx('sword-clash-slide', { vol: 0.45, max: 900 });
        style(10, null);
      }
      sfx('heavy-impacts', { vol: 0.6, max: 1200 });
      sfx('punch-hit', { vol: 0.5, rate: 0.8 });
      fx('cfxr-big-impact-hdr', hx, hy, 230);
      fx('cfxr2-ground-hit-contrast', O.x, GY - 6, 200);
      hitStop = 0.13; shake = 16;
      addHype(10);
      cheerBurst = Math.max(cheerBurst, 0.6); wave(0.7);
    } else {
      anim(O, 'sway', 0.45);
      pop(tx(T.whiff), O.x, headY(O) - 10, '#ffffff', 48);
      sfx('trailer-woosh-quick', { vol: 0.5, max: 600 });
      fx('cfxr-lines-poof', hx, GY - 20, 160);
      shake = 4;
    }
    yield 0.36;
  }

  function* pTaunt(it) {
    anim(P, 'taunt', 0.85);
    const free = it.move !== 'jab' && it.move !== 'heavy';
    const g = 25 * (free ? 1.5 : 1);
    sfx('tavern-crowd-1', { vol: 0.5, max: 1500 });
    sfx('magic-wand-glitter', { vol: 0.35, max: 900 });
    fx('cfxr3-hit-petals-lit', P.x, GY - 130, 200);
    yield 0.35;
    addHype(g);
    pop(`+${Math.round(g * cK())} ${tx(T.hype)}`, P.x, headY(P) - 18, '#ff5fa2', 34);
    if (free) pop(tx(T.ole), P.x + 40, headY(P) - 66, '#ffd23f', 40);
    cheerBurst = Math.max(cheerBurst, 0.8); wave(1);
    addConfetti(P.x, GY - 170, 14, 380, true);
    yield 0.5;
  }

  function* pFinisher() {
    hype = 0;
    stats.finishers++;
    anim(P, 'finisher', 1.15);
    sfx('trailer-whoosh-epic', { vol: 0.45, max: 1300 });
    sfx('trailer-taiko', { vol: 0.5, max: 1400 });
    giantPinata = { t: 0, x: OX, y: -120 };
    cheerBurst = 1; wave(1.4);
    yield 0.66;
    giantPinata = null;
    hurt(O, atkOf() * 4 + 12, { text: T.smash, color: '#ff5fa2', size: 46 });
    O.guarding = false;
    sfx('trailer-epic-hit', { vol: 0.65, max: 1800 });
    sfx('sfx-victory-trumpets', { vol: 0.3, max: 1400 });
    fx('cfxr3-hit-magical-stars-rainbow', O.x, GY - 120, 320);
    fx('cfxr2-explosion-lit-omni', O.x, GY - 110, 260);
    addConfetti(O.x, GY - 150, 70, 700, true);
    rainConfetti(40);
    hitStop = 0.2; shake = 22; flashT = 0.18;
    style(20, null);
    coins(1, O.x, headY(O) - 60);
    yield 0.55;
  }

  function* pRest() {
    anim(P, 'rest', 0.65);
    const heal = Math.round(P.max * 0.08 + 4);
    sfx('sfx-heal', { vol: 0.5 });
    fx('cfxr2-pickup-heart', P.x, GY - 150, 130);
    yield 0.3;
    P.hp = Math.min(P.max, P.hp + heal);
    P.stam = Math.min(P.stamMax, P.stam + 2);
    pop(`+${heal}`, P.x, headY(P) + 20, '#3be37a', 36);
    yield 0.35;
  }

  function* pDodge(it) {
    P.stam -= dodgeCost();
    if (it.move !== 'jab' && it.move !== 'heavy') {
      anim(P, 'dodge', 0.5);
      sfx('trailer-swoosh', { vol: 0.35, max: 600 });
      pop(tx(T.nothing), P.x, headY(P) - 10, '#ffffff', 28);
      yield 0.5;
    }
  }

  function* oppMove(it) {
    const m = it.move;
    if (m === 'jab' || m === 'heavy') {
      const heavy = m === 'heavy', dur = heavy ? 0.72 : 0.5, imp = heavy ? 0.4 : 0.25;
      anim(O, heavy ? 'bonk' : 'swing', dur);
      sfx(heavy ? 'trailer-woosh' : 'sfx-sword-swing', { vol: 0.4, max: 700, rate: heavy ? 0.85 : 1.05 });
      if (P.dodging) {
        yield imp - 0.16;
        anim(P, 'dodge', 0.62);
        sfx('trailer-swoosh', { vol: 0.45, max: 700 });
        yield 0.16;
        fx('cfxr-lines-poof', PX + 30, GY - 70, 180);
        pop(tx(T.ole), PX + 10, headY(P) - 30, '#ffd23f', 62, { dur: 1.1 });
        sfx('trailer-hit-horns', { vol: 0.4, max: 900 });
        sfx('tavern-crowd-1', { vol: 0.45, max: 1300 });
        addHype(heavy ? 18 : 12);
        cheerBurst = 1; wave(1.1);
        addConfetti(PX, GY - 160, 18, 420, true);
        stats.oles++;
        style(heavy ? 16 : 8, null);
        if (heavy) coins(1, PX - 40, headY(P) - 70);
        O.charged = false;
        yield dur - imp + 0.05;
        // the counter: a quick lollipop tap while the foe is off balance
        anim(P, 'swing', 0.42);
        sfx('sfx-sword-swing', { vol: 0.4, rate: 1.2 });
        yield 0.21;
        hurt(O, atkOf() * (heavy ? 0.9 : 0.6), { text: pick(HITS), color: '#ffd23f', size: 40 });
        sfx('punch-hit', { vol: 0.55, rate: 1.15 });
        fx('cfxr2-hit', OX - 60, GY - 100, 130);
        hitStop = 0.06; shake = 6;
        yield 0.3;
        return;
      }
      yield imp;
      const d = it.dmg * armorK;
      hurt(P, d, { text: heavy ? pick(BIG) : pick(HITS), color: heavy ? '#ff4d6d' : '#ffffff', size: heavy ? 56 : 44 });
      sfx('sfx-player-hurt', { vol: 0.5 });
      sfx(heavy ? 'heavy-impacts' : 'punch-hit', { vol: 0.55, max: 1000, rate: heavy ? 0.9 : 1 });
      fx(heavy ? 'cfxr-big-impact-hdr' : 'cfxr2-hit', PX + 50, GY - 100, heavy ? 210 : 140);
      hitStop = heavy ? 0.12 : 0.06; shake = heavy ? 15 : 7;
      O.charged = false;
      addHype(-4);
      yield dur - imp + 0.05;
    } else if (m === 'grab') {
      if (O.hitThisTurn) {
        anim(O, 'sway', 0.4);
        pop(tx(T.grabBroken), O.x, headY(O) - 20, '#7df9ff', 38, { dur: 1.1 });
        sfx('sword-clash-slide', { vol: 0.4, max: 700 });
        style(10, null);
        O.charged = false;
        yield 0.5;
        return;
      }
      anim(O, 'swing', 0.6, { reach: REACH + 30 });
      sfx('sfx-chainmail-rustle', { vol: 0.45, max: 700 });
      if (P.dodging) { yield 0.14; anim(P, 'dodge', 0.3); yield 0.16; } else yield 0.3;
      P.anim = null;
      hurt(P, it.dmg * armorK, { text: T.caught, color: '#b35cff', size: 50 });
      sfx('sfx-player-hurt', { vol: 0.5 });
      sfx('punch-hit', { vol: 0.55, rate: 0.85 });
      fx('cfxr2-hit', PX + 40, GY - 110, 160);
      hitStop = 0.08; shake = 10;
      O.charged = false;
      addHype(-4);
      yield 0.35;
    } else if (m === 'charge') {
      anim(O, 'charge', 0.7);
      sfx('magic-spell-cast', { vol: 0.45, max: 1000 });
      fx('cfxr4-teleporter-rings-upwards-hdr-purple', O.x, GY - 60, 200);
      yield 0.35;
      O.charged = true;
      pop(tx(T.charged), O.x, headY(O) - 20, '#ff9f1c', 40);
      yield 0.45;
    } else if (m === 'heal') {
      anim(O, 'heal', 0.6);
      sfx('potion-bubbles', { vol: 0.4, max: 900 });
      fx('cfxr2-pickup-heart', O.x, GY - 160, 130);
      yield 0.3;
      const h = Math.round(O.max * 0.2);
      O.hp = Math.min(O.max, O.hp + h);
      pop(`+${h}`, O.x, headY(O) + 20, '#3be37a', 36);
      yield 0.35;
    } else {
      anim(O, 'guard', 0.35);
      yield 0.3;
    }
  }

  function* winFlow() {
    phase = 'win';
    anim(O, 'ko', 1.0, { hold: true });
    sfx('trailer-cinematic-impact', { vol: 0.5, max: 1500 });
    sfx('tavern-crowd-1', { vol: 0.6, max: 2200 });
    fx('cfxr-smoke-poof', O.x + 120, GY - 20, 170, { delay: 380 });
    say(tx(T.ko), '#ff4d6d', null, 1.1);
    cheerBurst = 1; wave(1.5); rainConfetti(60);
    hitStop = 0.1; shake = 12;
    yield 0.75;
    anim(P, 'win', 1.2);
    sfx('sfx-victory-trumpets', { vol: 0.35, max: 1800 });
    wins++;
    const finKO = stats.lastFinisherTurn === turnN, flawless = stats.taken === stats.takenAtDuel;
    A.addScore(100 + 25 * duelIdx);
    pop(`+${100 + 25 * duelIdx}`, W / 2, 330, '#ffffff', 40, { dur: 1.3 });
    coins(1 + toothCoins, O.x, headY(O) + 40);
    yield 0.55;
    if (flawless) { style(60, T.flawless, '#7df9ff'); coins(1, W / 2 + 120, 300); fx('cfxr4-falling-stars', W / 2, 160, 700, { hold: 1500 }); yield 0.6; }
    if (finKO) { style(50, T.pinataKo, '#ff5fa2'); sfx('rpg-item-jingle', { vol: 0.4 }); yield 0.6; }
    const heal = Math.round(P.max * 0.1);
    P.hp = Math.min(P.max, P.hp + heal);
    pop(`+${heal}`, P.x, headY(P) + 20, '#3be37a', 34);
    yield 0.5;
    perkCards = rollPerks();
    perkT = 0;
    phase = 'perk';
    sfx('sfx-scroll-unroll', { vol: 0.4, max: 900 });
  }

  function* saveFlow() {
    P.pin--;
    stats.saves++;
    P.hp = Math.round(P.max * 0.4);
    anim(P, 'save', 0.8);
    sfx('sfx-shield-block', { vol: 0.6 });
    sfx('magic-chimes', { vol: 0.5, max: 1200 });
    sfx('tavern-crowd-1', { vol: 0.5, max: 1400 });
    fx('cfxr3-hit-magical-stars-rainbow', P.x - 30, GY - 120, 300);
    fx('cfxr4-falling-stars', P.x, GY - 260, 420, { hold: 1200 });
    addConfetti(P.x - 40, GY - 110, 60, 600, true);
    say(tx(T.save), '#ff5fa2', `+${P.hp}`, 1.3);
    hitStop = 0.12; shake = 10; flashT = 0.15;
    yield 1.0;
  }

  function* loseFlow() {
    phase = 'lost';
    anim(P, 'ko', 1.0, { hold: true });
    lastDefeat = O.def;
    sfx('trailer-deep-impact', { vol: 0.55, max: 1600 });
    sfx('sfx-choir-sting', { vol: 0.3, max: 1200 });
    fx('cfxr-explosion-smoke-2-solo-hdr', P.x - 110, GY - 30, 220, { delay: 450 });
    say(tx(T.ko), '#ff4d6d', `${tx(T.defeated)} ${tx(O.def.name)}`, 2);
    anim(O, 'win', 1.2);
    shake = 14; hitStop = 0.12;
    yield 1.7;
    A.end();
  }

  /* ---------- perks ---------- */
  function rollPerks() {
    const n = id => stats.perks.filter(x => x === id).length;
    let pool = PERKS.filter(p => p.id !== 'heal' && !(p.id === 'boots' && boots) && !(p.id === 'poncho' && n('poncho') >= 3) && !(p.id === 'maraca' && n('maraca') >= 2) && !(p.id === 'hat' && n('hat') >= 2) && !(p.id === 'agua' && n('agua') >= 3));
    const out = [];
    if (P.hp < P.max * 0.65) out.push(PERKS[0]);
    while (out.length < 3) {
      const p = pick(pool);
      out.push(p); pool = pool.filter(x => x !== p);
      if (!pool.length) pool = [PERKS[0]];
    }
    if (out.length === 3 && !out.includes(PERKS[0]) && Math.random() < 0.5) out[2] = PERKS[0];
    return out.sort(() => Math.random() - 0.5);
  }
  function takePerk(i) {
    const p = perkCards[i];
    if (!p) return;
    if (p.id === 'heal') P.hp = Math.min(P.max, P.hp + Math.round(P.max * 0.35));
    if (p.id === 'atk') atkK += 0.15;
    if (p.id === 'maraca') maracaK += 0.15;
    if (p.id === 'hat') hatHype += 35;
    if (p.id === 'poncho') armorK -= 0.12;
    if (p.id === 'agua') { P.stamMax++; }
    if (p.id === 'tooth') toothCoins += 3;
    if (p.id === 'boots') boots = true;
    if (p.id === 'burrito') { P.max += 25; P.hp = Math.min(P.max, P.hp + 25); }
    stats.perks.push(p.id);
    sfx('rpg-item-jingle', { vol: 0.45 });
    sfx('sfx-ui-click', { vol: 0.45 });
    const cx = cardX(i) + CARD.w / 2;
    fx('cfxr2-pickup-magic-stars', cx, CARD.y + 80, 200);
    pop(tx(p.name), cx, CARD.y - 4, '#ffd23f', 34, { dur: 1.1 });
    perkCards = null;
    startDuel(duelIdx + 1);
  }
  const cardX = i => (W - (3 * CARD.w + 2 * CARD.gap)) / 2 + i * (CARD.w + CARD.gap);

  function startDuel(i) {
    duelIdx = i;
    O = makeOpp(i);
    P.stam = P.stamMax;
    P.anim = null;
    hype = clamp(hatHype, 0, 100);
    stats.takenAtDuel = stats.taken;
    turnN = 0;
    hypeFullSeen = false;
    run(introFlow());
  }

  /* ---------- input ---------- */
  const ACTS = ['swing', 'bonk', 'taunt', 'rest', 'dodge'];
  function btnRect(i) { return { x: BX0 + i * (BW + BG), y: BY, w: BW, h: BH }; }
  function actAt(i) { return i === 2 && hype >= 100 ? 'finisher' : ACTS[i]; }
  function canAct(a) {
    if (a === 'bonk') return P.stam >= 2;
    if (a === 'dodge') return P.stam >= dodgeCost();
    return true;
  }
  function choose(i) {
    if (phase !== 'choose' || !O.intent) return;
    const a = actAt(i);
    pressed = { i, t: 0.18 };
    if (!canAct(a)) {
      sfx('sfx-wood-thud-error', { vol: 0.45 });
      pop(tx(T.noStam), btnRect(i).x + BW / 2, BY - 24, '#ff4d6d', 26, { dur: 0.9 });
      return;
    }
    sfx('sfx-ui-click', { vol: 0.4 });
    if (a === 'finisher') stats.lastFinisherTurn = turnN + 1;
    stats.acts[a] = (stats.acts[a] || 0) + 1;
    run(turnFlow(a));
  }
  const inR = (x, y, r, pad) => x >= r.x - (pad || 0) && x <= r.x + r.w + (pad || 0) && y >= r.y - (pad || 0) && y <= r.y + r.h + (pad || 0);
  function down(x, y) {
    if (inR(x, y, FFB, 6)) { toggleFF(); return; }
    if (phase === 'choose') {
      for (let i = 0; i < 5; i++) if (inR(x, y, btnRect(i), 3)) { choose(i); return; }
    } else if (phase === 'perk' && perkCards && perkT > 0.35) {
      for (let i = 0; i < 3; i++) if (inR(x, y, { x: cardX(i), y: CARD.y, w: CARD.w, h: CARD.h }, 4)) { takePerk(i); return; }
    }
  }
  function keyDown(code) {
    const n = /^(Digit|Numpad)([1-5])$/.exec(code);
    if (code === 'KeyF') { toggleFF(); return; }
    if (!n) return;
    const i = +n[2] - 1;
    if (phase === 'choose') choose(i);
    else if (phase === 'perk' && perkCards && i < 3 && perkT > 0.35) takePerk(i);
  }
  function toggleFF() {
    ff = !ff;
    try { localStorage.setItem(FF_KEY, ff ? '1' : '0'); } catch (_) { /* private mode */ }
    sfx('sfx-ui-click-soft', { vol: 0.5 });
    pop(ff ? '×2' : '×1', FFB.x + FFB.w / 2, FFB.y + FFB.h + 26, '#ffd23f', 28, { dur: 0.7 });
  }

  /* ---------- lifecycle ---------- */
  function init(api) {
    A = api;
    try { ff = localStorage.getItem(FF_KEY) === '1'; } catch (_) { ff = false; }
    crowd = [];
    const rows = [{ y: 262, r: 15, n: 30, sx: 33 }, { y: 296, r: 17, n: 27, sx: 37 }, { y: 334, r: 19, n: 24, sx: 42 }];
    rows.forEach((R, ri) => {
      for (let i = 0; i < R.n; i++) {
        const x = 10 + i * R.sx + (ri % 2 ? R.sx / 2 : 0) + rand(-5, 5);
        crowd.push({ x, y: R.y + rand(-3, 3), r: R.r * rand(0.9, 1.1), row: ri, skin: pick(SKINS), shirt: pick(FIESTA), ph: rand(0, 6),
          hat: Math.random() < 0.22 ? 'sombrero' : Math.random() < 0.15 ? 'cap' : null, hatC: pick(FIESTA), flag: Math.random() < 0.08 ? pick(FIESTA) : null });
      }
    });
    api.debug = () => ({ phase, P, O, hype, duelIdx, wins, stats, perkCards, intent: O && O.intent, ff, boots,
      btn: btnRect, card: i => ({ x: cardX(i), y: CARD.y, w: CARD.w, h: CARD.h }), canAct, actAt });
    api.setSpeed = v => { dbgSpeed = v; };
  }

  function reset(api) {
    // Rule 2: every upgrade read once per run
    muscle = api.lvl('muscle');
    lungs = api.lvl('lungs');
    charisma = api.lvl('charisma');
    pinataMax = api.lvl('pinata');
    atkK = 1; maracaK = 0; armorK = 1; hatHype = 0; toothCoins = 0; boots = false;
    pops = []; confetti = []; banner = null; perkCards = null; giantPinata = null;
    hype = 0; hypeShow = 0; hitStop = 0; shake = 0; waveX = -200; waveAmp = 0; cheerBurst = 0; pressed = null; flashT = 0;
    wins = 0; turnN = 0; clock = 0; perkT = 0; lastDefeat = null;
    stats = { dodges: 0, dealt: 0, taken: 0, takenAtDuel: 0, style: 0, oles: 0, finishers: 0, saves: 0, coins: 0, perks: [], acts: {}, lastFinisherTurn: -1 };
    P = makePlayer();
    duelIdx = 0;
    O = makeOpp(0);
    phase = 'menu'; flow = null; wait = 0;
  }

  function update(dt, api) {
    if (phase === 'menu') startDuel(0);
    clock += dt;
    let adt = dt * (ff ? 2 : 1) * dbgSpeed;
    if (hitStop > 0) { hitStop -= dt * (ff ? 1.6 : 1) * dbgSpeed; adt *= 0.04; }
    for (const f of [P, O]) {
      if (f.anim) { f.anim.t += adt; if (f.anim.t >= f.anim.dur && !f.anim.hold) f.anim = null; }
      f.flash = Math.max(0, f.flash - adt);
      f.hpShow = f.hpShow > f.hp ? Math.max(f.hp, f.hpShow - adt * Math.max(30, (f.hpShow - f.hp) * 2.5)) : f.hp;
    }
    if (flow) {
      wait -= adt;
      let guard = 0;
      while (flow && wait <= 0 && guard++ < 20) {
        const r = flow.next();
        if (r.done) flow = null; else wait += r.value;
      }
    }
    if (phase === 'perk') perkT += dt;
    if (phase === 'choose' && hype >= 100 && !hypeFullSeen) { hypeFullSeen = true; pop(tx(T.hypeFull), W / 2, 424, '#ff5fa2', 28, { dur: 2, rot: 0, vy: -8 }); }
    hypeShow += (hype - hypeShow) * Math.min(1, dt * 8);
    for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t += adt; p.y += (p.vy || -26) * adt; if (p.t >= p.dur) pops.splice(i, 1); }
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.life -= adt; c.vy += 360 * adt; c.vx *= 1 - 1.2 * adt; c.vy = Math.min(c.vy, 170 + (c.w % 3) * 20);
      c.x += (c.vx + Math.sin(c.rot * 2) * 30) * adt; c.y += c.vy * adt; c.rot += c.vr * adt;
      if (c.life <= 0 || c.y > H + 20) confetti.splice(i, 1);
    }
    if (confetti.length > 360) confetti.splice(0, confetti.length - 360);
    if (banner) { banner.t += adt; if (banner.t >= banner.dur) banner = null; }
    if (giantPinata) giantPinata.t += adt;
    if (pressed) { pressed.t -= dt; if (pressed.t <= 0) pressed = null; }
    shake = Math.max(0, shake - dt * 60);
    flashT = Math.max(0, flashT - dt);
    cheerBurst = Math.max(0, cheerBurst - dt * 0.5);
    if (waveX < W + 200) waveX += adt * 1100; else waveAmp = 0;
  }

  /* ---------- poses ---------- */
  function pose(f, t) {
    const p = { off: 0, hop: 0, sq: 0.03 * Math.sin(t * 4 + f.ph), lean: 0, arm: 0.07 * Math.sin(t * 3 + f.ph) };
    if (f === O && O.guarding && phase === 'act') { p.arm += 0.7; p.lean -= 0.06; }
    if (f === O && O.charged) { p.off += Math.sin(t * 50) * 1.6; p.sq += 0.03; }
    const a = f.anim;
    if (!a) return p;
    const k = clamp(a.t / a.dur, 0, 1), R = a.reach;
    switch (a.type) {
      case 'swing':
        if (k < 0.3) { const u = k / 0.3; p.off = -14 * u; p.arm += -1.3 * u; p.lean = -0.1 * u; p.sq += 0.06 * u; }
        else if (k < 0.5) { const e = easeOut((k - 0.3) / 0.2); p.off = lerp(-14, R, e); p.arm += lerp(-1.3, 1.6, e); p.lean = lerp(-0.1, 0.2, e); p.sq -= 0.1 * e; }
        else if (k < 0.66) { const u = (k - 0.5) / 0.16; p.off = R; p.arm += 1.6; p.lean = 0.2; p.sq += 0.12 * (1 - u); }
        else { const e = easeIo((k - 0.66) / 0.34); p.off = lerp(R, 0, e); p.arm += lerp(1.6, 0, e); p.lean = lerp(0.2, 0, e); }
        break;
      case 'bonk':
        if (k < 0.33) { const u = k / 0.33; p.sq += 0.2 * u; p.arm += -2.4 * u; p.off = -22 * u; p.lean = -0.12 * u; }
        else if (k < 0.55) { const e = easeOut((k - 0.33) / 0.22); p.off = lerp(-22, R, e); p.hop = Math.sin(e * Math.PI) * 74; p.arm += lerp(-2.4, 1.8, e); p.sq -= 0.16; p.lean = lerp(-0.12, 0.28, e); }
        else if (k < 0.72) { const u = (k - 0.55) / 0.17; p.off = R; p.sq += 0.24 * (1 - u); p.arm += 1.8; p.lean = 0.28; }
        else { const e = easeIo((k - 0.72) / 0.28); p.off = lerp(R, 0, e); p.arm += lerp(1.8, 0, e); p.lean = lerp(0.28, 0, e); }
        break;
      case 'finisher':
        if (k < 0.25) { const u = k / 0.25; p.sq += 0.24 * u; p.arm += -2.6 * u; }
        else if (k < 0.57) { const e = easeOut((k - 0.25) / 0.32); p.off = R * 0.85 * e; p.hop = Math.sin(e * Math.PI * 0.92) * 220; p.arm += lerp(-2.6, 1.9, e * e); p.sq -= 0.18; p.lean = 0.3 * e; }
        else if (k < 0.75) { const u = (k - 0.57) / 0.18; p.off = R * 0.85; p.sq += 0.28 * (1 - u); p.arm += 1.9; p.lean = 0.3; }
        else { const e = easeIo((k - 0.75) / 0.25); p.off = lerp(R * 0.85, 0, e); p.arm += lerp(1.9, 0, e); p.lean = lerp(0.3, 0, e); }
        break;
      case 'taunt': {
        const s = Math.sin(k * Math.PI * 4);
        p.hop = Math.abs(s) * 22; p.lean = s * 0.24; p.arm += -1.3 + Math.sin(k * Math.PI * 8) * 1.0; p.sq += -0.06 * Math.cos(k * Math.PI * 8);
        break;
      }
      case 'rest': { const s = Math.sin(k * Math.PI); p.sq += 0.18 * s; p.lean = -0.1 * s; p.arm += 0.9 * s; break; }
      case 'dodge': {
        const v = k < 0.28 ? easeOut(k / 0.28) : k < 0.66 ? 1 : 1 - easeIo((k - 0.66) / 0.34);
        p.off = -125 * v; p.hop = 44 * Math.sin(clamp(k / 0.28, 0, 1) * Math.PI) + 10 * v; p.lean = -0.34 * v; p.sq -= 0.08 * v;
        break;
      }
      case 'hurt': { const v = (1 - k) * (1 - k); p.off = -36 * v; p.lean = -0.32 * v; p.sq += 0.14 * v * Math.cos(k * 18); break; }
      case 'block': { const v = 1 - k; p.off = -12 * v; p.lean = -0.12 * v; p.arm += 0.7; break; }
      case 'sway': { const s = Math.sin(k * Math.PI); p.off = -60 * s; p.lean = -0.36 * s; break; }
      case 'charge': { const s = Math.sin(k * Math.PI); p.off += Math.sin(k * 70) * 5 * s; p.sq += 0.14 * s; p.arm += -1.5 * s; p.hop = 8 * s; break; }
      case 'heal': { const s = Math.sin(k * Math.PI); p.hop = 22 * s; p.arm += -1.6 * s; break; }
      case 'guard': { const s = Math.sin(k * Math.PI * 0.5); p.arm += 0.7 * s; p.lean = -0.06 * s; break; }
      case 'enter': { const e = easeOut(k); p.off = -430 * (1 - e); p.hop = Math.abs(Math.sin(k * Math.PI * 5)) * 16 * (1 - k); break; }
      case 'ko': { const e = easeOut(Math.min(1, k * 1.25)); p.off = -150 * e; p.hop = Math.sin(Math.min(1, k * 1.3) * Math.PI) * 90; p.lean = -1.42 * e; p.sq = k > 0.75 ? 0.1 * Math.sin((k - 0.75) * 30) * (1 - k) : 0; break; }
      case 'win': { const s = Math.abs(Math.sin(k * Math.PI * 3)); p.hop = 34 * s; p.arm += -2.1 + Math.sin(k * Math.PI * 6) * 0.4; p.sq -= 0.08 * s; break; }
      case 'save': { const s = Math.sin(k * Math.PI); p.hop = 70 * s; p.sq -= 0.12 * s; p.arm += -1.8 * s; break; }
    }
    return p;
  }

  /* ---------- drawing: little cel helpers ---------- */
  const O5 = { line: 5, depth: 7 }, O4 = { line: 4, depth: 5 }, O3 = { line: 3, depth: 0 };
  function eye(ctx, x, y, r, look, lid) {
    cel.circle(ctx, x, y, r, '#ffffff', { line: 3, depth: 0 });
    cel.circle(ctx, x + (look || 0) * r * 0.35, y + r * 0.05, r * 0.48, INK, { line: 0, depth: 0 });
    cel.circle(ctx, x + (look || 0) * r * 0.35 - r * 0.15, y - r * 0.15, r * 0.15, '#ffffff', { line: 0, depth: 0 });
    if (lid) { ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - r * 1.1, y - r * (1 + lid)); ctx.lineTo(x + r * 1.1, y - r * (1 - lid)); ctx.stroke(); ctx.restore(); }
  }
  function stroke(ctx, w, col, fn) { ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = col || INK; ctx.lineWidth = w; ctx.beginPath(); fn(ctx); ctx.stroke(); ctx.restore(); }
  function heart(ctx, x, y, s, col, o) {
    cel.shape(ctx, c => { c.moveTo(x, y + s * 0.85); c.bezierCurveTo(x - s * 1.5, y - s * 0.15, x - s * 0.75, y - s * 1.25, x, y - s * 0.45); c.bezierCurveTo(x + s * 0.75, y - s * 1.25, x + s * 1.5, y - s * 0.15, x, y + s * 0.85); c.closePath(); }, col, o || { line: 3.5, depth: s * 0.2 });
  }
  function bolt(ctx, x, y, s, col, o) {
    cel.poly(ctx, [[x + 0.25 * s, y - s], [x - 0.55 * s, y + 0.15 * s], [x - 0.05 * s, y + 0.15 * s], [x - 0.3 * s, y + s], [x + 0.55 * s, y - 0.2 * s], [x + 0.05 * s, y - 0.2 * s]], col, o || { line: 3, depth: 0 });
  }
  function shieldIco(ctx, x, y, s, col) {
    cel.shape(ctx, c => { c.moveTo(x, y - s); c.quadraticCurveTo(x + s * 0.5, y - s * 0.72, x + s * 0.88, y - s * 0.72); c.quadraticCurveTo(x + s * 0.9, y + s * 0.45, x, y + s); c.quadraticCurveTo(x - s * 0.9, y + s * 0.45, x - s * 0.88, y - s * 0.72); c.quadraticCurveTo(x - s * 0.5, y - s * 0.72, x, y - s); c.closePath(); }, col, { line: 3.5, depth: s * 0.22 });
    cel.star(ctx, x, y - s * 0.05, s * 0.36, s * 0.16, 5, '#ffd23f', { line: 2.5, depth: 0 });
  }
  function fistIco(ctx, x, y, s) {
    cel.rect(ctx, x - s * 1.05, y - s * 0.45, s * 0.5, s * 0.9, '#ff5fa2', { line: 3, depth: 0 }, 4);
    cel.circle(ctx, x, y, s * 0.72, '#ffffff', { line: 3.5, depth: s * 0.18 });
    stroke(ctx, 2.5, INK, c => { c.moveTo(x + s * 0.2, y - s * 0.55); c.lineTo(x + s * 0.2, y + s * 0.1); c.moveTo(x + s * 0.48, y - s * 0.4); c.lineTo(x + s * 0.48, y + s * 0.05); });
    stroke(ctx, 6, '#ffffff', c => { c.moveTo(x + s * 0.45, y + s * 0.6); c.lineTo(x + s * 0.15, y + s * 0.62); });
  }
  function grabIco(ctx, x, y, s) {
    for (let i = 0; i < 4; i++) { const a = -2.3 + i * 0.5; cel.line(ctx, x + Math.cos(a) * s * 0.3, y + Math.sin(a) * s * 0.3, x + Math.cos(a) * s * 0.95, y + Math.sin(a) * s * 0.95, '#ffffff', 6); }
    cel.line(ctx, x - s * 0.1, y + s * 0.1, x - s * 0.85, y + s * 0.25, '#ffffff', 6);
    cel.circle(ctx, x, y + s * 0.15, s * 0.5, '#ffffff', { line: 3.5, depth: s * 0.15 });
  }
  function burstIco(ctx, x, y, s, col) {
    cel.star(ctx, x, y, s, s * 0.6, 9, col, { line: 3.5, depth: s * 0.15 }, clock * 2);
    cel.text(ctx, '!', x, y + 2, s * 1.05, '#ffffff', { line: 4 });
  }
  function coinIco(ctx, x, y, r) {
    cel.circle(ctx, x, y, r, '#ffd23f', { line: 3.5, depth: r * 0.3, shade: '#e0a400' });
    cel.circle(ctx, x, y, r * 0.46, '#ffe680', { line: 2, depth: 0 });
  }
  function noteIco(ctx, x, y, s, col) {
    cel.ellipse(ctx, x - s * 0.3, y + s * 0.55, s * 0.38, s * 0.28, -0.4, col, { line: 3, depth: 0 });
    cel.ellipse(ctx, x + s * 0.55, y + s * 0.38, s * 0.38, s * 0.28, -0.4, col, { line: 3, depth: 0 });
    stroke(ctx, 9, INK, c => { c.moveTo(x + s * 0.02, y + s * 0.5); c.lineTo(x + s * 0.02, y - s * 0.75); c.lineTo(x + s * 0.88, y - s * 0.95); c.lineTo(x + s * 0.88, y + s * 0.33); });
    stroke(ctx, 4, col, c => { c.moveTo(x + s * 0.02, y + s * 0.5); c.lineTo(x + s * 0.02, y - s * 0.75); c.lineTo(x + s * 0.88, y - s * 0.95); c.lineTo(x + s * 0.88, y + s * 0.33); });
  }
  function hatIco(ctx, x, y, s, col) {
    cel.poly(ctx, [[x, y - s], [x + s * 0.7, y + s * 0.7], [x - s * 0.7, y + s * 0.7]], col, { line: 3.5, depth: s * 0.2 });
    cel.circle(ctx, x, y - s, s * 0.22, '#ffd23f', { line: 3, depth: 0 });
    stroke(ctx, 4, '#ffd23f', c => { c.moveTo(x - s * 0.35, y - s * 0.05); c.lineTo(x + s * 0.35, y + s * 0.05); c.moveTo(x - s * 0.55, y + s * 0.45); c.lineTo(x + s * 0.55, y + s * 0.5); });
  }
  function maracaIco(ctx, x, y, s, col) {
    cel.rect(ctx, x - s * 0.14, y, s * 0.28, s * 1.0, '#c98a4b', { line: 3, depth: 0 }, 4);
    cel.ellipse(ctx, x, y - s * 0.3, s * 0.56, s * 0.7, 0, col, { line: 3.5, depth: s * 0.2 });
    stroke(ctx, 4, '#ffffff', c => { c.moveTo(x - s * 0.5, y - s * 0.3); c.quadraticCurveTo(x, y - s * 0.05, x + s * 0.5, y - s * 0.3); });
  }
  function bootIco(ctx, x, y, s, col) {
    cel.shape(ctx, c => { c.moveTo(x - s * 0.5, y - s); c.lineTo(x + s * 0.15, y - s); c.lineTo(x + s * 0.15, y + s * 0.2); c.quadraticCurveTo(x + s * 0.9, y + s * 0.25, x + s * 0.9, y + s * 0.75); c.lineTo(x - s * 0.5, y + s * 0.75); c.closePath(); }, col, { line: 3.5, depth: s * 0.2 });
  }
  function chiliIco(ctx, x, y, s, col) {
    cel.shape(ctx, c => { c.moveTo(x - s * 0.5, y - s * 0.5); c.quadraticCurveTo(x + s * 0.8, y - s * 0.55, x + s * 0.4, y + s); c.quadraticCurveTo(x - s * 0.1, y + s * 0.1, x - s * 0.7, y - s * 0.2); c.closePath(); }, col, { line: 3.5, depth: s * 0.2 });
    stroke(ctx, 8, INK, c => { c.moveTo(x - s * 0.55, y - s * 0.4); c.quadraticCurveTo(x - s * 0.7, y - s * 0.8, x - s * 0.4, y - s * 0.95); });
    stroke(ctx, 4, '#3be37a', c => { c.moveTo(x - s * 0.55, y - s * 0.4); c.quadraticCurveTo(x - s * 0.7, y - s * 0.8, x - s * 0.4, y - s * 0.95); });
  }
  function lollyIco(ctx, x, y, s, ang, r) {
    const ex = x + Math.cos(ang) * s, ey = y + Math.sin(ang) * s;
    cel.line(ctx, x, y, ex, ey, '#ffffff', Math.max(3, s * 0.1));
    candy(ctx, ex, ey, r || s * 0.45, '#ff5fa2', '#ffffff');
  }
  function candy(ctx, x, y, r, c1, c2) {
    cel.circle(ctx, x, y, r, c1, { line: Math.max(3, r * 0.14), depth: r * 0.16 });
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r - 2, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = c2; ctx.lineWidth = Math.max(2.5, r * 0.2); ctx.lineCap = 'round';
    ctx.beginPath();
    const rot = clock * 1.5;
    for (let a = 0; a < Math.PI * 4.2; a += 0.2) { const rr = r * a / (Math.PI * 4.2); const px = x + Math.cos(a + rot) * rr, py = y + Math.sin(a + rot) * rr; a ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.stroke(); ctx.restore();
    cel.gloss(ctx, x - r * 0.35, y - r * 0.4, r * 0.22, r * 0.12, 0.7);
  }
  function chevrons(ctx, x, y, s, col) {
    for (let i = 0; i < 2; i++) {
      const ox = x - s * 0.5 + i * s * 0.6;
      cel.poly(ctx, [[ox + s * 0.4, y - s * 0.7], [ox - s * 0.15, y], [ox + s * 0.4, y + s * 0.7], [ox + s * 0.1, y + s * 0.7], [ox - s * 0.45, y], [ox + s * 0.1, y - s * 0.7]], col, { line: 3, depth: 0 });
    }
  }
  function drawPinata(ctx, x, y, s, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.scale(s, s);
    for (const lx of [-24, -10, 8, 20]) cel.rect(ctx, lx, 8, 9, 24, '#ffd23f', { line: 3.5, depth: 0 }, 3);
    cel.rect(ctx, -32, -16, 64, 30, '#ff5fa2', { line: 4, depth: 5 }, 10);
    ctx.save(); ctx.beginPath(); cel.rr(ctx, -30, -14, 60, 26, 9); ctx.clip();
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(-16, -16, 10, 34);
    ctx.fillStyle = '#3fc7ff'; ctx.fillRect(2, -16, 10, 34);
    ctx.fillStyle = '#3be37a'; ctx.fillRect(18, -16, 8, 34);
    ctx.restore();
    stroke(ctx, 4, INK, c => cel.rr(c, -32, -16, 64, 30, 10));
    cel.rect(ctx, 20, -44, 16, 34, '#3fc7ff', { line: 4, depth: 3 }, 6);
    cel.rect(ctx, 20, -54, 32, 20, '#b35cff', { line: 4, depth: 3 }, 8);
    cel.poly(ctx, [[22, -52], [18, -72], [30, -54]], '#ff9f1c', { line: 3.5, depth: 0 });
    cel.poly(ctx, [[32, -54], [36, -74], [40, -54]], '#ff9f1c', { line: 3.5, depth: 0 });
    cel.circle(ctx, 40, -46, 3, INK, { line: 0, depth: 0 });
    stroke(ctx, 4, '#ff9f1c', c => { c.moveTo(-32, -6); c.lineTo(-44, 6); c.moveTo(-32, 0); c.lineTo(-42, 14); });
    ctx.restore();
  }
  function fitText(ctx, str, maxW, size) {
    ctx.save(); ctx.font = `${size}px ${cel.FONT}`;
    const w = ctx.measureText(str).width; ctx.restore();
    return w > maxW ? Math.max(10, Math.floor(size * maxW / w)) : size;
  }
  function textW(ctx, str, size) { ctx.save(); ctx.font = `${size}px ${cel.FONT}`; const w = ctx.measureText(str).width; ctx.restore(); return w; }
  function wrap(ctx, str, maxW, size) {
    ctx.save(); ctx.font = `${size}px ${cel.FONT}`;
    const words = str.split(' '), lines = [];
    let line = '';
    for (const w of words) { const t2 = line ? line + ' ' + w : w; if (ctx.measureText(t2).width > maxW && line) { lines.push(line); line = w; } else line = t2; }
    if (line) lines.push(line);
    ctx.restore();
    return lines;
  }

  /* ---------- drawing: the fighters (local space, feet at 0,0, facing right) ---------- */
  function arm(ctx, sx, sy, ang, len, col, w) {
    const hx = sx + Math.cos(ang) * len, hy = sy + Math.sin(ang) * len;
    cel.line(ctx, sx, sy, hx, hy, col, w || 12);
    return [hx, hy];
  }

  function drawChamp(ctx, f, p, t) {
    const lv = muscle, ch = charisma;
    // back arm
    arm(ctx, -16, -100, 2.2 + Math.sin(t * 3) * 0.1 - p.arm * 0.2, 30, '#ffcf9f', 11);
    // cape (Showmanship)
    if (ch > 0) {
      const L = 66 + ch * 10, fl = Math.sin(t * 5) * 6 - p.off * 0.05 + p.hop * 0.1;
      cel.poly(ctx, [[-20, -122], [8, -122], [-12 - L * 0.25, -122 + L], [-26 - L * 0.55 + fl, -128 + L * 0.95], [-34 - L * 0.4 + fl * 0.5, -120 + L * 0.55]], ch >= 4 ? '#ffd23f' : '#e8343f', { line: 4, depth: 7 });
    }
    // piñata shields on the back
    for (let i = 0; i < f.pin; i++) drawPinata(ctx, -54 - i * 10, -104 + i * 30, 0.5, -0.25 + Math.sin(t * 3 + i) * 0.08);
    // legs + boots
    cel.rect(ctx, -26, -40, 18, 32, '#2a3a8f', { line: 4, depth: 3 }, 7);
    cel.rect(ctx, 6, -40, 18, 32, '#2a3a8f', { line: 4, depth: 3 }, 7);
    cel.rect(ctx, -32, -16, 28, 17, '#ff4d6d', { line: 4, depth: 4 }, 8);
    cel.rect(ctx, 2, -16, 32, 17, '#ff4d6d', { line: 4, depth: 4 }, 8);
    // body
    cel.ellipse(ctx, 0, -78, 44, 48, 0, '#2ec4b6', { line: 5, depth: 9 });
    cel.star(ctx, 8, -88, 15, 7, 5, '#ffd23f', { line: 3, depth: 2 });
    cel.rect(ctx, -44, -62, 88, 15, '#ffb703', { line: 4, depth: 3 }, 6);
    cel.rect(ctx, -2 - lungs, -66 - lungs * 0.5, 20 + lungs * 2, 22 + lungs, '#ffe066', { line: 3.5, depth: 3 }, 5);
    // head: luchador mask
    cel.circle(ctx, 6, -142, 33, '#ff3d8b', O5);
    cel.poly(ctx, [[-14, -168], [-2, -154], [6, -175], [14, -154], [26, -168], [22, -150], [-10, -150]], '#ffd23f', { line: 3, depth: 0 });
    cel.ellipse(ctx, -1, -140, 9, 11, -0.35, '#ffd23f', { line: 3, depth: 0 });
    cel.ellipse(ctx, 21, -140, 9, 11, 0.35, '#ffd23f', { line: 3, depth: 0 });
    eye(ctx, 0, -140, 6.5, 0.6); eye(ctx, 21, -140, 6.5, 0.6);
    cel.ellipse(ctx, 14, -121, 13, 8, 0, '#ffcf9f', { line: 3, depth: 0 });
    stroke(ctx, 3, INK, c => { c.moveTo(7, -122); c.quadraticCurveTo(15, -115, 22, -123); });
    // mask laces
    stroke(ctx, 3, '#ffffff', c => { c.moveTo(-26, -136); c.lineTo(-36, -128); c.moveTo(-26, -132); c.lineTo(-34, -120); });
    // sombrero (Showmanship 3+)
    if (ch >= 3) {
      cel.ellipse(ctx, 6, -170, 52, 11, -0.05, '#ffd23f', { line: 4, depth: 3 });
      cel.shape(ctx, c => { c.moveTo(-14, -172); c.quadraticCurveTo(-10, -206, 8, -208); c.quadraticCurveTo(24, -206, 26, -172); c.closePath(); }, '#ff9f1c', { line: 4, depth: 4 });
      stroke(ctx, 5, '#ff4d4d', c => { c.moveTo(-12, -180); c.lineTo(25, -180); });
    }
    // front arm + lollipop (Giant Lollipop grows it)
    const a = -1.15 + p.arm;
    const [hx, hy] = arm(ctx, 16, -100, a * 0.55 + 0.45, 34, '#ffcf9f', 12);
    const sl = 54 + lv * 5, R = 23 + lv * 3.6;
    const ex = hx + Math.cos(a) * sl, ey = hy + Math.sin(a) * sl;
    cel.line(ctx, hx, hy, ex, ey, '#ffffff', 7);
    candy(ctx, ex + Math.cos(a) * R * 0.6, ey + Math.sin(a) * R * 0.6, R, lv >= 3 ? '#b35cff' : '#ff5fa2', '#ffffff');
    cel.circle(ctx, hx, hy, 10, '#ffcf9f', { line: 3.5, depth: 2 });
  }

  function drawPigeon(ctx, f, p, t) {
    stroke(ctx, 5, '#ff9f1c', c => { c.moveTo(-12, -34); c.lineTo(-16, -2); c.lineTo(-26, 0); c.moveTo(-16, -2); c.lineTo(-6, 0); c.moveTo(12, -34); c.lineTo(14, -2); c.lineTo(4, 0); c.moveTo(14, -2); c.lineTo(26, 0); });
    cel.poly(ctx, [[-40, -80], [-78, -64], [-74, -50], [-42, -56]], '#6c7489', { line: 4, depth: 3 });
    cel.ellipse(ctx, -14, -84, 30, 16, 0.5 - p.arm * 0.2, '#6c7489', { line: 4, depth: 3 });
    cel.ellipse(ctx, 0, -72, 46, 44, 0, '#9aa3b5', { line: 5, depth: 9 });
    cel.ellipse(ctx, 12, -62, 26, 28, 0, '#d8dce8', { line: 0, depth: 0 });
    cel.ellipse(ctx, 18, -106, 24, 15, -0.3, '#56c2a0', { line: 4, depth: 3 });
    stroke(ctx, 4, '#b35cff', c => { c.moveTo(4, -104); c.quadraticCurveTo(18, -96, 34, -108); });
    // masked head
    cel.circle(ctx, 22, -130, 27, '#e63946', O5);
    cel.poly(ctx, [[6, -152], [14, -142], [20, -160], [28, -142], [38, -150], [34, -136], [10, -136]], '#ffffff', { line: 3, depth: 0 });
    cel.ellipse(ctx, 30, -130, 10, 9, 0, '#ffd23f', { line: 3, depth: 0 });
    eye(ctx, 30, -130, 6, 0.6, 0.35);
    cel.poly(ctx, [[42, -128], [66, -120], [42, -112]], '#ff9f1c', { line: 4, depth: 3 });
    stroke(ctx, 3, INK, c => { c.moveTo(44, -120); c.lineTo(60, -120); });
    // front wing (its "fist")
    const a = 0.5 + p.arm * 0.9;
    ctx.save(); ctx.translate(10, -92); ctx.rotate(a);
    cel.ellipse(ctx, 30, 0, 36, 14, 0, '#7f889d', { line: 4, depth: 4 });
    stroke(ctx, 3, INK, c => { c.moveTo(40, -6); c.lineTo(62, -2); c.moveTo(40, 4); c.lineTo(60, 8); });
    cel.rect(ctx, 50, -8, 14, 16, '#e63946', { line: 3, depth: 0 }, 5);
    ctx.restore();
  }

  function drawCactus(ctx, f, p, t) {
    const guard = O.guarding && phase === 'act';
    cel.rect(ctx, -24, -36, 18, 36, '#8a94a6', { line: 4, depth: 3 }, 5);
    cel.rect(ctx, 6, -36, 18, 36, '#8a94a6', { line: 4, depth: 3 }, 5);
    // back arm with the round shield (moves in front when guarding)
    const drawShield = (x, y, s) => { cel.circle(ctx, x, y, 32 * s, '#c0c8d8', { line: 5, depth: 7 }); cel.circle(ctx, x, y, 12 * s, '#ffd23f', { line: 3.5, depth: 2 }); };
    if (!guard) { cel.rect(ctx, -52, -112, 18, 40, '#4caf50', { line: 4, depth: 3 }, 9); drawShield(-44, -80, 0.85); }
    cel.rect(ctx, -34, -158, 68, 128, '#4caf50', { line: 5, depth: 10 }, 30);
    stroke(ctx, 3, '#2e7d32', c => { c.moveTo(-12, -150); c.lineTo(-12, -40); c.moveTo(12, -150); c.lineTo(12, -40); });
    for (let i = 0; i < 6; i++) {
      const y = -140 + i * 20;
      stroke(ctx, 2.5, '#fffbe0', c => { c.moveTo(-34, y); c.lineTo(-42, y - 4); c.moveTo(34, y + 8); c.lineTo(42, y + 4); c.moveTo(0, y + 6); c.lineTo(-3, y); });
    }
    // bucket helmet with a flower plume
    cel.rect(ctx, -32, -196, 64, 50, '#aab3c5', { line: 5, depth: 7 }, 10);
    cel.rect(ctx, -6, -186, 40, 12, '#2a2440', { line: 3, depth: 0 }, 4);
    cel.circle(ctx, 6, -180, 3.2, '#ffd23f', { line: 0, depth: 0 }); cel.circle(ctx, 24, -180, 3.2, '#ffd23f', { line: 0, depth: 0 });
    stroke(ctx, 5, INK, c => { c.moveTo(-2, -194); c.lineTo(14, -188); c.moveTo(34, -194); c.lineTo(18, -188); });
    stroke(ctx, 2.5, '#5a6378', c => { for (let i = 0; i < 4; i++) { c.moveTo(-20 + i * 6, -166); c.lineTo(-20 + i * 6, -154); } });
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + t; cel.circle(ctx, Math.cos(a) * 9, -206 + Math.sin(a) * 9, 7, '#ff7eb6', { line: 3, depth: 0 }); }
    cel.circle(ctx, 0, -206, 6, '#ffd23f', { line: 3, depth: 0 });
    // sword arm: a cactus branch holding a giant needle
    const a = -0.5 + p.arm * 0.9;
    const [hx, hy] = arm(ctx, 22, -110, a * 0.5 + 0.4, 30, '#4caf50', 14);
    const ex = hx + Math.cos(a) * 92, ey = hy + Math.sin(a) * 92;
    cel.poly(ctx, [[hx + Math.cos(a + 1.57) * 6, hy + Math.sin(a + 1.57) * 6], [ex, ey], [hx + Math.cos(a - 1.57) * 6, hy + Math.sin(a - 1.57) * 6]], '#e8ecf5', { line: 3.5, depth: 3 });
    cel.rect(ctx, hx - 10, hy - 10, 20, 20, '#ffd23f', { line: 3.5, depth: 2 }, 6);
    if (guard) { cel.rect(ctx, 20, -112, 18, 36, '#4caf50', { line: 4, depth: 3 }, 9); drawShield(44, -96, 1.1); }
  }

  function drawSkeleton(ctx, f, p, t) {
    // bell-bottoms
    cel.poly(ctx, [[-22, -58], [-6, -58], [-6, -8], [-34, -8]], '#b35cff', { line: 4, depth: 4 });
    cel.poly(ctx, [[4, -58], [20, -58], [32, -8], [4, -8]], '#b35cff', { line: 4, depth: 4 });
    cel.ellipse(ctx, -20, -4, 16, 6, 0, '#ffffff', { line: 3.5, depth: 0 });
    cel.ellipse(ctx, 20, -4, 16, 6, 0, '#ffffff', { line: 3.5, depth: 0 });
    // back arm (bone)
    arm(ctx, -18, -116, 2.0 - p.arm * 0.3, 40, '#f4f0e6', 7);
    // jumpsuit torso with an open collar
    cel.rect(ctx, -30, -126, 60, 74, '#b35cff', { line: 5, depth: 8 }, 18);
    cel.poly(ctx, [[-12, -126], [12, -126], [0, -90]], '#2a1440', { line: 3, depth: 0 });
    stroke(ctx, 3, '#f4f0e6', c => { c.moveTo(-6, -116); c.lineTo(6, -116); c.moveTo(-4, -108); c.lineTo(4, -108); c.moveTo(-2, -100); c.lineTo(2, -100); });
    cel.poly(ctx, [[-30, -126], [-46, -132], [-12, -126]], '#ffffff', { line: 3, depth: 0 });
    cel.poly(ctx, [[30, -126], [46, -132], [12, -126]], '#ffffff', { line: 3, depth: 0 });
    cel.rect(ctx, -30, -62, 60, 10, '#ffd23f', { line: 3.5, depth: 0 }, 3);
    // afro, skull, shades
    ctx.save(); ctx.beginPath();
    for (const q of [[-14, -170, 22], [8, -180, 24], [28, -168, 20], [-20, -148, 18], [-4, -160, 24]]) cel.circlePath(ctx, q[0], q[1], q[2]);
    ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = '#3a1a5c'; ctx.fill(); ctx.restore();
    cel.circle(ctx, 10, -146, 26, '#f4f0e6', O5);
    cel.rect(ctx, 0, -128, 26, 14, '#f4f0e6', { line: 4, depth: 0 }, 5);
    stroke(ctx, 2.5, INK, c => { for (let i = 0; i < 4; i++) { c.moveTo(4 + i * 6, -128); c.lineTo(4 + i * 6, -116); } });
    cel.poly(ctx, [[10, -134], [14, -140], [18, -134]], INK, { line: 0, depth: 0 });
    cel.rect(ctx, -4, -156, 20, 12, '#ff5fa2', { line: 3.5, depth: 0 }, 5);
    cel.rect(ctx, 20, -156, 20, 12, '#ff5fa2', { line: 3.5, depth: 0 }, 5);
    stroke(ctx, 3, INK, c => { c.moveTo(16, -150); c.lineTo(20, -150); });
    cel.gloss(ctx, 4, -153, 4, 2, 0.8); cel.gloss(ctx, 28, -153, 4, 2, 0.8);
    // front arm with a mini disco ball
    const a = -0.4 + p.arm;
    const [hx, hy] = arm(ctx, 18, -112, a * 0.6 + 0.3, 46, '#f4f0e6', 7);
    cel.circle(ctx, hx, hy, 8, '#f4f0e6', { line: 3, depth: 0 });
    const bx = hx + Math.cos(a) * 18, by = hy + Math.sin(a) * 18;
    cel.circle(ctx, bx, by, 15, '#c8d4ea', { line: 4, depth: 4 });
    ctx.save(); ctx.beginPath(); ctx.arc(bx, by, 13, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = '#7a86a8'; ctx.lineWidth = 1.5;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(bx - 15, by + i * 6); ctx.lineTo(bx + 15, by + i * 6); ctx.stroke(); ctx.beginPath(); ctx.moveTo(bx + i * 6, by - 15); ctx.lineTo(bx + i * 6, by + 15); ctx.stroke(); }
    ctx.restore();
    if (Math.sin(t * 6) > 0.6) cel.star(ctx, bx + 12, by - 12, 7, 2.5, 4, '#ffffff', { line: 2, depth: 0 });
  }

  function drawBaron(ctx, f, p, t) {
    cel.rect(ctx, -24, -44, 18, 40, '#2a2440', { line: 4, depth: 3 }, 5);
    cel.rect(ctx, 6, -44, 18, 40, '#2a2440', { line: 4, depth: 3 }, 5);
    cel.ellipse(ctx, -16, -4, 15, 7, 0, '#111', { line: 3.5, depth: 0 });
    cel.ellipse(ctx, 18, -4, 15, 7, 0, '#111', { line: 3.5, depth: 0 });
    arm(ctx, -26, -104, 2.1 - p.arm * 0.2, 32, '#d62828', 13);
    // red coat
    cel.ellipse(ctx, 0, -84, 44, 50, 0, '#d62828', { line: 5, depth: 9 });
    cel.poly(ctx, [[-10, -132], [10, -132], [4, -96], [-4, -96]], '#ffffff', { line: 3.5, depth: 0 });
    for (let i = 0; i < 3; i++) cel.circle(ctx, 14, -92 + i * 16, 4.5, '#ffd23f', { line: 2.5, depth: 0 });
    stroke(ctx, 4, '#ffd23f', c => { c.moveTo(-38, -112); c.quadraticCurveTo(-20, -92, -36, -70); });
    // face, monocle, moustache, top hat
    cel.circle(ctx, 8, -150, 26, '#ffc8a8', O5);
    eye(ctx, 2, -156, 5, 0.5, 0.3);
    cel.circle(ctx, 20, -156, 9, 'rgba(180,230,255,0.4)', { line: 3.5, depth: 0 });
    eye(ctx, 20, -156, 5, 0.5, 0.3);
    stroke(ctx, 2, '#ffd23f', c => { c.moveTo(28, -150); c.quadraticCurveTo(34, -130, 26, -116); });
    cel.circle(ctx, 26, -144, 6, '#ff9a8a', { line: 3, depth: 0 });
    cel.ellipse(ctx, 14, -136, 14, 6, 0.25, '#ffffff', { line: 3.5, depth: 0 });
    cel.ellipse(ctx, 34, -136, 14, 6, -0.25, '#ffffff', { line: 3.5, depth: 0 });
    cel.ellipse(ctx, 8, -174, 34, 7, 0, '#1e1a2e', { line: 4, depth: 0 });
    cel.rect(ctx, -12, -220, 40, 48, '#1e1a2e', { line: 4, depth: 5 }, 4);
    cel.rect(ctx, -12, -186, 40, 9, '#d62828', { line: 3, depth: 0 }, 2);
    // the rubber chicken
    const a = -0.9 + p.arm;
    const [hx, hy] = arm(ctx, 22, -108, a * 0.55 + 0.4, 32, '#d62828', 13);
    cel.circle(ctx, hx, hy, 9, '#ffffff', { line: 3.5, depth: 0 });
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(a);
    stroke(ctx, 4, '#ff9f1c', c => { c.moveTo(0, -4); c.lineTo(14, -2); c.moveTo(0, 4); c.lineTo(14, 2); });
    cel.ellipse(ctx, 40, 0, 30, 13, 0, '#ffe14d', { line: 4, depth: 4 });
    cel.circle(ctx, 76, -2, 11, '#ffe14d', { line: 4, depth: 2 });
    cel.poly(ctx, [[70, -12], [74, -22], [78, -13], [82, -21], [84, -10]], '#ff4d4d', { line: 3, depth: 0 });
    cel.poly(ctx, [[85, -4], [98, 0], [85, 4]], '#ff9f1c', { line: 3, depth: 0 });
    stroke(ctx, 3, INK, c => { c.moveTo(72, -6); c.lineTo(80, -2); c.moveTo(80, -6); c.lineTo(72, -2); });
    ctx.restore();
  }

  function drawBull(ctx, f, p, t) {
    // tip-toe legs
    stroke(ctx, 12, INK, c => { c.moveTo(-12, -60); c.lineTo(-16, -8); c.moveTo(12, -60); c.lineTo(16, -8); });
    stroke(ctx, 6, '#8b4a2b', c => { c.moveTo(-12, -60); c.lineTo(-16, -8); c.moveTo(12, -60); c.lineTo(16, -8); });
    cel.poly(ctx, [[-22, -10], [-10, -10], [-16, 2]], '#1e1a2e', { line: 3, depth: 0 });
    cel.poly(ctx, [[10, -10], [22, -10], [16, 2]], '#1e1a2e', { line: 3, depth: 0 });
    arm(ctx, -26, -116, 2.1 - p.arm * 0.2, 34, '#8b4a2b', 14);
    cel.ellipse(ctx, 0, -100, 40, 44, 0, '#8b4a2b', { line: 5, depth: 9 });
    cel.ellipse(ctx, 8, -96, 22, 26, 0, '#b8734a', { line: 0, depth: 0 });
    // the tutu: two rings of scallops
    for (let ring = 0; ring < 2; ring++) {
      const n = 9, ry = ring ? -62 : -70, rx = ring ? 66 : 56;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1) * 2 - 1;
        cel.circle(ctx, u * rx * 0.8, ry + (1 - u * u) * 6, 15, ring ? '#ff7eb6' : '#ffb3d1', { line: 3.5, depth: 3 });
      }
    }
    // bull head
    cel.shape(ctx, c => { c.moveTo(-18, -158); c.quadraticCurveTo(-40, -178, -34, -196); c.quadraticCurveTo(-26, -178, -10, -170); c.closePath(); }, '#fff3c4', { line: 4, depth: 2 });
    cel.shape(ctx, c => { c.moveTo(30, -160); c.quadraticCurveTo(56, -176, 52, -196); c.quadraticCurveTo(44, -176, 24, -170); c.closePath(); }, '#fff3c4', { line: 4, depth: 2 });
    cel.circle(ctx, 8, -152, 30, '#8b4a2b', O5);
    cel.ellipse(ctx, 22, -136, 22, 15, 0, '#d9a07a', { line: 4, depth: 3 });
    cel.circle(ctx, 16, -134, 3.5, INK, { line: 0, depth: 0 }); cel.circle(ctx, 30, -134, 3.5, INK, { line: 0, depth: 0 });
    stroke(ctx, 5, '#ffd23f', c => { c.arc(23, -124, 7, 0.2, Math.PI - 0.2); });
    eye(ctx, 4, -160, 6, 0.6, 0.4); eye(ctx, 24, -160, 6, 0.6, 0.4);
    cel.circle(ctx, -10, -176, 7, '#ff7eb6', { line: 3, depth: 0 });
    // hoof fist
    const a = -0.6 + p.arm;
    const [hx, hy] = arm(ctx, 22, -118, a * 0.6 + 0.4, 46, '#8b4a2b', 14);
    cel.circle(ctx, hx, hy, 12, '#1e1a2e', { line: 3.5, depth: 3 });
    stroke(ctx, 2.5, '#5a5070', c => { c.moveTo(hx - 2, hy - 10); c.lineTo(hx + 2, hy + 10); });
  }

  function drawTaco(ctx, f, p, t) {
    cel.rect(ctx, -26, -40, 14, 36, '#3a2a1a', { line: 4, depth: 0 }, 5);
    cel.rect(ctx, 12, -40, 14, 36, '#3a2a1a', { line: 4, depth: 0 }, 5);
    cel.rect(ctx, -36, -14, 30, 16, '#ffffff', { line: 4, depth: 3 }, 8);
    cel.rect(ctx, 6, -14, 32, 16, '#ffffff', { line: 4, depth: 3 }, 8);
    arm(ctx, -40, -110, 2.3 - p.arm * 0.2, 30, '#ffcf4d', 10);
    // fillings poking out of the top
    cel.shape(ctx, c => { c.moveTo(-60, -110); for (let i = 0; i <= 10; i++) c.lineTo(-60 + i * 12, -128 - (i % 2 ? 16 : 0) - Math.sin(i * 1.3) * 6); c.lineTo(60, -110); c.closePath(); }, '#3be37a', { line: 4, depth: 0 });
    for (const q of [[-34, -124], [-6, -132], [24, -126], [46, -118]]) cel.circle(ctx, q[0], q[1], 10, '#ff4d4d', { line: 3, depth: 2 });
    // the shell
    cel.shape(ctx, c => { c.moveTo(-64, -112); c.bezierCurveTo(-64, -30, 64, -30, 64, -112); c.quadraticCurveTo(0, -94, -64, -112); c.closePath(); }, '#ffcf4d', { line: 5, depth: 10 });
    for (const q of [[-40, -88], [-10, -70], [30, -84], [44, -60], [-30, -56]]) cel.circle(ctx, q[0], q[1], 4, '#e0a400', { line: 0, depth: 0 });
    // the face, a moustache and a champion belt
    eye(ctx, 2, -86, 8, 0.6, 0.2); eye(ctx, 28, -86, 8, 0.6, 0.2);
    cel.shape(ctx, c => { c.moveTo(14, -72); c.quadraticCurveTo(-6, -76, -14, -62); c.quadraticCurveTo(0, -66, 14, -64); c.quadraticCurveTo(28, -66, 42, -62); c.quadraticCurveTo(34, -76, 14, -72); c.closePath(); }, '#3a2a1a', { line: 3, depth: 0 });
    cel.rect(ctx, -50, -54, 100, 14, '#ffd23f', { line: 4, depth: 3 }, 6);
    cel.circle(ctx, 0, -47, 11, '#ff5fa2', { line: 3.5, depth: 2 });
    cel.poly(ctx, [[-12, -150], [-6, -136], [2, -156], [10, -136], [16, -152], [14, -132], [-10, -132]], '#ffd23f', { line: 3.5, depth: 2 });
    // giant maraca
    const a = -0.8 + p.arm;
    const [hx, hy] = arm(ctx, 46, -96, a * 0.5 + 0.5, 32, '#ffcf4d', 10);
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(a);
    cel.rect(ctx, -4, -6, 34, 12, '#c98a4b', { line: 3.5, depth: 0 }, 5);
    cel.ellipse(ctx, 50, 0, 26, 20, 0, '#ff5fa2', { line: 4, depth: 5 });
    stroke(ctx, 4, '#ffd23f', c => { c.moveTo(42, -18); c.quadraticCurveTo(48, 0, 42, 18); c.moveTo(58, -18); c.quadraticCurveTo(64, 0, 58, 18); });
    ctx.restore();
    cel.circle(ctx, hx, hy, 9, '#ffffff', { line: 3.5, depth: 0 });
  }
  const DRAW = { champ: drawChamp, pigeon: drawPigeon, cactus: drawCactus, skeleton: drawSkeleton, baron: drawBaron, bull: drawBull, taco: drawTaco };

  function drawFighter(ctx, f, t) {
    const p = pose(f, t);
    const x = f.x + p.off * f.dir;
    ctx.save(); ctx.globalAlpha = 0.28 * clamp(1 - p.hop / 300, 0.3, 1); ctx.fillStyle = INK;
    ctx.beginPath(); ctx.ellipse(x, GY + 4, 58 * clamp(1 - p.hop / 260, 0.45, 1), 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.save();
    ctx.translate(x, GY - p.hop);
    ctx.scale(f.dir * (1 + p.sq), 1 - p.sq);
    ctx.rotate(p.lean);
    if (f.flash > 0 && 'filter' in ctx) ctx.filter = 'brightness(2.4) saturate(0.4)';
    DRAW[f.kind](ctx, f, p, t);
    ctx.restore();
    // a charged foe crackles
    if (f === O && O.charged) {
      for (let i = 0; i < 3; i++) {
        const a = t * 7 + i * 2.1;
        bolt(ctx, x + Math.cos(a) * 64, GY - f.h * 0.55 + Math.sin(a * 1.3) * 60, 13, '#ffd23f', { line: 3, depth: 0 });
      }
    }
    if (f === O && O.guarding && phase === 'act') {
      ctx.save(); ctx.globalAlpha = 0.35 + 0.1 * Math.sin(t * 10);
      ctx.strokeStyle = '#7df9ff'; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(x + 10, GY - 96, 110, Math.PI * 0.62, Math.PI * 1.38); ctx.stroke();
      ctx.restore();
    }
  }

  /* ---------- drawing: the arena ---------- */
  function drawArena(ctx, t) {
    const g = ctx.createLinearGradient(0, 0, 0, 360);
    g.addColorStop(0, '#3b1f78'); g.addColorStop(0.55, '#c23f8f'); g.addColorStop(1, '#ff9a5a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 380);
    // fireworks when the crowd is buzzing
    const buzz = clamp(hypeShow / 100 * 0.7 + cheerBurst, 0, 1);
    if (buzz > 0.45) {
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.55 + i * 0.37) % 1, fxx = 150 + i * 330 + Math.sin(i * 7) * 60, fy = 70 + i % 2 * 40;
        if (ph < 0.6) {
          ctx.save(); ctx.globalAlpha = (1 - ph / 0.6) * buzz;
          for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, r = 10 + ph * 90; cel.circle(ctx, fxx + Math.cos(a) * r, fy + 60 + Math.sin(a) * r, 4, FIESTA[(i + k) % FIESTA.length], { line: 2, depth: 0 }); }
          ctx.restore();
        }
      }
    }
    // crowd stands
    cel.rect(ctx, -10, 232, W + 20, 140, '#5a2a6e', { line: 5, depth: 0 }, 0);
    for (let r = 0; r < 3; r++) cel.rect(ctx, -10, 276 + r * 36, W + 20, 8, '#4a1f5c', { line: 0, depth: 0 });
    const cheer = clamp(0.15 + hypeShow / 100 * 0.6 + cheerBurst, 0, 1.3);
    for (const c of crowd) {
      const wv = waveAmp * Math.exp(-Math.pow((c.x - waveX) / 80, 2));
      const hop = cheer * Math.abs(Math.sin(t * (6 + c.row) + c.ph)) * 7 + wv * 26;
      const y = c.y - hop, up = wv > 0.35 || (cheer > 0.7 && Math.sin(t * 5 + c.ph) > 0);
      if (up) {
        stroke(ctx, 9, INK, k => { k.moveTo(c.x - c.r * 0.8, y + c.r * 0.9); k.lineTo(c.x - c.r * 1.3, y - c.r * 0.6); k.moveTo(c.x + c.r * 0.8, y + c.r * 0.9); k.lineTo(c.x + c.r * 1.3, y - c.r * 0.6); });
        stroke(ctx, 5, c.skin, k => { k.moveTo(c.x - c.r * 0.8, y + c.r * 0.9); k.lineTo(c.x - c.r * 1.3, y - c.r * 0.6); k.moveTo(c.x + c.r * 0.8, y + c.r * 0.9); k.lineTo(c.x + c.r * 1.3, y - c.r * 0.6); });
        if (c.flag) { stroke(ctx, 3, INK, k => { k.moveTo(c.x + c.r * 1.3, y - c.r * 0.6); k.lineTo(c.x + c.r * 1.3, y - c.r * 2.4); }); cel.poly(ctx, [[c.x + c.r * 1.3, y - c.r * 2.4], [c.x + c.r * 2.6, y - c.r * 2], [c.x + c.r * 1.3, y - c.r * 1.5]], c.flag, { line: 2.5, depth: 0 }); }
      }
      cel.rect(ctx, c.x - c.r * 1.05, y + c.r * 0.7, c.r * 2.1, c.r * 1.6, c.shirt, { line: 3, depth: 3 }, c.r * 0.6);
      cel.circle(ctx, c.x, y, c.r, c.skin, { line: 3, depth: 3 });
      if (c.hat === 'sombrero') {
        cel.ellipse(ctx, c.x, y - c.r * 0.55, c.r * 1.6, c.r * 0.35, 0, c.hatC, { line: 2.5, depth: 0 });
        cel.ellipse(ctx, c.x, y - c.r * 0.95, c.r * 0.6, c.r * 0.5, 0, c.hatC, { line: 2.5, depth: 0 });
      } else if (c.hat === 'cap') cel.ellipse(ctx, c.x, y - c.r * 0.6, c.r * 0.9, c.r * 0.45, 0, c.hatC, { line: 2.5, depth: 0 });
      const open = cheer > 0.5 || wv > 0.3;
      cel.circle(ctx, c.x - c.r * 0.35, y - c.r * 0.05, c.r * 0.13, INK, { line: 0, depth: 0 });
      cel.circle(ctx, c.x + c.r * 0.35, y - c.r * 0.05, c.r * 0.13, INK, { line: 0, depth: 0 });
      if (open) cel.ellipse(ctx, c.x, y + c.r * 0.42, c.r * 0.28, c.r * 0.22, 0, '#7a1f3a', { line: 2, depth: 0 });
      else stroke(ctx, 2, INK, k => { k.arc(c.x, y + c.r * 0.2, c.r * 0.3, 0.3, Math.PI - 0.3); });
    }
    // papel picado bunting over the stands
    drawBunting(ctx, t, 150, 30, 0);
    drawBunting(ctx, t, 196, 24, 1);
    // arena wall
    cel.rect(ctx, -10, 360, W + 20, 34, '#d62828', { line: 5, depth: 6 }, 0);
    cel.rect(ctx, -10, 356, W + 20, 9, '#ffd23f', { line: 4, depth: 0 }, 0);
    for (let i = 0; i < 12; i++) cel.star(ctx, 40 + i * 80, 379, 9, 4, 5, '#ffd23f', { line: 2.5, depth: 0 });
    // sandy floor with a painted ring
    const fg = ctx.createLinearGradient(0, 394, 0, BY);
    fg.addColorStop(0, '#f2c27a'); fg.addColorStop(1, '#e2a35a');
    ctx.fillStyle = fg; ctx.fillRect(0, 394, W, BY - 394);
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(W / 2, GY - 6, 400, 46, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.fillStyle = 'rgba(180,110,50,0.35)';
    for (let i = 0; i < 26; i++) { ctx.beginPath(); ctx.ellipse((i * 137) % W, 404 + (i * 53) % 80, 6, 2.5, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  function drawBunting(ctx, t, y0, sag, row) {
    const n = 15, step = W / (n - 1);
    const sy = x => y0 + Math.sin((x / W) * Math.PI) * sag * 0.4 + Math.sin(((x % (W / 3)) / (W / 3)) * Math.PI) * sag;
    stroke(ctx, 3, INK, c => { c.moveTo(-10, sy(0)); for (let x = 0; x <= W + 10; x += 16) c.lineTo(x, sy(x)); });
    for (let i = 0; i < n; i++) {
      const x = i * step + (row ? step / 2 : 0);
      if (x > W + 10) continue;
      const y = sy(x), sw = Math.sin(t * 2.2 + i * 0.8 + row) * 0.08, col = FIESTA[(i + row * 3) % FIESTA.length];
      ctx.save(); ctx.translate(x, y); ctx.rotate(sw);
      const fw = 34, fh = 40;
      const pts = [[-fw / 2, 0], [fw / 2, 0], [fw / 2, fh]];
      for (let k = 4; k >= 0; k--) pts.push([-fw / 2 + k * fw / 5 + fw / 10, fh - (k % 2 ? 0 : 0) - 6 * ((k + 1) % 2)]);
      pts.push([-fw / 2, fh]);
      cel.poly(ctx, pts, col, { line: 3, depth: 0 });
      ctx.fillStyle = 'rgba(40,16,70,0.4)';
      ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(6, 16); ctx.lineTo(0, 24); ctx.lineTo(-6, 16); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(-9, 10, 3, 0, Math.PI * 2); ctx.arc(9, 10, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-9, 26, 2.5, 0, Math.PI * 2); ctx.arc(9, 26, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  /* ---------- drawing: HUD, buttons, bubble, perks ---------- */
  function bar(ctx, x, y, w, h, k, ghost, col) {
    cel.rect(ctx, x, y, w, h, '#3a2550', { line: 4, depth: 0 }, h / 2);
    if (ghost > k) cel.rect(ctx, x + 3, y + 3, Math.max(0, (w - 6) * ghost), h - 6, '#ffffff', { line: 0, depth: 0 }, (h - 6) / 2);
    if (k > 0) cel.rect(ctx, x + 3, y + 3, Math.max(h - 6, (w - 6) * k), h - 6, col, { line: 0, depth: 3 }, (h - 6) / 2);
  }
  function hpCol(k) { return k > 0.5 ? '#3be37a' : k > 0.25 ? '#ffd23f' : '#ff4d4d'; }

  function drawPanels(ctx, t) {
    // you
    cel.rect(ctx, 14, 72, 366, 70, '#ffffff', { line: 4, depth: 5, shade: '#e3d6f5' }, 18);
    cel.text(ctx, tx(T.you), 30, 92, 22, '#ff3d8b', { align: 'left', line: 4 });
    const hk = P.hp / P.max;
    bar(ctx, 82, 80, 286, 24, hk, P.hpShow / P.max, hpCol(hk));
    cel.text(ctx, `${Math.ceil(P.hp)} / ${P.max}`, 225, 93, 18, '#ffffff', { line: 4 });
    for (let i = 0; i < P.stamMax; i++) {
      const on = i < P.stam;
      bolt(ctx, 92 + i * 26, 124, 10, on ? '#ffd23f' : '#8f85a8', { line: 3, depth: 0 });
    }
    for (let i = 0; i < P.pin; i++) drawPinata(ctx, 344 - i * 34, 128, 0.34, 0);
    // hype meter
    const full = hype >= 100;
    cel.rect(ctx, 390, 72, 180, 70, full ? '#ffd23f' : '#ffffff', { line: 4, depth: 5, shade: full ? '#e0a400' : '#e3d6f5' }, 18);
    cel.text(ctx, tx(T.hype), 480, 90, 20, '#ff5fa2', { line: 4 });
    const hb = hypeShow / 100;
    cel.rect(ctx, 402, 106, 156, 24, '#3a2550', { line: 4, depth: 0 }, 12);
    if (hb > 0.01) {
      ctx.save(); ctx.beginPath(); cel.rr(ctx, 405, 109, 150, 18, 9); ctx.clip();
      const n = Math.ceil(150 * hb / 15);
      for (let i = 0; i < n; i++) { ctx.fillStyle = FIESTA[i % FIESTA.length]; ctx.fillRect(405 + i * 15, 109, Math.min(15, 150 * hb - i * 15), 18); }
      ctx.restore();
    }
    if (full) cel.star(ctx, 558, 106, 14 + Math.sin(t * 10) * 2, 6, 5, '#ff5fa2', { line: 3, depth: 0 }, t * 2);
    // foe
    const R = O.def;
    cel.rect(ctx, 580, 72, 366, 70, '#ffffff', { line: 4, depth: 5, shade: '#e3d6f5' }, 18);
    const nm = tx(R.name) + (O.loop ? ' ' + '★'.repeat(Math.min(3, O.loop)) : '');
    cel.text(ctx, nm, 596, 92, fitText(ctx, nm, 200, 22), R.col, { align: 'left', line: 4 });
    const ok = O.hp / O.max;
    bar(ctx, 596, 104, 336, 24, ok, O.hpShow / O.max, hpCol(ok));
    cel.text(ctx, `${Math.ceil(O.hp)} / ${O.max}`, 764, 117, 18, '#ffffff', { line: 4 });
    const tag = O.stun ? T.tagDizzy : O.charged ? T.tagCharged : O.guarding && phase === 'act' ? T.tagGuard : null;
    if (tag) {
      const s = tx(tag), sz = fitText(ctx, s, 120, 17), tw = textW(ctx, s, sz);
      cel.rect(ctx, 930 - tw - 16, 78, tw + 16, 22, O.charged ? '#ff9f1c' : '#3fc7ff', { line: 3, depth: 0 }, 11);
      cel.text(ctx, s, 930 - tw / 2 - 8, 89, sz, '#ffffff', { line: 3.5 });
    }
    // duel pill + fast-forward
    const dl = O.loop ? `${tx(T.encore)} ${duelIdx + 1}` : `${tx(T.duel)} ${duelIdx + 1}`;
    cel.rect(ctx, 700, 14, 172, 50, '#ffffff', { line: 4, depth: 5, shade: '#e3d6f5' }, 25);
    cel.text(ctx, dl, 786, 40, fitText(ctx, dl, 150, 26), '#b35cff');
    const on = ff;
    cel.rect(ctx, FFB.x, FFB.y, FFB.w, FFB.h, on ? '#ffd23f' : '#ffffff', { line: 4, depth: 5, shade: on ? '#e0a400' : '#e3d6f5' }, 16);
    const cx = FFB.x + FFB.w / 2, cy = FFB.y + FFB.h / 2;
    cel.poly(ctx, [[cx - 18, cy - 12], [cx - 2, cy], [cx - 18, cy + 12]], on ? '#ff5fa2' : '#8f85a8', { line: 3, depth: 0 });
    cel.poly(ctx, [[cx - 2, cy - 12], [cx + 14, cy], [cx - 2, cy + 12]], on ? '#ff5fa2' : '#8f85a8', { line: 3, depth: 0 });
    if (on) cel.text(ctx, '×2', cx + 18, cy + 14, 15, '#ffffff', { line: 3.5 });
  }

  function drawBubble(ctx, t) {
    const it = O.intent;
    if (!it || !(phase === 'choose' || (phase === 'act' && O.anim && O.anim.type !== 'hurt'))) return;
    if (phase === 'act' && O.stun) return;
    const label = tx(it.name), dmgTxt = it.dmg ? `${it.dmg}` : '';
    const sz = fitText(ctx, label, 150, 22);
    ctx.save(); ctx.font = `${sz}px ${cel.FONT}`; const lw = ctx.measureText(label).width; ctx.restore();
    const w = Math.max(150, lw + 86), h = 64;
    const bob = phase === 'choose' ? Math.sin(t * 4) * 4 : 0;
    const x = clamp(OX - w / 2 - 10, 586, W - w - 12), y = headY(O) - h - 18 + bob;
    const hot = it.move === 'heavy' ? '#ff4d4d' : it.move === 'grab' ? '#c9a3ff' : it.move === 'jab' ? '#ffffff' : it.move === 'guard' ? '#d6f6ff' : it.move === 'charge' ? '#fff2b3' : '#ffe0ef';
    cel.shape(ctx, c => { cel.rr(c, x, y, w, h, 20); c.moveTo(OX - 18, y + h - 2); c.lineTo(OX - 2, y + h + 18); c.lineTo(OX + 10, y + h - 2); c.closePath(); }, hot, { line: 4, depth: 5 });
    const ix = x + 34, iy = y + h / 2;
    if (it.move === 'jab') fistIco(ctx, ix, iy, 20);
    else if (it.move === 'heavy') burstIco(ctx, ix, iy, 22, '#ff9f1c');
    else if (it.move === 'guard') shieldIco(ctx, ix, iy, 22, '#3fc7ff');
    else if (it.move === 'charge') bolt(ctx, ix, iy, 22, '#ffd23f', { line: 3.5, depth: 3 });
    else if (it.move === 'grab') grabIco(ctx, ix, iy, 21);
    else heart(ctx, ix, iy + 4, 18, '#ff5fa2');
    cel.text(ctx, label, x + 62, iy - (dmgTxt ? 10 : 0), sz, '#ffffff', { align: 'left', line: 4.5 });
    if (dmgTxt) cel.text(ctx, `${dmgTxt} ${tx(T.dmg)}`, x + 62, iy + 16, 18, it.move === 'heavy' ? '#ffd23f' : '#ff4d6d', { align: 'left', line: 4 });
  }

  function drawButtons(ctx, t) {
    cel.rect(ctx, -10, BY - 10, W + 20, H - BY + 20, '#3a2550', { line: 5, depth: 0 }, 0);
    const active = phase === 'choose' && O.intent;
    const mouse = A.pointer.type === 'mouse';
    for (let i = 0; i < 5; i++) {
      const r = btnRect(i), a = actAt(i), ok = canAct(a);
      const hover = mouse && active && inR(A.pointer.x, A.pointer.y, r);
      const press = pressed && pressed.i === i ? pressed.t / 0.18 : 0;
      const fin = a === 'finisher';
      const base = fin ? FIESTA[Math.floor(t * 8) % FIESTA.length] : ['#ff5fa2', '#ff9f1c', '#b35cff', '#3be37a', '#3fc7ff'][i];
      const col = !active || !ok ? '#8f85a8' : base;
      const lift = hover ? 4 : 0, sq = press * 6;
      ctx.save();
      ctx.globalAlpha = active ? 1 : 0.55;
      const x = r.x + sq, y = r.y - lift + sq, w = r.w - sq * 2, h = r.h - sq * 2;
      cel.rect(ctx, x, y, w, h, col, { line: 5, depth: 7 }, 20);
      cel.gloss(ctx, x + 30, y + 16, 18, 6, 0.4);
      const cx = x + w / 2, iy = y + 32;
      if (a === 'swing') lollyIco(ctx, cx - 18, iy + 14, 36, -0.75, 15);
      else if (a === 'bonk') { cel.star(ctx, cx + 16, iy - 4, 14, 7, 7, '#ffd23f', { line: 3, depth: 0 }, t); lollyIco(ctx, cx - 20, iy + 16, 30, -0.4, 20); }
      else if (a === 'taunt') noteIco(ctx, cx - 6, iy - 2, 20, '#ffd23f');
      else if (a === 'finisher') drawPinata(ctx, cx - 4, iy + 6, 0.48, Math.sin(t * 8) * 0.12);
      else if (a === 'rest') { heart(ctx, cx - 6, iy + 2, 17, '#ff5fa2'); cel.text(ctx, 'z', cx + 22, iy - 12, 20, '#ffffff', { line: 4 }); }
      else chevrons(ctx, cx, iy, 22, '#ffffff');
      const label = tx(T[a]);
      cel.text(ctx, label, cx, y + 66, fitText(ctx, label, w - 16, 25), '#ffffff', { line: 5 });
      let sub;
      if (a === 'swing') sub = O.intent && O.intent.move === 'grab' ? tx(T.hitIt) : `~${Math.round(atkOf())} ${tx(T.dmg)}`;
      else if (a === 'bonk') sub = ok ? `~${Math.round(atkOf() * 2.2)} · ${Math.round(bonkChance() * 100)}%` : fill(T.need, 2);
      else if (a === 'taunt') sub = fill(T.subTaunt, Math.round(25 * cK() * (O.intent && O.intent.move !== 'jab' && O.intent.move !== 'heavy' ? 1.5 : 1)));
      else if (a === 'finisher') sub = tx(T.subFin);
      else if (a === 'rest') sub = tx(T.subRest);
      else sub = !ok ? fill(T.need, dodgeCost()) : O.intent && O.intent.move === 'grab' ? tx(T.noDodge) : tx(T.subDodge);
      cel.text(ctx, sub, cx, y + 89, fitText(ctx, sub, w - 34, 17), ok ? '#fff3c4' : '#ffd0d8', { line: 4 });
      // stamina cost
      const cost = a === 'bonk' ? 2 : a === 'dodge' ? dodgeCost() : 0;
      for (let k = 0; k < cost; k++) bolt(ctx, x + w - 16 - k * 15, y + 16, 9, P.stam > k ? '#ffd23f' : '#ff4d6d', { line: 2.5, depth: 0 });
      if (mouse) cel.text(ctx, String(i + 1), x + 14, y + 14, 14, '#ffffff', { line: 3 });
      ctx.restore();
    }
    if (active && (duelIdx === 0 && turnN < 2)) {
      const b = Math.sin(t * 5) * 3;
      cel.text(ctx, tx(T.yourMove), W / 2, 418 + b, 30, '#ffd23f');
      cel.text(ctx, tx(T.tip), W / 2, 448, fitText(ctx, tx(T.tip), 360, 18), '#ffffff', { line: 4 });
    } else if (active && duelIdx === 0 && turnN < 4) {
      cel.text(ctx, tx(T.tip2), W / 2, 440, fitText(ctx, tx(T.tip2), 340, 19), '#ffffff', { line: 4 });
    }
  }

  function drawPerks(ctx, t) {
    ctx.save(); ctx.fillStyle = 'rgba(26,16,48,0.62)'; ctx.fillRect(0, 146, W, H - 146); ctx.restore();
    const k = clamp(perkT / 0.35, 0, 1);
    cel.text(ctx, tx(T.pickPerk), W / 2, 170, 40, '#ffd23f');
    perkCards.forEach((p, i) => {
      const x = cardX(i), y = CARD.y + (1 - easeOut(clamp(k * 1.6 - i * 0.25, 0, 1))) * 400;
      const hover = A.pointer.type === 'mouse' && inR(A.pointer.x, A.pointer.y, { x, y: CARD.y, w: CARD.w, h: CARD.h });
      const lift = hover ? 8 : 0;
      ctx.save(); ctx.translate(x + CARD.w / 2, y + CARD.h / 2 - lift); ctx.rotate((i - 1) * 0.03 + (hover ? 0 : Math.sin(t * 2 + i) * 0.01));
      cel.rect(ctx, -CARD.w / 2, -CARD.h / 2, CARD.w, CARD.h, '#fff8ec', { line: 5, depth: 8, shade: '#f0d9b5' }, 24);
      cel.rect(ctx, -CARD.w / 2 + 12, -CARD.h / 2 + 12, CARD.w - 24, 104, p.col, { line: 4, depth: 5 }, 16);
      const iy = -CARD.h / 2 + 64, s = 36;
      if (p.icon === 'heart') heart(ctx, 0, iy + 4, s * 0.9, '#ff3d8b');
      else if (p.icon === 'chili') chiliIco(ctx, 0, iy, s, '#ff4d4d');
      else if (p.icon === 'maraca') maracaIco(ctx, 0, iy - 4, s * 0.9, '#3fc7ff');
      else if (p.icon === 'hat') hatIco(ctx, 0, iy, s, '#ff5fa2');
      else if (p.icon === 'shield') shieldIco(ctx, 0, iy, s, '#ffffff');
      else if (p.icon === 'bolt') bolt(ctx, 0, iy, s, '#ffffff', { line: 4, depth: 4 });
      else if (p.icon === 'coin') coinIco(ctx, 0, iy, s * 0.8);
      else if (p.icon === 'boot') bootIco(ctx, -4, iy, s * 0.9, '#ff9f1c');
      const nm = tx(p.name);
      cel.text(ctx, nm, 0, -CARD.h / 2 + 146, fitText(ctx, nm, CARD.w - 30, 30), p.col === '#ffd23f' ? '#ff9f1c' : p.col);
      const lines = wrap(ctx, tx(p.desc), CARD.w - 36, 22);
      lines.slice(0, 3).forEach((ln, j) => cel.text(ctx, ln, 0, -CARD.h / 2 + 186 + j * 27, 22, '#3a2550', { line: 0 }));
      cel.text(ctx, String(i + 1), -CARD.w / 2 + 22, CARD.h / 2 - 22, 16, '#c9b8a0', { line: 0 });
      ctx.restore();
    });
    cel.text(ctx, tx(T.perkHint), W / 2, CARD.y + CARD.h + 34, 22, '#ffffff', { line: 4 });
  }

  function drawPops(ctx) {
    for (const p of pops) {
      const a = p.t, k = a / p.dur;
      const s = a < 0.1 ? lerp(0.3, 1.3, a / 0.1) : a < 0.2 ? lerp(1.3, 1, (a - 0.1) / 0.1) : 1;
      ctx.save(); ctx.globalAlpha = clamp((1 - k) * 3.5, 0, 1);
      ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(s, s);
      if (p.coin) { coinIco(ctx, -p.size * 0.75, 0, p.size * 0.42); cel.text(ctx, p.text, p.size * 0.25, 0, p.size, p.color); }
      else cel.text(ctx, p.text, 0, 0, fitText(ctx, p.text, 520, p.size), p.color);
      ctx.restore();
    }
  }
  function drawConfetti(ctx) {
    for (const c of confetti) {
      ctx.save(); ctx.globalAlpha = clamp(c.life * 2, 0, 1);
      ctx.translate(c.x, c.y); ctx.rotate(c.rot); ctx.scale(1, Math.abs(Math.cos(c.rot * 1.7)) * 0.8 + 0.2);
      ctx.fillStyle = INK; ctx.fillRect(-c.w / 2 - 1.5, -c.h / 2 - 1.5, c.w + 3, c.h + 3);
      ctx.fillStyle = c.c; ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
  }
  function drawBanner(ctx) {
    if (!banner) return;
    const a = banner.t, k = a / banner.dur;
    const s = a < 0.14 ? lerp(2.2, 0.92, a / 0.14) : a < 0.24 ? lerp(0.92, 1, (a - 0.14) / 0.1) : 1;
    ctx.save(); ctx.globalAlpha = clamp((1 - k) * 4, 0, 1);
    ctx.translate(W / 2, 250); ctx.scale(s, s); ctx.rotate(-0.04);
    cel.text(ctx, banner.text, 0, 0, fitText(ctx, banner.text, 760, 74), banner.color);
    if (banner.sub) cel.text(ctx, banner.sub, 0, 58, fitText(ctx, banner.sub, 720, 34), '#ffffff', { line: 6 });
    ctx.restore();
  }
  function drawGiantPinata(ctx) {
    if (!giantPinata) return;
    const k = clamp(giantPinata.t / 0.62, 0, 1);
    const y = lerp(60, GY - 170, k * k);
    drawPinata(ctx, OX, y, 1.9, Math.sin(k * 12) * 0.2);
  }

  function draw(ctx, api) {
    const t = api.state === 'menu' ? performance.now() / 1000 : clock;
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake) * 0.6, rand(-shake, shake) * 0.6);
    drawArena(ctx, t);
    if (O) drawFighter(ctx, O, t);
    if (P) drawFighter(ctx, P, t);
    drawGiantPinata(ctx);
    drawConfetti(ctx);
    ctx.restore();
    if (api.state === 'menu') {
      drawButtons(ctx, t);
      return;
    }
    drawPanels(ctx, t);
    drawBubble(ctx, t);
    drawButtons(ctx, t);
    drawPops(ctx);
    drawBanner(ctx);
    if (phase === 'perk' && perkCards) drawPerks(ctx, t);
    if (flashT > 0) { ctx.save(); ctx.globalAlpha = flashT * 3; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }

  AG.create({
    id: 'fiesta',
    title: { en: 'Fiesta Gladiators', tr: 'Şenlik Gladyatörleri' },
    help: {
      en: 'Duel a gauntlet of silly champions, one turn at a time. The bubble over each foe shows its next move.\nSwing your lollipop, Heavy Bonk to smash a guard (costs stamina, can miss), Dodge an attack for a ¡OLÉ! counter, Rest to recover, and Dance Taunt to fill the HYPE meter: full hype turns it into the PIÑATA SMASH finisher.\nWin a duel, pick a perk, face a tougher foe. One loss ends the run; flawless wins and piñata K.O.s pay style points. Spend coins on a giant lollipop, training, showmanship and piñata shields!',
      tr: 'Saçma sapan şampiyonlarla sırayla düello yap. Her rakibin üstündeki baloncuk sıradaki hamlesini gösterir.\nLolipopunu salla, kalkanı kırmak için Ağır Bonk vur (enerji harcar, ıskalayabilir), saldırıdan Kaç ve ¡OLÉ! karşı saldırısı yap, toparlanmak için Dinlen, COŞKU göstergesini doldurmak için Dans Şovu yap: coşku dolunca PİNYATA EZ bitirici hamlesi açılır.\nDüelloyu kazan, bir avantaj seç, daha zorlu bir rakiple karşılaş. Tek yenilgi turu bitirir; kusursuz galibiyetler ve pinyata nakavtları stil puanı kazandırır. Altınlarını dev lolipopa, antrenmana, sahne şovuna ve pinyata kalkanlarına harca!'
    },
    controls: {
      en: 'Tap a big button at the bottom to pick your move · Tap a perk card between duels · Tap ⏩ (top right) to fast-forward · Keys 1-5 and F work too',
      tr: 'Hamleni seçmek için alttaki büyük düğmelerden birine dokun · Düellolar arasında bir avantaj kartına dokun · Hızlandırmak için ⏩ simgesine (sağ üst) dokun · 1-5 ve F tuşları da çalışır'
    },
    ambient: ['tavern-crowd-1', 0.07],
    coinRate: 0.01,
    mastery: 8000,
    upgrades: [
      { id: 'muscle', icon: '🍭', max: 5, cost: 30, grow: 1.75, name: { en: 'Giant Lollipop', tr: 'Dev Lolipop' }, desc: { en: '+12% damage per level: a bigger, heavier lollipop', tr: 'Seviye başına +%12 hasar: daha büyük, daha ağır bir lolipop' } },
      { id: 'lungs', icon: '🌮', max: 5, cost: 35, grow: 1.75, name: { en: 'Taco Training', tr: 'Tako Antrenmanı' }, desc: { en: '+15 max HP and +1 max stamina per level', tr: 'Seviye başına +15 en fazla can ve +1 en fazla enerji' } },
      { id: 'charisma', icon: '💃', max: 5, cost: 40, grow: 1.8, name: { en: 'Showmanship', tr: 'Sahne Şovu' }, desc: { en: '+25% hype gain and +15% style points per level (a cape, then a sombrero)', tr: 'Seviye başına +%25 coşku kazancı ve +%15 stil puanı (önce pelerin, sonra sombrero)' } },
      { id: 'pinata', icon: '🪅', max: 2, cost: 80, grow: 2.2, name: { en: 'Piñata Shield', tr: 'Pinyata Kalkanı' }, desc: { en: 'At 0 HP a piñata bursts and saves you with 40% HP, once per level each run', tr: 'Canın 0 olunca bir pinyata patlar ve seni %40 canla kurtarır; her turda seviye başına bir kez' } }
    ],
    init, reset, update, draw, down, keyDown
  });
})();
