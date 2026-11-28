/* NEW GAME TEMPLATE: copy this folder to NN-your-game/ and rename everything marked TODO.
   It already follows DESIGN-RULES.md: coins (coinRate + addCoins), 3 upgrades read with api.lvl(), mastery.
   The shell adds the shop, the Lucky Coins upgrade, Mastery and the top-10 leaderboard by itself. */
(function () {
  const { W, H, cel, rand } = AG;

  let A, stars, player, fx, timeLeft;
  let speedK = 1, reach = 30, shields = 0;          // set from the upgrades at the start of every run

  function init(api) { A = api; }

  function reset(api) {
    // Rule 2: read every upgrade here, once per run
    speedK = 1 + 0.1 * api.lvl('speed');
    reach = 30 + 12 * api.lvl('reach');
    shields = api.lvl('shield');
    player = { x: W / 2, y: H / 2 };
    stars = Array.from({ length: 6 }, () => ({ x: rand(60, W - 60), y: rand(120, H - 60) }));
    fx = []; timeLeft = 30;
  }

  // Rule 4: touch works through the shell's pointer hooks (api.pointer follows a dragged finger too)
  function down(x, y, api) { /* TODO: tap action; api.pointer.type is 'mouse' | 'touch' | 'pen' */ }

  function update(dt, api) {
    // TODO: your core loop
    const k = Math.min(1, dt * 6 * speedK);
    player.x += (api.pointer.x - player.x) * k; player.y += (api.pointer.y - player.y) * k;
    for (const s of stars) {
      if (Math.hypot(s.x - player.x, s.y - player.y) < reach) {
        api.addScore(10);
        api.addCoins(1);                                 // Rule 1: an in-run coin source
        api.sfx('item-pickup', { vol: 0.5 });
        api.fx('cfxr2-pickup-magic-star', s.x, s.y, 110);
        cel.burst(fx, s.x, s.y, 10, ['#ffd23f', '#ffffff']);
        s.x = rand(60, W - 60); s.y = rand(120, H - 60);
      }
    }
    timeLeft -= dt;
    if (timeLeft <= 0) {
      if (shields > 0) { shields--; timeLeft = 8; api.sfx('sfx-shield-block', { vol: 0.6 }); return; } // second chance
      api.end();
    }
  }

  function draw(ctx, api) {
    cel.sky(ctx, '#5cc3ff', '#d6f4ff');
    for (const s of stars) cel.star(ctx, s.x, s.y, 18, 8, 5, '#ffd23f', { line: 4, depth: 4 }, api.time);
    cel.circle(ctx, player.x, player.y, 24, '#ff5a8a', { line: 5, depth: 6 });
    cel.particles(ctx, fx, 1 / 60);
    if (api.state !== 'menu') cel.text(ctx, `${Math.ceil(timeLeft)}s`, W - 70, 40, 32, '#ffffff');
  }

  AG.create({
    id: 'template',                                      // TODO: a short unique id (it names the save)
    title: { en: 'New Game', tr: 'Yeni Oyun' },          // TODO
    help: { en: 'Collect the stars before time runs out!', tr: 'Süre bitmeden yıldızları topla!' },
    controls: { en: 'Drag your finger or move the mouse', tr: 'Parmağını sürükle ya da fareyi hareket ettir' },   // Rule 4: name the touch gesture
    ambient: ['birds-1', 0.12],
    coinRate: 0.1,                                       // coins per score point: a decent run pays about 20-60
    mastery: 400,                                        // score needed for Mastery level 1 (about 3-5 good runs)
    upgrades: [                                          // 3+ upgrades that change the core loop
      { id: 'speed', icon: '👟', max: 5, cost: 30, name: { en: 'Quick Feet', tr: 'Hızlı Ayaklar' }, desc: { en: '+10% speed per level', tr: 'Seviye başına +%10 hız' } },
      { id: 'reach', icon: '🧲', max: 4, cost: 35, name: { en: 'Star Magnet', tr: 'Yıldız Mıknatısı' }, desc: { en: 'Grab stars from further away', tr: 'Yıldızları daha uzaktan topla' } },
      { id: 'shield', icon: '🛡️', max: 2, cost: 80, grow: 2.2, name: { en: 'Overtime', tr: 'Uzatma' }, desc: { en: '+8 seconds once per level', tr: 'Seviye başına bir kez +8 saniye' } }
    ],
    init, reset, update, draw, down
  });
})();
