/* AkinerGames hub page: the featured 3D carousel (swipe, drag, arrows, keys, autoplay, filmstrip),
   "Surprise me", the title marquee, the game library (category chips, search, sort, tilt cards),
   "Jump back in", the Hall of Fame and the iris wipe into a game. Data comes from landing.js (window.AG_HUB). */
(function () {
  'use strict';
  const { GAMES, CATS, TEXT } = window.AG_HUB;
  const N = GAMES.length;
  const t = o => AG.tx(o);
  const $ = id => document.getElementById(id);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const mod = i => ((i % N) + N) % N;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const PICK_KEY = 'ag-hub-pick';
  const AUTO_MS = 7000;
  const NEWEST = 3;                       // the last NEWEST games wear a "NEW" ribbon
  const fxHost = $('hub-fx');

  let cur = clamp(+(localStorage.getItem(PICK_KEY) || 0) || 0, 0, N - 1);
  let filter = 'all', query = '', sort = 'featured';
  let covers = [], thumbs = [], launching = false, spinning = false, bdLayer = 0;

  const prog = g => {
    const p = AG.progress(g.id);
    p.best = Math.max(+(localStorage.getItem('ag-best-' + g.id) || 0), p.board.length ? p.board[0].s : 0);
    return p;
  };
  const isNew = g => g.n > N - NEWEST;
  const tagChips = (g, cls) => g.tags.map(k => `<span class="${cls}">${CATS[k].icon} ${t(CATS[k].name)}</span>`).join('');
  const sfx = (name, o) => AG.sfx(name, o);

  /* ---------- floating background shapes ---------- */
  (function sky() {
    const host = $('hx-sky');
    const shapes = [
      '<svg viewBox="0 0 40 40"><path d="M20 2 L25 15 L38 15 L27 23 L31 37 L20 28 L9 37 L13 23 L2 15 L15 15Z" fill="#ffd23f" stroke="#1a1030" stroke-width="3" stroke-linejoin="round"/></svg>',
      '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="#fff" stroke="#1a1030" stroke-width="3"/></svg>',
      '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="14" fill="none" stroke="#ff5a8a" stroke-width="6"/></svg>',
      '<svg viewBox="0 0 40 40"><path d="M20 4 V36 M4 20 H36" stroke="#5de2a5" stroke-width="8" stroke-linecap="round"/></svg>',
      '<svg viewBox="0 0 40 40"><path d="M6 30 Q14 6 20 20 T34 10" fill="none" stroke="#6ec9ff" stroke-width="6" stroke-linecap="round"/></svg>',
      '<svg viewBox="0 0 40 40"><rect x="7" y="7" width="26" height="26" rx="6" fill="#8f5cff" stroke="#1a1030" stroke-width="3"/></svg>'
    ];
    const count = innerWidth < 640 ? 9 : 16;
    let html = '';
    for (let i = 0; i < count; i++) {
      const s = 16 + Math.random() * 34, d = 22 + Math.random() * 30;
      html += `<i style="--l:${(Math.random() * 100).toFixed(1)}%;--s:${s.toFixed(0)}px;--d:${d.toFixed(1)}s;--dl:-${(Math.random() * d).toFixed(1)}s;--d2:${(8 + Math.random() * 14).toFixed(1)}s">${shapes[i % shapes.length]}</i>`;
    }
    host.innerHTML = html;
    if (fine && !reduce) {
      addEventListener('pointermove', e => {
        host.style.setProperty('--sx', ((e.clientX / innerWidth - 0.5) * -24).toFixed(1) + 'px');
        host.style.setProperty('--sy', ((e.clientY / innerHeight - 0.5) * -16).toFixed(1) + 'px');
      }, { passive: true });
    }
  })();

  /* ---------- header stats (count up) ---------- */
  function countUp(el, to) {
    const from = +el.dataset.v || 0;
    el.dataset.v = to;
    if (reduce || from === to) { el.textContent = AG.fmt(to); return; }
    const t0 = performance.now(), dur = 1100;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = AG.fmt(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function renderStats() {
    let coins = 0, mastery = 0, played = 0;
    GAMES.forEach(g => { const p = AG.progress(g.id); coins += p.coins; mastery += p.mlvl; if (p.runs > 0) played++; });
    const box = $('hx-stats');
    if (!box.firstChild) {
      box.innerHTML = `<span class="hx-stat" id="hx-st-c"><i class="ag-coin"></i><b>0</b></span>
        <span class="hx-stat" id="hx-st-m">⭐ <b>0</b></span><span class="hx-stat" id="hx-st-p">🎮 <b>0</b>/${N}</span>`;
    }
    $('hx-st-c').title = t(TEXT.totalCoins);
    $('hx-st-m').title = t(TEXT.totalMastery);
    $('hx-st-p').title = t(TEXT.played);
    countUp($('hx-st-c').querySelector('b'), coins);
    countUp($('hx-st-m').querySelector('b'), mastery);
    countUp($('hx-st-p').querySelector('b'), played);
  }

  /* ---------- hero carousel ---------- */
  const stage = $('hx-stage'), track = $('hx-track'), info = $('hx-info'), strip = $('hx-strip');

  function buildHero() {
    track.innerHTML = GAMES.map((g, i) => `<a class="hx-cover" href="${g.dir}/index.html" data-i="${i}" draggable="false" aria-label="${AG.esc(t(g.title))}">
        <span class="hx-cover-in" style="background:${g.bg}">
          <span class="hx-cover-rays"></span>
          <span class="hx-cover-num">${g.n}</span>
          ${isNew(g) ? `<span class="hx-cover-new">${t(TEXT.isNew)}</span>` : ''}
          ${g.svg}
          <span class="hx-cover-label">${t(g.title)}</span>
          <span class="hx-cover-shine"></span>
        </span>
      </a>`).join('');
    covers = [...track.children];
    strip.innerHTML = GAMES.map((g, i) => `<button class="hx-thumb" type="button" role="tab" data-i="${i}" style="background:${g.bg}" title="${AG.esc(t(g.title))}" aria-label="${AG.esc(t(g.title))}">${g.svg}</button>`).join('');
    thumbs = [...strip.children];
    $('hx-prev').setAttribute('aria-label', t(TEXT.prev));
    $('hx-next').setAttribute('aria-label', t(TEXT.next));
    $('hx-kicker').textContent = '★ ' + t(TEXT.featured);
    stage.title = t(TEXT.swipe);
    track.classList.add('instant');
    layout(cur);
    requestAnimationFrame(() => requestAnimationFrame(() => track.classList.remove('instant')));
  }

  function spacing() {
    const w = stage.clientWidth;
    return clamp(w * (w < 560 ? 0.3 : 0.31), 90, 280);
  }
  /* places every cover around the fractional position `pos` (wrapping around the ring) */
  function layout(pos) {
    const sp = spacing();
    covers.forEach((el, i) => {
      let d = i - pos;
      d = ((d + N / 2) % N + N) % N - N / 2;
      const a = Math.abs(d), sgn = Math.sign(d);
      const x = sgn * (Math.min(a, 1) * sp + Math.max(a - 1, 0) * sp * 0.55);
      const rot = -clamp(d, -1, 1) * 40;
      const z = -Math.min(a, 4) * 150;
      const sc = 1 - Math.min(a, 3) * 0.06;
      el.style.transform = `translate(-50%,-50%) translate3d(${x.toFixed(1)}px,0,${z.toFixed(0)}px) rotateY(${rot.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
      el.style.opacity = a > 2.6 ? 0 : 1;
      el.style.zIndex = 100 - Math.round(a * 10);
      el.style.setProperty('--a', Math.min(a, 1.4).toFixed(2));
      el.classList.toggle('on', a < 0.5);
      el.classList.toggle('far', a > 2.6);
      el.tabIndex = a < 0.5 ? 0 : -1;
    });
  }

  function go(i, o) {
    o = o || {};
    const prev = cur;
    cur = mod(i);
    try { localStorage.setItem(PICK_KEY, cur); } catch (_) { /* storage full */ }
    layout(cur);
    renderInfo(o.quick);
    thumbs.forEach((b, k) => { b.classList.toggle('on', k === cur); b.setAttribute('aria-selected', k === cur); b.style.removeProperty('--p'); });
    centerThumb(o.instant);
    backdrop();
    elapsed = 0;
    if (!o.silent && prev !== cur) sfx('trailer-woosh-quick', { vol: 0.22, max: 500, rate: 1.1 });
  }
  function centerThumb(instant) {
    const b = thumbs[cur];
    if (!b) return;
    const left = b.offsetLeft - strip.clientWidth / 2 + b.offsetWidth / 2;
    strip.scrollTo({ left, behavior: instant || reduce ? 'auto' : 'smooth' });
  }
  function backdrop() {
    const next = $('hx-bd' + (1 - bdLayer)), old = $('hx-bd' + bdLayer);
    next.style.background = GAMES[cur].bg;
    next.classList.add('show'); old.classList.remove('show');
    bdLayer = 1 - bdLayer;
  }

  function letters(s) {
    let k = 0;
    return s.split(' ').map(w => `<span class="hx-word">${[...w].map(c => `<span class="hx-ch" style="--k:${k++}">${AG.esc(c)}</span>`).join('')}</span>`).join(' ');
  }
  function renderInfo(quick) {
    const g = GAMES[cur], p = prog(g);
    const other = AG.lang === 'en' ? g.title.tr : g.title.en;
    info.innerHTML = `
      <div class="hx-i-top"><span class="hx-i-num">#${String(g.n).padStart(2, '0')}</span>${tagChips(g, 'hx-tag')}${isNew(g) ? `<span class="hx-tag hx-tag-new">✨ ${t(TEXT.isNew)}</span>` : ''}</div>
      <h2 class="hx-i-title">${letters(t(g.title))}</h2>
      <h3 class="hx-i-alt">${AG.esc(other)}</h3>
      <p class="hx-i-desc">${t(g.desc)}</p>
      <div class="hx-i-stats">
        <span><i class="ag-coin"></i>${AG.fmt(p.coins)}</span>
        <span>⭐ ${t(TEXT.mastery)} ${t(TEXT.lv)} ${p.mlvl}</span>
        ${p.best ? `<span>🏆 ${t(TEXT.best)}: ${AG.fmt(p.best)}</span>` : ''}
        ${p.runs ? `<span>🎮 ${AG.fmt(p.runs)} ${t(TEXT.runs)}</span>` : ''}
      </div>
      <div class="hx-i-actions">
        <a class="hx-play" href="${g.dir}/index.html" id="hx-play">${t(TEXT.play)} <span>▶</span></a>
        <button class="hx-dice" type="button" id="hx-dice"><span class="hx-die">🎲</span> ${t(TEXT.surprise)}</button>
      </div>`;
    info.classList.remove('swap', 'quick');
    void info.offsetWidth;                       // restart the entrance animation
    info.classList.add(quick ? 'quick' : 'swap');
  }

  /* autoplay: runs while the hero is on screen, the tab is visible and nobody is hovering or dragging */
  let elapsed = 0, last = performance.now(), hover = false, holdUntil = 0, heroVisible = true;
  function tick(now) {
    const dt = Math.min(100, now - last);
    last = now;
    const paused = reduce || hover || drag || spinning || launching || !heroVisible || document.hidden || now < holdUntil;
    if (!paused) {
      elapsed += dt;
      const b = thumbs[cur];
      if (b) b.style.setProperty('--p', Math.min(1, elapsed / AUTO_MS).toFixed(3));
      if (elapsed >= AUTO_MS) go(cur + 1, { silent: true });
    }
    requestAnimationFrame(tick);
  }
  const userAct = () => { holdUntil = performance.now() + 9000; };
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => { heroVisible = es[0].isIntersecting; }, { threshold: 0.35 }).observe($('hx-hero'));
  }
  $('hx-hero').addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hover = true; });
  $('hx-hero').addEventListener('pointerleave', () => { hover = false; });

  $('hx-prev').addEventListener('click', () => { userAct(); go(cur - 1); });
  $('hx-next').addEventListener('click', () => { userAct(); go(cur + 1); });
  strip.addEventListener('click', e => {
    const b = e.target.closest('.hx-thumb');
    if (b) { userAct(); go(+b.dataset.i); }
  });

  /* drag / swipe the ring */
  let drag = null, suppressClick = false;
  stage.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('.hx-arrow') || spinning) return;
    drag = { x: e.clientX, y: e.clientY, sp: spacing(), moved: false, id: e.pointerId, hist: [[performance.now(), e.clientX]] };
  });
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      drag.moved = true;
      track.classList.add('dragging');
      stage.classList.add('grabbing');
      try { stage.setPointerCapture(e.pointerId); } catch (_) { /* pointer already gone */ }
    }
    drag.hist.push([performance.now(), e.clientX]);
    if (drag.hist.length > 6) drag.hist.shift();
    layout(cur - dx / drag.sp);
  }, { passive: true });
  function endDrag(e, cancel) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.moved) return;
    track.classList.remove('dragging');
    stage.classList.remove('grabbing');
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 60);
    if (cancel) { layout(cur); return; }
    const dx = e.clientX - d.x;
    const h0 = d.hist[0], h1 = d.hist[d.hist.length - 1];
    const v = (h1[1] - h0[1]) / Math.max(1, h1[0] - h0[0]);          // px per ms
    let steps = Math.round(-dx / d.sp);
    if (!steps && Math.abs(v) > 0.3) steps = v > 0 ? -1 : 1;                  // a short flick still turns one game
    else if (Math.abs(v) > 1.6 && Math.sign(steps) === -Math.sign(v)) steps -= Math.sign(v);   // a hard flick, one more
    userAct();
    go(cur + clamp(steps, -6, 6));
  }
  addEventListener('pointerup', e => endDrag(e, false));
  addEventListener('pointercancel', e => endDrag(e, true));

  track.addEventListener('click', e => {
    const c = e.target.closest('.hx-cover');
    if (!c) return;
    if (suppressClick) { e.preventDefault(); return; }
    const i = +c.dataset.i;
    if (i !== cur) { e.preventDefault(); userAct(); go(i); return; }
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    launch(GAMES[i], e.clientX, e.clientY);
  });
  track.addEventListener('dragstart', e => e.preventDefault());

  // a sideways trackpad swipe or shift+wheel turns the ring; plain vertical scrolling still scrolls the page
  let wheelLock = 0;
  stage.addEventListener('wheel', e => {
    const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.shiftKey ? e.deltaY : 0);
    if (Math.abs(dx) < 12) return;
    e.preventDefault();
    const now = performance.now();
    if (now < wheelLock) return;
    wheelLock = now + 380;
    userAct();
    go(cur + (dx > 0 ? 1 : -1));
  }, { passive: false });

  document.addEventListener('keydown', e => {
    if (launching || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest && e.target.closest('input, select, textarea')) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const r = $('hx-hero').getBoundingClientRect();
      if (r.bottom < 80 || r.top > innerHeight - 80) return;
      e.preventDefault();
      userAct();
      go(cur + (e.key === 'ArrowRight' ? 1 : -1));
    } else if (e.key === 'Enter' && document.activeElement === stage) {
      const r = covers[cur].getBoundingClientRect();
      launch(GAMES[cur], r.left + r.width / 2, r.top + r.height / 2);
    }
  });

  // the featured cover tilts toward the pointer
  if (fine && !reduce) {
    track.addEventListener('pointermove', e => {
      const c = e.target.closest('.hx-cover.on');
      covers.forEach(x => { if (x !== c) x.style.removeProperty('--rx'); });
      if (!c || drag) return;
      const r = c.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      c.style.setProperty('--rx', (-py * 14).toFixed(1) + 'deg');
      c.style.setProperty('--ry', (px * 18).toFixed(1) + 'deg');
      c.style.setProperty('--px', (px * 14).toFixed(1) + 'px');
      c.style.setProperty('--py', (py * 10).toFixed(1) + 'px');
    });
    track.addEventListener('pointerleave', () => covers.forEach(c => ['--rx', '--ry', '--px', '--py'].forEach(p => c.style.removeProperty(p))));
  }

  info.addEventListener('click', e => {
    if (e.target.closest('#hx-dice')) { surprise(); return; }
    const a = e.target.closest('#hx-play');
    if (a && !(e.ctrlKey || e.metaKey || e.shiftKey || e.button)) { e.preventDefault(); launch(GAMES[cur], e.clientX, e.clientY); }
  });

  /* Surprise me: the ring spins, slows down and lands on a random game */
  function surprise() {
    if (spinning || launching) return;
    const steps = 6 + Math.floor(Math.random() * (N - 7));
    if (reduce) { go(cur + steps); return; }
    spinning = true;
    const die = info.querySelector('.hx-die');
    if (die) die.classList.add('roll');
    let k = 0;
    const step = () => {
      k++;
      sfx('sfx-ui-click-soft', { vol: 0.28, rate: 0.9 + (k / steps) * 0.6, voices: 6 });
      go(cur + 1, { silent: true, quick: k < steps });
      if (k < steps) { setTimeout(step, 45 + Math.pow(k / steps, 3) * 360); return; }
      spinning = false;
      userAct();
      sfx('trailer-sparkle-flourish', { vol: 0.4, max: 1400 });
      const r = covers[cur].getBoundingClientRect();
      AG.fxIn(fxHost, 'cfxr3-hit-magical-stars-rainbow', r.left + r.width / 2, r.top + r.height / 2, Math.min(520, r.width * 1.6));
      covers[cur].classList.add('landed');
      setTimeout(() => covers[cur] && covers[cur].classList.remove('landed'), 700);
    };
    step();
  }

  /* ---------- iris wipe into a game ---------- */
  function launch(g, x, y) {
    if (launching) return;
    launching = true;
    sfx('rpg-item-jingle', { vol: 0.5, max: 1200 });
    sfx('trailer-woosh', { vol: 0.35, max: 900 });
    AG.fxIn(fxHost, 'cfxr2-pickup-magic-stars', x, y, 260);
    AG.fxIn(fxHost, 'cfxr-lines-poof', x, y, 320);
    const iris = document.createElement('div');
    iris.className = 'hx-iris';
    iris.style.background = g.bg;
    iris.style.setProperty('--x', x + 'px');
    iris.style.setProperty('--y', y + 'px');
    iris.innerHTML = `<div class="hx-iris-rays"></div><div class="hx-iris-art">${g.svg}</div><div class="hx-iris-title">${t(g.title)}</div>`;
    document.body.appendChild(iris);
    requestAnimationFrame(() => requestAnimationFrame(() => iris.classList.add('go')));
    setTimeout(() => { location.href = g.dir + '/index.html'; }, reduce ? 60 : 720);
  }

  /* ---------- marquee ---------- */
  function renderMarquee() {
    const items = GAMES.map((g, i) => `<button type="button" class="hx-mq-item" data-i="${i}" tabindex="-1">${t(g.title)}</button>`).join('');
    $('hx-mq').innerHTML = items + items;
  }
  $('hx-mq').addEventListener('click', e => {
    const b = e.target.closest('.hx-mq-item');
    if (!b) return;
    userAct();
    go(+b.dataset.i);
    $('hx-hero').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  });

  /* ---------- library: chips, search, sort, grid ---------- */
  const chips = $('hx-chips'), grid = $('hx-grid');
  function renderChips() {
    const count = k => k === 'all' ? N : GAMES.filter(g => g.tags.includes(k)).length;
    const keys = ['all', ...Object.keys(CATS)];
    chips.innerHTML = '<span class="hx-chip-ink" id="hx-chip-ink"></span>' + keys.map(k => {
      const label = k === 'all' ? '✦ ' + t(TEXT.all) : CATS[k].icon + ' ' + t(CATS[k].name);
      return `<button type="button" class="hx-chip${k === filter ? ' on' : ''}" data-k="${k}">${label}<b>${count(k)}</b></button>`;
    }).join('');
    requestAnimationFrame(() => moveInk(true));
  }
  function moveInk(instant) {
    const ink = $('hx-chip-ink'), on = chips.querySelector('.hx-chip.on');
    if (!ink || !on) return;
    if (instant) ink.style.transition = 'none';
    ink.style.left = on.offsetLeft + 'px';
    ink.style.top = on.offsetTop + 'px';
    ink.style.width = on.offsetWidth + 'px';
    ink.style.height = on.offsetHeight + 'px';
    if (instant) { void ink.offsetWidth; ink.style.transition = ''; }
    const l = on.offsetLeft - chips.clientWidth / 2 + on.offsetWidth / 2;
    if (chips.scrollWidth > chips.clientWidth) chips.scrollTo({ left: l, behavior: instant || reduce ? 'auto' : 'smooth' });
  }
  chips.addEventListener('click', e => {
    const b = e.target.closest('.hx-chip');
    if (!b || b.dataset.k === filter) return;
    filter = b.dataset.k;
    chips.querySelectorAll('.hx-chip').forEach(c => c.classList.toggle('on', c === b));
    moveInk(false);
    sfx('sfx-ui-click-soft', { vol: 0.4, rate: 1.2 });
    renderGrid();
  });
  let qTimer = 0;
  $('hx-q').addEventListener('input', e => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => { query = e.target.value.trim(); renderGrid(); }, 120);
  });
  $('hx-sort').addEventListener('change', e => { sort = e.target.value; sfx('sfx-ui-click-soft', { vol: 0.4 }); renderGrid(); });
  $('hx-clear').addEventListener('click', () => {
    filter = 'all'; query = ''; $('hx-q').value = '';
    renderChips(); renderGrid();
  });
  function renderToolbar() {
    $('hx-lib-title').textContent = t(TEXT.library);
    $('hx-q').placeholder = t(TEXT.search);
    $('hx-q').setAttribute('aria-label', t(TEXT.search));
    const sel = $('hx-sort');
    sel.setAttribute('aria-label', t(TEXT.sort));
    sel.innerHTML = [['featured', TEXT.sortFeatured], ['played', TEXT.sortPlayed], ['az', TEXT.sortAz], ['new', TEXT.sortNew]]
      .map(([v, l]) => `<option value="${v}"${v === sort ? ' selected' : ''}>${t(l)}</option>`).join('');
    $('hx-empty-text').textContent = t(TEXT.empty);
    $('hx-clear').textContent = t(TEXT.clear);
    $('hx-rail-title').textContent = '⏪ ' + t(TEXT.jump);
  }

  const norm = s => String(s).toLocaleLowerCase(AG.lang === 'tr' ? 'tr-TR' : 'en-US').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
  function visibleGames() {
    const q = norm(query);
    let list = GAMES.filter(g => (filter === 'all' || g.tags.includes(filter)) &&
      (!q || norm([g.title.en, g.title.tr, t(g.desc), ...g.tags.map(k => t(CATS[k].name))].join(' ')).includes(q)));
    const loc = AG.lang === 'tr' ? 'tr' : 'en';
    if (sort === 'played') list = list.map(g => [g, AG.progress(g.id).runs]).sort((a, b) => b[1] - a[1] || a[0].n - b[0].n).map(x => x[0]);
    else if (sort === 'az') list = list.slice().sort((a, b) => t(a.title).localeCompare(t(b.title), loc));
    else if (sort === 'new') list = list.slice().sort((a, b) => b.n - a.n);
    return list;
  }

  let io = null;
  function renderGrid() {
    const list = visibleGames();
    $('hx-lib-count').textContent = list.length;
    $('hx-empty').hidden = list.length > 0;
    grid.innerHTML = list.map((g, k) => {
      const p = prog(g);
      return `<a class="hx-card" href="${g.dir}/index.html" data-id="${g.id}" style="--k:${k % 8}">
        <span class="hx-card-in">
          <span class="hx-card-art" style="background:${g.bg}">
            <span class="hx-card-num">${g.n}</span>
            ${isNew(g) ? `<span class="hx-ribbon">${t(TEXT.isNew)}</span>` : ''}
            ${g.svg}
            ${p.best ? `<span class="hx-card-best">🏆 ${AG.fmt(p.best)}</span>` : ''}
            <span class="hx-card-go">▶</span>
          </span>
          <span class="hx-card-body">
            <span class="hx-card-title">${t(g.title)}</span>
            <span class="hx-card-desc">${t(g.desc)}</span>
            <span class="hx-card-meta">${tagChips(g, 'hx-mtag')}<span class="hx-mpill"><i class="ag-coin"></i>${AG.fmt(p.coins)}</span><span class="hx-mpill">⭐ ${p.mlvl}</span></span>
          </span>
        </span>
      </a>`;
    }).join('');
    const cards = [...grid.children];
    if (reduce || !('IntersectionObserver' in window)) { cards.forEach(c => c.classList.add('in')); return; }
    if (io) io.disconnect();
    io = new IntersectionObserver(es => es.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    }), { rootMargin: '0px 0px -40px 0px' });
    cards.forEach(c => io.observe(c));
  }
  if (fine && !reduce) {
    grid.addEventListener('pointermove', e => {
      const c = e.target.closest('.hx-card');
      if (!c) return;
      const inner = c.firstElementChild, r = inner.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      inner.style.setProperty('--rx', ((0.5 - py) * 12).toFixed(1) + 'deg');
      inner.style.setProperty('--ry', ((px - 0.5) * 14).toFixed(1) + 'deg');
      inner.style.setProperty('--mx', (px * 100).toFixed(0) + '%');
      inner.style.setProperty('--my', (py * 100).toFixed(0) + '%');
    });
    grid.addEventListener('pointerout', e => {
      const c = e.target.closest('.hx-card');
      if (c && !c.contains(e.relatedTarget)) ['--rx', '--ry'].forEach(p => c.firstElementChild.style.removeProperty(p));
    });
  }
  grid.addEventListener('pointerover', e => {
    const c = e.target.closest('.hx-card');
    if (c && !c.contains(e.relatedTarget) && e.pointerType === 'mouse') sfx('sfx-ui-click-soft', { vol: 0.2, rate: 1.2 });
  });
  function openFrom(e, sel) {
    const c = e.target.closest(sel);
    if (!c || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    if (railDrag.moved) return;
    launch(GAMES.find(g => g.id === c.dataset.id), e.clientX, e.clientY);
  }
  grid.addEventListener('click', e => openFrom(e, '.hx-card'));

  /* ---------- Jump back in (played games, most runs first) ---------- */
  const rail = $('hx-rail');
  function renderRail() {
    const played = GAMES.map(g => [g, AG.progress(g.id)]).filter(x => x[1].runs > 0).sort((a, b) => b[1].runs - a[1].runs).slice(0, 12);
    $('hx-rail-box').hidden = !played.length;
    rail.innerHTML = played.map(([g, p]) => `<a class="hx-mini" href="${g.dir}/index.html" data-id="${g.id}" draggable="false">
        <span class="hx-mini-art" style="background:${g.bg}">${g.svg}</span>
        <span class="hx-mini-txt"><b>${t(g.title)}</b><small>⭐ ${t(TEXT.lv)} ${p.mlvl} · ${AG.fmt(p.runs)} ${t(TEXT.runs)}</small></span>
      </a>`).join('');
  }
  // mouse users can drag the rail sideways
  const railDrag = { on: false, moved: false, x: 0, s: 0 };
  rail.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button) return;
    Object.assign(railDrag, { on: true, moved: false, x: e.clientX, s: rail.scrollLeft });
  });
  addEventListener('pointermove', e => {
    if (!railDrag.on) return;
    const dx = e.clientX - railDrag.x;
    if (Math.abs(dx) > 6) railDrag.moved = true;
    if (railDrag.moved) rail.scrollLeft = railDrag.s - dx;
  }, { passive: true });
  addEventListener('pointerup', () => { if (railDrag.on) { railDrag.on = false; setTimeout(() => { railDrag.moved = false; }, 0); } });
  rail.addEventListener('click', e => openFrom(e, '.hx-mini'));
  rail.addEventListener('dragstart', e => e.preventDefault());

  /* ---------- Hall of Fame ---------- */
  function renderFame() {
    $('hub-fame').innerHTML = `<h2>🏆 ${t(TEXT.fame)}</h2><table class="ag-board"><thead><tr><th>${t(TEXT.game)}</th><th>${t(TEXT.champ)}</th><th>${t(TEXT.top)}</th><th>${t(TEXT.coins)}</th></tr></thead><tbody>` +
      GAMES.map(g => {
        const pr = AG.progress(g.id), top = pr.board[0];
        return `<tr><td><a href="${g.dir}/index.html">${t(g.title)}</a></td><td>${top ? AG.esc(top.n) : `<i>${t(TEXT.none)}</i>`}</td>
          <td>${top ? AG.fmt(top.s) : '-'}</td><td><i class="ag-coin"></i>${AG.fmt(pr.coins)}</td></tr>`;
      }).join('') + '</tbody></table>';
  }

  /* ---------- page ---------- */
  function renderAll() {
    document.title = 'AkinerGames';
    $('hub-lang').textContent = t(TEXT.lang);
    $('hub-tag').textContent = t(TEXT.tag);
    $('hub-footer').innerHTML = `${t(TEXT.footer)} · <a href="assets/sounds/CREDITS.txt">${t(TEXT.credits)}</a>`;
    $('hub-mute').textContent = AG.muted ? '🔇' : '🔊';
    renderStats();
    buildHero();
    go(cur, { silent: true, instant: true });
    renderMarquee();
    renderToolbar();
    renderChips();
    renderRail();
    renderGrid();
    renderFame();
  }
  $('hub-lang').addEventListener('click', () => {
    AG.setLang(AG.lang === 'en' ? 'tr' : 'en');
    sfx('sfx-page-turn', { vol: 0.4, max: 700 });
  });
  $('hub-mute').addEventListener('click', () => {
    AG.setMuted(!AG.muted);
    sfx('sfx-ui-click-soft', { vol: 0.5 });
    $('hub-mute').textContent = AG.muted ? '🔇' : '🔊';
  });
  let rz = 0;
  addEventListener('resize', () => {
    cancelAnimationFrame(rz);
    rz = requestAnimationFrame(() => { layout(cur); moveInk(true); centerThumb(true); });
  });
  addEventListener('ag-lang', renderAll);
  addEventListener('pageshow', e => {
    // coming back from a game (back button / bfcache): drop the iris and refresh the progress numbers
    document.querySelectorAll('.hx-iris').forEach(n => n.remove());
    launching = false;
    if (e.persisted) renderAll();
  });
  renderAll();
  requestAnimationFrame(tick);
})();
