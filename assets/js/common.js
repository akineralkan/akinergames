/* AkinerGames shared game shell + cel-shade drawing kit.
   Classic script (no modules) so every page also works straight from file://. */
(function () {
  'use strict';

  const W = 960, H = 600, INK = '#1a1030';
  const FONT = '"Luckiest Guy", "Trebuchet MS", Impact, sans-serif';
  const LANG_KEY = 'ag-lang', MUTE_KEY = 'ag-mute';
  let lang = localStorage.getItem(LANG_KEY) ||
    ((navigator.language || 'en').toLowerCase().indexOf('tr') === 0 ? 'tr' : 'en');
  // assets/ folder, found from this script's own URL so every page (hub or game) resolves it the same way
  const ASSETS = new URL('../', document.currentScript ? document.currentScript.src : location.href).href;

  // The cartoon VFX library (assets/vfx/vfx.js, window.AGVFX) loads in the background.
  if (!window.AGVFX) {
    const s = document.createElement('script');
    s.src = ASSETS + 'vfx/vfx.js';
    document.head.appendChild(s);
  }

  const UI = {
    en: {
      play: 'Play', resume: 'Resume', again: 'Play again', paused: 'Paused', over: 'Game over',
      score: 'Score', best: 'Best', newBest: 'New best score!', pressStart: 'Click, tap or press Space to start',
      home: 'All games', pauseHint: 'Tap ⏸ or press Esc / P to pause', rotate: '📱↻ Turn your phone sideways for a bigger game', fullscreen: 'Full screen', langBtn: 'TÜRKÇE', controls: 'Controls',
      shop: 'Upgrades', board: 'Leaderboard', back: 'Back', coins: 'Coins', mastery: 'Mastery', lv: 'Lv',
      max: 'MAX', earned: 'Coins earned', rank: 'Rank', placed: 'You placed #{n} on the leaderboard!',
      noScores: 'No scores yet. Play a run to get on the board!', name: 'Your name', namePh: 'Player',
      save: 'Save', you: 'Player', levelUp: 'Mastery level {n}! +5% coins on every run',
      shopHint: 'Spend the coins you earn each run. Upgrades last forever.', runs: 'Runs',
      notEnough: 'Not enough coins', date: 'Date', player: 'Player', bonus: 'bonus',
      luckyName: 'Lucky Coins', luckyDesc: '+15% coins from every run'
    },
    tr: {
      play: 'Oyna', resume: 'Devam et', again: 'Tekrar oyna', paused: 'Duraklatıldı', over: 'Oyun bitti',
      score: 'Skor', best: 'En iyi', newBest: 'Yeni rekor!', pressStart: 'Başlamak için tıkla, dokun ya da Boşluk',
      home: 'Tüm oyunlar', pauseHint: 'Duraklatmak için ⏸ simgesine dokun ya da Esc / P', rotate: '📱↻ Daha büyük oyun için telefonunu yan çevir', fullscreen: 'Tam ekran', langBtn: 'ENGLISH', controls: 'Kontroller',
      shop: 'Geliştirmeler', board: 'Liderlik Tablosu', back: 'Geri', coins: 'Altın', mastery: 'Ustalık', lv: 'Sv',
      max: 'TAM', earned: 'Kazanılan altın', rank: 'Sıra', placed: 'Liderlik tablosunda #{n} oldun!',
      noScores: 'Henüz skor yok. Tabloya girmek için bir tur oyna!', name: 'Adın', namePh: 'Oyuncu',
      save: 'Kaydet', you: 'Oyuncu', levelUp: 'Ustalık seviyesi {n}! Her turda +%5 altın',
      shopHint: 'Her turda kazandığın altını harca. Geliştirmeler kalıcıdır.', runs: 'Tur',
      notEnough: 'Yeterli altın yok', date: 'Tarih', player: 'Oyuncu', bonus: 'bonus',
      luckyName: 'Şanslı Altın', luckyDesc: 'Her turdan +%15 altın'
    }
  };

  const tx = o => (o && (o[lang] || o.en)) || '';
  const ui = k => UI[lang][k];
  function setLang(l) {
    lang = l === 'tr' ? 'tr' : 'en';
    localStorage.setItem(LANG_KEY, lang);
    document.documentElement.lang = lang;
    window.dispatchEvent(new Event('ag-lang'));
  }

  /* ---------- math helpers ---------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

  function hexToRgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function shade(hex, f) {
    const c = hexToRgb(hex).map(v => clamp(Math.round(v * f), 0, 255));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  function mixHex(a, b, t) {
    const x = hexToRgb(a), y = hexToRgb(b);
    const c = x.map((v, i) => Math.round(lerp(v, y[i], clamp(t, 0, 1))));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  /* ---------- sound (Freesound effects in assets/sounds, credits in CREDITS.txt) ----------
     Served over http(s) (phones, tablets, any web host) sounds play through Web Audio: one unlock on the first touch,
     no per-element autoplay limits, real volume control on iOS. Opened from file:// they fall back to pooled <audio>. */
  const MASTER = 0.85;
  let muted = localStorage.getItem(MUTE_KEY) === '1';
  const pools = {}, loops = new Set();
  const soundUrl = name => ASSETS + 'sounds/' + name + '.mp3';
  const AC = window.AudioContext || window.webkitAudioContext;
  const WA = !!AC && location.protocol !== 'file:';
  let ac = null, out = null, unlocked = false;
  const bufs = {}, pending = {}, voices = {};
  function audioCtx() {
    if (!ac) { ac = new AC(); out = ac.createGain(); out.gain.value = muted ? 0 : MASTER; out.connect(ac.destination); }
    return ac;
  }
  function unlock() {
    if (!WA) return;
    const c = audioCtx();
    if (c.state !== 'running') c.resume().catch(() => {});
    if (!unlocked) {
      unlocked = true;
      // iOS also wants a sound started inside the gesture: play one silent sample
      const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0);
      preloadQueue.splice(0).forEach(buffer);
      loops.forEach(h => h.sync());
    }
  }
  ['pointerdown', 'touchend', 'keydown', 'click'].forEach(ev => window.addEventListener(ev, unlock, { capture: true, passive: true }));
  const preloadQueue = [];
  function preload(names) { if (!WA) return; names.forEach(n => unlocked ? buffer(n) : preloadQueue.push(n)); }
  function buffer(name) {
    if (bufs[name]) return Promise.resolve(bufs[name]);
    if (!pending[name]) {
      pending[name] = fetch(soundUrl(name))
        .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(b => new Promise((res, rej) => audioCtx().decodeAudioData(b, res, rej)))
        .then(b => (bufs[name] = b))
        .catch(() => { delete pending[name]; return null; });
    }
    return pending[name];
  }
  function playBuffer(name, buf, o) {
    if ((voices[name] || 0) >= (o.voices || 4)) return null;
    const c = audioCtx(), src = c.createBufferSource(), g = c.createGain();
    src.buffer = buf; src.playbackRate.value = o.rate || 1;
    g.gain.value = clamp(o.vol == null ? 0.6 : o.vol, 0, 1);
    src.connect(g); g.connect(out);
    voices[name] = (voices[name] || 0) + 1;
    src.onended = () => { voices[name]--; };
    src.start(0, Math.min(o.from || 0, Math.max(0, buf.duration - 0.05)));
    if (o.max) {
      const t = c.currentTime + o.max / 1000;
      g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.18); src.stop(t + 0.2);
    }
    return src;
  }

  function fadeOut(a, ms) {
    const v0 = a.volume, t0 = performance.now();
    const step = () => {
      const k = (performance.now() - t0) / (ms || 180);
      if (k >= 1) { a.pause(); a.volume = v0; return; }
      a.volume = v0 * (1 - k);
      requestAnimationFrame(step);
    };
    step();
  }
  /* sfx('item-pickup', { vol, rate, max, from, voices }): one-shot; max (ms) cuts a long sound with a fade */
  function sfx(name, o) {
    o = o || {};
    if (muted || !name) return null;
    if (WA) {
      if (bufs[name]) return playBuffer(name, bufs[name], o);
      const t0 = performance.now();   // first use: play it if it decodes quickly enough to still match the moment
      buffer(name).then(b => { if (b && !muted && performance.now() - t0 < 350) playBuffer(name, b, o); });
      return null;
    }
    const pool = pools[name] || (pools[name] = []);
    let a = pool.find(x => x.paused || x.ended);
    if (!a) {
      if (pool.length >= (o.voices || 4)) { a = pool.shift(); pool.push(a); }
      else { a = new Audio(soundUrl(name)); a.preload = 'auto'; pool.push(a); }
    }
    clearTimeout(a._cut);
    a.volume = clamp((o.vol == null ? 0.6 : o.vol) * MASTER, 0, 1);
    a.preservesPitch = false;
    a.playbackRate = o.rate || 1;
    try { a.currentTime = o.from || 0; } catch (_) { /* not loaded yet */ }
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
    if (o.max) a._cut = setTimeout(() => fadeOut(a), o.max);
    return a;
  }
  /* loop('fire-crackling-short', 0.4) -> handle; call handle.set(on, vol) every frame. The shell silences
     every loop while a game is paused, over or muted. */
  function loop(name, vol) {
    const h = { want: false, held: false, vol: vol == null ? 0.4 : vol, set(on, v) { h.want = !!on; if (v != null) h.vol = v; h.sync(); } };
    if (WA) {
      let src = null, g = null, starting = false;
      preload([name]);
      h.sync = () => {
        const on = h.want && !h.held && !muted && unlocked;
        if (on && g) g.gain.value = clamp(h.vol, 0, 1);
        if (on && !src && !starting) {
          starting = true;
          buffer(name).then(b => {
            starting = false;
            if (!b || src || !(h.want && !h.held && !muted)) return;
            const c = audioCtx();
            src = c.createBufferSource(); g = c.createGain();
            src.buffer = b; src.loop = true; g.gain.value = clamp(h.vol, 0, 1);
            src.connect(g); g.connect(out); src.start();
          });
        } else if (!on && src) { try { src.stop(); } catch (_) { /* already stopped */ } src = null; g = null; }
      };
    } else {
      const a = new Audio(soundUrl(name));
      a.loop = true; a.preload = 'auto';
      h.sync = () => {
        if (h.want && !h.held && !muted) {
          a.volume = clamp(h.vol * MASTER, 0, 1);
          if (a.paused) { const p = a.play(); if (p && p.catch) p.catch(() => {}); }
        } else if (!a.paused) a.pause();
      };
    }
    loops.add(h);
    return h;
  }
  function setMuted(m) {
    muted = !!m;
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    if (out) out.gain.value = muted ? 0 : MASTER;
    if (muted) for (const k in pools) pools[k].forEach(a => a.pause());
    loops.forEach(h => h.sync());
  }

  /* ---------- cartoon VFX (assets/vfx: DOM + Web Animations recipes) ----------
     fxIn(host, id, x, y, size, { hold, delay }): plays recipe `id` centred on (x, y) in the host's pixels,
     `size` px across at its widest (recipes are authored at different sizes; EXTENT holds each one's width). */
  let fxLive = 0;
  function fxIn(host, id, x, y, size, o) {
    o = o || {};
    const V = window.AGVFX;
    if (!V || !host || !V.hasRecipe(id) || fxLive > 26) return null;
    if (o.delay) { setTimeout(() => fxIn(host, id, x, y, size, Object.assign({}, o, { delay: 0 })), o.delay); return null; }
    try {
      const fx = V.playRecipe(host, V.getRecipe(id), { x, y, scale: (size || 160) / (V.EXTENT[id] || 800) });
      fxLive++;
      fx.play();
      setTimeout(() => { fx.stop(); fxLive--; }, o.hold || (fx.loop ? 900 : fx.duration + 60));
      return fx;
    } catch (e) { return null; }
  }

  /* ---------- cel-shade kit ----------
     A "path" is a function(ctx) that adds sub-paths (moveTo first, no beginPath).
     shape(): flat fill, a hard-edged shadow crescent on the lower right, thick ink outline. */
  const cel = {
    INK, FONT, shade, mixHex,
    shape(ctx, path, color, o) {
      o = o || {};
      const line = o.line == null ? 5 : o.line;
      const depth = o.depth == null ? 7 : o.depth;
      ctx.save();
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath(); path(ctx); ctx.fillStyle = color; ctx.fill();
      if (depth > 0) {
        ctx.save();
        ctx.beginPath(); path(ctx); ctx.clip();
        ctx.beginPath(); ctx.rect(-5000, -5000, 12000, 12000);
        ctx.translate(-depth, -depth); path(ctx);
        ctx.fillStyle = o.shade || shade(color, 0.72);
        ctx.fill('evenodd');
        ctx.restore();
      }
      if (line > 0) {
        ctx.beginPath(); path(ctx);
        ctx.lineWidth = line; ctx.strokeStyle = o.ink || INK; ctx.stroke();
      }
      ctx.restore();
    },
    rr(ctx, x, y, w, h, r) {
      r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    },
    circlePath(ctx, x, y, r) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.closePath(); },
    polyPath(ctx, pts) {
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    },
    circle(ctx, x, y, r, color, o) { cel.shape(ctx, c => cel.circlePath(c, x, y, r), color, o); },
    rect(ctx, x, y, w, h, color, o, r) { cel.shape(ctx, c => cel.rr(c, x, y, w, h, r || 0), color, o); },
    poly(ctx, pts, color, o) { cel.shape(ctx, c => cel.polyPath(c, pts), color, o); },
    ellipse(ctx, x, y, rx, ry, rot, color, o) {
      cel.shape(ctx, c => { c.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot)); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.closePath(); }, color, o);
    },
    line(ctx, x1, y1, x2, y2, color, w) {
      ctx.save(); ctx.lineCap = 'round';
      ctx.strokeStyle = INK; ctx.lineWidth = w + 8;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = color; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.restore();
    },
    gloss(ctx, x, y, rx, ry, a) {
      ctx.save(); ctx.globalAlpha = a == null ? 0.6 : a; ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, -0.6, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    },
    star(ctx, x, y, r1, r2, n, color, o, rot) {
      const pts = [];
      for (let i = 0; i < n * 2; i++) {
        const a = (rot || -Math.PI / 2) + i * Math.PI / n, r = i % 2 ? r2 : r1;
        pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
      }
      cel.poly(ctx, pts, color, o);
    },
    text(ctx, str, x, y, size, color, o) {
      o = o || {};
      ctx.save();
      ctx.font = `${size}px ${FONT}`;
      ctx.textAlign = o.align || 'center'; ctx.textBaseline = o.base || 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = o.line == null ? Math.max(4, size * 0.2) : o.line;
      ctx.strokeStyle = o.ink || INK; ctx.strokeText(str, x, y + size * 0.06);
      ctx.fillStyle = color; ctx.fillText(str, x, y);
      ctx.restore();
    },
    /* img(ctx, art, x, y, w, h, { frame, frames, rot, flip, alpha, ax, ay }): draws generated art (api.art.<name>),
       centred on (x, y) by default (ax/ay 0..1 move the anchor). An animation strip is `frames` equal frames side
       by side; `frame` may be fractional (it is floored and wrapped). Returns false while the art is not loaded,
       so a game can draw its code version instead. h defaults to w scaled by the frame's aspect ratio. */
    img(ctx, im, x, y, w, h, o) {
      if (!im || !im.complete || !im.naturalWidth) return false;
      o = o || {};
      const n = o.frames || im.agFrames || 1;
      const fw = im.naturalWidth / n, fh = im.naturalHeight;
      const f = ((Math.floor(o.frame || 0) % n) + n) % n;
      if (h == null) h = w * fh / fw;
      ctx.save();
      ctx.translate(x, y);
      if (o.rot) ctx.rotate(o.rot);
      if (o.flip) ctx.scale(-1, 1);
      if (o.alpha != null) ctx.globalAlpha *= o.alpha;
      ctx.drawImage(im, f * fw, 0, fw, fh, -w * (o.ax == null ? 0.5 : o.ax), -h * (o.ay == null ? 0.5 : o.ay), w, h);
      ctx.restore();
      return true;
    },
    /* cover(ctx, art, x, y, w, h, { alpha }): fills the box with the art, cropped like CSS background-size: cover */
    cover(ctx, im, x, y, w, h, o) {
      if (!im || !im.complete || !im.naturalWidth) return false;
      const k = Math.max(w / im.naturalWidth, h / im.naturalHeight);
      const sw = w / k, sh = h / k;
      ctx.save();
      if (o && o.alpha != null) ctx.globalAlpha *= o.alpha;
      ctx.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
      ctx.restore();
      return true;
    },
    sky(ctx, top, bottom) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, top); g.addColorStop(1, bottom);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    },
    /* Cartoon cloud: union outline (all strokes first, then all fills) */
    cloud(ctx, x, y, s, color) {
      const parts = [[0, 0, 36], [-40, 12, 27], [42, 10, 29], [-72, 24, 18], [74, 24, 20], [0, 24, 30]];
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      ctx.beginPath(); for (const p of parts) cel.circlePath(ctx, p[0], p[1], p[2]);
      ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = color || '#ffffff'; ctx.fill();
      ctx.beginPath(); for (const p of parts) cel.circlePath(ctx, p[0] + 6, p[1] + 8, p[2] * 0.8);
      ctx.save(); ctx.beginPath(); for (const p of parts) cel.circlePath(ctx, p[0], p[1], p[2]); ctx.clip();
      ctx.fillStyle = 'rgba(120,150,220,0.25)';
      ctx.beginPath(); ctx.rect(-200, 22, 400, 80); ctx.fill();
      ctx.restore();
      ctx.restore();
    },
    /* Little particle helper: list of {x,y,vx,vy,life,max,r,color,g} */
    particles(ctx, list, dt) {
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.life -= dt;
        if (p.life <= 0) { list.splice(i, 1); continue; }
        p.vy += (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        const k = p.life / p.max;
        ctx.save(); ctx.globalAlpha = Math.min(1, k * 1.5);
        cel.circle(ctx, p.x, p.y, Math.max(0.5, p.r * (p.shrink === false ? 1 : k)), p.color, { line: p.line == null ? 3 : p.line, depth: 0 });
        ctx.restore();
      }
    },
    burst(list, x, y, n, colors, o) {
      o = o || {};
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = rand(o.min || 60, o.max || 260);
        const life = rand(0.35, o.life || 0.8);
        list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life,
          r: rand(o.rmin || 3, o.rmax || 8), color: pick(colors), g: o.g || 0, line: o.line });
      }
    }
  };

  /* ---------- progression: coins, upgrades, mastery, leaderboard (DESIGN-RULES.md) ----------
     One save per game in localStorage 'ag-prog-<id>'. Every game must declare `upgrades` and `coinRate`. */
  const PROG = 'ag-prog-', NAME_KEY = 'ag-name';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Math.floor(n).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US');
  const LUCKY = { id: 'lucky', icon: '🍀', max: 5, cost: 60, grow: 1.9, shell: true };
  function loadProg(id) {
    let p = null;
    try { p = JSON.parse(localStorage.getItem(PROG + id)); } catch (_) { /* corrupt save: start fresh */ }
    if (!p || typeof p !== 'object') p = {};
    const board = Array.isArray(p.board) ? p.board.filter(e => e && typeof e.s === 'number') : [];
    return {
      coins: Math.max(0, +p.coins || 0), up: p.up && typeof p.up === 'object' ? p.up : {},
      runs: +p.runs || 0, xp: +p.xp || 0, earned: +p.earned || 0, mlvl: +p.mlvl || 0,
      board: board.sort((a, b) => b.s - a.s).slice(0, 10)
    };
  }
  function saveProg(id, p) { try { localStorage.setItem(PROG + id, JSON.stringify(p)); } catch (_) { /* storage full */ } }
  /* mastery: lifetime score fills levels; level L -> L+1 needs base * (1 + L * 0.6) */
  function masteryOf(xp, base) {
    let lvl = 0, left = xp;
    while (lvl < 99) { const need = base * (1 + lvl * 0.6); if (left < need) return { lvl, into: left, need }; left -= need; lvl++; }
    return { lvl, into: 0, need: 1 };
  }
  const playerName = () => (localStorage.getItem(NAME_KEY) || '').trim() || ui('you');

  /* ---------- game shell ---------- */
  function create(def) {
    const root = document.getElementById('ag-root');
    root.innerHTML = `
      <header class="ag-top">
        <a class="ag-pill ag-home" href="../index.html">&#9664; <span></span></a>
        <h1 class="ag-title"></h1>
        <div class="ag-top-r">
          <span class="ag-pill ag-best"></span>
          <button class="ag-pill ag-pause" type="button" hidden>⏸</button>
          <button class="ag-pill ag-fs" type="button" hidden>⛶</button>
          <button class="ag-pill ag-mute" type="button"></button>
          <button class="ag-pill ag-lang" type="button"></button>
        </div>
      </header>
      <div class="ag-stage">
        <canvas></canvas>
        <div class="ag-fx"></div>
        <div class="ag-overlay">
          <div class="ag-card">
            <h2 class="ag-ov-title"></h2>
            <div class="ag-ov-body"></div>
            <div class="ag-ov-btns">
              <button class="ag-btn ag-ov-btn" type="button"></button>
              <button class="ag-btn2 ag-tab" type="button" data-tab="shop"></button>
              <button class="ag-btn2 ag-tab" type="button" data-tab="board"></button>
            </div>
            <p class="ag-ov-hint"></p>
          </div>
        </div>
      </div>
      <p class="ag-rotate"></p>
      <p class="ag-controls"><b></b> <span></span></p>`;
    const $ = s => root.querySelector(s);
    const canvas = $('canvas'), ctx = canvas.getContext('2d');
    const ov = $('.ag-overlay');
    const fxLayer = $('.ag-fx');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    // the VFX layer works in game pixels (960x600) and is scaled onto the canvas
    const fitFx = () => {
      fxLayer.style.left = canvas.clientLeft + 'px'; fxLayer.style.top = canvas.clientTop + 'px';
      fxLayer.style.transform = `scale(${canvas.clientWidth / W})`;
    };
    if (window.ResizeObserver) new ResizeObserver(fitFx).observe(canvas);
    window.addEventListener('resize', fitFx);
    const ambient = def.ambient ? loop(def.ambient[0], def.ambient[1]) : null;
    if (WA) {
      preload(['sfx-ui-click', 'sfx-ui-click-soft', 'trailer-woosh-quick', 'sfx-coin-bag', 'sfx-choir-sting', 'sfx-victory-trumpets', 'level-up', 'sfx-page-turn']);
      const gs = [...document.scripts].map(x => x.src).find(u => /game\.js(\?|$)/.test(u));
      if (gs) fetch(gs).then(r => r.text()).then(t => preload([...new Set([...t.matchAll(/(?:sfx|loop)\(\s*'([^']+)'/g)].map(m => m[1]))])).catch(() => {});
    }
    const syncLoops = () => {
      loops.forEach(h => { h.held = state !== 'playing'; h.sync(); });
      if (ambient) ambient.set(state === 'playing');
    };
    const setMuteLabel = () => { $('.ag-mute').textContent = muted ? '🔇' : '🔊'; };

    const bestKey = 'ag-best-' + def.id;
    const UPS = (def.upgrades || []).concat([LUCKY]);
    const prog = loadProg(def.id);
    const mBase = def.mastery || 300;
    let state = 'menu', overAt = 0, newBest = false, panel = 'info', runCoins = 0, coinFlash = 0, lastRun = null, toast = '';
    let best = Math.max(+(localStorage.getItem(bestKey) || 0), prog.board.length ? prog.board[0].s : 0);
    if (!def.upgrades || def.upgrades.length < 3 || !(def.coinRate > 0)) console.warn(`[AG] ${def.id}: every game needs 3+ upgrades and a coinRate (DESIGN-RULES.md)`);

    const upName = u => u.shell ? ui('luckyName') : tx(u.name);
    const upDesc = u => u.shell ? ui('luckyDesc') : tx(u.desc);
    const lvlOf = id => { const u = UPS.find(x => x.id === id); return u ? Math.min(u.max, Math.max(0, prog.up[id] | 0)) : 0; };
    const costOf = (u, l) => Math.round(u.cost * Math.pow(u.grow || 1.7, l));
    const mastery = () => masteryOf(prog.xp, mBase);
    const coinMult = () => 1 + 0.15 * lvlOf('lucky') + 0.05 * mastery().lvl;
    const reward = () => {
      const n = Math.floor((Math.floor(api.score * (def.coinRate || 0.1)) + runCoins) * coinMult());
      return api.score > 0 ? Math.max(1, n) : n;   // every run that scores pays at least one coin
    };

    /* generated art (tools/ART.md): def.art = { name: 'art/file.webp' | { src, frames } } -> api.art.name, an <img>
       that cel.img / cel.cover draw once it has loaded (they return false before, so the code art still shows) */
    const art = {};
    Object.keys(def.art || {}).forEach(k => {
      const a = typeof def.art[k] === 'string' ? { src: def.art[k] } : def.art[k];
      const im = new Image();
      im.decoding = 'async';
      im.agFrames = a.frames || 1;
      im.src = a.src;
      art[k] = im;
    });

    const api = {
      W, H, cel, t: tx, ui, rand, randi, pick, clamp, lerp, dist, id: def.id, art,
      score: 0, time: 0, keys: new Set(), pointer: { x: W / 2, y: H / 2, down: false, type: 'mouse' },
      get state() { return state; },
      get best() { return best; },
      get lang() { return lang; },
      get coins() { return prog.coins; },
      get runCoins() { return runCoins; },
      setScore(n) { api.score = Math.max(0, Math.floor(n)); },
      addScore(n) { api.score = Math.max(0, Math.floor(api.score + n)); },
      /* lvl('fuel') -> owned level of an upgrade (0 = not bought) */
      lvl: lvlOf,
      /* addCoins(n): coins picked up during a run, paid out (with bonuses) when the run ends */
      addCoins(n) { runCoins += Math.max(0, n | 0); coinFlash = 0.35; },
      held() { return api.pointer.down || api.keys.has('Space') || api.keys.has('ArrowUp'); },
      sfx, loop,
      /* fx('cfxr-smoke-poof', x, y, size, { hold, delay }) in game pixels */
      fx(id, x, y, size, o) { return fxIn(fxLayer, id, x, y, size, o); },
      end() {
        if (state !== 'playing') return;
        state = 'over'; overAt = performance.now(); panel = 'info'; toast = '';
        newBest = api.score > best && api.score > 0;
        if (newBest) { best = api.score; localStorage.setItem(bestKey, String(best)); }
        // pay out, grow mastery, record the run on the leaderboard
        const got = reward(), m0 = mastery().lvl;
        prog.coins += got; prog.earned += got; prog.runs++; prog.xp += api.score;
        const m1 = mastery().lvl; prog.mlvl = m1;
        let rank = 0;
        if (api.score > 0) {
          const entry = { n: playerName().slice(0, 16), s: api.score, d: Date.now() };
          prog.board.push(entry);
          prog.board.sort((a, b) => b.s - a.s || a.d - b.d);
          prog.board = prog.board.slice(0, 10);
          rank = prog.board.indexOf(entry) + 1;
        }
        saveProg(def.id, prog);
        lastRun = { got, rank, up: m1 > m0 ? m1 : 0, d: rank ? prog.board[rank - 1].d : 0 };
        api.pointer.down = false; api.keys.clear();
        syncLoops();
        sfx('sfx-coin-bag', { vol: 0.5, max: 1400 });
        if (newBest) {
          sfx('sfx-victory-trumpets', { vol: 0.55, max: 3800 });
          fxIn(fxLayer, 'cfxr3-hit-magical-stars-rainbow', W / 2, H / 2 - 40, 520, { delay: 250 });
          fxIn(fxLayer, 'cfxr4-falling-stars', W / 2, 120, 900, { hold: 2600, delay: 150 });
        } else sfx('sfx-choir-sting', { vol: 0.3, max: 2200 });
        if (lastRun.up) sfx('level-up', { vol: 0.5 });
        showOverlay();
      }
    };

    function walletHtml() {
      const m = mastery();
      return `<div class="ag-wallet">
        <span class="ag-coin-pill"><i class="ag-coin"></i>${fmt(prog.coins)}</span>
        <span class="ag-mastery"><b>${ui('mastery')} ${ui('lv')} ${m.lvl}</b>
          <span class="ag-bar"><span style="width:${Math.round(100 * m.into / m.need)}%"></span></span></span>
        <span class="ag-runs">${ui('runs')}: ${fmt(prog.runs)}</span>
      </div>`;
    }
    function shopHtml() {
      return walletHtml() + `<p class="ag-small">${ui('shopHint')}</p><div class="ag-shop">` + UPS.map(u => {
        const l = lvlOf(u.id), maxed = l >= u.max, c = costOf(u, l);
        const pips = Array.from({ length: u.max }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('');
        return `<div class="ag-up${maxed ? ' maxed' : ''}">
          <span class="ag-up-ico">${u.icon || '★'}</span>
          <span class="ag-up-main"><b>${esc(upName(u))}</b><small>${esc(upDesc(u))}</small><span class="ag-pips">${pips}</span></span>
          <button class="ag-buy" type="button" data-up="${u.id}"${maxed || prog.coins < c ? ' disabled' : ''}>${maxed ? ui('max') : `<i class="ag-coin"></i>${fmt(c)}`}</button>
        </div>`;
      }).join('') + `</div>` + (toast ? `<p class="ag-toast">${esc(toast)}</p>` : '');
    }
    function boardHtml() {
      const rows = prog.board.map((e, i) => `<tr class="${lastRun && e.d === lastRun.d ? 'me' : ''}">
        <td>${i < 3 ? ['🥇', '🥈', '🥉'][i] : '#' + (i + 1)}</td><td>${esc(e.n)}</td><td>${fmt(e.s)}</td>
        <td>${new Date(e.d).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-GB')}</td></tr>`).join('');
      return `<label class="ag-name">${ui('name')}:
          <input maxlength="16" value="${esc(localStorage.getItem(NAME_KEY) || '')}" placeholder="${esc(ui('namePh'))}">
          <button class="ag-btn2 ag-name-save" type="button">${ui('save')}</button></label>
        ${rows ? `<table class="ag-board"><thead><tr><th>${ui('rank')}</th><th>${ui('player')}</th><th>${ui('score')}</th><th>${ui('date')}</th></tr></thead><tbody>${rows}</tbody></table>`
          : `<p class="ag-small">${ui('noScores')}</p>`}`;
    }
    function infoHtml() {
      if (state === 'menu') return `<p class="ag-ov-text">${esc(tx(def.help))}</p>` + walletHtml();
      if (state === 'paused') return `<p class="ag-ov-stat">${ui('score')}: ${fmt(api.score)}</p>`;
      const mult = coinMult();
      return `<p class="ag-ov-text">${ui('score')}: <b>${fmt(api.score)}</b></p>
        <p class="ag-ov-stat">${newBest ? ui('newBest') : `${ui('best')}: ${fmt(best)}`}</p>
        <p class="ag-earn"><i class="ag-coin"></i>+${fmt(lastRun ? lastRun.got : 0)} ${ui('coins')}${mult > 1.001 ? ` <small>(+${Math.round((mult - 1) * 100)}% ${ui('bonus')})</small>` : ''}</p>
        ${lastRun && lastRun.rank ? `<p class="ag-rankmsg">${ui('placed').replace('{n}', lastRun.rank)}</p>` : ''}
        ${lastRun && lastRun.up ? `<p class="ag-rankmsg">${ui('levelUp').replace('{n}', lastRun.up)}</p>` : ''}` + walletHtml();
    }

    function showOverlay() {
      ov.hidden = state === 'playing';
      const pb = $('.ag-pause');
      pb.hidden = state !== 'playing' && state !== 'paused';
      pb.textContent = state === 'paused' ? '▶' : '⏸';
      $('.ag-best').textContent = `${ui('best')}: ${fmt(best)}`;
      if (state === 'playing') return;
      if (state === 'paused') panel = 'info';
      $('.ag-ov-title').textContent = panel === 'shop' ? ui('shop') : panel === 'board' ? ui('board') :
        state === 'menu' ? tx(def.title) : state === 'paused' ? ui('paused') : ui('over');
      $('.ag-ov-body').innerHTML = panel === 'shop' ? shopHtml() : panel === 'board' ? boardHtml() : infoHtml();
      $('.ag-ov-btn').textContent = state === 'paused' ? ui('resume') : state === 'over' ? ui('again') : ui('play');
      root.querySelectorAll('.ag-tab').forEach(b => {
        const tab = b.dataset.tab;
        b.hidden = state === 'paused';
        b.textContent = panel === tab ? ui('back') : tab === 'shop' ? '🛒 ' + ui('shop') : '🏆 ' + ui('board');
      });
      $('.ag-ov-hint').textContent = state === 'paused' ? ui('pauseHint') : ui('pressStart');
    }
    function buy(id, btn) {
      const u = UPS.find(x => x.id === id);
      if (!u) return;
      const l = lvlOf(id), c = costOf(u, l);
      if (l >= u.max) return;
      if (prog.coins < c) { toast = ui('notEnough'); sfx('sfx-wood-thud-error', { vol: 0.45 }); showOverlay(); return; }
      prog.coins -= c; prog.up[id] = l + 1; toast = '';
      saveProg(def.id, prog);
      sfx('sfx-coin-bag', { vol: 0.55 }); sfx('level-up', { vol: 0.35, max: 1200 });
      const r = btn.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
      const gx = (r.left + r.width / 2 - cr.left) * W / cr.width, gy = (r.top + r.height / 2 - cr.top) * H / cr.height;
      fxIn(fxLayer, 'cfxr2-pickup-magic-stars', gx, gy, 170);
      showOverlay();
    }
    function setPanel(p) {
      panel = panel === p ? 'info' : p; toast = '';
      sfx('sfx-page-turn', { vol: 0.35, max: 600 });
      showOverlay();
    }
    function saveName() {
      const inp = $('.ag-name input');
      if (!inp) return;
      localStorage.setItem(NAME_KEY, inp.value.trim().slice(0, 16));
      sfx('sfx-ui-click', { vol: 0.45 });
      inp.blur();
      showOverlay();
    }
    function refresh() {
      document.documentElement.lang = lang;
      document.title = tx(def.title) + ' · AkinerGames';
      $('.ag-title').textContent = tx(def.title);
      $('.ag-home span').textContent = ui('home');
      $('.ag-lang').textContent = ui('langBtn');
      $('.ag-controls b').textContent = ui('controls') + ':';
      $('.ag-controls span').textContent = tx(def.controls);
      $('.ag-rotate').textContent = ui('rotate');
      $('.ag-fs').title = ui('fullscreen');
      setMuteLabel();
      showOverlay();
    }
    function canStart() { return state === 'menu' || (state === 'over' && performance.now() - overAt > 650); }
    function start() {
      api.score = 0; api.time = 0; newBest = false; runCoins = 0; coinFlash = 0; panel = 'info';
      def.reset(api);
      state = 'playing';
      sfx('sfx-ui-click', { vol: 0.5 });
      sfx('trailer-woosh-quick', { vol: 0.35, max: 900 });
      fxIn(fxLayer, 'cfxr-lines-poof', W / 2, H / 2, 640);
      syncLoops();
      showOverlay();
    }
    function togglePause() {
      if (state === 'playing') state = 'paused';
      else if (state === 'paused') state = 'playing';
      api.pointer.down = false;
      sfx('sfx-ui-click-soft', { vol: 0.5 });
      syncLoops();
      showOverlay();
    }

    $('.ag-ov-btn').addEventListener('click', e => {
      e.currentTarget.blur();
      if (state === 'paused') togglePause();
      else if (state !== 'playing') start();
    });
    $('.ag-lang').addEventListener('click', e => {
      e.currentTarget.blur();
      setLang(lang === 'en' ? 'tr' : 'en');
      sfx('sfx-page-turn', { vol: 0.4, max: 700 });
      refresh();
    });
    $('.ag-mute').addEventListener('click', e => {
      e.currentTarget.blur();
      setMuted(!muted);
      setMuteLabel();
      sfx('sfx-ui-click-soft', { vol: 0.5 });
      syncLoops();
    });
    $('.ag-card').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.up) buy(b.dataset.up, b);
      else if (b.dataset.tab) { b.blur(); setPanel(b.dataset.tab); }
      else if (b.classList.contains('ag-name-save')) saveName();
    });
    $('.ag-card').addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' && e.key === 'Enter') saveName(); });
    $('.ag-mute').title = 'Sound / Ses';
    $('.ag-home').addEventListener('click', () => sfx('sfx-ui-click-soft', { vol: 0.5 }));
    $('.ag-pause').addEventListener('click', e => { e.currentTarget.blur(); if (state === 'playing' || state === 'paused') togglePause(); });
    // full screen + landscape lock where the browser allows it (Android Chrome, desktop; iPhone Safari has no API)
    const de = document.documentElement;
    const fsOn = () => document.fullscreenElement || document.webkitFullscreenElement;
    if (de.requestFullscreen || de.webkitRequestFullscreen) {
      $('.ag-fs').hidden = false;
      $('.ag-fs').addEventListener('click', e => {
        e.currentTarget.blur();
        sfx('sfx-ui-click-soft', { vol: 0.5 });
        if (fsOn()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
        const p = (de.requestFullscreen || de.webkitRequestFullscreen).call(de, { navigationUI: 'hide' });
        const lock = () => { try { const o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(() => {}); } catch (_) { /* not supported */ } };
        if (p && p.then) p.then(lock).catch(() => {}); else lock();
      });
    }
    // iOS: stop pinch / double-tap zoom from hijacking the game
    document.addEventListener('gesturestart', e => e.preventDefault());
    document.addEventListener('dblclick', e => { if (e.target.closest('.ag-stage')) e.preventDefault(); });

    function local(e) {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
    }
    canvas.addEventListener('pointerdown', e => {
      e.preventDefault();
      const p = local(e);
      api.pointer.x = p.x; api.pointer.y = p.y; api.pointer.down = true; api.pointer.type = e.pointerType || 'mouse';
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      if (canStart() && panel === 'info') start();
      if (state === 'playing' && def.down) def.down(p.x, p.y, api);
    });
    canvas.addEventListener('pointermove', e => {
      const p = local(e);
      api.pointer.x = p.x; api.pointer.y = p.y;
      if (state === 'playing' && def.move) def.move(p.x, p.y, api);
    });
    const up = e => {
      const p = local(e);
      api.pointer.down = false;
      if (state === 'playing' && def.up) def.up(p.x, p.y, api);
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    window.addEventListener('keydown', e => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'playing' || state === 'paused') togglePause(); return; }
      if (e.repeat) return;
      if ((e.code === 'Space' || e.code === 'Enter') && canStart()) { start(); api.keys.add(e.code); return; }
      if (e.code === 'Enter' && state === 'paused') { togglePause(); return; }
      api.keys.add(e.code);
      if (state === 'playing' && def.keyDown) def.keyDown(e.code, api);
    });
    window.addEventListener('keyup', e => {
      api.keys.delete(e.code);
      if (state === 'playing' && def.keyUp) def.keyUp(e.code, api);
    });
    window.addEventListener('blur', () => { api.keys.clear(); api.pointer.down = false; });
    document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') togglePause(); });

    function drawHud() {
      const label = `${ui('score')}: ${api.score}`;
      ctx.save();
      ctx.font = `30px ${FONT}`;
      const w = ctx.measureText(label).width + 40;
      ctx.restore();
      cel.rect(ctx, 16, 14, w, 50, '#ffffff', { line: 4, depth: 5 }, 25);
      cel.text(ctx, label, 16 + w / 2, 40, 30, '#ffd23f');
      // the coins this run will pay out (score x coinRate + pickups, with bonuses)
      const cl = fmt(reward());
      ctx.save(); ctx.font = `26px ${FONT}`; const cw = ctx.measureText(cl).width + 62; ctx.restore();
      const x0 = 16 + w + 10, mid = x0 + cw / 2, k = 1 + coinFlash * 0.4;
      ctx.save(); ctx.translate(mid, 39); ctx.scale(k, k); ctx.translate(-mid, -39);
      cel.rect(ctx, x0, 17, cw, 44, '#ffffff', { line: 4, depth: 5 }, 22);
      cel.circle(ctx, x0 + 24, 39, 13, '#ffd23f', { line: 4, depth: 4, shade: '#e0a400' });
      cel.circle(ctx, x0 + 24, 39, 6, '#ffe680', { line: 2, depth: 0 });
      cel.text(ctx, cl, x0 + 40 + (cw - 48) / 2, 40, 26, '#ffb703');
      ctx.restore();
    }

    let last = performance.now();
    function frame(now) {
      const dt = Math.min(0.033, Math.max(0, (now - last) / 1000));
      last = now;
      if (state === 'playing') { api.time += dt; def.update(dt, api); }
      coinFlash = Math.max(0, coinFlash - dt);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      def.draw(ctx, api);
      if (state === 'playing' || state === 'paused') drawHud();
      requestAnimationFrame(frame);
    }

    if (def.init) def.init(api);
    def.reset(api);
    refresh();
    if (document.fonts && document.fonts.load) document.fonts.load(`40px ${FONT}`).catch(() => {});
    requestAnimationFrame(frame);
    window.AG.current = api;   // the running game (used by tools and tests)
    return api;
  }

  window.AG = {
    W, H, INK, FONT, cel, create, setLang, tx, ui, sfx, loop, fxIn, setMuted,
    /* progress('rocket') -> { coins, runs, mlvl, board } for the hub */
    progress: loadProg, playerName, esc, fmt,
    get lang() { return lang; },
    get muted() { return muted; },
    clamp, lerp, rand, randi, pick, dist, shade, mixHex
  };
  document.documentElement.lang = lang;
})();
