/* Pocket Golf Madness / Cep Golfü Çılgınlığı
   Top-down mini golf, one stroke per hole. Drag back from anywhere and let go to flick the ball (the dotted guide
   shows where it will roll). Sink it to clear the hole; stop short or splash into water and you lose a ball (3 per run).
   Portals keep the ball's speed, conveyor belts carry it, bounce pads and bumpers kick it, windmills and sliding logs
   swat it, sand slows it and slopes push it. Twelve hand-built holes, then endless remixes of them.
   Physics run in fixed 1/120 s steps with speed-based sub-steps and circle-vs-capsule contacts, so a fast ball never
   tunnels and the aim preview (and the solver used by the tests) match the real roll exactly. */
(function () {
  const { W, H, cel, rand, clamp, lerp } = AG;
  const INK = AG.INK;

  /* ---------- constants ---------- */
  const FX0 = 44, FY0 = 98, FX1 = 916, FY1 = 568;    // inner edge of the wooden frame (the playable turf)
  const BR = 10, WR = 7, PORT_R = 20, STEP = 1 / 120;
  const VMAX = 1150, MAXPULL = 190, MINPULL = 16;
  const BELT_V = 360, SLOPE_A = 330;
  const DIRS = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
  const PORTAL_COL = [['#ff9f1c', '#3fa9ff'], ['#c77dff', '#5de2a5']];
  const TRICK = { bank: 25, mill: 30, slider: 30, bumper: 40, pad: 50, portal: 75 };

  const L = {
    hole: n => ({ en: `HOLE ${n}`, tr: `DELİK ${n}` }),
    remix: { en: 'REMIX', tr: 'KARIŞIK' },
    hio: { en: 'HOLE IN ONE!', tr: 'TEK VURUŞTA!' },
    trick: n => ({ en: `TRICK SHOT x${n}!`, tr: `HÜNERLİ ATIŞ x${n}!` }),
    streak: n => ({ en: `STREAK x${n}`, tr: `SERİ x${n}` }),
    splash: { en: 'SPLASH!', tr: 'SUYA DÜŞTÜ!' },
    short: { en: 'MISSED!', tr: 'KAÇTI!' },
    lost: { en: '-1 BALL', tr: '-1 TOP' },
    last: { en: 'LAST BALL!', tr: 'SON TOP!' },
    mull: { en: 'SECOND CHANCE!', tr: 'İKİNCİ ŞANS!' },
    mull2: { en: 'Free retry, no ball lost', tr: 'Bedava tekrar, top gitmedi' },
    retry: { en: 'TRY AGAIN', tr: 'TEKRAR DENE' },
    hintT: { en: 'Drag back anywhere, then let go!', tr: 'Herhangi bir yerden geri sürükle, sonra bırak!' },
    hintM: { en: 'Click, drag back anywhere, then let go!', tr: 'Tıkla, herhangi bir yerden geri sürükle, sonra bırak!' },
    hint2: { en: 'One stroke: sink it to clear the hole', tr: 'Tek vuruş: deliği geçmek için topu sok' },
    ghost: { en: 'last shot', tr: 'son atış' },
    names: {
      bank: { en: 'BANK', tr: 'BANT' }, mill: { en: 'WHACK', tr: 'ŞAK' }, slider: { en: 'BONK', tr: 'TAK' },
      bumper: { en: 'BUMPER', tr: 'TAMPON' }, pad: { en: 'BOUNCE', tr: 'SEKME' }, portal: { en: 'PORTAL', tr: 'PORTAL' }
    }
  };

  /* ---------- the twelve hand-built holes (960x600 game space, turf is x 44-916, y 98-568) ----------
     walls: wooden rails [x1,y1,x2,y2] · voids: off-course grass [x,y,w,h] · blocks: wooden boxes [x,y,w,h]
     bumps [x,y,r] · pads (bounce pads) [x1,y1,x2,y2] · portals [ax,ay,bx,by] · belts/slopes [x,y,w,h,dir]
     sand/water blobs [x,y,r] · mills [x,y,bladeLen,arms,rad/s] · sliders [x1,y1,x2,y2,dx,dy,period]
     route: the intended path (polylines); remixes keep new hazards off it. */
  const HOLES = [
    { n: { en: 'First Putt', tr: 'İlk Vuruş' }, tee: [200, 333], cup: [720, 333],
      voids: [[44, 98, 872, 92], [44, 476, 872, 92]], sand: [[560, 438, 38], [640, 228, 34]],
      stars: [[400, 333], [600, 300]], route: [[[200, 333], [720, 333]]] },
    { n: { en: 'Bank Shot', tr: 'Bant Atışı' }, tee: [210, 230], cup: [720, 230],
      walls: [[465, 98, 465, 380]], sand: [[630, 140, 38]],
      stars: [[462, 520], [330, 430]], route: [[[210, 230], [465, 556], [720, 230]]] },
    { n: { en: 'Bumper Garden', tr: 'Tampon Bahçesi' }, tee: [140, 333], cup: [820, 333],
      voids: [[44, 98, 90, 90], [826, 98, 90, 90], [44, 478, 90, 90], [826, 478, 90, 90]],
      bumps: [[480, 333, 32], [350, 252, 22], [350, 414, 22], [610, 252, 22], [610, 414, 22]],
      stars: [[480, 170], [480, 500]], route: [[[140, 333], [480, 110], [820, 333]], [[140, 333], [480, 556], [820, 333]]] },
    { n: { en: 'Sand Trap', tr: 'Kum Tuzağı' }, tee: [140, 480], cup: [770, 230],
      voids: [[44, 98, 200, 120]],
      sand: [[845, 250, 45], [800, 160, 40], [700, 150, 36], [460, 480, 55], [545, 505, 40], [300, 290, 50], [370, 240, 38], [690, 330, 40]],
      stars: [[455, 360], [640, 175]], route: [[[140, 480], [770, 230]]] },
    { n: { en: 'Portal Hop', tr: 'Portal Atlayışı' }, tee: [150, 450], cup: [835, 220],
      walls: [[690, 150, 880, 150], [880, 150, 880, 290], [880, 290, 690, 290], [690, 290, 690, 150], [300, 98, 300, 330]],
      portals: [[480, 450, 730, 220]], sand: [[780, 400, 50], [600, 180, 44]], bumps: [[480, 260, 24]],
      stars: [[330, 450], [620, 520]], route: [[[150, 450], [480, 450]], [[730, 220], [835, 220]]] },
    { n: { en: 'Conveyor Tour', tr: 'Yürüyen Bant Turu' }, tee: [130, 495], cup: [770, 174],
      walls: [[44, 420, 770, 420], [190, 250, 916, 250]],
      belts: [[790, 420, 116, 140, 'u'], [200, 262, 706, 146, 'l'], [56, 180, 134, 228, 'u'], [56, 110, 640, 128, 'r']],
      bumps: [[450, 455, 20]], stars: [[520, 335], [430, 174], [610, 520]],
      route: [[[130, 495], [848, 495], [848, 335], [123, 335], [123, 174], [770, 174]]] },
    { n: { en: 'Windmill Gate', tr: 'Yel Değirmeni Kapısı' }, tee: [280, 333], cup: [720, 333],
      walls: [[480, 98, 480, 286], [480, 380, 480, 568]], voids: [[44, 98, 100, 80], [44, 488, 100, 80]],
      mills: [[480, 238, 124, 2, 0.9]], sand: [[700, 470, 44]],
      stars: [[640, 200], [640, 466]], route: [[[280, 333], [720, 333]]] },
    { n: { en: 'Lake Shore', tr: 'Göl Kıyısı' }, tee: [150, 500], cup: [852, 200],
      water: [[450, 290, 85], [545, 320, 80], [625, 265, 62], [390, 372, 55]], pads: [[790, 560, 906, 444]],
      sand: [[760, 130, 40]], stars: [[700, 505], [852, 340]], route: [[[150, 500], [845, 505], [852, 200]]] },
    { n: { en: 'Pinball Bend', tr: 'Langırt Virajı' }, tee: [300, 170], cup: [560, 503],
      walls: [[44, 333, 720, 333]], voids: [[44, 98, 150, 470]], pads: [[800, 108, 906, 214], [906, 452, 800, 558]], bumps: [[440, 430, 22]],
      stars: [[600, 168], [852, 333], [700, 506]], route: [[[300, 170], [852, 170], [852, 506], [560, 503]]] },
    { n: { en: 'Hillside', tr: 'Yamaç' }, tee: [150, 480], cup: [800, 200],
      slopes: [[300, 98, 360, 470, 'd']], bumps: [[740, 320, 22]], sand: [[870, 135, 40], [690, 130, 34]],
      stars: [[480, 220], [480, 440]], route: [[[150, 480], [480, 230], [800, 200]]] },
    { n: { en: 'Gatekeeper', tr: 'Kapı Bekçisi' }, tee: [170, 180], cup: [760, 455],
      walls: [[300, 98, 300, 440], [620, 226, 620, 568]], portals: [[170, 480, 760, 160]],
      sliders: [[135, 330, 205, 330, 75, 0, 2.6], [728, 320, 792, 320, 85, 0, 2.2]],
      stars: [[460, 520], [460, 150], [170, 410]], route: [[[170, 180], [170, 480]], [[760, 160], [760, 455]]] },
    { n: { en: 'Total Madness', tr: 'Tam Çılgınlık' }, tee: [130, 500], cup: [830, 170],
      walls: [[540, 98, 540, 250], [250, 98, 250, 300]], water: [[470, 330, 62], [560, 360, 52], [300, 420, 34]],
      portals: [[420, 500, 600, 170]], mills: [[720, 250, 92, 3, -1.7]], pads: [[44, 210, 140, 98]],
      belts: [[640, 120, 200, 80, 'r']], sand: [[860, 330, 44]], bumps: [[200, 300, 22]],
      stars: [[700, 500], [380, 170], [760, 160]], route: [[[130, 500], [420, 500]], [[600, 170], [830, 170]]] }
  ];

  /* ---------- small helpers ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const clone = o => JSON.parse(JSON.stringify(o));
  function segDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1;
    const u = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
    return Math.hypot(px - x1 - dx * u, py - y1 - dy * u);
  }
  const inBlobs = (list, x, y, pad) => {
    for (const c of list) { const dx = x - c[0], dy = y - c[1], r = c[2] + pad; if (dx * dx + dy * dy < r * r) return true; }
    return false;
  };

  /* ---------- mirror + remix (holes 13+) ---------- */
  function mirror(sp, mx, my) {
    const X = x => mx ? FX0 + FX1 - x : x, Y = y => my ? FY0 + FY1 - y : y;
    const RX = (x, w) => mx ? FX0 + FX1 - x - w : x, RY = (y, h) => my ? FY0 + FY1 - y - h : y;
    const D = d => (mx && d === 'l') ? 'r' : (mx && d === 'r') ? 'l' : (my && d === 'u') ? 'd' : (my && d === 'd') ? 'u' : d;
    const s = clone(sp);
    const pt = p => [X(p[0]), Y(p[1])];
    s.tee = pt(s.tee); s.cup = pt(s.cup);
    const seg4 = a => [X(a[0]), Y(a[1]), X(a[2]), Y(a[3])];
    for (const k of ['walls', 'pads', 'portals']) if (s[k]) s[k] = s[k].map(seg4);
    for (const k of ['voids', 'blocks']) if (s[k]) s[k] = s[k].map(r => [RX(r[0], r[2]), RY(r[1], r[3]), r[2], r[3]]);
    for (const k of ['belts', 'slopes']) if (s[k]) s[k] = s[k].map(r => [RX(r[0], r[2]), RY(r[1], r[3]), r[2], r[3], D(r[4])]);
    for (const k of ['bumps', 'sand', 'water']) if (s[k]) s[k] = s[k].map(c => [X(c[0]), Y(c[1]), c[2]]);
    if (s.stars) s.stars = s.stars.map(pt);
    if (s.mills) s.mills = s.mills.map(m => [X(m[0]), Y(m[1]), m[2], m[3], (mx !== my) ? -m[4] : m[4]]);
    if (s.sliders) s.sliders = s.sliders.map(q => [X(q[0]), Y(q[1]), X(q[2]), Y(q[3]), mx ? -q[4] : q[4], my ? -q[5] : q[5], q[6]]);
    if (s.route) s.route = s.route.map(line => line.map(pt));
    return s;
  }

  function remixSpec(n, seed) {
    const rng = mulberry32(seed);
    const bi = 2 + Math.floor(rng() * 10);
    let sp = clone(HOLES[bi]);
    if (rng() < 0.5) sp = mirror(sp, true, false);
    if (rng() < 0.5) sp = mirror(sp, false, true);
    if (sp.mills) sp.mills.forEach(m => { m[4] *= 1.1 + rng() * 0.3; });
    if (sp.sliders) sp.sliders.forEach(q => { q[6] *= 0.75 + rng() * 0.15; });
    const h0 = build(sp);
    const routeSegs = [];
    for (const line of sp.route || []) for (let i = 1; i < line.length; i++) routeSegs.push([line[i - 1][0], line[i - 1][1], line[i][0], line[i][1]]);
    const added = [];
    const free = (x, y, r) => {
      if (x < FX0 + r + 18 || x > FX1 - r - 18 || y < FY0 + r + 18 || y > FY1 - r - 18) return false;
      if (Math.hypot(x - sp.tee[0], y - sp.tee[1]) < r + 60 || Math.hypot(x - sp.cup[0], y - sp.cup[1]) < r + 60) return false;
      for (const s of routeSegs) if (segDist(x, y, s[0], s[1], s[2], s[3]) < r + 36) return false;
      for (const s of h0.segs) if (segDist(x, y, s.x1, s.y1, s.x2, s.y2) < r + s.r + 22) return false;
      for (const v of (sp.voids || []).concat(sp.blocks || [])) if (x > v[0] - r && x < v[0] + v[2] + r && y > v[1] - r && y < v[1] + v[3] + r) return false;
      for (const z of h0.zones) if (x > z.x - r - 10 && x < z.x + z.w + r + 10 && y > z.y - r - 10 && y < z.y + z.h + r + 10) return false;
      for (const p of h0.portals) for (const e of [p.a, p.b]) if (Math.hypot(x - e.x, y - e.y) < r + PORT_R + 36) return false;
      for (const m of h0.mills) if (Math.hypot(x - m.x, y - m.y) < m.len + r + 14) return false;
      for (const q of h0.sliders) if (segDist(x, y, q.x1, q.y1, q.x2, q.y2) < Math.hypot(q.dx, q.dy) + r + 24) return false;
      for (const c of (sp.bumps || []).concat(sp.water || [], sp.sand || [], added)) if (Math.hypot(x - c[0], y - c[1]) < r + c[2] + 18) return false;
      for (const st of sp.stars || []) if (Math.hypot(x - st[0], y - st[1]) < r + 30) return false;
      return true;
    };
    const extras = Math.min(5, 1 + Math.floor((n - 13) / 3));
    for (let k = 0; k < extras; k++) {
      const kind = ['bump', 'sand', 'water', 'bump', 'water'][Math.floor(rng() * 5)];
      const r = kind === 'bump' ? 18 + rng() * 6 : kind === 'sand' ? 30 + rng() * 22 : 30 + rng() * 22;
      for (let tries = 0; tries < 80; tries++) {
        const x = FX0 + rng() * (FX1 - FX0), y = FY0 + rng() * (FY1 - FY0);
        if (!free(x, y, r)) continue;
        const c = [Math.round(x), Math.round(y), Math.round(r)];
        added.push(c);
        (sp[kind === 'bump' ? 'bumps' : kind] = sp[kind === 'bump' ? 'bumps' : kind] || []).push(c);
        break;
      }
    }
    // stars: one on the intended route (reachable), one somewhere risky
    sp.stars = [];
    if (routeSegs.length) {
      const s = routeSegs[Math.floor(rng() * routeSegs.length)], u = 0.3 + rng() * 0.4;
      sp.stars.push([Math.round(lerp(s[0], s[2], u)), Math.round(lerp(s[1], s[3], u))]);
    }
    for (let tries = 0; tries < 60; tries++) {
      const x = FX0 + 40 + rng() * (FX1 - FX0 - 80), y = FY0 + 40 + rng() * (FY1 - FY0 - 80);
      if (inBlobs(sp.water || [], x, y, 16) || !free(x, y, 6)) continue;
      sp.stars.push([Math.round(x), Math.round(y)]);
      break;
    }
    sp.remix = true; sp.base = bi;
    return sp;
  }

  /* ---------- building a hole's physics ---------- */
  function build(sp) {
    const h = {
      sp, segs: [], bumps: [], mills: [], sliders: [], zones: [], portals: [], pads: [],
      sand: sp.sand || [], water: sp.water || [], rails: [],
      tee: { x: sp.tee[0], y: sp.tee[1] }, cup: { x: sp.cup[0], y: sp.cup[1] },
      stars: (sp.stars || []).map(s => ({ x: s[0], y: s[1], got: false, t: 0 }))
    };
    const seg = (x1, y1, x2, y2, r, kind, ref) => {
      const m = r + BR + 2;
      h.segs.push({ x1, y1, x2, y2, dx: x2 - x1, dy: y2 - y1, l2: (x2 - x1) ** 2 + (y2 - y1) ** 2 || 1, r, kind, ref,
        minx: Math.min(x1, x2) - m, maxx: Math.max(x1, x2) + m, miny: Math.min(y1, y2) - m, maxy: Math.max(y1, y2) + m });
    };
    seg(FX0, FY0, FX1, FY0, 0, 'wall'); seg(FX1, FY0, FX1, FY1, 0, 'wall');
    seg(FX1, FY1, FX0, FY1, 0, 'wall'); seg(FX0, FY1, FX0, FY0, 0, 'wall');
    const onBorder = (x1, y1, x2, y2) => (x1 === x2 && (x1 <= FX0 || x1 >= FX1)) || (y1 === y2 && (y1 <= FY0 || y1 >= FY1));
    for (const w of sp.walls || []) { seg(w[0], w[1], w[2], w[3], WR, 'wall'); h.rails.push(w); }
    for (const r of (sp.voids || []).concat(sp.blocks || [])) {
      const [x, y, w, hh] = r;
      for (const e of [[x, y, x + w, y], [x + w, y, x + w, y + hh], [x + w, y + hh, x, y + hh], [x, y + hh, x, y]]) {
        if (onBorder(...e)) continue;
        seg(e[0], e[1], e[2], e[3], WR, 'wall');
        if ((sp.voids || []).includes(r)) h.rails.push(e);
      }
    }
    for (const p of sp.pads || []) { const o = { x1: p[0], y1: p[1], x2: p[2], y2: p[3], hit: 0 }; h.pads.push(o); seg(p[0], p[1], p[2], p[3], WR + 1, 'pad', o); }
    for (const b of sp.bumps || []) h.bumps.push({ x: b[0], y: b[1], r: b[2], hit: 0 });
    for (const m of sp.mills || []) h.mills.push({ x: m[0], y: m[1], len: m[2], arms: m[3], w: m[4], hub: 14 });
    for (const q of sp.sliders || []) h.sliders.push({ x1: q[0], y1: q[1], x2: q[2], y2: q[3], dx: q[4], dy: q[5], per: q[6], r: 9 });
    for (const z of sp.belts || []) h.zones.push({ x: z[0], y: z[1], w: z[2], h: z[3], ax: DIRS[z[4]][0], ay: DIRS[z[4]][1], belt: true });
    for (const z of sp.slopes || []) h.zones.push({ x: z[0], y: z[1], w: z[2], h: z[3], ax: DIRS[z[4]][0], ay: DIRS[z[4]][1], belt: false });
    (sp.portals || []).forEach((p, i) => h.portals.push({ a: { x: p[0], y: p[1] }, b: { x: p[2], y: p[3] }, c: PORTAL_COL[i % 2] }));
    return h;
  }

  /* ---------- physics: one fixed step (shared by the real roll, the aim preview and the solver) ---------- */
  const newBall = (x, y) => ({ x, y, vx: 0, vy: 0, lock: -1, rest: 0, age: 0, nb: 0, inSand: false });

  function hitPoint(b, qx, qy, rr, svx, svy, kind, e, ref, ev) {
    let nx = b.x - qx, ny = b.y - qy;
    const d2 = nx * nx + ny * ny;
    if (d2 >= rr * rr) return;
    let d = Math.sqrt(d2);
    if (d < 1e-4) { nx = -b.vx || 0; ny = -b.vy || -1; d = Math.hypot(nx, ny) || 1; }
    nx /= d; ny /= d;
    b.x = qx + nx * rr; b.y = qy + ny * rr;
    const rvx = b.vx - svx, rvy = b.vy - svy, vn = rvx * nx + rvy * ny;
    if (vn >= 0) return;
    let out = -vn * e;
    if (kind === 'pad') out = Math.max(out, 480);
    else if (kind === 'bumper') out = Math.max(out, 340);
    const tf = kind === 'wall' ? 0.95 : 1;
    const tx = (rvx - vn * nx) * tf, ty = (rvy - vn * ny) * tf;
    b.vx = svx + tx + nx * out; b.vy = svy + ty + ny * out;
    if (-vn > 40) { b.nb++; if (ev) ev(kind, qx, qy, -vn, ref); }
  }
  function segHit(b, x1, y1, x2, y2, r, svx, svy, kind, e, ref, ev) {
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1;
    let u = ((b.x - x1) * dx + (b.y - y1) * dy) / l2;
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    hitPoint(b, x1 + dx * u, y1 + dy * u, r + BR, svx, svy, kind, e, ref, ev);
  }
  function collide(b, h, t, ev) {
    for (const m of h.mills) {
      const dx = b.x - m.x, dy = b.y - m.y, reach = m.len + BR + 8;
      if (dx * dx + dy * dy > reach * reach) continue;
      hitPoint(b, m.x, m.y, m.hub + BR, 0, 0, 'mill', 0.7, m, ev);
      const a0 = m.w * t;
      for (let k = 0; k < m.arms; k++) {
        const a = a0 + k * Math.PI * 2 / m.arms, ex = Math.cos(a), ey = Math.sin(a);
        let s = (b.x - m.x) * ex + (b.y - m.y) * ey;
        s = s < 0 ? 0 : s > m.len ? m.len : s;
        const qx = m.x + ex * s, qy = m.y + ey * s;
        hitPoint(b, qx, qy, BR + 6, -m.w * (qy - m.y), m.w * (qx - m.x), 'mill', 0.75, m, ev);
      }
    }
    for (const q of h.sliders) {
      const om = Math.PI * 2 / q.per, ph = Math.sin(t * om), dv = Math.cos(t * om) * om;
      segHit(b, q.x1 + q.dx * ph, q.y1 + q.dy * ph, q.x2 + q.dx * ph, q.y2 + q.dy * ph, q.r, q.dx * dv, q.dy * dv, 'slider', 0.75, q, ev);
    }
    for (const c of h.bumps) hitPoint(b, c.x, c.y, c.r + BR, 0, 0, 'bumper', 1.1, c, ev);
    for (const s of h.segs) {
      if (b.x < s.minx || b.x > s.maxx || b.y < s.miny || b.y > s.maxy) continue;
      let u = ((b.x - s.x1) * s.dx + (b.y - s.y1) * s.dy) / s.l2;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      hitPoint(b, s.x1 + s.dx * u, s.y1 + s.dy * u, s.r + BR, 0, 0, s.kind, s.kind === 'pad' ? 1.5 : 0.78, s.ref, ev);
    }
  }
  function portals(b, h, ev) {
    for (let i = 0; i < h.portals.length; i++) {
      const p = h.portals[i];
      for (let e = 0; e < 2; e++) {
        const A = e ? p.b : p.a, B = e ? p.a : p.b, id = i * 2 + e;
        const dx = b.x - A.x, dy = b.y - A.y, d2 = dx * dx + dy * dy;
        if (b.lock === id) { if (d2 > (PORT_R + BR + 2) ** 2) b.lock = -1; continue; }
        if (b.lock < 0 && d2 < (PORT_R * 0.6) ** 2) {
          b.x = B.x; b.y = B.y; b.lock = i * 2 + (1 - e);
          if (ev) ev('portal', A.x, A.y, 0, p, B);
          return;
        }
      }
    }
  }
  /* returns 0 rolling, 1 sunk, 2 water, 3 stopped */
  function step(b, h, t, P, ev) {
    let vx = b.vx, vy = b.vy;
    const sand = h.sand.length > 0 && inBlobs(h.sand, b.x, b.y, 0);
    if (sand && !b.inSand && ev && vx * vx + vy * vy > 3600) ev('sand', b.x, b.y, 0);
    b.inSand = sand;
    let sp = Math.hypot(vx, vy);
    let fr = sand ? 600 + 3.6 * sp : 70 + 0.75 * sp;
    for (const z of h.zones) {
      if (b.x < z.x || b.x > z.x + z.w || b.y < z.y || b.y > z.y + z.h) continue;
      if (z.belt) {
        const al = vx * z.ax + vy * z.ay, acc = clamp((BELT_V - al) * 6, -1400, 1400) * STEP;
        vx += z.ax * acc; vy += z.ay * acc;
        if (z.ax) vy += (-(b.y - (z.y + z.h / 2)) * 12 - vy * 5) * STEP;
        else vx += (-(b.x - (z.x + z.w / 2)) * 12 - vx * 5) * STEP;
        fr = 0;
      } else { vx += z.ax * SLOPE_A * STEP; vy += z.ay * SLOPE_A * STEP; }
    }
    sp = Math.hypot(vx, vy);
    if (sp > 0 && fr > 0) { const ns = Math.max(0, sp - fr * STEP); vx *= ns / sp; vy *= ns / sp; }
    const cx = h.cup.x - b.x, cy = h.cup.y - b.y, dc = Math.hypot(cx, cy);
    if (dc < P.magR && dc > 0.5) { const a = (P.magR - dc) / P.magR * 1100 * STEP; vx += cx / dc * a; vy += cy / dc * a; }
    if (dc < P.cupR + 6 && dc > 0.5) { const a = 3000 * STEP; vx = (vx + cx / dc * a) * 0.985; vy = (vy + cy / dc * a) * 0.985; }
    b.vx = vx; b.vy = vy;
    sp = Math.hypot(vx, vy);
    const n = Math.min(40, Math.max(1, Math.ceil(sp * STEP / 2.5))), sdt = STEP / n;
    const sink2 = (P.cupR * 0.85) ** 2;
    for (let i = 1; i <= n; i++) {
      b.x += b.vx * sdt; b.y += b.vy * sdt;
      collide(b, h, t + sdt * i, ev);
      if (h.portals.length) portals(b, h, ev);
      if (h.water.length && inBlobs(h.water, b.x, b.y, -3)) return 2;
      const dx = b.x - h.cup.x, dy = b.y - h.cup.y;
      if (dx * dx + dy * dy < sink2 && b.vx * b.vx + b.vy * b.vy < P.sinkV * P.sinkV) return 1;
    }
    b.age += STEP;
    if (b.vx * b.vx + b.vy * b.vy < 49) { b.rest += STEP; if (b.rest > 0.3) return 3; } else b.rest = 0;
    if (b.age > 15) return 3;
    return 0;
  }

  /* ---------- shot helpers: preview path and the solver (used by the tests' bot) ---------- */
  function simShot(h, t0, vx, vy, P, maxT) {
    const b = newBall(h.tee.x, h.tee.y);
    b.vx = vx; b.vy = vy;
    let t = t0, best = 1e9;
    const steps = Math.round((maxT || 12) / STEP);
    for (let k = 0; k < steps; k++) {
      const r = step(b, h, t, P, null);
      t += STEP;
      if (r === 1) return { sunk: true, d: 0, t: t - t0 };
      if (r) return { sunk: false, d: best + (r === 2 ? 200 : 0), t: t - t0 };
      const d = Math.hypot(b.x - h.cup.x, b.y - h.cup.y);
      if (d < best) best = d;
    }
    return { sunk: false, d: best, t: t - t0 };
  }
  function solve(h, t0, P, o) {
    o = o || {};
    const da = o.da || 2, powers = [];
    for (let p = 0.18; p <= 1.0001; p += o.dp || 0.04) powers.push(p);
    const na = Math.round(360 / da), ok = new Set(), near = [];
    const shot = (ai, pi) => { const a = ai * da * Math.PI / 180, v = powers[pi] * VMAX; return simShot(h, t0, Math.cos(a) * v, Math.sin(a) * v, P); };
    for (let ai = 0; ai < na; ai++) for (let pi = 0; pi < powers.length; pi++) {
      const r = shot(ai, pi);
      if (r.sunk) ok.add(ai * 100 + pi); else near.push([r.d, ai, pi]);
    }
    let best = null, bestN = -1;
    for (const k of ok) {
      const ai = Math.floor(k / 100), pi = k % 100;
      let nb = 0;
      for (let a = -1; a <= 1; a++) for (let p = -1; p <= 1; p++) if (ok.has(((ai + a + na) % na) * 100 + pi + p)) nb++;
      if (nb > bestN) { bestN = nb; best = [ai, pi]; }
    }
    const res = { count: ok.size, total: na * powers.length };
    if (best) {
      const a = best[0] * da * Math.PI / 180;
      return Object.assign(res, { ok: true, ang: best[0] * da, p: powers[best[1]], vx: Math.cos(a) * powers[best[1]] * VMAX, vy: Math.sin(a) * powers[best[1]] * VMAX, nb: bestN });
    }
    near.sort((x, y) => x[0] - y[0]);
    const n0 = near[0];
    if (!n0) return Object.assign(res, { ok: false });
    const a = n0[1] * da * Math.PI / 180;
    return Object.assign(res, { ok: false, ang: n0[1] * da, p: powers[n0[2]], vx: Math.cos(a) * powers[n0[2]] * VMAX, vy: Math.sin(a) * powers[n0[2]] * VMAX, d: n0[0] });
  }

  /* ---------- game state ---------- */
  let A;
  let guideLvl = 0, cupLvl = 0, bonusK = 1, mullMax = 0;           // upgrades, read in reset()
  let P, hole, holeNum, ball, phase, phaseT, ht, accT, T, lives, mull, streak, runSeed;
  let aim, tricks, banks, pops, fx, banner, shake, trail, ghost, tries, sunkT, savedT, lostT, flagT, sndT, missWhy, introDur;
  let statHoles = 0, statSaves = 0, announce = false;

  const pop = (x, y, text, color, size, life) => pops.push({ x, y, text, color: color || '#fff', size: size || 24, t: life || 1, max: life || 1 });
  const say = (text, color, dur, sub) => { banner = { text, color: color || '#fff', t: dur || 1.4, dur: dur || 1.4, sub }; };

  function specFor(n) { return n <= HOLES.length ? HOLES[n - 1] : remixSpec(n, runSeed + n * 7919); }

  function loadHole(n) {
    holeNum = n;
    hole = build(specFor(n));
    hole.bg = null;
    tries = 0; ghost = null;
    startTry(true);
  }
  function startTry(first) {
    ball = newBall(hole.tee.x, hole.tee.y);
    phase = 'intro'; phaseT = 0; introDur = first ? 1.25 : 0.7;
    aim = null; tricks = []; banks = 0; trail = []; sunkT = 0;
    announce = first;
  }
  function announceHole() {
    announce = false;
    say(L.hole(holeNum), '#ffffff', 1.25, hole.sp.remix ? { en: `${L.remix.en} · ${hole.sp.n.en}`, tr: `${L.remix.tr} · ${hole.sp.n.tr}` } : hole.sp.n);
    A.sfx('trailer-woosh-quick', { vol: 0.3, max: 800 });
    A.sfx('sfx-page-turn', { vol: 0.3, max: 600 });
  }

  function init(api) {
    A = api;
    api.debug = () => ({
      phase, holeNum, lives, mull, ht, streak, tries, ball, P, statHoles, statSaves, MAXPULL, VMAX,
      solve: (lead, o) => solve(hole, ht + (lead || 0), P, o),
      holes: HOLES.length,
      goto: n => loadHole(n)               // tests only: jump to a hole
    });
  }

  function reset(api) {
    guideLvl = api.lvl('guide');
    cupLvl = api.lvl('cup');
    bonusK = 1 + 0.2 * api.lvl('bonus');
    mullMax = api.lvl('mulligan');
    P = { cupR: 18 + 3 * cupLvl, magR: cupLvl ? 36 + 14 * cupLvl : 0, sinkV: 560 + 50 * cupLvl };
    lives = 3; mull = mullMax; streak = 0; ht = 0; accT = 0; T = 0;
    pops = []; fx = []; banner = null; shake = 0; savedT = 0; lostT = 0; flagT = 0; sndT = {};
    statHoles = 0; statSaves = 0;
    runSeed = Math.floor(Math.random() * 1e9);
    loadHole(1);
  }

  /* ---------- input: drag back from anywhere, release to putt ---------- */
  function down(x, y, api) {
    if (phase !== 'aim' || api.time < 0.15) return;
    aim = { sx: x, sy: y, x, y, step: 0 };
  }
  function move(x, y, api) {
    if (!aim) return;
    aim.x = x; aim.y = y;
    const st = Math.floor(Math.min(1, pullLen() / MAXPULL) * 5);
    if (st > aim.step) api.sfx('sfx-ui-click-soft', { vol: 0.18, rate: 0.8 + st * 0.12, max: 200 });
    aim.step = st;
  }
  function up(x, y, api) {
    if (!aim) return;
    aim.x = x; aim.y = y;
    const l = pullLen();
    if (l < MINPULL || phase !== 'aim') { aim = null; return; }
    const v = shotVel();
    aim = null;
    shoot(v.vx, v.vy, api);
  }
  const pullLen = () => aim ? Math.hypot(aim.x - aim.sx, aim.y - aim.sy) : 0;
  function shotVel() {
    const dx = aim.sx - aim.x, dy = aim.sy - aim.y, l = Math.hypot(dx, dy) || 1;
    const p = Math.min(l, MAXPULL) / MAXPULL;
    return { vx: dx / l * p * VMAX, vy: dy / l * p * VMAX, p };
  }
  function shoot(vx, vy, api) {
    ball.vx = vx; ball.vy = vy;
    ghost = { x: hole.tee.x, y: hole.tee.y, vx, vy };
    phase = 'roll'; phaseT = 0;
    const p = Math.hypot(vx, vy) / VMAX;
    api.sfx('punch-hit', { vol: 0.25 + p * 0.3, rate: 1.5 - p * 0.3, max: 400 });
    if (p > 0.55) api.sfx('trailer-woosh-quick', { vol: 0.25 * p, max: 500 });
    api.fx('cfxr3-hit-light-a-air', ball.x, ball.y, 70 + p * 60);
    cel.burst(fx, ball.x, ball.y, 6 + Math.round(p * 8), ['#ffffff', '#c9f7a8'], { max: 120 + p * 160, rmax: 5 });
    if (p > 0.8) shake = Math.max(shake, 0.08);
  }

  /* ---------- events from the roll ---------- */
  function sound(name, o, gap) {
    if (T - (sndT[name] || -9) < (gap || 0.07)) return;
    sndT[name] = T; A.sfx(name, o);
  }
  function trick(kind, x, y) {
    if (kind === 'bank' || kind === 'mill' || kind === 'slider') { if (banks >= 3) return; banks++; }
    if (tricks.length >= 8) return;
    tricks.push(TRICK[kind]);
    pop(x, y - 18, `${A.t(L.names[kind])} +${TRICK[kind]}`, kind === 'portal' ? '#7df9ff' : kind === 'pad' || kind === 'bumper' ? '#ffd23f' : '#ffffff', 20, 0.9);
  }
  function onEvent(kind, x, y, pw, ref, B) {
    const vol = clamp(pw / 1000, 0.1, 0.5);
    if (kind === 'wall') {
      if (pw > 70) sound('sfx-axe-chop-wood', { vol: vol * 0.8, rate: 1.25 + Math.random() * 0.3, max: 260 });
      if (pw > 160) { cel.burst(fx, x, y, 5, ['#e8b27a', '#ffffff'], { max: 140, rmax: 4 }); trick('bank', x, y); }
      if (pw > 700) { A.fx('cfxr2-debris-wood-hit-lit', x, y, 90); shake = Math.max(shake, 0.06); }
    } else if (kind === 'mill' || kind === 'slider') {
      sound('punch-hit', { vol: vol + 0.1, rate: 0.9, max: 300 });
      A.fx('cfxr3-hit-misc-a', x, y, 90);
      shake = Math.max(shake, 0.1);
      trick(kind, x, y);
    } else if (kind === 'bumper') {
      ref.hit = 1;
      sound('crystal-ping-1', { vol: 0.35, rate: 0.9 + Math.random() * 0.5, max: 500 });
      A.fx('cfxr2-sparks-hit-omni', ref.x, ref.y, ref.r * 4);
      cel.burst(fx, ref.x, ref.y, 8, ['#ff5ab0', '#ffd23f', '#ffffff'], { max: 200 });
      shake = Math.max(shake, 0.07);
      trick('bumper', ref.x, ref.y - ref.r);
    } else if (kind === 'pad') {
      ref.hit = 1;
      sound('arrow-whoosh-twang', { vol: 0.4, rate: 1.1 + Math.random() * 0.2, max: 600 });
      A.fx('cfxr3-hit-light-b-air', x, y, 110);
      cel.burst(fx, x, y, 10, ['#ff5a5a', '#ffd23f', '#ffffff'], { max: 240 });
      shake = Math.max(shake, 0.08);
      trick('pad', x, y);
    } else if (kind === 'portal') {
      sound('magic-wand-glitter', { vol: 0.45, max: 700 });
      A.fx('cfxr-portal', x, y, 90);
      A.fx('cfxr-magic-poof', B.x, B.y, 110);
      cel.burst(fx, B.x, B.y, 12, [ref.c[0], ref.c[1], '#ffffff'], { max: 220 });
      trick('portal', B.x, B.y);
      trail = [];
    } else if (kind === 'sand') {
      sound('sfx-shovel-dig', { vol: 0.3, rate: 1.2, max: 400 }, 0.3);
      A.fx('cfxr2-ground-hit', x, y, 80);
      cel.burst(fx, x, y, 8, ['#f3d28b', '#d9b26a'], { max: 120, rmax: 5 });
    }
  }

  function sunk(api) {
    phase = 'sunk'; phaseT = 0; sunkT = 0.0001;
    streak++; statHoles++;
    const nt = tricks.length, tp = tricks.reduce((a, b) => a + b, 0);
    const base = 100 + 15 * (holeNum - 1);
    const sk = 1 + 0.25 * Math.min(streak - 1, 4);
    const pts = Math.round((base + tp) * bonusK * sk);
    api.addScore(pts);
    if (nt >= 3) api.addCoins(1);
    if (holeNum % 4 === 0) api.addCoins(2);
    const c = hole.cup;
    say(nt >= 2 ? L.trick(nt) : L.hio, '#ffd23f', 1.6, { en: `+${pts}` + (streak > 1 ? ` · ${L.streak(streak).en}` : ''), tr: `+${pts}` + (streak > 1 ? ` · ${L.streak(streak).tr}` : '') });
    pop(c.x, c.y - 70, `+${pts}`, '#ffd23f', 34, 1.4);
    api.sfx('film-glimmer-chime', { vol: 0.55 });
    api.sfx('rpg-item-jingle', { vol: 0.45, max: 1600 });
    if (nt >= 3) api.sfx('trailer-sparkle-flourish', { vol: 0.4, max: 1500 });
    api.fx('cfxr3-hit-magical-stars-rainbow', c.x, c.y, 200);
    api.fx('cfxr4-shiny-treasure-content', c.x, c.y - 30, 170, { delay: 200 });
    cel.burst(fx, c.x, c.y, 26, ['#ffd23f', '#ff5a8a', '#5de2a5', '#7df9ff', '#ffffff'], { max: 360 });
    flagT = 1; shake = Math.max(shake, 0.12);
  }
  function missed(why, api) {
    phase = 'miss'; phaseT = 0; missWhy = why; tries++;
    streak = 0;
    if (why === 'water') {
      api.sfx('splash-3', { vol: 0.55, max: 1200 });
      api.fx('cfxr-water-splash', ball.x, ball.y, 150);
      cel.burst(fx, ball.x, ball.y, 16, ['#3fa9ff', '#bfe8ff', '#ffffff'], { max: 260, g: 300 });
      shake = Math.max(shake, 0.18);
    } else {
      api.sfx('sfx-wood-thud-error', { vol: 0.45 });
      api.fx('cfxr-smoke-poof', ball.x, ball.y, 90);
    }
    if (mull > 0) {
      mull--; statSaves++; savedT = 1.6;
      say(L.mull, '#7df9ff', 1.5, L.mull2);
      api.sfx('sfx-shield-block', { vol: 0.55 });
      api.sfx('magic-chimes', { vol: 0.4, max: 1600 });
      api.fx('cfxr4-teleporter-rings-upwards-hdr-purple', hole.tee.x, hole.tee.y, 150);
      cel.burst(fx, hole.tee.x, hole.tee.y, 16, ['#7df9ff', '#c77dff', '#ffffff'], { max: 220 });
    } else {
      lives--; lostT = 1;
      say(why === 'water' ? L.splash : L.short, '#ff6b5e', 1.3, lives === 1 ? L.last : lives > 0 ? L.lost : null);
      api.sfx('sfx-player-hurt', { vol: 0.3, max: 600 });
    }
  }

  /* ---------- update ---------- */
  function update(dt, api) {
    T += dt; phaseT += dt;
    shake = Math.max(0, shake - dt); savedT = Math.max(0, savedT - dt); lostT = Math.max(0, lostT - dt); flagT = Math.max(0, flagT - dt * 1.2);
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    for (let i = pops.length - 1; i >= 0; i--) { pops[i].t -= dt; pops[i].y -= 34 * dt; if (pops[i].t <= 0) pops.splice(i, 1); }
    for (const c of hole.bumps) c.hit = Math.max(0, c.hit - dt * 4);
    for (const p of hole.pads) p.hit = Math.max(0, p.hit - dt * 4);
    for (const s of hole.stars) if (s.got) s.t += dt;
    if (aim && !api.pointer.down) aim = null;            // paused or lost focus mid-drag
    if (announce) announceHole();
    if (phase === 'intro' && phaseT >= introDur) { phase = 'aim'; phaseT = 0; }

    accT = Math.min(accT + dt, 0.1);
    while (accT >= STEP) {
      accT -= STEP;
      if (phase === 'roll') {
        const r = step(ball, hole, ht, P, onEvent);
        if (trail.length === 0 || Math.hypot(ball.x - trail[trail.length - 1][0], ball.y - trail[trail.length - 1][1]) > 6) {
          trail.push([ball.x, ball.y]); if (trail.length > 14) trail.shift();
        }
        for (const s of hole.stars) {
          if (s.got || Math.hypot(ball.x - s.x, ball.y - s.y) > 24) continue;
          s.got = true;
          api.addCoins(1); api.addScore(25);
          pop(s.x, s.y - 16, '+25 ★', '#ffd23f', 22, 1);
          api.sfx('item-pickup', { vol: 0.45 });
          api.fx('cfxr2-pickup-magic-star', s.x, s.y, 110);
          cel.burst(fx, s.x, s.y, 10, ['#ffd23f', '#ffffff'], { max: 200 });
        }
        if (r === 1) sunk(api);
        else if (r === 2) missed('water', api);
        else if (r === 3) missed('short', api);
      }
      ht += STEP;
    }
    if (phase === 'sunk') {
      sunkT += dt;
      if (phaseT > 1.7) loadHole(holeNum + 1);
    } else if (phase === 'miss' && phaseT > 1.35) {
      if (lives <= 0) { phase = 'over'; api.end(); }
      else { startTry(false); say(L.retry, '#ffffff', 0.8); }
    }
  }

  /* ---------- drawing: the static course is cached in an offscreen canvas per hole ---------- */
  function railPass(o, list, width, color, dx, dy) {
    o.strokeStyle = color; o.lineWidth = width; o.lineCap = 'round';
    o.beginPath();
    for (const w of list) { o.moveTo(w[0] + dx, w[1] + dy); o.lineTo(w[2] + dx, w[3] + dy); }
    o.stroke();
  }
  function blobPath(o, list, dx, dy, grow) {
    o.beginPath();
    for (const c of list) { o.moveTo(c[0] + dx + c[2] + grow, c[1] + dy); o.arc(c[0] + dx, c[1] + dy, c[2] + grow, 0, Math.PI * 2); }
  }
  function drawBlobs(o, list, base, dark, seed, sandy) {
    if (!list.length) return;
    blobPath(o, list, 0, 0, 0);
    o.lineWidth = 9; o.strokeStyle = INK; o.lineJoin = 'round'; o.stroke();
    o.fillStyle = dark; o.fill();
    o.save(); blobPath(o, list, 0, 0, 0); o.clip();
    blobPath(o, list, 5, 6, 0); o.fillStyle = base; o.fill();
    const rng = mulberry32(seed);
    if (sandy) {
      o.fillStyle = '#d6ad62';
      for (const c of list) for (let i = 0; i < c[2] / 3; i++) {
        const a = rng() * 6.28, r = rng() * c[2];
        o.beginPath(); o.arc(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, 1.6, 0, 6.28); o.fill();
      }
    } else {
      o.strokeStyle = 'rgba(255,255,255,0.35)'; o.lineWidth = 3; o.lineCap = 'round';
      for (const c of list) for (let i = 0; i < 3; i++) {
        const x = c[0] + (rng() - 0.5) * c[2], y = c[1] + (rng() - 0.5) * c[2];
        o.beginPath(); o.arc(x, y, 10 + rng() * 8, Math.PI * 1.15, Math.PI * 1.75); o.stroke();
      }
    }
    o.restore();
  }
  function makeBg(h) {
    const c = document.createElement('canvas');
    c.width = W * 2; c.height = H * 2;
    const o = c.getContext('2d');
    o.scale(2, 2);
    const rng = mulberry32(17 + holeNum * 31);
    // the park around the course
    o.fillStyle = '#3c9a43'; o.fillRect(0, 0, W, H);
    o.fillStyle = '#358a3c';
    for (let i = 0; i < 90; i++) { o.beginPath(); o.arc(rng() * W, rng() * H, 2 + rng() * 3, 0, 6.28); o.fill(); }
    for (let i = 0; i < 26; i++) {
      const x = rng() < 0.5 ? rng() * 30 : W - rng() * 30, y = 90 + rng() * 500;
      cel.circle(o, x, y, 16 + rng() * 14, '#2f7d36', { line: 4, depth: 5 });
    }
    for (let i = 0; i < 18; i++) {
      const x = rng() * W, y = rng() < 0.5 ? 70 + rng() * 6 : H - rng() * 10;
      cel.circle(o, x, y, 3, ['#ffffff', '#ffd23f', '#ff8fb3'][i % 3], { line: 2, depth: 0 });
    }
    // wooden frame
    cel.rect(o, 22, 76, 916, 514, '#c8843f', { line: 5, depth: 7, shade: '#9a5f2b' }, 20);
    o.strokeStyle = 'rgba(80,40,10,0.35)'; o.lineWidth = 2;
    for (let x = 90; x < 900; x += 110) { o.beginPath(); o.moveTo(x, 79); o.lineTo(x + 6, FY0 - 2); o.stroke(); o.beginPath(); o.moveTo(x + 40, FY1 + 2); o.lineTo(x + 34, 587); o.stroke(); }
    for (let y = 150; y < 560; y += 120) { o.beginPath(); o.moveTo(25, y); o.lineTo(FX0 - 2, y + 4); o.stroke(); o.beginPath(); o.moveTo(FX1 + 2, y + 30); o.lineTo(935, y + 26); o.stroke(); }
    // turf with mowing stripes
    o.save();
    o.beginPath(); o.rect(FX0, FY0, FX1 - FX0, FY1 - FY0); o.clip();
    o.fillStyle = '#74cc52'; o.fillRect(FX0, FY0, FX1 - FX0, FY1 - FY0);
    o.fillStyle = '#80d65d';
    for (let x = -600; x < W; x += 76) { o.beginPath(); o.moveTo(x, FY1); o.lineTo(x + 38, FY1); o.lineTo(x + 38 + 470, FY0); o.lineTo(x + 470, FY0); o.closePath(); o.fill(); }
    // off-course grass
    for (const v of h.sp.voids || []) {
      o.fillStyle = '#4aa548'; o.fillRect(v[0], v[1], v[2], v[3]);
      o.fillStyle = '#3f9443';
      for (let i = 0; i < v[2] * v[3] / 900; i++) { o.beginPath(); o.arc(v[0] + rng() * v[2], v[1] + rng() * v[3], 2 + rng() * 2, 0, 6.28); o.fill(); }
    }
    o.fillStyle = 'rgba(10,50,10,0.2)'; o.fillRect(FX0, FY0, FX1 - FX0, 9); o.fillRect(FX0, FY0, 9, FY1 - FY0);
    o.restore();
    o.lineWidth = 4; o.strokeStyle = INK; o.strokeRect(FX0, FY0, FX1 - FX0, FY1 - FY0);
    // slopes and belts (static parts; arrows and stripes move in draw)
    for (const z of h.zones) {
      if (z.belt) {
        cel.rect(o, z.x, z.y, z.w, z.h, '#5d6275', { line: 4, depth: 5, shade: '#454a5c' }, 8);
      } else {
        o.save(); o.fillStyle = 'rgba(20,80,20,0.16)'; o.fillRect(z.x, z.y, z.w, z.h);
        o.setLineDash([10, 10]); o.strokeStyle = 'rgba(255,255,255,0.45)'; o.lineWidth = 3; o.strokeRect(z.x + 2, z.y + 2, z.w - 4, z.h - 4); o.restore();
      }
    }
    drawBlobs(o, h.sand, '#f3d28b', '#c99d52', 5 + holeNum, true);
    drawBlobs(o, h.water, '#3fa9ff', '#1d6fc4', 9 + holeNum, false);
    // tee mat
    cel.rect(o, h.tee.x - 24, h.tee.y - 24, 48, 48, '#5bb73f', { line: 3, depth: 0 }, 10);
    cel.circle(o, h.tee.x - 15, h.tee.y - 15, 4, '#ffffff', { line: 2, depth: 0 });
    cel.circle(o, h.tee.x + 15, h.tee.y + 15, 4, '#ffffff', { line: 2, depth: 0 });
    // the cup
    const cx = h.cup.x, cy = h.cup.y;
    if (P.magR) { o.save(); o.setLineDash([6, 8]); o.strokeStyle = 'rgba(255,255,255,0.55)'; o.lineWidth = 3; o.beginPath(); o.arc(cx, cy, P.magR, 0, 6.28); o.stroke(); o.restore(); }
    cel.circle(o, cx, cy, P.cupR + 7, '#9be27a', { line: 0, depth: 0 });
    cel.circle(o, cx, cy, P.cupR, '#1a1030', { line: 3, depth: 0 });
    o.save(); o.beginPath(); o.arc(cx, cy, P.cupR, 0, 6.28); o.clip();
    o.fillStyle = '#3a2a55'; o.beginPath(); o.arc(cx + 5, cy + 6, P.cupR, 0, 6.28); o.fill(); o.restore();
    // wooden rails: shadows, then ink, then wood, then highlights, so joints merge cleanly
    railPass(o, h.rails, WR * 2 + 4, 'rgba(10,50,10,0.28)', 5, 6);
    railPass(o, h.rails, WR * 2 + 6, INK, 0, 0);
    railPass(o, h.rails, WR * 2, '#c8843f', 0, 0);
    railPass(o, h.rails, 3, '#f0bd84', -2, -2);
    for (const b of h.sp.blocks || []) {
      o.fillStyle = 'rgba(10,50,10,0.28)'; o.fillRect(b[0] + 6, b[1] + 7, b[2], b[3]);
      cel.rect(o, b[0], b[1], b[2], b[3], '#c8843f', { line: 4, depth: 7, shade: '#9a5f2b' }, 6);
      o.strokeStyle = 'rgba(80,40,10,0.4)'; o.lineWidth = 2;
      for (let y = b[1] + 14; y < b[1] + b[3] - 6; y += 14) { o.beginPath(); o.moveTo(b[0] + 5, y); o.lineTo(b[0] + b[2] - 5, y); o.stroke(); }
    }
    return c;
  }

  function chevrons(ctx, z, gap, speed, color, ink, size) {
    const along = z.ax ? z.w : z.h, across = z.ax ? z.h : z.w;
    const cols = Math.max(1, Math.round(across / 90));
    ctx.save();
    ctx.beginPath(); ctx.rect(z.x + 3, z.y + 3, z.w - 6, z.h - 6); ctx.clip();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const ux = z.ax, uy = z.ay, vx = -uy, vy = ux, cx = z.x + z.w / 2, cy = z.y + z.h / 2;
    const off = (T * speed) % gap;
    for (let s = -gap; s < along + gap; s += gap) {
      const a = s + off - along / 2;
      for (let k = 0; k < cols; k++) {
        const b = (k + 0.5) * across / cols - across / 2;
        const px = cx + ux * a + vx * b, py = cy + uy * a + vy * b;
        const pts = [[px - ux * size * 0.6 + vx * size, py - uy * size * 0.6 + vy * size], [px + ux * size * 0.4, py + uy * size * 0.4], [px - ux * size * 0.6 - vx * size, py - uy * size * 0.6 - vy * size]];
        for (const [w, c] of ink ? [[11, INK], [5, color]] : [[5, color]]) {
          ctx.strokeStyle = c; ctx.lineWidth = w;
          ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); ctx.lineTo(pts[2][0], pts[2][1]); ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
  function drawPortal(ctx, x, y, col, t) {
    ctx.save(); ctx.globalAlpha = 0.3; cel.circle(ctx, x, y, PORT_R + 12 + Math.sin(t * 4) * 3, col, { line: 0, depth: 0 }); ctx.restore();
    cel.circle(ctx, x, y, PORT_R + 6, col, { line: 4, depth: 4 });
    cel.circle(ctx, x, y, PORT_R - 3, '#1a1030', { line: 3, depth: 0 });
    ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = 3;
    for (let k = 0; k < 3; k++) {
      const a = t * 3 + k * 2.09;
      ctx.strokeStyle = k ? col : '#ffffff';
      ctx.beginPath(); ctx.arc(x, y, PORT_R - 9 - k * 3, a, a + 1.6); ctx.stroke();
    }
    ctx.restore();
  }
  function drawMill(ctx, m, t) {
    const a0 = m.w * t;
    for (const pass of [0, 1]) {
      for (let k = 0; k < m.arms; k++) {
        const a = a0 + k * Math.PI * 2 / m.arms, ex = Math.cos(a), ey = Math.sin(a), nx = -ey, ny = ex;
        const pts = [[m.x + nx * 7, m.y + ny * 7], [m.x + ex * m.len + nx * 7, m.y + ey * m.len + ny * 7], [m.x + ex * m.len - nx * 7, m.y + ey * m.len - ny * 7], [m.x - nx * 7, m.y - ny * 7]];
        if (pass === 0) {
          ctx.save(); ctx.globalAlpha = 0.22; ctx.translate(8, 10);
          cel.poly(ctx, pts, '#0a320a', { line: 0, depth: 0 }); ctx.restore();
        } else {
          cel.poly(ctx, pts, '#fff6e6', { line: 4, depth: 3, shade: '#e3d2b8' });
          ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(m.x + ex * m.len * 0.35, m.y + ey * m.len * 0.35); ctx.lineTo(m.x + ex * (m.len - 6), m.y + ey * (m.len - 6)); ctx.stroke();
        }
      }
    }
    cel.circle(ctx, m.x, m.y, m.hub + 4, '#c8843f', { line: 4, depth: 4, shade: '#9a5f2b' });
    cel.circle(ctx, m.x, m.y, 6, '#ff5a5a', { line: 3, depth: 0 });
  }
  function drawBall(ctx, x, y, s) {
    ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = '#0a320a';
    ctx.beginPath(); ctx.ellipse(x + 4, y + 6, BR * s, BR * s * 0.8, 0, 0, 6.28); ctx.fill(); ctx.restore();
    cel.circle(ctx, x, y, BR * s, '#ffffff', { line: 3, depth: 3 * s, shade: '#cfd6e6' });
    ctx.fillStyle = '#d5dcea';
    for (const [dx, dy] of [[2, 3], [-3, 2], [1, -2]]) { ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, 1.2 * s, 0, 6.28); ctx.fill(); }
    cel.gloss(ctx, x - 3 * s, y - 4 * s, 3 * s, 1.8 * s, 0.9);
  }
  function previewPath() {
    const v = shotVel();
    const b = newBall(hole.tee.x, hole.tee.y);
    b.vx = v.vx; b.vy = v.vy;
    const maxLen = [220, 340, 480, 640][guideLvl], maxB = guideLvl;
    const lines = [[[b.x, b.y]]];
    let len = 0, t = ht, after = -1, sunkAt = false;
    for (let k = 0; k < 900; k++) {
      const px = b.x, py = b.y, nb = b.nb;
      const r = step(b, hole, t, P, null);
      t += STEP;
      const d = Math.hypot(b.x - px, b.y - py);
      if (d > 30) lines.push([[b.x, b.y]]); else { len += d; lines[lines.length - 1].push([b.x, b.y]); }
      if (r === 1) { sunkAt = true; break; }
      if (r) break;
      if (b.nb > nb && b.nb > maxB && after < 0) after = 10;
      if (after >= 0 && --after <= 0) break;
      if (len > maxLen) break;
    }
    return { lines, sunk: sunkAt, p: v.p };
  }
  function drawAim(ctx, api) {
    const v = shotVel(), pr = previewPath();
    // dotted preview
    ctx.save();
    let acc = 0;
    const total = pr.lines.reduce((s, l) => s + l.length, 0);
    let idx = 0;
    for (const line of pr.lines) {
      for (let i = 1; i < line.length; i++, idx++) {
        acc += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
        if (acc < 16) continue;
        acc = 0;
        const k = 1 - idx / Math.max(1, total);
        ctx.globalAlpha = 0.35 + 0.65 * k;
        cel.circle(ctx, line[i][0], line[i][1], 3 + 2 * k, '#ffffff', { line: 2, depth: 0 });
      }
    }
    ctx.restore();
    if (pr.sunk) {
      ctx.save(); ctx.globalAlpha = 0.6 + Math.sin(T * 10) * 0.3;
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(hole.cup.x, hole.cup.y, P.cupR + 9, 0, 6.28); ctx.stroke(); ctx.restore();
    }
    // power ring around the ball
    const col = AG.mixHex('#5de2a5', '#ff5a5a', v.p);
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(ball.x, ball.y, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * v.p); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(ball.x, ball.y, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * v.p); ctx.stroke();
    ctx.restore();
    cel.text(ctx, `${Math.round(v.p * 100)}%`, ball.x, ball.y - 42, 18, col, { line: 4 });
    // the drag itself: where the finger went down and where it is now
    const touch = api.pointer.type !== 'mouse';
    ctx.save(); ctx.globalAlpha = 0.55;
    ctx.setLineDash([6, 8]); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(aim.sx, aim.sy); ctx.lineTo(aim.x, aim.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(aim.sx, aim.sy, touch ? 30 : 16, 0, 6.28); ctx.stroke();
    ctx.restore();
  }

  function draw(ctx, api) {
    if (!hole.bg) hole.bg = makeBg(hole);
    ctx.save();
    if (shake > 0) ctx.translate(rand(-1, 1) * shake * 40, rand(-1, 1) * shake * 40);
    ctx.drawImage(hole.bg, 0, 0, W, H);
    const t = ht;
    for (const z of hole.zones) {
      if (z.belt) chevrons(ctx, z, 34, BELT_V * 0.35, '#ffd23f', true, 9);
      else chevrons(ctx, z, 70, 40, 'rgba(255,255,255,0.55)', false, 14);
    }
    // water glints
    if (hole.water.length) {
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      hole.water.forEach((c, i) => {
        const x = c[0] + Math.sin(T * 0.8 + i) * c[2] * 0.3, y = c[1] + Math.cos(T * 0.6 + i * 2) * c[2] * 0.25;
        ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.lineTo(x + 8, y); ctx.stroke();
      });
      ctx.restore();
    }
    for (const p of hole.portals) { drawPortal(ctx, p.a.x, p.a.y, p.c[0], T); drawPortal(ctx, p.b.x, p.b.y, p.c[1], -T); }
    for (const s of hole.stars) {
      if (s.got && s.t > 0.4) continue;
      const k = s.got ? 1 + s.t * 4 : 1, bob = Math.sin(T * 3 + s.x) * 3;
      ctx.save(); if (s.got) ctx.globalAlpha = 1 - s.t / 0.4;
      cel.star(ctx, s.x, s.y + bob, 14 * k, 6.5 * k, 5, '#ffd23f', { line: 3, depth: 3, shade: '#e0a400' }, T * 1.5);
      ctx.restore();
    }
    // bounce pads
    for (const p of hole.pads) {
      const dx = p.x2 - p.x1, dy = p.y2 - p.y1, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l, j = Math.sin(p.hit * 12) * p.hit * 5;
      const x1 = p.x1 + nx * j, y1 = p.y1 + ny * j, x2 = p.x2 + nx * j, y2 = p.y2 + ny * j;
      ctx.save(); ctx.lineCap = 'round';
      ctx.strokeStyle = INK; ctx.lineWidth = 2 * (WR + 1) + 7; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 2 * (WR + 1); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.setLineDash([10, 12]); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2 * (WR + 1) - 6; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.restore();
    }
    for (const c of hole.bumps) {
      const r = c.r * (1 + c.hit * 0.25);
      cel.circle(ctx, c.x, c.y, r, '#ff5ab0', { line: 4, depth: 5, shade: '#d13d8c' });
      cel.circle(ctx, c.x, c.y, r * 0.58, '#ffffff', { line: 3, depth: 0 });
      cel.star(ctx, c.x, c.y, r * 0.42, r * 0.2, 5, c.hit > 0.1 ? '#ffffff' : '#ffd23f', { line: 2, depth: 0 }, T);
    }
    for (const q of hole.sliders) {
      const ph = Math.sin(t * Math.PI * 2 / q.per), ox = q.dx * ph, oy = q.dy * ph;
      ctx.save(); ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(10,50,10,0.25)'; ctx.lineWidth = q.r * 2 + 4; ctx.beginPath(); ctx.moveTo(q.x1 + ox + 6, q.y1 + oy + 7); ctx.lineTo(q.x2 + ox + 6, q.y2 + oy + 7); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = q.r * 2 + 6; ctx.beginPath(); ctx.moveTo(q.x1 + ox, q.y1 + oy); ctx.lineTo(q.x2 + ox, q.y2 + oy); ctx.stroke();
      ctx.strokeStyle = '#a0612e'; ctx.lineWidth = q.r * 2; ctx.beginPath(); ctx.moveTo(q.x1 + ox, q.y1 + oy); ctx.lineTo(q.x2 + ox, q.y2 + oy); ctx.stroke();
      ctx.strokeStyle = '#d99a5c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(q.x1 + ox + 4, q.y1 + oy - 3); ctx.lineTo(q.x2 + ox - 4, q.y2 + oy - 3); ctx.stroke();
      ctx.restore();
      cel.circle(ctx, q.x1 + ox, q.y1 + oy, q.r - 2, '#e8b27a', { line: 3, depth: 0 });
      cel.circle(ctx, q.x2 + ox, q.y2 + oy, q.r - 2, '#e8b27a', { line: 3, depth: 0 });
    }
    // last shot ghost after a miss
    if (ghost && tries > 0 && (phase === 'aim' || phase === 'intro')) {
      const l = Math.hypot(ghost.vx, ghost.vy) || 1, len = 40 + l / VMAX * 120;
      ctx.save(); ctx.globalAlpha = 0.45; ctx.setLineDash([4, 8]); ctx.strokeStyle = '#1a1030'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ghost.x, ghost.y); ctx.lineTo(ghost.x + ghost.vx / l * len, ghost.y + ghost.vy / l * len); ctx.stroke(); ctx.restore();
      cel.text(ctx, api.t(L.ghost), ghost.x + ghost.vx / l * (len + 26), ghost.y + ghost.vy / l * (len + 26), 14, '#ffffff', { line: 3 });
    }
    // ball
    if (!(phase === 'miss' && missWhy === 'water')) {
      if (phase === 'roll') {
        trail.forEach((p, i) => { ctx.save(); ctx.globalAlpha = (i / trail.length) * 0.35; cel.circle(ctx, p[0], p[1], BR * (0.4 + 0.6 * i / trail.length), '#ffffff', { line: 0, depth: 0 }); ctx.restore(); });
      }
      if (phase === 'sunk') {
        const k = clamp(sunkT / 0.3, 0, 1);
        if (k < 1) drawBall(ctx, lerp(ball.x, hole.cup.x, k), lerp(ball.y, hole.cup.y, k), 1 - k * 0.7);
      } else if (phase === 'intro') {
        const k = clamp(phaseT / 0.35, 0, 1);
        drawBall(ctx, ball.x, ball.y - (1 - k) * 40, 0.6 + 0.4 * k);
      } else {
        if (phase === 'aim' && !aim) {          // a pulsing halo so the small ball reads on a phone screen
          ctx.save(); ctx.globalAlpha = 0.45 + Math.sin(T * 5) * 0.25; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(ball.x, ball.y, 19 + Math.sin(T * 5) * 3, 0, 6.28); ctx.stroke(); ctx.restore();
        }
        drawBall(ctx, ball.x, ball.y, 1);
      }
    }
    for (const m of hole.mills) drawMill(ctx, m, t);
    // flag
    {
      const cx = hole.cup.x + 2, cy = hole.cup.y, lift = flagT > 0 ? Math.sin((1 - flagT) * Math.PI) * 26 : 0, top = cy - 64 - lift, wave = Math.sin(T * 5) * 5;
      ctx.save(); ctx.globalAlpha = 0.25; ctx.strokeStyle = '#0a320a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 34, cy + 14); ctx.stroke(); ctx.restore();
      cel.line(ctx, cx, cy - lift * 0.3, cx, top, '#ffffff', 3);
      cel.poly(ctx, [[cx, top], [cx + 36, top + 9 + wave], [cx, top + 20]], '#ff4d6d', { line: 3, depth: 3, shade: '#d0304f' });
    }
    if (aim && phase === 'aim') drawAim(ctx, api);
    cel.particles(ctx, fx, 1 / 60);
    for (const p of pops) {
      ctx.save(); ctx.globalAlpha = clamp(p.t / p.max * 2, 0, 1);
      cel.text(ctx, p.text, p.x, p.y, p.size, p.color, { line: Math.max(3, p.size * 0.18) });
      ctx.restore();
    }
    ctx.restore();

    if (api.state === 'menu') return;
    // HUD: hole badge, balls left, second chances
    cel.rect(ctx, W / 2 - 100, 14, 200, 50, '#ffffff', { line: 4, depth: 5 }, 25);
    cel.text(ctx, api.t(L.hole(holeNum)), W / 2, 40, 28, hole.sp.remix ? '#c77dff' : '#2f9e44');
    const lx = W - 36;
    for (let i = 0; i < 3; i++) {
      const x = lx - i * 38, alive = i < lives, pulse = (!alive && i === lives && lostT > 0) ? 1 + lostT * 0.6 : 1;
      if (alive || pulse > 1) {
        ctx.save(); ctx.globalAlpha = alive ? 1 : lostT;
        cel.circle(ctx, x, 39, 14 * pulse, '#ffffff', { line: 4, depth: 4, shade: '#cfd6e6' });
        ctx.restore();
      } else {
        cel.circle(ctx, x, 39, 12, '#4c7a4c', { line: 3, depth: 0 });
        ctx.save(); ctx.strokeStyle = '#ff6b5e'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - 6, 33); ctx.lineTo(x + 6, 45); ctx.moveTo(x + 6, 33); ctx.lineTo(x - 6, 45); ctx.stroke(); ctx.restore();
      }
    }
    if (mullMax > 0) {
      const x = lx - 3 * 38 - 34, k = 1 + savedT * 0.3;
      ctx.save(); ctx.translate(x, 39); ctx.scale(k, k);
      cel.circle(ctx, 0, 0, 17, mull > 0 ? '#7df9ff' : '#9aa6b5', { line: 4, depth: 4 });
      ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, 8, -0.4, Math.PI * 1.45); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(7, -9); ctx.lineTo(8, -2); ctx.lineTo(1, -3); ctx.stroke();
      ctx.restore();
      cel.text(ctx, `×${mull}`, x - 34, 40, 20, '#ffffff', { line: 4 });
    }
    // first-hole hint
    if (holeNum === 1 && tries === 0 && phase === 'aim' && !aim) {
      const k = (T % 1.6) / 1.2, e = clamp(k, 0, 1), sx = hole.tee.x + 150, sy = hole.tee.y + 60;
      ctx.save(); ctx.globalAlpha = k > 1 ? 0 : 0.9;
      cel.circle(ctx, sx - e * 90, sy + e * 20, 16, '#ffffff', { line: 4, depth: 0 });
      ctx.restore();
      cel.text(ctx, api.t(api.pointer.type === 'mouse' ? L.hintM : L.hintT), W / 2, 150 + Math.sin(T * 4) * 3, 26, '#ffffff');
      cel.text(ctx, api.t(L.hint2), W / 2, 520, 20, '#ffffff', { line: 4 });
    }
    if (banner) {
      const k = banner.t / banner.dur, sc = k > 0.85 ? 1 + (k - 0.85) * 3 : 1;
      ctx.save(); ctx.globalAlpha = clamp(banner.t * 3, 0, 1); ctx.translate(W / 2, 250); ctx.scale(sc, sc);
      cel.text(ctx, api.t(banner.text), 0, 0, 54, banner.color);
      if (banner.sub) cel.text(ctx, api.t(banner.sub), 0, 50, 26, '#ffffff', { line: 5 });
      ctx.restore();
    }
  }

  AG.create({
    id: 'golf',
    title: { en: 'Pocket Golf Madness', tr: 'Cep Golfü Çılgınlığı' },
    help: {
      en: 'One stroke per hole! Drag back from anywhere and let go to flick the ball, then watch it roll.\nSink it to clear the hole. Stop short or splash into water and you lose a ball; you get three per run.\nPortals, bounce pads, bumpers and bank shots add trick bonuses, stars pay coins, and after hole 12 the courses remix forever.',
      tr: 'Her deliğe tek vuruş! Herhangi bir yerden geri sürükle ve bırak, top fırlasın; sonra yuvarlanışını izle.\nTopu deliğe sokarsan delik geçilir. Kısa kalırsan ya da suya düşersen bir top kaybedersin; her turda üç topun var.\nPortallar, sekme pedleri, tamponlar ve bant atışları hüner bonusu verir, yıldızlar altın kazandırır ve 12. delikten sonra parkurlar sonsuza dek karışır.'
    },
    controls: {
      en: 'Drag back anywhere with a finger or the mouse and release to putt · the dotted line shows the roll',
      tr: 'Parmağınla ya da fareyle herhangi bir yerden geri sürükle, vurmak için bırak · noktalı çizgi yolu gösterir'
    },
    ambient: ['forest-birds', 0.1],
    coinRate: 0.015, mastery: 8000,
    upgrades: [
      { id: 'guide', icon: '🔭', max: 3, cost: 40, name: { en: 'Long Sight', tr: 'Uzak Görüş' }, desc: { en: 'Longer aim line that shows one more bounce per level', tr: 'Seviye başına bir sekme daha gösteren daha uzun nişan çizgisi' } },
      { id: 'cup', icon: '⛳', max: 4, cost: 30, name: { en: 'Big Cup', tr: 'Geniş Delik' }, desc: { en: 'Wider cup with a magnet pull; faster balls still drop in', tr: 'Mıknatıslı, daha geniş delik; hızlı toplar da içeri düşer' } },
      { id: 'bonus', icon: '💎', max: 5, cost: 35, name: { en: 'Trick Pro', tr: 'Hüner Ustası' }, desc: { en: '+20% hole and trick points per level', tr: 'Seviye başına +%20 delik ve hüner puanı' } },
      { id: 'mulligan', icon: '🔁', max: 2, cost: 80, grow: 2.2, name: { en: 'Mulligan', tr: 'İkinci Şans' }, desc: { en: 'A missed shot replays for free, once per level each run', tr: 'Kaçan bir atış bedavaya tekrarlanır, her turda seviye başına bir kez' } }
    ],
    dev: { HOLES, build, solve, simShot, remixSpec, mirror, step, newBall },
    init, reset, update, draw, down, move, up
  });
})();
