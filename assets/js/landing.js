/* AkinerGames hub: builds the game grid in English or Turkish. */
(function () {
  'use strict';
  const S = 'stroke="#1a1030" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"';
  const GAMES = [
    { id: 'rocket', dir: '01-rocket-me-up', bg: 'linear-gradient(180deg,#2a1a6b,#6ec9ff)',
      title: { en: 'Rocket Me Up!', tr: 'Roketle Beni!' },
      desc: { en: 'Launch a tiny character into space using slingshots and mid-air boosters, collecting fuel cans to reach new altitudes.',
              tr: 'Sapanlar ve havada ateşlenen roketlerle minik bir karakteri uzaya fırlat, yakıt bidonları toplayarak yeni irtifalara ulaş.' },
      svg: `<svg viewBox="0 0 120 90"><circle cx="20" cy="18" r="3" fill="#fff"/><circle cx="98" cy="26" r="2.5" fill="#fff"/><circle cx="88" cy="10" r="2" fill="#fff"/>
        <path d="M60 6 C76 20 78 44 70 62 L50 62 C42 44 44 20 60 6Z" fill="#ff5a8a" ${S}/><circle cx="60" cy="32" r="8" fill="#6ec9ff" ${S}/>
        <path d="M50 50 L38 66 L50 62Z M70 50 L82 66 L70 62Z" fill="#ffd23f" ${S}/><path d="M52 64 L60 86 L68 64Z" fill="#ff9f1c" ${S}/></svg>` },
    { id: 'skyline', dir: '02-slice-the-skyline', bg: 'linear-gradient(180deg,#ff9a5a,#ffd36e)',
      title: { en: 'Slice the Skyline', tr: 'Ufku Dilimle' },
      desc: { en: 'Cut falling geometric blocks with mouse swipes to balance a fragile tower without letting the pieces topple off the platform.',
              tr: 'Düşen geometrik blokları fare kaydırmalarıyla kes, parçaları platformdan düşürmeden kırılgan kuleyi dengede tut.' },
      svg: `<svg viewBox="0 0 120 90"><rect x="22" y="76" width="76" height="10" rx="3" fill="#8b6b4a" ${S}/>
        <rect x="34" y="58" width="52" height="18" rx="3" fill="#4d96ff" ${S}/><rect x="40" y="40" width="44" height="18" rx="3" fill="#6bcb77" ${S}/>
        <rect x="44" y="22" width="34" height="18" rx="3" fill="#ffd23f" ${S}/><path d="M18 30 L100 6" stroke="#fff" stroke-width="5" stroke-dasharray="8 6" stroke-linecap="round"/>
        <rect x="88" y="10" width="16" height="16" rx="3" fill="#ff5a8a" ${S} transform="rotate(25 96 18)"/></svg>` },
    { id: 'drift', dir: '03-neon-drift-king', bg: 'linear-gradient(180deg,#14092e,#4b1a7a)',
      title: { en: 'Neon Drift King', tr: 'Neon Yanlama Kralı' },
      desc: { en: 'Hold one button to drift a glowing sports car around sharp 90-degree corners on an endless floating track.',
              tr: 'Tek tuşa basılı tutarak parlayan spor arabanı sonsuz, havada süzülen bir pistin keskin 90 derecelik virajlarında yanlat.' },
      svg: `<svg viewBox="0 0 120 90"><path d="M6 70 L70 70 L70 10" fill="none" stroke="#1a1030" stroke-width="26" stroke-linejoin="miter"/>
        <path d="M6 70 L70 70 L70 10" fill="none" stroke="#ff4fd8" stroke-width="20" stroke-linejoin="miter"/><path d="M6 70 L70 70 L70 10" fill="none" stroke="#2a1d5c" stroke-width="12" stroke-linejoin="miter"/>
        <g transform="rotate(-30 74 60)"><rect x="54" y="48" width="42" height="24" rx="8" fill="#29e7ff" ${S}/><rect x="74" y="52" width="12" height="16" rx="3" fill="#1a1030"/></g>
        <circle cx="40" cy="78" r="5" fill="#fff" opacity=".7"/><circle cx="30" cy="80" r="4" fill="#fff" opacity=".5"/></svg>` },
    { id: 'bubble', dir: '04-bubble-pop-alchemy', bg: 'linear-gradient(180deg,#3b1f6e,#8f5cff)',
      title: { en: 'Bubble Pop Alchemy', tr: 'Baloncuk Simyacısı' },
      desc: { en: 'Shoot colored potions at descending bubbles to trigger chain-reaction explosions before they cross the bottom line.',
              tr: 'Alçalan baloncuklara renkli iksirler fırlat, alt çizgiyi geçmeden zincirleme patlamalar başlat.' },
      svg: `<svg viewBox="0 0 120 90"><circle cx="30" cy="20" r="12" fill="#ff5d8f" ${S}/><circle cx="54" cy="20" r="12" fill="#4cc9f0" ${S}/><circle cx="78" cy="20" r="12" fill="#ffd166" ${S}/>
        <circle cx="42" cy="40" r="12" fill="#80ed99" ${S}/><circle cx="66" cy="40" r="12" fill="#ff5d8f" ${S}/><circle cx="90" cy="40" r="12" fill="#b388ff" ${S}/>
        <path d="M46 62 L74 62 L80 86 L40 86Z" fill="#3a2b5c" ${S}/><circle cx="60" cy="60" r="9" fill="#4cc9f0" ${S}/></svg>` },
    { id: 'gravity', dir: '05-gravity-flipper', bg: 'linear-gradient(180deg,#0f3b57,#20c3b0)',
      title: { en: 'Gravity Flipper', tr: 'Yerçekimi Cambazı' },
      desc: { en: 'Click anywhere to invert gravity and sprint across ceilings and floors to dodge laser traps in a futuristic lab.',
              tr: 'Herhangi bir yere tıklayarak yerçekimini tersine çevir, fütüristik bir laboratuvarda tavan ve zeminde koşarak lazer tuzaklarından kaç.' },
      svg: `<svg viewBox="0 0 120 90"><rect x="4" y="4" width="112" height="12" fill="#c7d6e8" ${S}/><rect x="4" y="74" width="112" height="12" fill="#c7d6e8" ${S}/>
        <rect x="80" y="16" width="10" height="34" fill="#ff3b5c" ${S}/><rect x="30" y="18" width="26" height="26" rx="8" fill="#ffd23f" ${S}/>
        <circle cx="40" cy="30" r="3" fill="#1a1030"/><circle cx="48" cy="30" r="3" fill="#1a1030"/><path d="M43 50 L43 66 M36 60 L43 68 L50 60" fill="none" ${S}/></svg>` },
    { id: 'plane', dir: '06-paper-plane-odyssey', bg: 'linear-gradient(180deg,#ffe8b8,#9fd8ff)',
      title: { en: 'Paper Plane Odyssey', tr: 'Kağıt Uçak Serüveni' },
      desc: { en: 'Guide a fragile paper airplane through windy office rooms, catching warm air vents to stay aloft as long as possible.',
              tr: 'Kırılgan bir kağıt uçağı rüzgarlı ofis odalarında yönlendir, sıcak hava menfezlerini yakalayarak olabildiğince uzun süre havada kal.' },
      svg: `<svg viewBox="0 0 120 90"><path d="M20 70 Q30 50 22 30 M36 74 Q46 54 38 34" fill="none" stroke="#ff9f1c" stroke-width="5" stroke-linecap="round" opacity=".8"/>
        <path d="M14 46 L104 18 L54 54Z" fill="#ffffff" ${S}/><path d="M54 54 L104 18 L62 72Z" fill="#d6e4ff" ${S}/><path d="M54 54 L60 64 L104 18" fill="none" ${S}/>
        <rect x="10" y="78" width="40" height="8" rx="2" fill="#8a9bb0" ${S}/></svg>` },
    { id: 'ninja', dir: '07-shadow-ninja-dash', bg: 'linear-gradient(180deg,#120b2e,#3a2a7a)',
      title: { en: 'Shadow Ninja Dash', tr: 'Gölge Ninja Koşusu' },
      desc: { en: 'Tap to teleport between rooftop shadows, slicing lanterns for speed boosts while avoiding spotlight beams.',
              tr: 'Çatılardaki gölgeler arasında ışınlanmak için dokun, hız için fenerleri kes ve projektör ışıklarından kaçın.' },
      svg: `<svg viewBox="0 0 120 90"><circle cx="92" cy="20" r="13" fill="#fff6c8" ${S}/><path d="M0 70 L40 70 L40 90 L0 90Z M60 62 L120 62 L120 90 L60 90Z" fill="#2b2050" ${S}/>
        <path d="M24 0 L6 70 L46 70Z" fill="#fff6a0" opacity=".35"/><circle cx="54" cy="40" r="14" fill="#1a1030" ${S}/><rect x="44" y="35" width="20" height="7" rx="3" fill="#fff"/>
        <path d="M66 36 L84 30 M66 42 L82 44" ${S}/><rect x="96" y="40" width="12" height="16" rx="4" fill="#ff5a3a" ${S}/></svg>` },
    { id: 'planet', dir: '08-tiny-planet-hopper', bg: 'linear-gradient(180deg,#0b0a2e,#3a1b6b)',
      title: { en: 'Tiny Planet Hopper', tr: 'Minik Gezegen Zıpzıpı' },
      desc: { en: "Leap from one spinning mini-planet to another using each planet's orbital pull to slingshot across the galaxy.",
              tr: 'Dönen bir minik gezegenden diğerine zıpla, her gezegenin çekim gücüyle galaksi boyunca sapan gibi fırla.' },
      svg: `<svg viewBox="0 0 120 90"><circle cx="34" cy="56" r="22" fill="#5de2a5" ${S}/><ellipse cx="34" cy="56" rx="34" ry="9" fill="none" stroke="#ffd23f" stroke-width="5"/>
        <circle cx="94" cy="24" r="14" fill="#ff7bb8" ${S}/><path d="M48 34 Q66 6 82 18" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="5 6" stroke-linecap="round"/>
        <circle cx="64" cy="20" r="7" fill="#fff" ${S}/><circle cx="12" cy="14" r="2.5" fill="#fff"/><circle cx="108" cy="70" r="2.5" fill="#fff"/></svg>` },
    { id: 'sushi', dir: '09-sushi-stack-attack', bg: 'linear-gradient(180deg,#ffb3c6,#ffe2a8)',
      title: { en: 'Sushi Stack Attack', tr: 'Suşi Kulesi' },
      desc: { en: 'Drop falling sushi rolls onto a moving plate with pinpoint timing to build the tallest, wobbliest tower possible.',
              tr: 'Düşen suşi rulolarını kusursuz zamanlamayla hareket eden tabağa bırak, en yüksek ve en sallantılı kuleyi kur.' },
      svg: `<svg viewBox="0 0 120 90"><ellipse cx="60" cy="80" rx="46" ry="8" fill="#fff" ${S}/>
        <rect x="38" y="56" width="44" height="20" rx="9" fill="#2d3b2a" ${S}/><rect x="42" y="58" width="36" height="8" rx="4" fill="#fff"/>
        <rect x="42" y="34" width="42" height="20" rx="9" fill="#2d3b2a" ${S}/><rect x="46" y="36" width="34" height="8" rx="4" fill="#ff8a65"/>
        <rect x="36" y="12" width="40" height="20" rx="9" fill="#2d3b2a" ${S}/><rect x="40" y="14" width="32" height="8" rx="4" fill="#ffd23f"/></svg>` },
    { id: 'laser', dir: '10-laser-mirror-maze', bg: 'linear-gradient(180deg,#132a4a,#2f6fa8)',
      title: { en: 'Laser Mirror Maze', tr: 'Lazer Ayna Labirenti' },
      desc: { en: 'Rotate floating mirrors with a single click to bounce a laser beam around obstacles and hit the crystal target.',
              tr: 'Yüzen aynaları tek tıkla döndür, lazer ışınını engellerin etrafından sektirerek kristal hedefe ulaştır.' },
      svg: `<svg viewBox="0 0 120 90"><rect x="4" y="16" width="16" height="16" rx="3" fill="#8a9bb0" ${S}/>
        <path d="M20 24 L66 24 L66 70 L92 70" fill="none" stroke="#ff2e63" stroke-width="6" stroke-linecap="round"/>
        <path d="M58 16 L74 32" stroke="#1a1030" stroke-width="10" stroke-linecap="round"/><path d="M58 16 L74 32" stroke="#bff6ff" stroke-width="5" stroke-linecap="round"/>
        <path d="M58 62 L74 78" stroke="#1a1030" stroke-width="10" stroke-linecap="round"/><path d="M58 62 L74 78" stroke="#bff6ff" stroke-width="5" stroke-linecap="round"/>
        <path d="M104 56 L114 70 L104 84 L94 70Z" fill="#b388ff" ${S}/><rect x="80" y="34" width="20" height="20" rx="3" fill="#4a3f6b" ${S}/></svg>` },
    { id: 'grapple', dir: '11-grapple-hook-hero', bg: 'linear-gradient(180deg,#4a2d7a,#ff9f6b)',
      title: { en: 'Grapple Hook Hero', tr: 'Kanca Kahramanı' },
      desc: { en: 'Swing across a crumbling canyon by latching onto floating rocks, building momentum to launch over huge chasms.',
              tr: 'Havada süzülen kayalara kanca atarak ufalanan bir kanyonun üzerinden savrul, hız kazanıp dev uçurumların üstünden fırla.' },
      svg: `<svg viewBox="0 0 120 90"><path d="M0 90 L0 70 L18 64 L30 76 L46 68 L62 80 L80 70 L98 78 L120 66 L120 90Z" fill="#2b1236" ${S}/>
        <path d="M66 14 L104 12 L100 22 L88 36 L78 26 L68 22Z" fill="#c46e43" ${S}/><path d="M66 14 Q84 6 104 12 Q84 16 66 14Z" fill="#8fd14f" ${S}/>
        <path d="M84 24 L44 58" stroke="#1a1030" stroke-width="7" stroke-linecap="round"/><path d="M84 24 L44 58" stroke="#e0a060" stroke-width="3" stroke-linecap="round"/>
        <path d="M44 58 Q28 66 14 58" fill="none" stroke="#ff4d5e" stroke-width="5" stroke-linecap="round"/>
        <rect x="34" y="52" width="16" height="16" rx="5" fill="#2d9cdb" ${S}/><circle cx="44" cy="46" r="8" fill="#ffcf9e" ${S}/>
        <circle cx="20" cy="30" r="5" fill="#ffd23f" ${S}/><path d="M24 14 L30 20 L24 26 L18 20Z" fill="#5ee7ff" ${S}/></svg>` },
    { id: 'gulp', dir: '12-gulp-and-grow', bg: 'linear-gradient(180deg,#1fb5e8,#0a3a74)',
      title: { en: 'Gulp & Grow', tr: 'Yut ve Büyü' },
      desc: { en: 'Swim around a reef eating fish smaller than you to grow larger while dodging giant predators.',
              tr: 'Resifte yüzüp kendinden küçük balıkları yiyerek büyü, bu sırada dev yırtıcılardan kaç.' },
      svg: `<svg viewBox="0 0 120 90"><path d="M0 90 L0 80 Q20 72 40 80 Q60 88 80 78 Q100 70 120 80 L120 90Z" fill="#f4d58d" ${S}/>
        <path d="M20 66 Q24 50 18 38 M104 68 Q100 54 106 42" fill="none" stroke="#3fbf5f" stroke-width="6" stroke-linecap="round"/>
        <path d="M22 44 L8 30 L10 44 L8 58Z" fill="#ffd23f" ${S}/><ellipse cx="42" cy="44" rx="26" ry="20" fill="#ff8fd0" ${S}/>
        <circle cx="54" cy="38" r="6" fill="#fff" ${S}/><circle cx="56" cy="38" r="2.5" fill="#1a1030"/><path d="M68 44 L56 48 L68 52Z" fill="#7a1640" ${S}/>
        <ellipse cx="92" cy="40" rx="16" ry="11" fill="none" stroke="#5dff6e" stroke-width="4" stroke-dasharray="6 4"/>
        <path d="M100 40 L108 33 L107 40 L108 47Z" fill="#ff8c42" ${S}/><ellipse cx="90" cy="40" rx="10" ry="7" fill="#ff8c42" ${S}/>
        <circle cx="14" cy="14" r="4" fill="none" stroke="#fff" stroke-width="2.5"/><circle cx="74" cy="12" r="3" fill="none" stroke="#fff" stroke-width="2.5"/></svg>` },
    { id: 'catapult', dir: '13-catapult-castle', bg: 'linear-gradient(180deg,#62c4ff,#ffe9b8)',
      title: { en: 'Catapult Castle', tr: 'Mancınık Kalesi' },
      desc: { en: 'Pull back and launch boulders, bombs, and cluster rocks to demolish enemy towers in as few shots as possible.',
              tr: 'Geri çek ve fırlat: kayalar, bombalar ve salkım kayalarla düşman kulelerini olabildiğince az atışta yerle bir et.' },
      svg: `<svg viewBox="0 0 120 90"><path d="M0 90 L0 76 L120 76 L120 90Z" fill="#a8703f" ${S}/><path d="M0 76 L120 76" stroke="#7ed957" stroke-width="6"/>
        <rect x="80" y="44" width="8" height="32" fill="#e0a05a" ${S}/><rect x="104" y="44" width="8" height="32" fill="#e0a05a" ${S}/>
        <rect x="76" y="36" width="40" height="8" fill="#b3bdd0" ${S}/><rect x="76" y="26" width="9" height="10" fill="#b3bdd0" ${S}/><rect x="107" y="26" width="9" height="10" fill="#b3bdd0" ${S}/>
        <circle cx="96" cy="66" r="7" fill="#86dc56" ${S}/><path d="M89 63 A7 7 0 0 1 103 63Z" fill="#b9c3d6" ${S}/>
        <path d="M10 70 L50 70 L46 62 L14 62Z" fill="#a8662f" ${S}/><circle cx="16" cy="72" r="6" fill="#8b5226" ${S}/><circle cx="44" cy="72" r="6" fill="#8b5226" ${S}/>
        <path d="M30 64 L44 30" stroke="#1a1030" stroke-width="10" stroke-linecap="round"/><path d="M30 64 L44 30" stroke="#c98444" stroke-width="5" stroke-linecap="round"/>
        <path d="M60 24 Q66 18 72 26" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="4 4"/><circle cx="56" cy="22" r="8" fill="#a39486" ${S}/></svg>` },
    { id: 'toyfort', dir: '14-toy-fortress', bg: 'linear-gradient(180deg,#d9a066,#8a5528)',
      title: { en: 'Toy Fortress', tr: 'Oyuncak Kalesi' },
      desc: { en: 'Place wind-up soldiers and rubber-band turrets on a bedroom desk to stop waves of invading paper monsters.',
              tr: 'Yatak odasındaki masaya kurmalı askerler ve lastik taretler yerleştir, dalga dalga saldıran kâğıt canavarları durdur.' },
      svg: `<svg viewBox="0 0 120 90"><rect x="0" y="52" width="120" height="22" rx="3" fill="#ffd65a" ${S}/>
        <path d="M14 52 L14 60 M26 52 L26 57 M38 52 L38 60 M50 52 L50 57 M62 52 L62 60 M74 52 L74 57" stroke="#1a1030" stroke-width="2"/>
        <rect x="84" y="26" width="16" height="40" rx="2" fill="#e63946" ${S}/><rect x="98" y="34" width="16" height="32" rx="2" fill="#3a86ff" ${S}/>
        <path d="M106 34 L106 14 L118 18 L106 22" fill="#06d6a0" ${S}/>
        <path d="M44 63 L30 54 L36 63 L30 72Z" fill="#cfe6ff" ${S}/><path d="M64 70 L56 58 L68 54 L74 64Z" fill="#efe9d8" ${S}/>
        <rect x="12" y="28" width="14" height="16" rx="3" fill="#e63946" ${S}/><circle cx="19" cy="22" r="6" fill="#ffd9b3" ${S}/>
        <rect x="13" y="4" width="12" height="13" rx="4" fill="#1d1b33" ${S}/><path d="M26 32 L42 26" stroke="#1a1030" stroke-width="7" stroke-linecap="round"/><path d="M26 32 L42 26" stroke="#8b5a2b" stroke-width="3" stroke-linecap="round"/>
        <rect x="14" y="44" width="4" height="8" fill="#2b3a8c" ${S}/><rect x="20" y="44" width="4" height="8" fill="#2b3a8c" ${S}/></svg>` },
    { id: 'missile', dir: '15-missile-dodger', bg: 'linear-gradient(180deg,#49b4ff,#ffe3a3)',
      title: { en: 'Missile Dodger', tr: 'Füze Atlatmaca' },
      desc: { en: 'Steer a tiny stunt plane with your mouse to dodge homing missiles and trick them into crashing into each other.',
              tr: 'Minik bir akrobasi uçağını fareyle yönlendir, güdümlü füzelerden kaç ve onları birbirine çarptırmak için kandır.' },
      svg: `<svg viewBox="0 0 120 90"><path d="M6 84 Q34 80 56 66 M116 86 Q104 74 98 62" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-dasharray="1 10"/>
        <path d="M80 40 L85 50 L96 46 L91 56 L102 62 L90 64 L90 76 L81 67 L71 74 L72 63 L60 59 L72 54Z" fill="#ffd23f" ${S}/><circle cx="81" cy="59" r="7" fill="#ff7a2f" ${S}/>
        <rect x="12" y="13" width="7" height="22" rx="3" fill="#ffd23f" ${S}/><rect x="27" y="3" width="11" height="42" rx="4" fill="#ffd23f" ${S}/>
        <rect x="10" y="19" width="40" height="10" rx="5" fill="#ff4d5e" ${S}/><circle cx="34" cy="24" r="4" fill="#6ec9ff" stroke="#1a1030" stroke-width="3"/>
        <path d="M54 12 L54 36" stroke="#1a1030" stroke-width="4" stroke-linecap="round"/>
        <path d="M50 70 L62 62 L66 67 L54 75Z" fill="#fff" ${S}/><path d="M62 62 L70 61 L66 67Z" fill="#ff4d5e" ${S}/>
        <path d="M100 60 L96 50 L101 48 L105 57Z" fill="#fff" ${S}/><path d="M96 50 L94 43 L101 48Z" fill="#9b6bd6" ${S}/></svg>` },
    { id: 'doodle', dir: '16-doodle-bridge', bg: 'linear-gradient(180deg,#fff4d6,#9fd8ff)',
      title: { en: 'Doodle Bridge', tr: 'Çizgi Köprü' },
      desc: { en: 'Draw a single continuous line with your cursor to create a ramp that carries a tiny car safely across deadly gaps.',
              tr: 'İmlecinle tek ve kesintisiz bir çizgi çiz; minik bir arabayı ölümcül boşlukların üzerinden güvenle geçiren bir rampa yap.' },
      svg: `<svg viewBox="0 0 120 90"><rect x="-4" y="52" width="34" height="42" fill="#d9a066" ${S}/><rect x="90" y="44" width="34" height="50" fill="#d9a066" ${S}/>
        <path d="M28 84 Q60 74 92 84 L92 92 L28 92Z" fill="#4da3ff" ${S}/>
        <path d="M14 52 Q58 22 104 44" fill="none" stroke="#1a1030" stroke-width="11" stroke-linecap="round"/><path d="M14 52 Q58 22 104 44" fill="none" stroke="#ff9f1c" stroke-width="5" stroke-linecap="round"/>
        <rect x="42" y="22" width="26" height="10" rx="4" fill="#ff4d5e" ${S} transform="rotate(-12 55 27)"/><circle cx="46" cy="36" r="5" fill="#2b2840" ${S}/><circle cx="64" cy="32" r="5" fill="#2b2840" ${S}/>
        <path d="M104 44 L104 14" stroke="#1a1030" stroke-width="4" stroke-linecap="round"/><path d="M104 15 L118 20 L104 26Z" fill="#ffd23f" ${S}/>
        <path d="M84 8 L88 16 L80 12 L90 12 L82 16Z" fill="#ffd23f" stroke="#1a1030" stroke-width="2" stroke-linejoin="round"/></svg>` },
    { id: 'rhythm', dir: '17-rhythm-sword', bg: 'linear-gradient(180deg,#2a0f5c,#ff7eb3)',
      title: { en: 'Rhythm Sword', tr: 'Ritim Kılıcı' },
      desc: { en: 'Slash incoming glowing notes in time with an upbeat soundtrack using simple left-and-right clicks.',
              tr: 'Basit sol ve sağ tıklamalarla, gelen parlayan notaları neşeli bir müziğin ritmine uyarak kes.' },
      svg: `<svg viewBox="0 0 120 90"><circle cx="60" cy="40" r="26" fill="#ffb04a" ${S}/>
        <circle cx="16" cy="52" r="12" fill="#3fd8ff" ${S}/><path d="M13 46 L20 52 L13 58" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="104" cy="52" r="12" fill="#ff5fa8" ${S}/><path d="M107 46 L100 52 L107 58" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M24 78 Q60 16 100 24" fill="none" stroke="#1a1030" stroke-width="12" stroke-linecap="round"/><path d="M24 78 Q60 16 100 24" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/>
        <path d="M30 70 L38 80 M26 74 L36 66" stroke="#1a1030" stroke-width="5" stroke-linecap="round"/>
        <path d="M74 6 L74 22 M74 6 L84 9" stroke="#1a1030" stroke-width="4" stroke-linecap="round" fill="none"/><circle cx="70" cy="22" r="5" fill="#ffd23f" stroke="#1a1030" stroke-width="3"/></svg>` },
    { id: 'thief', dir: '18-sneaky-thief', bg: 'linear-gradient(180deg,#2a1a3c,#6a4689)',
      title: { en: 'Sneaky Thief', tr: 'Sinsi Hırsız' },
      desc: { en: 'Hold to tiptoe past sleeping guards and release to freeze behind statues before their flashlight beams sweep over you.',
              tr: 'Uyuyan bekçilerin yanından parmak ucunda geçmek için basılı tut, fener ışıkları üstüne gelmeden heykellerin arkasında donmak için bırak.' },
      svg: `<svg viewBox="0 0 120 90"><path d="M118 30 L44 58 L44 86 L118 50Z" fill="#ffe08a" opacity="0.5"/>
        <rect x="100" y="24" width="18" height="12" rx="3" fill="#cfd3e6" ${S} transform="rotate(-20 109 30)"/>
        <rect x="26" y="66" width="36" height="28" rx="10" fill="#f4f1ff" ${S}/><path d="M28 74 H60 M28 83 H60" stroke="#2b2840" stroke-width="5"/>
        <circle cx="16" cy="66" r="13" fill="#b98049" ${S}/>
        <circle cx="46" cy="48" r="20" fill="#ffcf9e" ${S}/><path d="M25 46 A21 21 0 0 1 67 46Z" fill="#2b2840" ${S}/><circle cx="40" cy="25" r="5" fill="#ff5a6e" ${S}/>
        <rect x="26" y="48" width="42" height="12" rx="6" fill="#1d1a2e" ${S}/><circle cx="44" cy="54" r="3.5" fill="#fff"/><circle cx="57" cy="54" r="3.5" fill="#fff"/>
        <path d="M84 70 L91 62 L103 62 L110 70 L97 86Z" fill="#3fd8ff" ${S}/><path d="M98 8 L101 15 L108 16 L102 20 L104 27 L98 23 L92 27 L94 20 L88 16 L95 15Z" fill="#ffd23f" stroke="#1a1030" stroke-width="2.5" stroke-linejoin="round"/></svg>` },
    { id: 'lava', dir: '19-lava-floor-jumper', bg: 'linear-gradient(180deg,#2a0c2c,#ff6a1a)',
      title: { en: 'Lava Floor Jumper', tr: 'Lav Zemini Zıplayışı' },
      desc: { en: 'Hop upward across sinking stone pillars as rising lava chases you from below, grabbing jetpacks for quick escapes.',
              tr: 'Aşağıdan yükselen lav peşindeyken batan taş sütunların üzerinden yukarı zıpla, hızlı kaçışlar için jetpakleri kap.' },
      svg: `<svg viewBox="0 0 120 90"><path d="M-4 70 Q14 62 30 70 T62 70 T94 70 T126 70 L126 94 L-4 94Z" fill="#ff7a1a" ${S}/>
        <circle cx="40" cy="80" r="4" fill="#ffe45c" ${S}/><circle cx="88" cy="82" r="3" fill="#ffe45c" ${S}/>
        <rect x="8" y="50" width="34" height="8" rx="3" fill="#a99bc4" ${S}/><path d="M12 58 L38 58 L36 66 L28 62 L20 67 L14 62Z" fill="#7a6c94" ${S}/>
        <rect x="74" y="26" width="34" height="8" rx="3" fill="#a99bc4" ${S}/><path d="M78 34 L104 34 L102 42 L94 38 L86 43 L80 38Z" fill="#7a6c94" ${S}/>
        <path d="M30 44 Q58 0 90 20" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 9"/>
        <circle cx="58" cy="22" r="11" fill="#34c6b4" ${S}/><path d="M47 18 A11 11 0 0 1 69 18Z" fill="#ffd23f" ${S}/>
        <circle cx="62" cy="23" r="3.5" fill="#fff" stroke="#1a1030" stroke-width="2"/><circle cx="91" cy="12" r="5" fill="#ffd23f" ${S}/></svg>` },
    { id: 'golf', dir: '20-pocket-golf-madness', bg: 'linear-gradient(180deg,#5fd35a,#2f8f3a)',
      title: { en: 'Pocket Golf Madness', tr: 'Cep Golfü Çılgınlığı' },
      desc: { en: 'Flick a golf ball through compact mini-golf courses filled with portals, conveyor belts, and bounce pads in one stroke.',
              tr: 'Portallar, yürüyen bantlar ve sekme pedleriyle dolu minik golf parkurlarında topu tek vuruşta deliğe yolla.' },
      svg: `<svg viewBox="0 0 120 90"><rect x="6" y="18" width="108" height="66" rx="12" fill="#c8843f" ${S}/><rect x="15" y="27" width="90" height="48" rx="7" fill="#79d155" ${S}/>
        <circle cx="32" cy="60" r="9" fill="#ff9f1c" ${S}/><circle cx="32" cy="60" r="3.5" fill="#1a1030"/>
        <path d="M34 50 Q56 30 80 56" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 9"/>
        <ellipse cx="86" cy="60" rx="10" ry="6" fill="#1a1030" ${S}/><path d="M88 58 L88 6" fill="none" ${S}/><path d="M88 6 L110 14 L88 22Z" fill="#ff4d6d" ${S}/>
        <circle cx="52" cy="40" r="8" fill="#fff" ${S}/></svg>` },
    { id: 'sumo', dir: '21-sumo-sugar-smash', bg: 'linear-gradient(180deg,#7fd0ff,#ffc2e2)',
      title: { en: 'Sumo Sugar Smash', tr: 'Şeker Kıran Sumo' },
      desc: { en: 'Launch a cheerful sumo chef from a giant elastic band to smash through candy walls, bounce off jelly puddings, and buy wild upgrades.',
              tr: 'Neşeli bir sumo aşçıyı dev bir lastik bantla fırlat; şeker duvarları parçala, jöle pudinglerden sek ve çılgın geliştirmeler satın al.' },
      svg: `<svg viewBox="0 0 120 90"><path d="M-4 80 L124 80 L124 94 L-4 94Z" fill="#f2b872" ${S}/>
        <rect x="88" y="44" width="22" height="18" rx="4" fill="#7fe3d0" ${S}/><rect x="88" y="62" width="22" height="18" rx="4" fill="#ff7eb6" ${S}/>
        <path d="M100 30 L106 24 M110 36 L117 34 M96 26 L95 18" stroke="#1a1030" stroke-width="4" stroke-linecap="round"/>
        <path d="M6 74 Q14 60 30 58" fill="none" stroke="#1a1030" stroke-width="10" stroke-linecap="round"/><path d="M6 74 Q14 60 30 58" fill="none" stroke="#ff5fa2" stroke-width="5" stroke-linecap="round"/>
        <path d="M14 40 H28 M10 50 H24" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
        <circle cx="54" cy="52" r="22" fill="#ffcf9f" ${S}/><path d="M34 60 Q54 70 74 60" fill="none" stroke="#3651c9" stroke-width="7"/>
        <path d="M58 46 Q62 42 66 46 M66 44 Q70 40 73 44" fill="none" stroke="#1a1030" stroke-width="3" stroke-linecap="round"/><path d="M60 54 Q66 62 72 53Z" fill="#c0392b" stroke="#1a1030" stroke-width="2.5" stroke-linejoin="round"/>
        <rect x="42" y="24" width="24" height="9" rx="3" fill="#fff" ${S}/><circle cx="46" cy="19" r="7" fill="#fff" ${S}/><circle cx="62" cy="19" r="7" fill="#fff" ${S}/><circle cx="54" cy="14" r="8" fill="#fff" ${S}/></svg>` },
    { id: 'coconut', dir: '22-coconut-kickoff', bg: 'linear-gradient(180deg,#38b8ff,#ffe3a8)',
      title: { en: 'Coconut Kickoff', tr: 'Hindistan Cevizi Şutu' },
      desc: { en: 'Time a single click to boot a coconut across a sunny beach, tapping mid-air to bounce off friendly turtles and crabs for record distance.',
              tr: 'Tek tıkla zamanlamayı tuttur, hindistan cevizini güneşli kumsalda uçur; havada dokunarak dost kaplumbağa ve yengeçlerden sek, rekor mesafeye ulaş.' },
      svg: `<svg viewBox="0 0 120 90"><circle cx="100" cy="16" r="10" fill="#ffe14d" ${S}/><path d="M-4 70 L124 70 L124 94 L-4 94Z" fill="#ffd88f" ${S}/>
        <path d="M30 70 C30 48 46 40 64 40 C82 40 98 48 98 70Z" fill="#2f9e5a" ${S}/><path d="M50 50 L58 42 L72 42 L80 50 M64 42 L64 34" fill="none" stroke="#a5e88a" stroke-width="3" stroke-linecap="round"/>
        <circle cx="104" cy="60" r="8" fill="#8be07a" ${S}/><path d="M28 66 H100" stroke="#f2d16b" stroke-width="5"/>
        <path d="M6 44 H22 M2 54 H18" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
        <circle cx="40" cy="22" r="13" fill="#8b5a2b" ${S}/><circle cx="36" cy="18" r="2.5" fill="#1a1030"/><circle cx="43" cy="17" r="2.5" fill="#1a1030"/><circle cx="40" cy="25" r="2.5" fill="#1a1030"/>
        <path d="M18 34 Q24 26 26 28" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>` },
    { id: 'pool', dir: '23-pool-float-pirates', bg: 'linear-gradient(180deg,#4fc3ff,#1c8bd8)',
      title: { en: 'Pool Float Pirates', tr: 'Havuz Korsanları' },
      desc: { en: 'Aim angle and power in turn-based pool battles, lobbing water balloons and beach balls to knock rival floaties off their inflatables.',
              tr: 'Sıra tabanlı havuz savaşlarında açıyı ve gücü ayarla; su balonları ve plaj topları fırlatarak rakip çocukları şişme yataklarından suya düşür.' },
      svg: `<svg viewBox="0 0 120 90"><circle cx="102" cy="14" r="9" fill="#ffe14d" ${S}/><path d="M-4 62 Q20 56 40 62 T80 62 T124 62 L124 94 L-4 94Z" fill="#5ad6ff" ${S}/>
        <ellipse cx="34" cy="62" rx="24" ry="9" fill="#ffd23f" ${S}/><circle cx="54" cy="48" r="7" fill="#ffd23f" ${S}/><path d="M60 46 L68 49 L60 51Z" fill="#ff8c1a" ${S}/>
        <rect x="26" y="38" width="13" height="18" rx="5" fill="#ff5a5f" ${S}/><circle cx="32" cy="30" r="8" fill="#ffcf9e" ${S}/><path d="M22 26 L42 26 L33 12Z" fill="#f4f1e6" ${S}/>
        <ellipse cx="35" cy="30" rx="3" ry="2.5" fill="#1a1030"/>
        <ellipse cx="96" cy="62" rx="18" ry="7" fill="#ff8fc7" ${S}/><path d="M108 60 Q114 46 108 36" fill="none" stroke="#1a1030" stroke-width="10" stroke-linecap="round"/><path d="M108 60 Q114 46 108 36" fill="none" stroke="#ff8fc7" stroke-width="5" stroke-linecap="round"/>
        <path d="M46 36 Q64 4 82 30" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="4 6" stroke-linecap="round"/><ellipse cx="84" cy="34" rx="6" ry="7" fill="#4cc9f0" ${S}/></svg>` },
    { id: 'fiesta', dir: '24-fiesta-gladiators', bg: 'linear-gradient(180deg,#3b1f78,#ff9a5a)',
      title: { en: 'Fiesta Gladiators', tr: 'Şenlik Gladyatörleri' },
      desc: { en: 'Build a quirky arena champion, upgrade stats and silly gear, and win turn-based duels with giant lollipops and crowd-cheering dance taunts.',
              tr: 'Tuhaf bir arena şampiyonu yetiştir, güçlerini ve komik teçhizatını geliştir; dev lolipoplar ve kalabalığı coşturan dans şovlarıyla sıra tabanlı düelloları kazan.' },
      svg: `<svg viewBox="0 0 120 90"><path d="M-4 76 L124 76 L124 94 L-4 94Z" fill="#f2c27a" ${S}/>
        <path d="M-2 8 Q60 26 122 8" fill="none" stroke="#1a1030" stroke-width="3"/>
        <path d="M8 11 L20 14 L17 26 L13 23 L9 26Z" fill="#ff5fa2" stroke="#1a1030" stroke-width="2.5" stroke-linejoin="round"/><path d="M34 16 L46 18 L44 30 L40 27 L36 30Z" fill="#ffd23f" stroke="#1a1030" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M74 18 L86 16 L86 28 L82 25 L77 29Z" fill="#3be37a" stroke="#1a1030" stroke-width="2.5" stroke-linejoin="round"/><path d="M100 14 L112 11 L113 23 L109 21 L104 25Z" fill="#3fc7ff" stroke="#1a1030" stroke-width="2.5" stroke-linejoin="round"/>
        <rect x="30" y="66" width="10" height="12" rx="3" fill="#2a3a8f" ${S}/><rect x="48" y="66" width="10" height="12" rx="3" fill="#2a3a8f" ${S}/>
        <circle cx="44" cy="58" r="17" fill="#2ec4b6" ${S}/><path d="M28 62 H60" stroke="#ffb703" stroke-width="5"/>
        <path d="M60 48 L84 30" stroke="#1a1030" stroke-width="9" stroke-linecap="round"/><path d="M60 48 L84 30" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
        <circle cx="90" cy="25" r="12" fill="#ff5fa2" ${S}/><path d="M90 25 m-6 0 a6 6 0 1 1 6 6 a3 3 0 1 1 -3 -3" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
        <circle cx="46" cy="34" r="13" fill="#ff3d8b" ${S}/><path d="M38 26 L42 31 L46 22 L50 31 L54 26" fill="none" stroke="#ffd23f" stroke-width="3" stroke-linejoin="round"/>
        <ellipse cx="42" cy="35" rx="3.5" ry="4" fill="#fff" stroke="#1a1030" stroke-width="2"/><ellipse cx="51" cy="35" rx="3.5" ry="4" fill="#fff" stroke="#1a1030" stroke-width="2"/>
        <rect x="14" y="44" width="6" height="4" fill="#ffd23f" transform="rotate(25 17 46)"/><rect x="100" y="52" width="6" height="4" fill="#b35cff" transform="rotate(-20 103 54)"/><rect x="72" y="62" width="6" height="4" fill="#ff5fa2" transform="rotate(40 75 64)"/></svg>` },
    { id: 'eras', dir: '25-brawl-through-eras', bg: 'linear-gradient(180deg,#ffae60,#45297c)',
      title: { en: 'Brawl Through Eras', tr: 'Çağlar Boyu Kapışma' },
      desc: { en: 'Send waves of troops across a single lane to destroy the enemy base while gathering XP to evolve your army from cavemen to space robots.',
              tr: 'Tek bir yol boyunca asker dalgaları göndererek düşman üssünü yık; XP toplayıp ordunu mağara adamlarından uzay robotlarına evrimleştir.' },
      svg: `<svg viewBox="0 0 120 90"><path d="M-4 72 L124 72 L124 94 L-4 94Z" fill="#c98a4a" ${S}/>
        <path d="M-4 72 L-4 26 L10 16 L26 22 L32 44 L34 72Z" fill="#8f7d6c" ${S}/><path d="M12 72 Q14 50 24 50 Q32 50 32 72Z" fill="#2b1f2a" stroke="#1a1030" stroke-width="3"/>
        <path d="M124 72 L124 30 L106 30 L106 20 L96 20 L94 34 L88 72Z" fill="#c2bccd" ${S}/><path d="M108 20 L108 6 L122 11 L108 15" fill="#ff4b4b" stroke="#1a1030" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M44 72 L44 60" stroke="#1a1030" stroke-width="10" stroke-linecap="round"/><path d="M44 72 L44 60" stroke="#e9a877" stroke-width="5" stroke-linecap="round"/>
        <rect x="36" y="40" width="16" height="20" rx="5" fill="#3d8bff" ${S}/><circle cx="46" cy="32" r="9" fill="#f2b483" ${S}/>
        <path d="M38 30 L37 22 L43 25 L46 19 L49 25 L55 23 L55 30" fill="#6b3d1f" stroke="#1a1030" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M50 46 L64 30" stroke="#1a1030" stroke-width="9" stroke-linecap="round"/><path d="M50 46 L64 30" stroke="#9c6a35" stroke-width="4" stroke-linecap="round"/><circle cx="65" cy="28" r="6" fill="#9c6a35" ${S}/>
        <rect x="70" y="36" width="20" height="18" rx="6" fill="#c8d0de" ${S}/><rect x="74" y="40" width="12" height="6" rx="2" fill="#ff4b4b" stroke="#1a1030" stroke-width="2"/>
        <rect x="72" y="54" width="16" height="16" rx="4" fill="#9aa3b6" ${S}/><path d="M70 46 L58 46" stroke="#1a1030" stroke-width="8" stroke-linecap="round"/><path d="M70 46 L58 46" stroke="#ffb0a8" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M58 20 L61 12 L64 20 L72 21 L66 26 L68 34 L61 29 L54 34 L56 26 L50 21Z" fill="#ffd23f" ${S}/></svg>` },
    { id: 'sledder', dir: '26-sketchbook-sledder', bg: 'linear-gradient(180deg,#fff8e8,#bfe0ff)',
      title: { en: 'Sketchbook Sledder', tr: 'Çizgi Kızağı' },
      desc: { en: 'Draw smooth slopes, ramps, and loop-de-loops on an infinite canvas, then hit play to watch a joyful sledder ride your physics track.',
              tr: 'Sonsuz bir çizim sayfasına yumuşak yokuşlar, rampalar ve çemberler çiz; sonra başlat ve neşeli kızakçının fizik pistinden kayışını izle.' },
      svg: `<svg viewBox="0 0 120 90"><path d="M0 24 H120 M0 46 H120 M0 68 H120" stroke="#9fc3f0" stroke-width="2"/>
        <path d="M-4 20 C22 22 36 42 52 60 C62 72 80 72 84 58 C88 44 70 40 66 54 C62 68 88 78 124 76" fill="none" stroke="#1a1030" stroke-width="11" stroke-linecap="round"/>
        <path d="M-4 20 C22 22 36 42 52 60 C62 72 80 72 84 58 C88 44 70 40 66 54 C62 68 88 78 124 76" fill="none" stroke="#4d8dff" stroke-width="5" stroke-linecap="round"/>
        <g transform="translate(26 22) rotate(32)"><path d="M-6 -12 Q-16 -14 -24 -8" fill="none" stroke="#1a1030" stroke-width="8" stroke-linecap="round"/><path d="M-6 -12 Q-16 -14 -24 -8" fill="none" stroke="#ff3d6e" stroke-width="4" stroke-linecap="round"/>
        <path d="M-16 4 L10 4 Q18 4 17 -3" fill="none" stroke="#1a1030" stroke-width="4" stroke-linecap="round"/><rect x="-17" y="-4" width="28" height="6" rx="2" fill="#e0843a" stroke="#1a1030" stroke-width="3"/>
        <ellipse cx="-5" cy="-10" rx="8" ry="8" fill="#ff8c42" stroke="#1a1030" stroke-width="3"/><circle cx="-4" cy="-22" r="7" fill="#ffd9b3" stroke="#1a1030" stroke-width="3"/>
        <path d="M-12 -23 A8 8 0 0 1 4 -23Z" fill="#5de2a5" stroke="#1a1030" stroke-width="3" stroke-linejoin="round"/><circle cx="-1" cy="-21" r="1.6" fill="#1a1030"/></g>
        <path d="M100 8 L103 16 L112 16 L105 21 L108 29 L100 24 L92 29 L95 21 L88 16 L97 16Z" fill="#ffd23f" stroke="#1a1030" stroke-width="3" stroke-linejoin="round"/></svg>` },
    { id: 'sucuk', dir: '27-sevkets-sucuk-empire', bg: 'linear-gradient(180deg,#ff9f6e,#ffe0a8)',
      title: { en: "Şevket's Sucuk Empire", tr: 'Şevket Sucukları' },
      desc: { en: 'Click a giant sizzling sucuk on the mangal to slice out profits, unlocking automated spice grinders, master butchers, and worldwide sucuk factories for endless exponential growth.',
              tr: 'Mangaldaki dev, cızır cızır sucuğa tıklayıp kârı dilim dilim topla; otomatik baharat değirmenleri, usta kasaplar ve dünya çapında sucuk fabrikaları açarak sonsuz, katlanarak büyüyen bir imparatorluk kur.' },
      svg: `<svg viewBox="0 0 120 90"><circle cx="58" cy="14" r="7" fill="#fff" ${S}/><circle cx="70" cy="7" r="4.5" fill="#fff" ${S}/>
        <path d="M30 86 L35 68 M90 86 L85 68 M60 86 L60 70" ${S}/>
        <circle cx="30" cy="58" r="6" fill="#ff7a2f" ${S}/><circle cx="45" cy="58" r="6" fill="#ffd23f" ${S}/><circle cx="60" cy="58" r="6" fill="#ff7a2f" ${S}/><circle cx="75" cy="58" r="6" fill="#ffd23f" ${S}/><circle cx="90" cy="58" r="6" fill="#ff7a2f" ${S}/>
        <rect x="18" y="60" width="84" height="14" rx="3" fill="#5c5c70" ${S}/>
        <path d="M32 58 C32 22 88 22 88 58" fill="none" stroke="#1a1030" stroke-width="19" stroke-linecap="round"/>
        <path d="M32 58 C32 22 88 22 88 58" fill="none" stroke="#b3392f" stroke-width="11" stroke-linecap="round"/>
        <path d="M38 38 L44 44 M50 29 L55 36 M64 28 L67 35 M77 33 L79 40" stroke="#4a1410" stroke-width="3" stroke-linecap="round"/>
        <path d="M45 34 Q52 27 60 27" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.6"/>
        <circle cx="102" cy="20" r="11" fill="#ffd23f" ${S}/><path d="M99 13 L99 27 M95 19 L104 16 M95 23 L104 20" stroke="#1a1030" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M8 30 Q14 22 20 30 Q26 22 32 30 Q26 36 20 32 Q14 36 8 30Z" fill="#3b2416" stroke="#1a1030" stroke-width="2.5" stroke-linejoin="round"/></svg>` }
  ];

  const TEXT = {
    tag: { en: '27 bite-sized cartoon games. Earn coins, buy upgrades and climb every leaderboard!', tr: '27 minik çizgi film oyunu. Altın kazan, geliştirme al ve her liderlik tablosunda yüksel!' },
    play: { en: 'PLAY', tr: 'OYNA' },
    best: { en: 'Best', tr: 'En iyi' },
    footer: { en: 'Made with love by Akiner · Works offline, right from your desktop', tr: 'Akiner tarafından sevgiyle yapıldı · Masaüstünden çevrimdışı çalışır' },
    credits: { en: 'Sound credits (Freesound)', tr: 'Ses emeği geçenler (Freesound)' },
    lang: { en: 'TÜRKÇE', tr: 'ENGLISH' },
    fame: { en: 'Hall of Fame', tr: 'Şöhretler Listesi' },
    game: { en: 'Game', tr: 'Oyun' },
    champ: { en: 'Champion', tr: 'Şampiyon' },
    top: { en: 'Top score', tr: 'En yüksek skor' },
    coins: { en: 'Coins', tr: 'Altın' },
    mastery: { en: 'Mastery', tr: 'Ustalık' },
    lv: { en: 'Lv', tr: 'Sv' },
    none: { en: 'not played yet', tr: 'henüz oynanmadı' }
  };

  const grid = document.getElementById('hub-grid');
  function render() {
    const t = AG.tx;
    document.title = 'AkinerGames';
    document.getElementById('hub-lang').textContent = t(TEXT.lang);
    document.getElementById('hub-tag').textContent = t(TEXT.tag);
    document.getElementById('hub-footer').innerHTML = `${t(TEXT.footer)} · <a href="assets/sounds/CREDITS.txt">${t(TEXT.credits)}</a>`;
    document.getElementById('hub-mute').textContent = AG.muted ? '🔇' : '🔊';
    grid.innerHTML = GAMES.map((g, i) => {
      const pr = AG.progress(g.id);
      const best = Math.max(+(localStorage.getItem('ag-best-' + g.id) || 0), pr.board.length ? pr.board[0].s : 0);
      const other = AG.lang === 'en' ? g.title.tr : g.title.en;
      return `<a class="card" href="${g.dir}/index.html">
        <div class="card-thumb" style="background:${g.bg}">
          <span class="card-num">${i + 1}</span>
          ${best ? `<span class="card-best">${t(TEXT.best)}: ${best}</span>` : ''}
          ${g.svg}
        </div>
        <div class="card-body">
          <h2>${t(g.title)}</h2>
          <h3>${other}</h3>
          <p>${t(g.desc)}</p>
          <div class="card-prog"><span><i class="ag-coin"></i>${AG.fmt(pr.coins)}</span><span>${t(TEXT.mastery)} ${t(TEXT.lv)} ${pr.mlvl}</span></div>
          <span class="card-play">${t(TEXT.play)} &#9654;</span>
        </div>
      </a>`;
    }).join('');
    // Hall of Fame: the #1 run of every game (each game keeps its own top-10 leaderboard)
    let fame = document.getElementById('hub-fame');
    if (!fame) {
      fame = document.createElement('section');
      fame.id = 'hub-fame'; fame.className = 'hub-fame';
      grid.after(fame);
    }
    fame.innerHTML = `<h2>🏆 ${t(TEXT.fame)}</h2><table class="ag-board"><thead><tr><th>${t(TEXT.game)}</th><th>${t(TEXT.champ)}</th><th>${t(TEXT.top)}</th><th>${t(TEXT.coins)}</th></tr></thead><tbody>` +
      GAMES.map(g => {
        const pr = AG.progress(g.id), top = pr.board[0];
        return `<tr><td><a href="${g.dir}/index.html">${t(g.title)}</a></td><td>${top ? AG.esc(top.n) : `<i>${t(TEXT.none)}</i>`}</td>
          <td>${top ? AG.fmt(top.s) : '-'}</td><td><i class="ag-coin"></i>${AG.fmt(pr.coins)}</td></tr>`;
      }).join('') + '</tbody></table>';
  }
  document.getElementById('hub-lang').addEventListener('click', () => {
    AG.setLang(AG.lang === 'en' ? 'tr' : 'en');
    AG.sfx('sfx-page-turn', { vol: 0.4, max: 700 });
  });
  document.getElementById('hub-mute').addEventListener('click', () => {
    AG.setMuted(!AG.muted);
    AG.sfx('sfx-ui-click-soft', { vol: 0.5 });
    render();
  });
  // cards: a soft tick on hover, a sparkle burst and chime on click, then open the game
  const fxHost = document.getElementById('hub-fx');
  grid.addEventListener('pointerover', e => {
    const card = e.target.closest('.card');
    if (card && !card.contains(e.relatedTarget)) AG.sfx('sfx-ui-click-soft', { vol: 0.25, rate: 1.15 });
  });
  grid.addEventListener('click', e => {
    const card = e.target.closest('.card');
    if (!card || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    AG.sfx('rpg-item-jingle', { vol: 0.5, max: 1200 });
    AG.fxIn(fxHost, 'cfxr2-pickup-magic-stars', e.clientX, e.clientY, 260);
    AG.fxIn(fxHost, 'cfxr-lines-poof', e.clientX, e.clientY, 320);
    setTimeout(() => { location.href = card.getAttribute('href'); }, 420);
  });
  window.addEventListener('ag-lang', render);
  window.addEventListener('pageshow', render);
  render();
})();
