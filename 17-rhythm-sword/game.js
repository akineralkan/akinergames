/* Rhythm Sword / Ritim Kılıcı
   Glowing notes fly in from the left and the right toward a cartoon swordsman. Slash a side just as its note
   reaches the hit ring. The soundtrack is synthesised here with Web Audio (the shared sounds hold no music):
   a look-ahead scheduler plays drums, bass, chords and a lead on the audio clock, and the note chart is generated
   from the same bars (every note is a lead note), so hits land on the beat. When audio is not running (muted
   autoplay, headless tests) the song clock falls back to frame time, so the game always stays playable. */
(function () {
  const { W, H, cel, rand, clamp, pick } = AG;
  const INK = AG.INK, TAU = Math.PI * 2;
  const LANE_Y = 352, RING_R = 44, HERO_X = W / 2, FLOOR_Y = 484, CENTER = 54;
  const RX = { '-1': 322, '1': 638 };                       // hit ring x per side
  const COL = { '-1': '#3fd8ff', '1': '#ff5fa8' };
  const DEEP = { '-1': '#1b8fc4', '1': '#c9307e' };
  const BARS = 8, LOOK = 0.16;                               // bars per stage, scheduler look-ahead (s)
  const KEYS = [0, 0, 3, 5, -2, 2, 7, 3];                    // key per stage, semitones from A
  const PROGS = [[0, 8, 3, 10], [0, 5, 10, 3], [8, 10, 0, 0], [3, 10, 0, 8]];   // i VI III VII and friends
  // chart bars (16 steps): L / R tap, B both sides, H / J hold left / right ('-' extends the hold)
  const TIERS = [
    ['L.......R.......', 'R.......L.......', 'L...........R...', 'L.......L...R...'],
    ['L...R...L...R...', 'L...L...R.......', 'R...L...R...L...', 'L.......R...R...', 'R...R...L...L...'],
    ['L...R...L.L.R...', 'L.R.....L...R...', 'R...L...R.R.L...', 'L...R.R.L.......', 'L.L.R...R.R.L...'],
    ['B.......L...R...', 'L...R...B.......', 'L.R.L...B.......', 'R...L.L.R...B...', 'L...R...L.R.B...'],
    ['H-----..R...L...', 'J-----..L...R...', 'L...R...H-----..', 'B.......J-----..', 'L.R.L.R.B.......'],
    ['L.R.L.R.B.......', 'L.L.R.R.L.R.B...', 'H---..R.R.L.L...', 'R.L.R.L.J---....', 'B...L.R.B...L.R.'],
    ['L.RL..R.L.R.L.B.', 'LR..LR..B...J--.', 'L.R.LR.RL.R.B...', 'B...L.RL.R..B...', 'RL.RL...H--.R.L.']
  ];
  const L = {
    perfect: { en: 'PERFECT!', tr: 'MÜKEMMEL!' }, great: { en: 'GREAT!', tr: 'HARİKA!' }, miss: { en: 'MISS', tr: 'ISKA' },
    early: { en: 'EARLY', tr: 'ERKEN' }, late: { en: 'LATE', tr: 'GEÇ' }, wrong: { en: 'ONE SIDE!', tr: 'TEK YAN!' },
    drop: { en: 'DROPPED', tr: 'BIRAKTIN' }, held: { en: 'HELD!', tr: 'TUTTUN!' }, hold: { en: 'HOLD', tr: 'BASILI TUT' },
    combo: { en: 'COMBO', tr: 'KOMBO' }, both: { en: 'BOTH SIDES!', tr: 'İKİ YAN!' },
    stage: { en: 'STAGE', tr: 'BÖLÜM' }, faster: { en: 'FASTER!', tr: 'HIZLANIYOR!' }, ready: { en: 'READY?', tr: 'HAZIR MISIN?' },
    go: { en: 'GO!', tr: 'BAŞLA!' }, wind: { en: 'SECOND WIND!', tr: 'İKİNCİ SOLUK!' }, ko: { en: 'OUT OF RHYTHM!', tr: 'RİTİM KAÇTI!' },
    coin: { en: '+1 COIN', tr: '+1 ALTIN' }, comboCoins: n => ({ en: `${n} COMBO! +2 COINS`, tr: `${n} KOMBO! +2 ALTIN` }),
    tapL: { en: '◀ TAP LEFT', tr: '◀ SOLA DOKUN' }, tapR: { en: 'TAP RIGHT ▶', tr: 'SAĞA DOKUN ▶' },
    clickL: { en: '◀ CLICK  ·  ← / A', tr: '◀ TIKLA  ·  ← / A' }, clickR: { en: 'CLICK ▶  ·  → / D', tr: 'TIKLA ▶  ·  → / D' },
    spinT: { en: 'tap both · or tap me', tr: 'ikisine dokun · ya da bana' }, spinM: { en: 'click me · Space', tr: 'bana tıkla · Boşluk' },
    hp: { en: 'HEALTH', tr: 'CAN' }
  };
  const LEFT_KEYS = ['ArrowLeft', 'KeyA', 'KeyF'], RIGHT_KEYS = ['ArrowRight', 'KeyD', 'KeyJ'], BOTH_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'KeyS'];

  let A, stars, firstReset = true;
  // upgrades (read in reset)
  let perfW, greatW, missW, maxHp, dmgK, multCap, winds, winds0;
  // audio
  let ac = null, master = null, bus = null, echo = null, noiseBuf = null, musicRun = false, lat = 0, latSet = false, muteSet = null;
  // clock + chart
  let songT, nowS, lastAC, waitT, stallT, gen, events, evI, notes, recent, beats, beatI, sections, secI, sec, bpmNow, dblId;
  // play state
  let hp, combo, bestCombo, mult, inv, dying, shake, hurtT, banner, pops, parts, slashes, hero, flash, touchN, idMap, holdAcc;
  let stats, runT, pulse, lastBeatT, lastDraw = 0, hits, dblHint, askT;

  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const bpmOf = k => k < 8 ? 100 + 7 * k : Math.min(190, 156 + 4 * (k - 8));
  const speedOf = k => Math.min(600, 330 + 30 * k);
  const isHeld = s => touchN[s] > 0 || (s < 0 ? LEFT_KEYS : RIGHT_KEYS).some(k => A.keys.has(k));
  const noteX = n => RX[n.side] + n.side * (n.holding ? 0 : (n.t - nowS) * n.spd);
  const pop = (x, y, text, color, size, life) => pops.push({ x, y, text, color: color || '#fff', size: size || 30, t: life || 0.8, max: life || 0.8 });
  const showBanner = (text, sub, color) => { banner = { text, sub, color: color || '#ffd23f', t: 1.3, max: 1.3 }; };

  /* ---------------- synthesised soundtrack ---------------- */
  function audioStart() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!ac) {
        ac = new AC();
        master = ac.createGain();
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
        master.connect(comp); comp.connect(ac.destination);
        noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      muteSet = AG.muted; master.gain.value = muteSet ? 0 : 0.9;
      if (bus) { try { bus.disconnect(); } catch (_) { /* already gone */ } }
      bus = ac.createGain(); bus.gain.value = 0.6; bus.connect(master);
      // a little echo on the lead, timed to a dotted eighth of the opening tempo
      echo = ac.createDelay(1);
      const fb = ac.createGain(), wet = ac.createGain();
      echo.delayTime.value = 0.75 * 60 / bpmOf(0); fb.gain.value = 0.3; wet.gain.value = 0.3;
      echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(bus);
      if (ac.state !== 'running') ac.resume().catch(() => {});
      musicRun = true; latSet = false; lat = 0;
    } catch (_) { ac = null; musicRun = false; }
  }
  function audioStop(fade) {
    musicRun = false;
    if (!ac || !bus) return;
    const b = bus;
    try { b.gain.setTargetAtTime(0, ac.currentTime, fade || 0.06); } catch (_) { /* closed */ }
    setTimeout(() => {
      try { b.disconnect(); } catch (_) { /* gone */ }
      if (!musicRun && ac && ac.state === 'running') ac.suspend().catch(() => {});
    }, 700);
  }
  function syncMute() {
    if (!ac || !master || AG.muted === muteSet) return;
    muteSet = AG.muted;
    master.gain.setTargetAtTime(muteSet ? 0 : 0.9, ac.currentTime, 0.02);
  }
  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  function osc(type, f, t, end, dest) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(dest); o.start(t); o.stop(end); return o; }
  const SYN = {
    kick(t, v) {
      const g = ac.createGain(); g.connect(bus); env(g, t, 0.003, v, 0.3);
      const o = osc('sine', 150, t, t + 0.36, g); o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
    },
    noise(t, v, type, f, q, dec) {
      const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noiseBuf; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      env(g, t, 0.002, v, dec); s.connect(fl); fl.connect(g); g.connect(bus);
      s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.05);
    },
    snare(t, v) {
      SYN.noise(t, v, 'bandpass', 1800, 0.8, 0.17);
      const g = ac.createGain(); g.connect(bus); env(g, t, 0.002, v * 0.55, 0.09);
      const o = osc('triangle', 230, t, t + 0.14, g); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
    },
    hat(t, v, open) { SYN.noise(t, v, 'highpass', 7600, 0.7, open ? 0.16 : 0.035); },
    crash(t, v) { SYN.noise(t, v, 'highpass', 4200, 0.5, 1.3); },
    tick(t, v) { const g = ac.createGain(); g.connect(bus); env(g, t, 0.002, v, 0.05); osc('sine', 1560, t, t + 0.08, g); },
    bass(t, m, d, v) {
      const f = ac.createBiquadFilter(), g = ac.createGain();
      f.type = 'lowpass'; f.Q.value = 7; f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(240, t + d);
      f.connect(g); g.connect(bus); env(g, t, 0.006, v, d);
      osc('sawtooth', mtof(m), t, t + d + 0.05, f);
    },
    lead(t, m, d, v) {
      const f = ac.createBiquadFilter(), g = ac.createGain();
      f.type = 'lowpass'; f.Q.value = 2; f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(1800, t + Math.min(d, 0.4));
      f.connect(g); g.connect(bus); g.connect(echo);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008);
      g.gain.setValueAtTime(v, t + Math.max(0.02, d * 0.55)); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.08);
      const a = osc('square', mtof(m), t, t + d + 0.1, f), b = osc('sawtooth', mtof(m), t, t + d + 0.1, f);
      b.detune.value = 8;
      if (d > 0.3) {   // held notes get a vibrato
        const lfo = ac.createOscillator(), lg = ac.createGain();
        lfo.frequency.value = 5.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(18, t + 0.25);
        lfo.connect(lg); lg.connect(a.detune); lg.connect(b.detune); lfo.start(t); lfo.stop(t + d + 0.1);
      }
    },
    pluck(t, m, v) {
      const f = ac.createBiquadFilter(), g = ac.createGain();
      f.type = 'lowpass'; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.2);
      f.connect(g); g.connect(bus); env(g, t, 0.004, v, 0.22);
      osc('triangle', mtof(m), t, t + 0.3, f);
    },
    pad(t, ms, d, v) {
      const g = ac.createGain(); g.connect(bus);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.12);
      g.gain.setValueAtTime(v, t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      for (const m of ms) { const o = osc('triangle', mtof(m), t, t + d + 0.05, g); o.detune.value = rand(-6, 6); }
    }
  };
  function schedule() {
    const run = ac && musicRun && ac.state === 'running';
    while (evI < events.length && events[evI].t < songT + LOOK) {
      const e = events[evI++];
      if (run && e.t > songT - 0.04) {
        try { SYN[e.f].apply(null, [Math.max(ac.currentTime, ac.currentTime + e.t - songT)].concat(e.a)); } catch (_) { /* node limit */ }
      }
    }
    if (evI > 300) { events.splice(0, evI); evI = 0; }
  }
  // the song clock follows the audio clock while it runs, frame time otherwise
  function advanceClock(dt) {
    if (ac && musicRun && ac.state === 'running') {
      const a = ac.currentTime;
      if (!latSet) { lat = clamp((ac.baseLatency || 0) + (ac.outputLatency || 0), 0, 0.2); latSet = true; }
      if (lastAC == null) { lastAC = a; songT += dt; return; }
      const d = a - lastAC; lastAC = a;
      if (d > 0) { songT += Math.min(d, 0.5); stallT = 0; } else if ((stallT += dt) > 0.25) songT += dt;
      return;
    }
    lastAC = null;
    if (ac && musicRun && waitT < 0.4) { waitT += dt; return; }   // a resume is on its way: hold the clock a moment
    songT += dt;
  }
  function wake() {
    if (ac && musicRun && ac.state === 'suspended') ac.resume().catch(() => {});
  }

  /* ---------------- chart + music generation, one bar at a time ---------------- */
  function canPlace(side, t, dur, st) {
    for (const n of recent) {
      if (n.dur > 0 && n.t + n.dur > t - st * 0.6) return false;      // nothing during or right after a hold
      if (n.side === side && t - n.t < st * 1.5) return false;         // one side needs an eighth-note gap
      if (dur > 0 && t - n.t < st * 1.5) return false;                  // holds start clear of both sides
    }
    return true;
  }
  function addNote(side, t, dur, spd, dbl) {
    let gold = false;
    if (!dbl && !dur && --gen.toGold <= 0) { gold = true; gen.toGold = Math.floor(rand(12, 19)); }
    const n = { side, t, dur, spd, gold, dbl: dbl || 0, judged: false, done: false, holding: false, fade: 0 };
    notes.push(n); recent.push(n);
    if (recent.length > 10) recent.shift();
    return n;
  }
  function genBar() {
    const b = gen.bar++, t0 = gen.t;
    const k = b === 0 ? 0 : Math.floor((b - 1) / BARS), j = b === 0 ? -1 : (b - 1) % BARS;
    const bpm = bpmOf(k), st = 60 / bpm / 4, spd = speedOf(k);
    gen.t = t0 + st * 16;
    const key = 45 + KEYS[k % KEYS.length];
    const c = b === 0 ? 0 : PROGS[k % PROGS.length][j % 4];
    const minor = c === 0 || c === 5;
    const tones = [c, c + (minor ? 3 : 4), c + 7];
    if (j === 0) sections.push({ t: t0, k, bpm });
    for (let q = 0; q < 4; q++) beats.push({ t: t0 + q * 4 * st, down: q === 0, spd, cnt: b === 0 ? q + 1 : 0 });
    const fill = j === BARS - 1;
    let pat = '................';
    if (b > 0) {
      const tier = Math.min(TIERS.length - 1, k);
      pat = fill ? pick(TIERS[Math.max(0, tier - 2)]) : pick(TIERS[tier > 0 && Math.random() < 0.3 ? tier - 1 : tier]);
    }
    // the lead climbs on right notes and falls on left ones, over this bar's chord tones
    const ladder = [];
    for (let o = 0; o < 3; o++) for (const x of tones) ladder.push(key + 12 + (x % 12) + 12 * o);
    ladder.sort((p, q) => p - q);
    const top = Math.min(ladder.length - 1, 7);
    const lead = side => {
      gen.mel += side * (Math.random() < 0.3 ? 2 : 1);
      if (gen.mel > top) gen.mel = top - 1; if (gen.mel < 1) gen.mel = 2;
      return ladder[gen.mel];
    };
    const ev = [], E = (t, f, ...a) => ev.push({ t, f, a });
    const root = key + c - (c > 6 ? 12 : 0);
    for (let i = 0; i < 16; i++) {
      const t = t0 + i * st, beat = i % 4 === 0;
      if (b === 0) {                                            // count-in bar
        if (beat) { E(t, 'kick', 0.7); E(t, 'tick', 0.3); } else if (i % 2 === 0) E(t, 'hat', 0.1);
        continue;
      }
      const fz = fill && i >= 12;
      if (beat && !fz) E(t, 'kick', 0.95);
      if (k >= 3 && i === 14 && !fill && Math.random() < 0.5) E(t, 'kick', 0.55);
      if ((i === 4 || i === 12) && !fz) E(t, 'snare', 0.5);
      if (fz) E(t, 'snare', 0.28 + (i - 12) * 0.08);
      if (fill && k >= 2 && (i === 10 || i === 11)) E(t, 'snare', 0.22);
      if (i === 0 && j === 0 && b > 1) E(t, 'crash', 0.3);
      if (i % 4 === 2) E(t, 'hat', 0.2, k >= 3);
      else if (k >= 2 && i % 2 === 0) E(t, 'hat', 0.09);
      else if (k >= 5 && i % 2 === 1) E(t, 'hat', 0.05);
      if (i % 4 === 2) E(t, 'bass', root + (k >= 2 && i === 10 ? 12 : 0), st * 1.6, 0.3);
      if (k >= 1 && i === 0) E(t, 'bass', root, st * 1.6, 0.28);
      if (k >= 3 && (i === 7 || i === 15)) E(t, 'bass', root + 7, st * 0.9, 0.2);
      if (i === 0) E(t, 'pad', tones.map(x => key + 12 + x), st * 16, k >= 1 ? 0.05 : 0.035);
      if (k >= 1 && (i === 3 || i === 6 || i === 11 || i === 14)) E(t, 'pluck', key + 24 + tones[(i + b) % 3], 0.07);
      // chart notes (every note is a lead note)
      const ch = pat[i];
      if (ch === 'L' || ch === 'R') {
        const s = ch === 'L' ? -1 : 1;
        if (canPlace(s, t, 0, st)) { addNote(s, t, 0, spd, 0); E(t, 'lead', lead(s), st * 1.4, 0.13); }
      } else if (ch === 'B') {
        if (canPlace(-1, t, 0, st) && canPlace(1, t, 0, st)) {
          const id = ++dblId; addNote(-1, t, 0, spd, id); addNote(1, t, 0, spd, id);
          const m = lead(1); E(t, 'lead', m, st * 2, 0.11); E(t, 'lead', m - 5, st * 2, 0.09);
          E(t, 'crash', 0.12);
        }
      } else if (ch === 'H' || ch === 'J') {
        const s = ch === 'H' ? -1 : 1;
        let len = 1; while (pat[i + len] === '-') len++;
        const dur = len * st;
        if (canPlace(s, t, dur, st)) { addNote(s, t, dur, spd, 0); E(t, 'lead', lead(s), dur, 0.12); }
      }
    }
    ev.sort((p, q) => p.t - q.t);
    for (const e of ev) events.push(e);
  }

  /* ---------------- run setup ---------------- */
  function init(api) {
    A = api;
    stars = Array.from({ length: 46 }, () => ({ x: rand(0, W), y: rand(0, 300), r: rand(1.4, 3.2), ph: rand(0, 6) }));
    api.debug = () => ({ notes, nowS, songT, hp, maxHp, combo, bestCombo, mult, winds, sec, bpm: bpmNow, dying, inv, stats,
      audio: ac ? ac.state : 'none', musicRun, perfW, greatW, missW, runT, touchN, hero, lat, events: events.length });
  }

  function reset(api) {
    // Rule 2: every upgrade is read once per run
    const w = api.lvl('window');
    perfW = 0.05 * (1 + 0.15 * w); greatW = 0.11 * (1 + 0.15 * w); missW = Math.max(0.17, greatW + 0.05);
    const a = api.lvl('armor');
    maxHp = 100 + 25 * a; dmgK = 1 - 0.1 * a;
    multCap = 4 + api.lvl('combo');
    winds = winds0 = api.lvl('wind');
    hp = maxHp; combo = 0; bestCombo = 0; mult = 1; inv = 0; dying = 0; shake = 0; hurtT = 0; banner = null;
    pops = []; parts = []; slashes = []; flash = { '-1': 0, '1': 0 }; touchN = { '-1': 0, '1': 0 }; idMap = {}; holdAcc = 0;
    hero = { face: 1, swingT: 9, spinT: 9, hurt: 0 };
    stats = { perfect: 0, great: 0, miss: 0, held: 0, drop: 0, gold: 0, saves: 0, dbl: 0 };
    songT = 0; nowS = 0; lastAC = null; waitT = 0; stallT = 0; runT = 0; askT = -1; pulse = 0; lastBeatT = -9; hits = 0; dblHint = 0;
    gen = { bar: 0, t: 0.35, mel: 3, toGold: Math.floor(rand(8, 13)) };
    events = []; evI = 0; notes = []; recent = []; beats = []; beatI = 0; sections = []; secI = 0; sec = 0; bpmNow = bpmOf(0); dblId = 0;
    if (firstReset) { firstReset = false; return; }   // the shell's own first reset is not a user gesture
    audioStart();                                     // every later reset runs inside the Play tap / click / key
  }

  /* ---------------- input ---------------- */
  function sideAt(x, y) {
    if (Math.abs(x - HERO_X) < CENTER && y > LANE_Y - 150 && y < FLOOR_Y + 30) return 0;   // the swordsman: spin
    return x < HERO_X ? -1 : 1;
  }
  function down(x, y) {
    wake();
    const e = window.event;                  // the shell calls us from its pointerdown, so this is that event
    const id = e && e.pointerId != null ? e.pointerId : 'p';
    const side = e && e.button === 2 ? 1 : sideAt(x, y);   // the right mouse button always slashes right
    idMap[id] = side;
    if (side === 0) spin();
    else { touchN[side]++; press(side); }
  }
  function up(x) {
    const e = window.event, id = e && e.pointerId != null ? e.pointerId : 'p';
    let side = idMap[id];
    delete idMap[id];
    if (side === undefined) side = x < HERO_X ? -1 : 1;
    if (side) touchN[side] = Math.max(0, touchN[side] - 1);
  }
  function keyDown(code) {
    wake();
    if (LEFT_KEYS.includes(code)) press(-1);
    else if (RIGHT_KEYS.includes(code)) press(1);
    else if (BOTH_KEYS.includes(code)) spin();
  }

  function nearest(side) {
    let best = null, bd = missW;
    for (const n of notes) {
      if (n.judged || n.side !== side) continue;
      const d = Math.abs(n.t - nowS);
      if (d <= bd) { bd = d; best = n; }
    }
    return best;
  }
  function swing(side) {
    if (side) { hero.face = side; hero.swingT = 0; } else hero.spinT = 0;
    slashes.push({ side, t: 0, max: 0.2 });
  }
  function whiff() { A.sfx('sfx-sword-swing', { vol: 0.2, rate: rand(1.15, 1.35), max: 240 }); }
  function press(side) {
    if (dying > 0 || A.state !== 'playing') return;
    swing(side);
    const n = nearest(side);
    if (!n) { whiff(); return; }
    judge(n);
  }
  function spin() {
    if (dying > 0 || A.state !== 'playing') return;
    swing(0);
    const a = nearest(-1), b = nearest(1);
    if (!a && !b) { whiff(); return; }
    A.sfx('trailer-woosh-quick', { vol: 0.25, max: 400 });
    for (const n of [a, b]) if (n) { if (n.dbl) judge(n); else missNote(n, 'wrong'); }
  }
  function judge(n) {
    const d = n.t - nowS, ad = Math.abs(d);
    if (ad <= perfW) hit(n, 'perfect');
    else if (ad <= greatW) hit(n, 'great');
    else missNote(n, d > 0 ? 'early' : 'late');
  }

  /* ---------------- judgements ---------------- */
  function hit(n, grade) {
    const x = RX[n.side], y = LANE_Y, perfect = grade === 'perfect';
    n.judged = true;
    combo++; hits++; bestCombo = Math.max(bestCombo, combo); stats[grade]++;
    mult = Math.min(multCap, 1 + Math.floor(combo / 10));
    A.addScore((perfect ? 10 : 6) * mult);
    hp = Math.min(maxHp, hp + (perfect ? 1.2 : 0.6));
    flash[n.side] = 1;
    pop(x, y - 78, A.t(L[grade]), perfect ? '#ffd23f' : COL[n.side], perfect ? 34 : 30);
    cel.burst(parts, x, y, perfect ? 16 : 10, [COL[n.side], '#ffffff', perfect ? '#ffd23f' : DEEP[n.side]], { max: perfect ? 320 : 230, rmax: 7 });
    A.fx(perfect ? 'cfxr-slash-cross-orange' : 'cfxr-slash-blue', x, y, perfect ? 170 : 140);
    A.sfx('sfx-sword-hit-body', { vol: perfect ? 0.32 : 0.24, rate: perfect ? 1.15 : 1, max: 320, voices: 6 });
    if (n.dbl && n.side > 0) { stats.dbl++; A.fx('cfxr4-sword-trail-tech-360-spiral', HERO_X, LANE_Y - 10, 300); }
    if (n.gold) {
      stats.gold++; A.addCoins(1);
      pop(x, y - 122, A.t(L.coin), '#ffd23f', 26, 1.1);
      A.sfx('item-pickup', { vol: 0.5 });
      A.fx('cfxr2-pickup-magic-stars', x, y - 20, 140);
    }
    if (combo % 50 === 0) {
      A.addCoins(2);
      pop(HERO_X, 232, A.t(L.comboCoins(combo)), '#ffd23f', 30, 1.4);
      A.sfx('rpg-item-jingle', { vol: 0.4, max: 1600 });
      A.fx('cfxr3-hit-magical-stars-rainbow', HERO_X, 190, 260);
    } else if (combo % 10 === 0 && mult === 1 + combo / 10) {
      A.sfx('crystal-ping-1', { vol: 0.35 });
    }
    if (n.dur > 0) { n.holding = true; n.hold0 = nowS; } else n.done = true;
  }
  function missNote(n, why) {
    n.judged = true; n.done = true; n.fade = 0.4; n.miss = true;
    stats.miss++; combo = 0; mult = 1;
    const x = RX[n.side];
    pop(x, LANE_Y - 78, A.t(L.miss), '#c9c3dd', 32);
    if (why) pop(x, LANE_Y - 48, A.t(L[why]), '#ffffff', 18, 0.7);
    A.sfx('sfx-player-hurt', { vol: 0.32, max: 450 });
    A.fx('cfxr3-hit-misc-f-smoke-only', x + n.side * 40, LANE_Y, 110);
    damage(14);
  }
  function damage(d) {
    if (inv > 0 || dying > 0) return;
    hp -= d * dmgK; hurtT = 0.35; hero.hurt = 0.35; shake = Math.max(shake, 7);
    if (hp > 0) return;
    if (winds > 0) {                                         // Second Wind: back on your feet
      winds--; stats.saves++;
      hp = maxHp * 0.6; inv = 2.2; shake = 12;
      showBanner(A.t(L.wind), '', '#7dffb2');
      A.sfx('sfx-heal', { vol: 0.7 }); A.sfx('magic-chimes', { vol: 0.4, max: 1500 });
      A.fx('cfxr2-pickup-heart', HERO_X, FLOOR_Y - 150, 200);
      A.fx('cfxr4-teleporter-rings-upwards-hdr-purple', HERO_X, FLOOR_Y - 90, 280);
      cel.burst(parts, HERO_X, FLOOR_Y - 110, 26, ['#7dffb2', '#ffffff', '#ffd23f'], { max: 360 });
      return;
    }
    hp = 0; dying = 1.5; combo = 0;
    showBanner(A.t(L.ko), '', '#ff5a6e');
    audioStop(0.25);
    A.sfx('heavy-impacts', { vol: 0.6, max: 1300 });
    A.fx('cfxr2-ground-hit-alt-debris-lit', HERO_X, FLOOR_Y - 10, 260);
  }

  /* ---------------- update ---------------- */
  function onSection(s) {
    sec = s.k; bpmNow = s.bpm;
    if (s.k === 0) { showBanner(A.t(L.go), '', '#7dffb2'); A.sfx('trailer-woosh-quick', { vol: 0.3, max: 700 }); return; }
    showBanner(`${A.t(L.stage)} ${s.k + 1}`, A.t(L.faster));
    hp = Math.min(maxHp, hp + 8);
    A.sfx('film-glimmer-chime', { vol: 0.35, max: 1800 });
    A.fx('cfxr4-falling-stars', W / 2, 90, 900, { hold: 1400 });
  }
  function update(dt, api) {
    runT += dt;
    if (ac && musicRun && ac.state === 'suspended' && runT - askT > 0.5) { askT = runT; wake(); }   // back from a pause
    advanceClock(dt);
    const ns = songT - lat;
    if (ns > nowS) nowS = ns;
    while (gen.t < nowS + 3.4) genBar();
    schedule(); syncMute();
    while (secI < sections.length && sections[secI].t <= nowS) onSection(sections[secI++]);
    while (beatI < beats.length && beats[beatI].t <= nowS) {
      const b = beats[beatI++];
      lastBeatT = b.t;
      if (b.cnt === 1) showBanner(A.t(L.ready), '', '#ffffff');
      else if (b.cnt > 1) { showBanner(String(5 - b.cnt), '', '#ffd23f'); }
    }
    if (beatI > 64) { beats.splice(0, beatI - 8); beatI = 8; }
    pulse = Math.exp(-Math.max(0, nowS - lastBeatT) * 7);

    for (const s of ['-1', '1']) flash[s] = Math.max(0, flash[s] - dt * 4);
    for (const p of pops) { p.t -= dt; p.y -= 40 * dt; }
    pops = pops.filter(p => p.t > 0);
    for (const s of slashes) s.t += dt;
    slashes = slashes.filter(s => s.t < s.max);
    if (banner && (banner.t -= dt) <= 0) banner = null;
    hero.swingT += dt; hero.spinT += dt; hero.hurt = Math.max(0, hero.hurt - dt);
    shake = Math.max(0, shake - dt * 30); hurtT = Math.max(0, hurtT - dt); inv = Math.max(0, inv - dt);

    if (dying > 0) {
      dying -= dt;
      if (dying <= 0) { dying = 0; api.end(); }
      return;
    }
    dblHint = 0;
    for (const n of notes) {
      if (n.fade > 0) { n.fade -= dt; continue; }
      if (n.done) continue;
      if (n.holding) {
        const end = n.t + n.dur;
        if (nowS >= end) {
          n.done = true; n.holding = false; stats.held++; combo++; bestCombo = Math.max(bestCombo, combo);
          mult = Math.min(multCap, 1 + Math.floor(combo / 10));
          api.addScore(8 * mult);
          pop(RX[n.side], LANE_Y - 110, A.t(L.held), '#7dffb2', 30);
          A.sfx('magic-wand-glitter', { vol: 0.3, max: 600 });
          A.fx('cfxr2-sparks-hit-omni', RX[n.side], LANE_Y, 150);
        } else if (!isHeld(n.side) && nowS < end - 0.09) {
          n.done = true; n.holding = false; n.fade = 0.35; n.miss = true; stats.drop++; combo = 0; mult = 1;
          pop(RX[n.side], LANE_Y - 78, A.t(L.drop), '#c9c3dd', 30);
          A.sfx('sfx-wood-thud-error', { vol: 0.35, max: 500 });
          damage(7);
        } else {
          holdAcc += dt * 18 * mult;
          if (holdAcc >= 1) { api.addScore(Math.floor(holdAcc)); holdAcc -= Math.floor(holdAcc); }
          if (Math.random() < dt * 30) parts.push({ x: RX[n.side] + rand(-20, 20), y: LANE_Y + rand(-20, 20), vx: rand(-60, 60), vy: rand(-160, -60), life: 0.4, max: 0.4, r: rand(3, 6), color: pick([COL[n.side], '#ffffff', '#ffd23f']) });
        }
        continue;
      }
      if (!n.judged && nowS - n.t > missW) missNote(n, 'late');
      if (!n.judged && n.dbl && n.t - nowS < 0.9) dblHint = 1;
    }
    notes = notes.filter(n => !n.done || n.fade > 0);
  }

  /* ---------------- drawing ---------------- */
  function onNotPlaying(st) {
    touchN['-1'] = touchN['1'] = 0; idMap = {};
    if (st === 'paused') { if (ac && ac.state === 'running') ac.suspend().catch(() => {}); waitT = 0; lastAC = null; }
    else if (musicRun) audioStop(0.05);
  }

  function drawBg(ctx, t, pz) {
    const v = sec % 4;
    const top = ['#2a0f5c', '#3d0b4a', '#0f1f52', '#41093a'][v], bot = ['#ff7eb3', '#ff9a5c', '#7d6bff', '#ff5c8a'][v];
    cel.sky(ctx, top, bot);
    for (const s of stars) {
      ctx.save(); ctx.globalAlpha = 0.4 + 0.4 * Math.sin(t * 2 + s.ph);
      cel.star(ctx, s.x, s.y, s.r * 2.2, s.r, 4, '#fff7c2', { line: 0, depth: 0 });
      ctx.restore();
    }
    // a striped synth sun behind the swordsman, breathing with the beat
    const sx = HERO_X, sy = 250, r = 118 + pz * 5;
    ctx.save();
    ctx.globalAlpha = 0.25 + pz * 0.2; ctx.fillStyle = '#ffe28a';
    ctx.beginPath(); ctx.arc(sx, sy, r + 26, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.clip();
    const g = ctx.createLinearGradient(0, sy - r, 0, sy + r);
    g.addColorStop(0, '#fff27a'); g.addColorStop(0.55, '#ffab4a'); g.addColorStop(1, '#ff4fa0');
    ctx.fillStyle = g; ctx.fillRect(sx - r, sy - r, 2 * r, 2 * r);
    ctx.fillStyle = bot;
    for (let i = 0; i < 7; i++) { const yy = sy + 8 + i * 17 + ((t * 18) % 17); ctx.fillRect(sx - r, yy, 2 * r, 2 + i * 1.3); }
    ctx.restore();
    ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.stroke();
    // far hills and two pagodas
    cel.poly(ctx, [[-20, 430], [-20, 330], [90, 300], [210, 340], [330, 310], [430, 350], [530, 320], [650, 345], [760, 300], [870, 330], [980, 310], [980, 430]], '#4a1f7a', { line: 5, depth: 0 });
    cel.poly(ctx, [[-20, 430], [-20, 370], [140, 350], [300, 380], [480, 360], [660, 382], [820, 352], [980, 372], [980, 430]], '#33155c', { line: 5, depth: 0 });
    for (const px of [118, 842]) drawPagoda(ctx, px, 372);
    // lantern string
    const sag = x => 92 + 44 * (1 - Math.pow((x - 480) / 500, 2));
    ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath();
    for (let x = -20; x <= 980; x += 20) x === -20 ? ctx.moveTo(x, sag(x)) : ctx.lineTo(x, sag(x));
    ctx.stroke(); ctx.restore();
    for (let i = 0; i < 9; i++) {
      const x = 60 + i * 105, y = sag(x);
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 2 + i) * 0.12 + (i % 2 ? 1 : -1) * pz * 0.12);
      const c = ['#ff4d5e', '#ffb02e', '#ffd23f'][i % 3];
      ctx.globalAlpha = 0.22 + pz * 0.3; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 30, 34, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 8); ctx.stroke();
      cel.ellipse(ctx, 0, 30, 17, 21, 0, c, { line: 4, depth: 5 });
      cel.rect(ctx, -9, 6, 18, 6, '#3a2a5e', { line: 3, depth: 0 }, 2);
      cel.rect(ctx, -9, 48, 18, 6, '#3a2a5e', { line: 3, depth: 0 }, 2);
      cel.gloss(ctx, -6, 22, 4, 7, 0.55);
      ctx.restore();
    }
    // spotlights
    ctx.save(); ctx.globalAlpha = 0.06 + pz * 0.06; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(150, -10); ctx.lineTo(260, -10); ctx.lineTo(540, FLOOR_Y); ctx.lineTo(380, FLOOR_Y); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(700, -10); ctx.lineTo(810, -10); ctx.lineTo(580, FLOOR_Y); ctx.lineTo(420, FLOOR_Y); ctx.closePath(); ctx.fill();
    ctx.restore();
    // the stage
    cel.rect(ctx, -20, FLOOR_Y - 10, W + 40, H - FLOOR_Y + 30, '#8a5236', { line: 6, depth: 0 });
    ctx.save(); ctx.strokeStyle = 'rgba(40,16,30,0.45)'; ctx.lineWidth = 3;
    for (let i = -6; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(HERO_X + i * 60, FLOOR_Y); ctx.lineTo(HERO_X + i * 150, H); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, FLOOR_Y + 40); ctx.lineTo(W, FLOOR_Y + 40); ctx.moveTo(0, FLOOR_Y + 82); ctx.lineTo(W, FLOOR_Y + 82); ctx.stroke();
    ctx.restore();
    cel.rect(ctx, -20, FLOOR_Y - 12, W + 40, 14, '#c47c4e', { line: 5, depth: 0 });
    for (const x of [92, 868]) drawSpeaker(ctx, x, FLOOR_Y - 12, pz);
  }
  function drawPagoda(ctx, x, y) {
    cel.rect(ctx, x - 22, y - 70, 44, 70, '#2a1048', { line: 4, depth: 0 });
    for (let i = 0; i < 3; i++) {
      const yy = y - 66 - i * 30, w = 64 - i * 12;
      cel.poly(ctx, [[x - w, yy], [x + w, yy], [x + w * 0.55, yy - 18], [x - w * 0.55, yy - 18]], '#5a2a8a', { line: 4, depth: 4 });
    }
    cel.rect(ctx, x - 3, y - 176, 6, 22, '#ffd23f', { line: 3, depth: 0 });
    ctx.save(); ctx.globalAlpha = 0.85; cel.rect(ctx, x - 7, y - 50, 14, 18, '#ffd36e', { line: 3, depth: 0 }, 3); ctx.restore();
  }
  function drawSpeaker(ctx, x, y, pz) {
    cel.rect(ctx, x - 52, y - 112, 104, 112, '#2b2452', { line: 5, depth: 8 }, 10);
    const k = 1 + pz * 0.12;
    cel.circle(ctx, x, y - 38, 28 * k, '#4a3f7a', { line: 4, depth: 5 });
    cel.circle(ctx, x, y - 38, 11 * k, '#1a1030', { line: 3, depth: 0 });
    cel.circle(ctx, x, y - 90, 12, '#4a3f7a', { line: 4, depth: 3 });
    cel.circle(ctx, x, y - 90, 4, COL[x < HERO_X ? -1 : 1], { line: 2, depth: 0 });
  }

  function drawLanes(ctx) {
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? -30 : RX[1], x1 = s < 0 ? RX[-1] : W + 30;
      cel.rect(ctx, x0, LANE_Y - 32, x1 - x0, 64, 'rgba(24,10,56,0.62)', { line: 4, depth: 0 }, 30);
      ctx.save(); ctx.globalAlpha = 0.5; ctx.strokeStyle = COL[s]; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x0 + 10, LANE_Y); ctx.lineTo(x1 - 10, LANE_Y); ctx.stroke(); ctx.restore();
      for (const b of beats) {
        const off = (b.t - nowS) * b.spd;
        if (off < 4 || off > 520) continue;
        const x = RX[s] + s * off;
        ctx.save(); ctx.globalAlpha = b.down ? 0.55 : 0.3; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = b.down ? 5 : 3;
        ctx.beginPath(); ctx.moveTo(x, LANE_Y - 24); ctx.lineTo(x, LANE_Y + 24); ctx.stroke(); ctx.restore();
      }
    }
  }
  function drawRings(ctx, pz) {
    for (const s of [-1, 1]) {
      const x = RX[s], y = LANE_Y, r = RING_R * (1 + pz * 0.07), f = flash[s];
      if (f > 0) { ctx.save(); ctx.globalAlpha = f * 0.55; ctx.fillStyle = COL[s]; ctx.beginPath(); ctx.arc(x, y, r + 18 * f, 0, TAU); ctx.fill(); ctx.restore(); }
      ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = '#120830'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
      ctx.save();
      ctx.lineWidth = 13; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      ctx.lineWidth = 7; ctx.strokeStyle = f > 0.3 ? '#ffffff' : COL[s]; ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(x, y, r - 12, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }
  function drawOrb(ctx, x, y, side, n, alpha) {
    const c = n.miss ? '#8d86a8' : n.gold ? '#ffd23f' : n.dbl ? '#ffffff' : COL[side];
    ctx.save(); ctx.globalAlpha = alpha;
    if (!n.miss) {
      ctx.save(); ctx.globalAlpha = alpha * (0.3 + pulse * 0.2); ctx.fillStyle = n.gold ? '#ffe680' : COL[side];
      ctx.beginPath(); ctx.arc(x, y, 38, 0, TAU); ctx.fill(); ctx.restore();
      for (let i = 1; i <= 3; i++) {   // motion trail
        ctx.save(); ctx.globalAlpha = alpha * (0.28 - i * 0.07); ctx.fillStyle = c;
        ctx.beginPath(); ctx.arc(x + side * i * 16, y, 24 - i * 4, 0, TAU); ctx.fill(); ctx.restore();
      }
    }
    if (n.dbl && !n.miss) cel.circle(ctx, x, y, 31, DEEP[side], { line: 5, depth: 0 });
    cel.circle(ctx, x, y, 25, c, { line: 5, depth: 6, shade: n.gold ? '#e09a00' : n.dbl ? '#d9d2ff' : DEEP[side] });
    if (n.gold) {
      cel.star(ctx, x, y, 13, 6, 5, '#fff6c2', { line: 3, depth: 0 });
    } else {
      // a chevron pointing at the swordsman
      const d = -side;
      cel.poly(ctx, [[x - d * 7, y - 11], [x + d * 8, y], [x - d * 7, y + 11], [x - d * 1, y]], n.dbl ? COL[side] : '#ffffff', { line: 3, depth: 0 });
    }
    cel.gloss(ctx, x - 9, y - 10, 6, 3.5, 0.7);
    ctx.restore();
  }
  function drawNotes(ctx) {
    for (const n of notes) {
      const s = n.side;
      const alpha = n.fade > 0 ? clamp(n.fade / 0.4, 0, 1) : 1;
      if (n.dur > 0) {
        const head = noteX(n), tail = RX[s] + s * Math.max(0, n.t + n.dur - nowS) * n.spd;
        const xa = Math.min(head, tail), xb = Math.max(head, tail);
        if (xb - xa > 2 && !(n.done && !n.miss)) {
          ctx.save(); ctx.globalAlpha = alpha;
          cel.rect(ctx, xa, LANE_Y - 15, xb - xa, 30, n.miss ? '#6d6788' : COL[s], { line: 4, depth: 4, shade: n.miss ? '#5a5474' : DEEP[s] }, 15);
          ctx.globalAlpha = alpha * 0.5; ctx.fillStyle = '#ffffff';
          for (let x = xa + 10 + ((nowS * 120) % 26); x < xb - 8; x += 26) ctx.fillRect(x, LANE_Y - 6, 8, 12);
          ctx.restore();
          if (!n.judged && Math.abs(head - RX[s]) < 380) cel.text(ctx, A.t(L.hold), (head + tail) / 2, LANE_Y - 40, 18, '#ffffff', { line: 4 });
        }
      }
      if (n.done && !n.miss) continue;
      const x = noteX(n);
      if (x < -40 || x > W + 40) continue;
      drawOrb(ctx, x, LANE_Y, s, n, alpha);
    }
  }
  function drawHero(ctx, t, pz, st) {
    const hurt = hero.hurt > 0, dead = st !== 'menu' && (dying > 0 || hp <= 0);
    const bob = pz * 3;
    ctx.save(); ctx.translate(HERO_X, FLOOR_Y - 8); ctx.scale(1.12, 1.12);
    ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = '#1a0830'; ctx.beginPath(); ctx.ellipse(0, 4, 70, 13, 0, 0, TAU); ctx.fill(); ctx.restore();
    if (inv > 0 && st === 'playing') {
      ctx.save(); ctx.globalAlpha = 0.3 + 0.2 * Math.sin(t * 20); ctx.fillStyle = '#7dffb2';
      ctx.beginPath(); ctx.ellipse(0, -100, 90, 120, 0, 0, TAU); ctx.fill(); ctx.restore();
    } else if (mult >= 3 && st === 'playing' && !dead) {   // combo aura
      ctx.save(); ctx.globalAlpha = 0.16 + pz * 0.16; ctx.fillStyle = mult >= 5 ? '#ffd23f' : '#b98cff';
      ctx.beginPath(); ctx.ellipse(0, -100, 84 + pz * 8, 116 + pz * 8, 0, 0, TAU); ctx.fill(); ctx.restore();
    }
    if (dead) { const k = clamp(1 - dying / 1.5, 0, 1); ctx.rotate(-hero.face * 1.2 * Math.min(1, k * 2.5)); }
    if (hurt) ctx.translate(rand(-3, 3), 0);
    // spin: squash the swordsman sideways like a turn
    const sp = hero.spinT < 0.3 ? hero.spinT / 0.3 : 1;
    const turn = sp < 1 ? Math.cos(sp * TAU) : 1;
    ctx.scale(hero.face * (sp < 1 ? (Math.abs(turn) < 0.25 ? 0.25 * Math.sign(turn || 1) : turn) : 1), 1);
    const gi = hurt ? '#ffc4c4' : '#fbf7ff';
    // legs + feet
    cel.line(ctx, -14, -46, -34, -6, '#3b3f8f', 16); cel.line(ctx, 14, -46, 34, -6, '#3b3f8f', 16);
    cel.ellipse(ctx, -38, -4, 15, 8, 0, '#24254f', { line: 4, depth: 0 }); cel.ellipse(ctx, 40, -4, 15, 8, 0, '#24254f', { line: 4, depth: 0 });
    // hakama + gi
    cel.poly(ctx, [[-26, -72 + bob], [26, -72 + bob], [38, -30], [-38, -30]], '#3b3f8f', { line: 5, depth: 6 });
    cel.poly(ctx, [[-25, -122 + bob], [25, -122 + bob], [29, -68 + bob], [-29, -68 + bob]], gi, { line: 5, depth: 6 });
    cel.rect(ctx, -31, -78 + bob, 62, 12, '#ff4d5e', { line: 4, depth: 3 }, 3);
    ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(-12, -122 + bob); ctx.lineTo(6, -84 + bob); ctx.moveTo(12, -122 + bob); ctx.lineTo(0, -103 + bob); ctx.stroke(); ctx.restore();
    // back arm
    cel.line(ctx, -20, -110 + bob, -34, -84 + bob, gi, 13);
    cel.circle(ctx, -35, -81 + bob, 7, '#ffd2a1', { line: 3, depth: 0 });
    // head
    const hy = -154 + bob;
    const tw = Math.sin(t * 9);
    cel.poly(ctx, [[-30, hy - 8], [-56, hy - 14 + tw * 5], [-50, hy - 2 + tw * 4]], '#ff4d5e', { line: 3, depth: 0 });
    cel.poly(ctx, [[-30, hy - 4], [-52, hy + 8 + tw * 4], [-42, hy + 12 + tw * 3]], '#ff4d5e', { line: 3, depth: 0 });
    cel.circle(ctx, 0, hy, 32, '#ffd2a1', { line: 5, depth: 6, shade: '#e8a878' });
    cel.poly(ctx, [[-33, hy - 2], [-34, hy - 26], [-22, hy - 22], [-16, hy - 42], [-4, hy - 28], [6, hy - 44], [14, hy - 28], [30, hy - 36], [34, hy - 8], [20, hy - 16], [-20, hy - 16]], '#2a1a4a', { line: 4, depth: 4 });
    cel.rect(ctx, -33, hy - 16, 66, 10, '#ff4d5e', { line: 3, depth: 2 }, 3);
    if (hurt || dead) {
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.beginPath();
      for (const ex of [8, 22]) { ctx.moveTo(ex - 5, hy - 2); ctx.lineTo(ex + 5, hy + 8); ctx.moveTo(ex + 5, hy - 2); ctx.lineTo(ex - 5, hy + 8); }
      ctx.stroke(); ctx.restore();
    } else {
      const focus = hero.swingT < 0.3;
      for (const ex of [8, 22]) {
        cel.ellipse(ctx, ex, hy + 3, 5.5, focus ? 5 : 7.5, 0, '#ffffff', { line: 3, depth: 0 });
        cel.circle(ctx, ex + 2, hy + 4, 3.2, INK, { line: 0, depth: 0 });
      }
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(2, hy - 8 + (focus ? 2 : 0)); ctx.lineTo(13, hy - 6); ctx.moveTo(17, hy - 6); ctx.lineTo(28, hy - 8 + (focus ? 2 : 0)); ctx.stroke(); ctx.restore();
    }
    ctx.save(); ctx.globalAlpha = 0.45; ctx.fillStyle = '#ff7a9a'; ctx.beginPath(); ctx.ellipse(26, hy + 14, 6, 3.5, 0, 0, TAU); ctx.fill(); ctx.restore();
    ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath();
    if (hero.swingT < 0.25) { ctx.moveTo(10, hy + 18); ctx.lineTo(22, hy + 17); } else ctx.arc(16, hy + 13, 6, 0.3, Math.PI - 0.6);
    ctx.stroke(); ctx.restore();
    // sword arm + katana
    let ang = -2.0 + Math.sin(t * 2.4) * 0.05;
    const sw = hero.swingT;
    if (dead) ang = 0.9;
    else if (hero.spinT < 0.3) ang = 0;
    else if (sw < 0.09) { const p = sw / 0.09; ang = -2.4 + 2.75 * (1 - Math.pow(1 - p, 3)); }
    else if (sw < 0.2) ang = 0.35;
    else if (sw < 0.42) ang = 0.35 + (-2.0 - 0.35) * ((sw - 0.2) / 0.22);
    ctx.save(); ctx.translate(14, -108 + bob); ctx.rotate(ang);
    cel.line(ctx, 0, 0, 30, 0, gi, 14);
    cel.rect(ctx, 30, -5, 26, 10, '#3a2a5e', { line: 3, depth: 0 }, 3);
    cel.circle(ctx, 36, 0, 8, '#ffd2a1', { line: 3, depth: 0 });
    cel.ellipse(ctx, 57, 0, 4, 11, 0, '#ffd23f', { line: 3, depth: 0 });
    cel.poly(ctx, [[60, -5], [150, -7], [168, 0], [150, 6], [60, 5]], '#eaf6ff', { line: 4, depth: 3, shade: '#9fc6e8' });
    ctx.save(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(66, -2); ctx.lineTo(146, -3); ctx.stroke(); ctx.restore();
    ctx.restore();
    ctx.restore();
  }
  function drawSlashes(ctx) {
    for (const s of slashes) {
      const k = s.t / s.max;
      for (const side of s.side ? [s.side] : [-1, 1]) {
        ctx.save(); ctx.translate(HERO_X + side * 14, FLOOR_Y - 116); ctx.scale(side, 1);
        ctx.globalAlpha = 1 - k;
        const a0 = -1.7 + k * 0.5, a1 = 0.55;
        ctx.lineCap = 'round';
        ctx.lineWidth = 22 * (1 - k) + 6; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(0, 0, 150, a0, a1); ctx.stroke();
        ctx.lineWidth = 14 * (1 - k) + 3; ctx.strokeStyle = s.side ? COL[side] : '#ffd23f'; ctx.stroke();
        ctx.lineWidth = 5 * (1 - k) + 1; ctx.strokeStyle = '#ffffff'; ctx.stroke();
        ctx.restore();
      }
    }
  }
  function drawHud(ctx, api) {
    // health bar, top right
    const x0 = 690, y0 = 22, w = 248, k = clamp(hp / maxHp, 0, 1);
    cel.rect(ctx, x0, y0, w, 34, '#2b2050', { line: 4, depth: 0 }, 17);
    if (k > 0) cel.rect(ctx, x0 + 4, y0 + 4, (w - 8) * k, 26, inv > 0 ? '#7dffb2' : k > 0.5 ? '#5de2a5' : k > 0.25 ? '#ffd23f' : '#ff5a6e', { line: 0, depth: 5 }, 13);
    if (hurtT > 0) { ctx.save(); ctx.globalAlpha = hurtT * 2; cel.rect(ctx, x0, y0, w, 34, 'rgba(255,90,110,0.55)', { line: 0, depth: 0 }, 17); ctx.restore(); }
    cel.text(ctx, api.t(L.hp), x0 + w / 2, y0 + 17, 17, '#ffffff', { line: 4 });
    drawHeart(ctx, x0 - 6, y0 + 17, 1.1, hurtT > 0 ? '#ffffff' : '#ff4d6d');
    for (let i = 0; i < winds0; i++) drawHeart(ctx, x0 + w - 14 - i * 26, y0 + 52, 0.55, i < winds ? '#7dffb2' : '#5a5474');
    cel.text(ctx, `${api.t(L.stage)} ${sec + 1} · ${bpmNow} BPM`, x0 + (winds0 ? w - 22 - winds0 * 26 : w), y0 + 52, 18, '#ffffff', { line: 4, align: 'right' });
    // combo + multiplier above the swordsman
    if (combo >= 2) {
      const s = 1 + pulse * 0.08;
      ctx.save(); ctx.translate(HERO_X, 150); ctx.scale(s, s);
      cel.text(ctx, String(combo), 0, 0, 54, mult >= 5 ? '#ffd23f' : '#ffffff');
      cel.text(ctx, api.t(L.combo), 0, 38, 20, '#ffd23f', { line: 4 });
      ctx.restore();
      if (mult > 1) {
        cel.circle(ctx, HERO_X + 82, 140, 26, '#ff5fa8', { line: 4, depth: 5 });
        cel.text(ctx, `×${mult}`, HERO_X + 82, 141, 24, '#ffffff', { line: 4 });
      }
    }
    if (banner) {
      const p = 1 - banner.t / banner.max, s = p < 0.15 ? 0.6 + p / 0.15 * 0.5 : p < 0.25 ? 1.1 - (p - 0.15) : 1;
      ctx.save(); ctx.globalAlpha = clamp(banner.t / 0.3, 0, 1); ctx.translate(HERO_X, 236); ctx.scale(s, s);
      cel.text(ctx, banner.text, 0, 0, 58, banner.color);
      if (banner.sub) cel.text(ctx, banner.sub, 0, 44, 26, '#ffffff');
      ctx.restore();
    } else if (dblHint) {
      ctx.save(); ctx.globalAlpha = 0.6 + 0.4 * Math.sin(api.time * 18);
      cel.text(ctx, api.t(L.both), HERO_X, 252, 28, '#ffffff');
      cel.text(ctx, api.t(api.pointer.type === 'mouse' ? L.spinM : L.spinT), HERO_X, 282, 17, '#ffd23f', { line: 4 });
      ctx.restore();
    }
    // first seconds: how to play
    if (runT < 7 || hits < 4) {
      const touch = api.pointer.type !== 'mouse';
      ctx.save(); ctx.globalAlpha = clamp((9 - runT) / 2, 0.45, 0.9);
      if (touch) {
        ctx.save(); ctx.globalAlpha *= 0.18; ctx.fillStyle = COL[-1]; ctx.fillRect(0, 0, HERO_X - CENTER, H);
        ctx.fillStyle = COL[1]; ctx.fillRect(HERO_X + CENTER, 0, W, H); ctx.restore();
      }
      cel.text(ctx, api.t(touch ? L.tapL : L.clickL), RX[-1] - 70, LANE_Y + 78, 24, COL[-1]);
      cel.text(ctx, api.t(touch ? L.tapR : L.clickR), RX[1] + 70, LANE_Y + 78, 24, COL[1]);
      ctx.restore();
    }
  }
  function drawHeart(ctx, x, y, s, c) {
    cel.shape(ctx, g => {
      g.moveTo(x, y + 12 * s);
      g.bezierCurveTo(x - 22 * s, y - 2 * s, x - 12 * s, y - 18 * s, x, y - 7 * s);
      g.bezierCurveTo(x + 12 * s, y - 18 * s, x + 22 * s, y - 2 * s, x, y + 12 * s);
      g.closePath();
    }, c, { line: 3.5, depth: 3 * s });
  }
  function drawPops(ctx) {
    for (const p of pops) {
      const k = p.t / p.max, s = k > 0.8 ? 1 + (k - 0.8) * 1.5 : 1;
      ctx.save(); ctx.globalAlpha = clamp(k * 2, 0, 1); ctx.translate(p.x, p.y); ctx.scale(s, s);
      cel.text(ctx, p.text, 0, 0, p.size, p.color);
      ctx.restore();
    }
  }
  function drawMenuDemo(ctx, t) {
    // two idle notes bobbing toward the rings, so the menu shows what the game looks like
    for (const s of [-1, 1]) {
      const ph = (t * 0.6 + (s > 0 ? 0.5 : 0)) % 1;
      const x = RX[s] + s * (1 - ph) * 300;
      drawOrb(ctx, x, LANE_Y, s, { side: s, gold: false, dbl: 0, miss: false }, clamp(ph * 4, 0, 1) * clamp((1 - ph) * 6, 0, 1));
    }
  }

  function draw(ctx, api) {
    const st = api.state;
    if (st !== 'playing') onNotPlaying(st);
    const t = performance.now() / 1000, fdt = clamp(t - lastDraw, 0, 0.05);
    lastDraw = t;
    const pz = st === 'menu' ? Math.exp(-((t * 100 / 60) % 1) * 7) : pulse;
    ctx.save();
    if (shake > 0 && st === 'playing') ctx.translate(rand(-shake, shake), rand(-shake, shake));
    drawBg(ctx, t, pz);
    drawLanes(ctx);
    drawRings(ctx, pz);
    if (st === 'menu') drawMenuDemo(ctx, t); else drawNotes(ctx);
    drawSlashes(ctx);
    drawHero(ctx, t, pz, st);
    cel.particles(ctx, parts, st === 'playing' ? fdt : 0);
    ctx.restore();
    drawPops(ctx);
    if (st !== 'menu') drawHud(ctx, api);
  }

  AG.create({
    id: 'rhythm',
    title: { en: 'Rhythm Sword', tr: 'Ritim Kılıcı' },
    help: {
      en: 'Glowing notes fly in from both sides to the beat of the song. Slash a side just as its note reaches the ring: PERFECT and GREAT build your combo multiplier, a MISS drains your health.\nWhite notes come in pairs: slash both sides at once. Long notes: keep holding until the tail ends. Gold notes pay coins.\nEvery stage the music gets faster. How long can you keep the rhythm?',
      tr: 'Parlayan notalar şarkının ritmiyle iki yandan uçarak gelir. Nota halkaya vardığı anda o tarafı kes: MÜKEMMEL ve HARİKA kombo çarpanını büyütür, ISKA canını azaltır.\nBeyaz notalar çift gelir: iki yanı aynı anda kes. Uzun notalarda kuyruk bitene kadar basılı tut. Altın notalar altın kazandırır.\nHer bölümde müzik hızlanır. Ritmi ne kadar tutabilirsin?'
    },
    controls: {
      en: 'Tap the left or right half of the screen to slash that side · Hold for long notes · Pairs: tap both halves (or tap the swordsman) · Mouse: click a side (right-click slashes right) · Keys: ← / A and → / D, Space for both',
      tr: 'O tarafı kesmek için ekranın sol ya da sağ yarısına dokun · Uzun notalarda basılı tut · Çiftler: iki yarıya birden dokun (ya da kılıç ustasına dokun) · Fare: bir tarafa tıkla (sağ tık sağı keser) · Tuşlar: ← / A ve → / D, ikisi için Boşluk'
    },
    coinRate: 0.011,
    mastery: 7000,
    upgrades: [
      { id: 'window', icon: '🎯', max: 4, cost: 30, name: { en: 'Steady Rhythm', tr: 'Sağlam Ritim' }, desc: { en: '+15% wider PERFECT and GREAT timing per level', tr: 'Seviye başına MÜKEMMEL ve HARİKA zamanlaması %15 daha geniş' } },
      { id: 'armor', icon: '❤️', max: 4, cost: 35, name: { en: 'Tough Spirit', tr: 'Sağlam Yürek' }, desc: { en: '+25 health and 10% less damage from misses per level', tr: 'Seviye başına +25 can ve ıskalarda %10 daha az hasar' } },
      { id: 'combo', icon: '👑', max: 4, cost: 45, name: { en: 'Combo Crown', tr: 'Kombo Tacı' }, desc: { en: 'The combo multiplier climbs one step higher per level (×4 up to ×8)', tr: 'Seviye başına kombo çarpanı bir basamak daha yükselir (×4\'ten ×8\'e)' } },
      { id: 'wind', icon: '💨', max: 2, cost: 80, grow: 2.2, name: { en: 'Second Wind', tr: 'İkinci Soluk' }, desc: { en: 'Each level: once per run, get back up with 60% health when you would fall', tr: 'Her seviye: turda bir kez, düşeceğin anda %60 canla yeniden kalk' } }
    ],
    init, reset, update, draw, down, up, keyDown
  });
})();
