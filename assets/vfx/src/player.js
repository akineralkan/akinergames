// Cartoon VFX player. A recipe is a list of parts (flash, burst, ring, slash...); playing it
// builds plain DOM and SVG nodes and animates them with Web Animations. No image or video
// assets are used, so every effect is a few lines of data.
//
// Two ways to run a recipe:
//   const fx = playRecipe(host, recipe, { x, y, scale })   fx.play()          real time (combat)
//   fx.seek(ms)                                             exact frame (story films, review player)
// Coordinates are in the recipe's own pixels (scale 1 = the size written in the recipe); the host
// must be position: relative (or absolute) and is never resized by the player.

const SVG = 'http://www.w3.org/2000/svg'
const OUTLINE = '#1b1024'
const EASE_OUT = 'cubic-bezier(.2,.8,.3,1)'

export const PART_KINDS = ['runes', 'flash', 'glow', 'ring', 'burst', 'slash', 'arc', 'beam', 'bolt', 'puff', 'text', 'flame', 'sparkle', 'splat', 'emitter', 'smoke', 'icon', 'rays']

let smokeUid = 0 // SVG filter ids must be unique per document
let loopPeriod = 0 // set by build() while a looping recipe's parts are built (emitters wrap their particles)

// Seeded random, so the same recipe always looks the same (films must not change between plays).
function rngFor(seed) {
  let s = (seed >>> 0) || 1
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
}
const hashOf = (text) => [...String(text)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
const pick = (r, v) => (Array.isArray(v) ? v[0] + (v[1] - v[0]) * r() : v)
const pickOf = (r, list) => list[Math.floor(r() * list.length) % list.length]

function el(parent, tag, css = {}) {
  const node = document.createElement(tag)
  Object.assign(node.style, { position: 'absolute', left: '0px', top: '0px', pointerEvents: 'none', ...css })
  parent.appendChild(node)
  return node
}
function svgShape(parent, box, body, css = {}) {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', `${-box / 2} ${-box / 2} ${box} ${box}`)
  svg.setAttribute('width', String(box))
  svg.setAttribute('height', String(box))
  svg.style.cssText = `position:absolute;left:${-box / 2}px;top:${-box / 2}px;overflow:visible;pointer-events:none`
  Object.assign(svg.style, css)
  svg.innerHTML = body
  parent.appendChild(svg)
  return svg
}
const shapePath = {
  dot: '<circle r="8" />',
  star: '<polygon points="0,-9 2.6,-3 9,-3 3.9,1 5.6,8 0,4 -5.6,8 -3.9,1 -9,-3 -2.6,-3" />',
  spark: '<polygon points="0,-10 2.2,0 0,10 -2.2,0" />',
  shard: '<polygon points="-8,6 0,-9 8,4 2,8" />',
  drop: '<path d="M0,-9 C5,-3 7,1 7,4 A7,7 0 0 1 -7,4 C-7,1 -5,-3 0,-9 Z" />',
  smoke: '<circle r="9" />',
  club: '<circle cx="0" cy="-4" r="4" /><circle cx="-4" cy="2" r="4" /><circle cx="4" cy="2" r="4" /><path d="M-1.5,4 L1.5,4 L3,9 L-3,9 Z" />',
  diamond: '<polygon points="0,-9 7,0 0,9 -7,0" />',
  spade: '<path d="M0,-9.5 C-4,-5 -9.5,-1.5 -9.5,2.5 C-9.5,5.5 -6.5,7 -4,6 C-2.5,5.4 -1.2,4.4 -0.6,3.4 C-0.8,6 -1.8,8 -3.6,9.5 L3.6,9.5 C1.8,8 0.8,6 0.6,3.4 C1.2,4.4 2.5,5.4 4,6 C6.5,7 9.5,5.5 9.5,2.5 C9.5,-1.5 4,-5 0,-9.5 Z" />',
  curl: '<path d="M-2,10 C-8,6 -7,-2 -2,-6 C1,-8.5 5,-8 6,-5 C7,-2 4,0 2,-1.5 C0.5,-2.5 1,-4.5 2.5,-4.5 C0,-6 -4,-3 -4,1 C-4,5 -1,8 3,9 C1,10 -0.5,10.4 -2,10 Z" />',
  squiggle: '<polygon points="-9,2.8 -5,-4.2 -2,1.8 2,-5.2 5,0.8 9,-6.2 9,-3.8 5,3.2 2,-2.8 -2,4.2 -5,-1.8 -9,5.2" />',
  leafRound: '<path d="M0,-9 C8,-8 9,2 0,10 C-9,2 -8,-8 0,-9 Z" /><path d="M0,-6 L0,9" fill="none" stroke-width="0.9" />',
  leaf: '<path d="M0,-10 C6,-6 7,2 0,10 C-7,2 -6,-6 0,-10 Z" /><path d="M0,-8 L0,9" fill="none" stroke-width="0.9" />',
  lump: '<circle cx="-4.5" cy="2" r="5" /><circle cx="4.5" cy="2.5" r="4.6" /><circle cx="0" cy="-2.5" r="6" /><circle cx="-1" cy="4.5" r="4" />',
  skull: '<path d="M-8,0 C-8,-9 8,-9 8,0 L8,4 C8,6 5,7 4,7 L4,9 L-4,9 L-4,7 C-5,7 -8,6 -8,4 Z" /><circle cx="-3.5" cy="0" r="2.4" fill="#dc2626" stroke="none" /><circle cx="3.5" cy="0" r="2.4" fill="#dc2626" stroke="none" />',
  heart: '<path d="M0,6 C-10,-2 -7,-10 0,-4 C7,-10 10,-2 0,6 Z" />',
  heartL: '<path d="M0,-4 C-7,-10 -10,-2 0,6 Z" />',
  heartR: '<path d="M0,-4 C7,-10 10,-2 0,6 Z" />',
  heartZL: '<path d="M0,-4 C-7,-10 -10,-2 0,6 L-1,3.5 L1,1 L-2,-1 Z" />',
  heartZR: '<path d="M0,-4 C7,-10 10,-2 0,6 L-1,3.5 L1,1 L-2,-1 Z" />',
  bubble: '<circle r="8" /><circle cx="-3" cy="-3" r="1.8" fill="#ffffff" stroke="none" />',
  starburst: `<polygon points="${Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2 - Math.PI / 2; const rr = i % 2 ? 4 : 10; return `${(Math.cos(a) * rr).toFixed(2)},${(Math.sin(a) * rr).toFixed(2)}` }).join(' ')}" />`,
  blade: '<polygon points="0,-10 1.6,3 0,10 -1.6,3" />',
  plank: '<rect x="-10" y="-3" width="20" height="6" rx="1" />',
  skullHollow: '<path d="M-8,0 C-8,-9 8,-9 8,0 L8,4 C8,6 5,7 4,7 L4,9 L-4,9 L-4,7 C-5,7 -8,6 -8,4 Z" /><circle cx="-3.5" cy="0" r="2.4" fill="#1b1024" fill-opacity="0.55" stroke="none" /><circle cx="3.5" cy="0" r="2.4" fill="#1b1024" fill-opacity="0.55" stroke="none" />',
  crescent: '<path d="M-9,-2 A9,9 0 0 0 9,-2 A9,6 0 0 1 -9,-2 Z" />',
  square: '<rect x="-7" y="-7" width="14" height="14" />',
  chevron: '<path d="M-9,-7 L0,1 L9,-7 L9,0 L0,8 L-9,0 Z" />',
  fly: '<ellipse cx="-4" cy="-3.5" rx="3.6" ry="2" transform="rotate(-25 -4 -3.5)" fill="#ffffff" fill-opacity="0.55" stroke="none" /><ellipse cx="4" cy="-3.5" rx="3.6" ry="2" transform="rotate(25 4 -3.5)" fill="#ffffff" fill-opacity="0.55" stroke="none" /><ellipse cx="0" cy="1.5" rx="3.6" ry="5.5" stroke="none" />',
  glint: '<path d="M0,-10 C1,-2.5 2.5,-1 10,0 C2.5,1 1,2.5 0,10 C-1,2.5 -2.5,1 -10,0 C-2.5,-1 -1,-2.5 0,-10 Z" />',
  frown: '<circle r="9" /><path d="M-5.5,-4.5 L-1.5,-2.5 M5.5,-4.5 L1.5,-2.5" fill="none" stroke="#1b1024" stroke-width="1.6" stroke-linecap="round" /><circle cx="-3.2" cy="-0.8" r="1.2" fill="#1b1024" stroke="none" /><circle cx="3.2" cy="-0.8" r="1.2" fill="#1b1024" stroke="none" /><path d="M-4,5 Q0,1.5 4,5" fill="none" stroke="#1b1024" stroke-width="1.6" />',
  skullFull: '<path d="M-8.5,-1 C-8.5,-10.5 8.5,-10.5 8.5,-1 C8.5,2 7,3.5 6,4 L6,6 L-6,6 L-6,4 C-7,3.5 -8.5,2 -8.5,-1 Z" /><path d="M-5.5,6 L5.5,6 L5,9.5 L-5,9.5 Z" /><path d="M-3,6 L-3,9.5 M0,6 L0,9.5 M3,6 L3,9.5" fill="none" stroke="#1b1024" stroke-width="0.9" /><ellipse cx="-3.6" cy="-0.5" rx="2.6" ry="2.9" fill="#1b1024" stroke="none" /><ellipse cx="3.6" cy="-0.5" rx="2.6" ry="2.9" fill="#1b1024" stroke="none" /><path d="M0,2.2 L-1.2,4.4 L1.2,4.4 Z" fill="#1b1024" stroke="none" />',
  ghost: '<path d="M-7,1 C-7,-9 7,-9 7,1 L7,9 L4.5,6.5 L2,9 L0,6.5 L-2,9 L-4.5,6.5 L-7,9 Z" /><ellipse cx="-2.6" cy="-1.5" rx="1.5" ry="2.1" fill="#1b1024" stroke="none" /><ellipse cx="2.6" cy="-1.5" rx="1.5" ry="2.1" fill="#1b1024" stroke="none" /><ellipse cx="0" cy="3" rx="1.2" ry="1.5" fill="#1b1024" stroke="none" />',
  face: '<circle r="9" /><circle cx="-3.2" cy="-2.2" r="1.3" fill="#1b1024" stroke="none" /><circle cx="3.2" cy="-2.2" r="1.3" fill="#1b1024" stroke="none" /><path d="M-4.5,2.5 Q0,6.5 4.5,2.5" fill="none" stroke="#1b1024" stroke-width="1.6" />'
}
// A flame tongue outline as a clip-path polygon (percentages, so it fits any size): a pointed tip with a slight
// lean, swelling to a round base.
const TONGUE = `polygon(${Array.from({ length: 33 }, (_, i) => {
  const a = (i / 32) * Math.PI * 2
  const y = (1 - Math.cos(a)) / 2 // 0 at the tip, 1 at the base
  const half = Math.sin(Math.PI * Math.min(1, y * 0.62 + 0.38 * y * y)) ** 0.8 * 0.5 + 0.0001
  const side = Math.sin(a) >= 0 ? 1 : -1
  const lean = (1 - y) ** 2 * 0.08
  return `${((0.5 + side * half * Math.min(1, Math.abs(Math.sin(a)) * 1.6) + lean) * 100).toFixed(1)}% ${(y * 100).toFixed(1)}%`
}).join(', ')})`

// Rune glyphs (stroke paths in a 20 box) for runic circles.
const RUNES = ['M-4,-7 L-4,7 M-4,-7 L4,-2 M-4,0 L4,5', 'M0,-7 L0,7 M-5,-3 L5,3 M5,-3 L-5,3', 'M-5,7 L-5,-7 L5,-2 L-5,3', 'M-5,-7 L5,7 M5,-7 L-5,7 M-5,0 L5,0', 'M0,-7 L5,0 L0,7 L-5,0 Z', 'M-5,-7 L-5,7 L5,7 M-5,0 L3,0', 'M-4,-7 L4,-7 L-4,7 L4,7', 'M0,-7 L0,7 M0,-7 L-5,-2 M0,-1 L5,4']

// outline: false on a part draws it as pure light (no cartoon ink line); build() sets this per part.
let inked = true
const ink = () => (inked ? OUTLINE : 'none')
const inkNow = ink
const edge = (inset = false) => (inked ? `0 0 0 2px ${OUTLINE}, ${inset ? `inset 0 0 0 2px ${OUTLINE}, ` : ''}` : '')
const outlined = (fill) => `fill="${fill}" stroke="${ink()}" stroke-width="2.2" stroke-linejoin="round"`

// Each builder adds nodes to the container and returns its animations (created paused).
// A node that fades is hidden until its animation starts (fill 'forwards' + base opacity 0), so a delayed part
// never shows its first keyframe early; nodes that only move (part wrappers) keep fill 'both'.
function anim(node, frames, timing) {
  const fades = frames.some((f) => 'opacity' in f)
  if (fades) node.style.opacity = '0'
  const a = node.animate(frames, { fill: fades ? 'forwards' : 'both', iterations: 1, ...timing })
  a.pause()
  return a
}

// Fade in to peak (at offset `at`, or already at peak with instant), hold until `hold`, then fade out while scaling.
function peakFrames(sc, from, to, peak, at, instant, hold) {
  const frames = [{ opacity: instant ? peak : 0, transform: sc(from), offset: 0 }, { opacity: peak, transform: sc(1), offset: at }]
  if (hold > at && hold < 1) frames.push({ opacity: peak, transform: sc(1 + (to - 1) * ((hold - at) / (1 - at))), offset: hold })
  frames.push({ opacity: 0, transform: sc(to), offset: 1 })
  return frames
}

// Constant (or gently breathing) visibility for loop parts: pulse [amp, hz] scales size and opacity by ±amp.
function steadyFrames(peak, squash, pulse, dur, fadeIn = 0) {
  const fi = Math.min(0.9, Math.max(0, fadeIn / dur))
  if (fi && !pulse) return [{ opacity: 0, transform: `scale(1, ${squash})`, offset: 0 }, { opacity: peak, transform: `scale(1, ${squash})`, offset: fi }, { opacity: peak, transform: `scale(1, ${squash})`, offset: 1 }]
  if (!pulse) return [{ opacity: peak, transform: `scale(1, ${squash})`, offset: 0 }, { opacity: peak, transform: `scale(1, ${squash})`, offset: 1 }]
  const [amp, hz] = pulse
  const cycles = Math.max(1, Math.round((hz * dur) / 1000)) // whole cycles, so a loop wraps seamlessly
  const steps = cycles * 8
  return Array.from({ length: steps + 1 }, (_, i) => {
    const s = Math.sin((i / steps) * cycles * Math.PI * 2)
    const k = 1 + amp * s
    const ramp = fi && i / steps < fi ? i / steps / fi : 1
    return { opacity: (Math.min(1, peak * (1 + amp * s)) * ramp).toFixed(3), transform: `scale(${k.toFixed(3)}, ${(k * squash).toFixed(3)})`, offset: i / steps }
  })
}

const B = {
  // instant: fully visible on its first frame; hold: life fraction it stays at peak before fading (flash and glow).
  flash({ color = '#ffffff', size = 260, peak = 0.85, from = 0.4, to = 1.25, blend = 'screen', instant = false, hold = 0 }, t, dur, c) {
    const node = el(c, 'div', {
      width: `${size}px`, height: `${size}px`, marginLeft: `${-size / 2}px`, marginTop: `${-size / 2}px`,
      borderRadius: '50%', background: `radial-gradient(circle, ${color} 0%, transparent 70%)`, mixBlendMode: blend
    })
    return [anim(node, peakFrames((k) => `scale(${k})`, from, to, peak, 0.25, instant, hold), { delay: t, duration: dur })]
  },
  // squash < 1 flattens it into an ellipse (a light pool on the ground under a hit).
  // solid 0..1: the inner fraction drawn at full colour (a fireball disc with a soft edge); blend for dark discs.
  // steady: constant (no fade, no scale) for its whole life; pulse [amp, hz] breathes it (loop cores, portals).
  // ramp [c0, c1, ...]: colour over life (a fireball cooling white -> yellow -> orange -> red).
  glow({ color = '#ffd27a', size = 140, peak = 1, from = 0.3, to = 1.2, squash = 1, solid = 0, blend = 'screen', instant = false, hold = 0, steady = false, pulse = null, ramp = null, spiky = 0, depth = 0.25, fadeIn = 0, hole = 0 }, t, dur, c, r) {
    // hole 0..1: a clear centre of that radius fraction (a donut glow).
    const grad = `radial-gradient(circle, #000 0%, #000 ${(solid * 66).toFixed(1)}%, transparent ${solid ? 70 : 68}%)`
    const node = el(c, 'div', ramp ? {
      width: `${size}px`, height: `${size}px`, marginLeft: `${-size / 2}px`, marginTop: `${-size / 2}px`,
      borderRadius: '50%', backgroundColor: ramp[0], maskImage: grad, webkitMaskImage: grad, mixBlendMode: blend
    } : {
      width: `${size}px`, height: `${size}px`, marginLeft: `${-size / 2}px`, marginTop: `${-size / 2}px`,
      borderRadius: '50%', background: hole ? `radial-gradient(circle, transparent 0%, transparent ${(hole * 66).toFixed(1)}%, ${color} ${(hole * 66 + 4).toFixed(1)}%, ${color} ${Math.max(hole * 66 + 4, solid * 66).toFixed(1)}%, transparent 70%)` : `radial-gradient(circle, ${color} 0%, ${color} ${(solid * 66).toFixed(1)}%, transparent ${solid ? 70 : 68}%)`, mixBlendMode: blend
    })
    // spiky n: the disc gets a jagged star edge with n points (flame balls, crystal flares); depth: spike depth 0..1.
    if (spiky) {
      const pts = []
      for (let i = 0; i < spiky * 2; i++) {
        const a = (i / (spiky * 2)) * Math.PI * 2
        const rr = 50 * (i % 2 ? 1 - depth * (0.6 + 0.8 * r()) : 1 - depth * 0.1 * r())
        pts.push(`${(50 + Math.cos(a) * rr).toFixed(1)}% ${(50 + Math.sin(a) * rr).toFixed(1)}%`)
      }
      node.style.clipPath = `polygon(${pts.join(', ')})`
    }
    const tint = ramp ? [anim(node, ramp.map((cc, j) => ({ backgroundColor: cc, offset: j / Math.max(1, ramp.length - 1) })), { delay: t, duration: dur, easing: 'linear' })] : []
    if (steady || pulse) return [anim(node, steadyFrames(peak, squash, pulse, dur, fadeIn), { delay: t, duration: dur, easing: 'linear', fill: 'none' }), ...tint]
    return [anim(node, peakFrames((k) => `scale(${k}, ${k * squash})`, from, to, peak, 0.3, instant, hold), { delay: t, duration: dur }), ...tint]
  },
  // soft: a feathered shockwave band (no hard border); width is the band thickness in px.
  // hold: life fraction at full opacity before it fades; ramp [c0, c1, ...]: border colour over life (inked rings).
  // steady / pulse [amp, hz]: a ring that stays (a portal rim, a loop aura) instead of expanding once.
  // fixed: the band keeps its px width while the ring grows (ripples), instead of scaling with it.
  ring({ color = '#7dd3fc', size = 160, width = 6, squash = 1, from = 0.1, soft = false, hold = 0, ramp = null, steady = false, pulse = null, fixed = false, ease = null, endWidth = null, blend = 'plus-lighter', fadeIn = 0 }, t, dur, c) {
    // endWidth px: the band thins (or thickens) to this width over life (pickup rings); implies fixed sizing.
    if (endWidth != null) fixed = true
    const band = Math.min(100, (width / (size / 2)) * 100)
    const node = el(c, 'div', soft ? {
      width: `${size}px`, height: `${size}px`, marginLeft: `${-size / 2}px`, marginTop: `${-size / 2}px`, borderRadius: '50%',
      background: `radial-gradient(closest-side, transparent ${100 - band}%, ${color} ${100 - band / 2}%, transparent 100%)`, mixBlendMode: blend
    } : {
      width: `${size}px`, height: `${size}px`, marginLeft: `${-size / 2}px`, marginTop: `${-size / 2}px`,
      borderRadius: '50%', border: `${width}px solid ${color}`, boxSizing: 'border-box',
      boxShadow: `${edge(true)}0 0 16px ${color}`
    })
    if (steady || pulse) return [anim(node, steadyFrames(1, squash, pulse, dur, fadeIn), { delay: t, duration: dur, easing: 'linear', fill: 'none' })]
    if (!hold && !ramp && !fixed) return [anim(node, [{ opacity: 1, transform: `scale(${from}, ${from * squash})` }, { opacity: 0, transform: `scale(1, ${squash})` }], { delay: t, duration: dur, easing: ease === 'in' ? 'ease-in' : ease || EASE_OUT })]
    const frames = []
    for (let i = 0; i <= 12; i++) {
      const k = i / 12
      // ease 'linear': the ring grows at a constant rate (default: fast then slow).
      const s = from + (1 - from) * (ease === 'linear' ? k : ease === 'in' ? k * k : 1 - (1 - k) ** 3)
      const f = { opacity: k <= hold ? 1 : Math.max(0, 1 - (k - hold) / (1 - hold || 1)), transform: `scale(${s.toFixed(3)}, ${(s * squash).toFixed(3)})`, offset: k }
      if (fixed) {
        const w = size * s
        const h = w * squash
        if (endWidth != null && !soft) f.borderWidth = `${(width + (endWidth - width) * k).toFixed(2)}px`
        Object.assign(f, { transform: 'none', width: `${w.toFixed(1)}px`, height: `${h.toFixed(1)}px`, marginLeft: `${(-w / 2).toFixed(1)}px`, marginTop: `${(-h / 2).toFixed(1)}px` })
      }
      if (ramp && !soft) f.borderColor = ramp[Math.min(ramp.length - 1, Math.floor(k * ramp.length))]
      frames.push(f)
    }
    return [anim(node, frames, { delay: t, duration: dur, easing: 'linear' })]
  },
  // ramp [c0, c1, ...]: fill colour over life (yellow -> orange -> red stars).
  // instant: particles are fully visible on their first frame (no fade-in frame).
  burst({ n = 12, colors = ['#fde047'], shape = 'dot', dist = [60, 120], size = [8, 16], spread = 360, dir = 0, gravity = 0, seed = 1, spin = 0, ramp = null, instant = false }, t, dur, c, r) {
    const out = []
    for (let i = 0; i < n; i++) {
      const a = ((dir + (r() - 0.5) * spread) * Math.PI) / 180
      const d = pick(r, dist)
      const ex = Math.cos(a) * d
      const ey = Math.sin(a) * d
      const s = pick(r, size)
      const fill = pickOf(r, colors)
      const body = shape === 'smoke' ? `<circle r="9" fill="${fill}" opacity="0.85" />` : `<g ${outlined(fill)}>${shapePath[shape] || shapePath.dot}</g>`
      const node = svgShape(c, 20, body, { width: `${s}px`, height: `${s}px`, left: `${-s / 2}px`, top: `${-s / 2}px` })
      const turn = (spin ? r() * 2 - 1 : 0) * spin
      // Sparks point along their flight from the first frame.
      const aim = shape === 'spark' ? a * (180 / Math.PI) - 90 : 0
      const frames = []
      for (const k of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
        const e = 1 - (1 - k) * (1 - k)
        const x = ex * e
        const y = ey * e + gravity * k * k
        const sc = k < 0.25 ? 0.3 + (k / 0.25) * 0.7 : 1 - (k - 0.25) * 0.5
        // Hidden at the start, so a delayed particle does not sit on the centre before it launches.
        const op = k === 0 ? (instant ? 1 : 0) : k < 0.6 ? 1 : (1 - k) / 0.4
        frames.push({ transform: `translate(${x}px, ${y}px) rotate(${aim + turn * k}deg) scale(${sc})`, opacity: Math.max(0, op), offset: k })
      }
      const delay = t + (instant ? 0 : r() * dur * 0.08)
      out.push(anim(node, frames, { delay, duration: dur, easing: 'linear' }))
      if (ramp && shape !== 'smoke') out.push(anim(node.firstElementChild, ramp.map((f, j) => ({ fill: f, offset: j / Math.max(1, ramp.length - 1) })), { delay, duration: dur, easing: 'linear' }))
    }
    return out
  },
  // Spike rays (anime hit lines): n wedges whose base sits `inner` px out from the origin. Each grows out to `len`
  // by `reach` (life fraction), then its base slides out to the tip so it vanishes outward. hollow draws only the
  // outline (inked in `color`); ramp recolours over life.
  rays({ n = 10, colors = ['#ffffff'], ramp = null, inner = 40, len = [80, 160], width = [8, 16], spread = 360, dir = 0, reach = 0.3, hold = 0, hollow = false, jitter = 0.2, exit = 'slide', soft = 0, arm = false, instant = false, halo = 0, gradient = false, parallel = false, enter = 'grow', lens = false }, t, dur, c, r) {
    const out = []
    for (let i = 0; i < n; i++) {
      const a = spread >= 360 ? (i / n) * 360 + dir + (r() - 0.5) * (360 / n) * jitter * 2 : dir + (r() - 0.5) * spread
      const L = pick(r, len)
      const w = pick(r, width)
      const col = pickOf(r, colors)
      const svg = document.createElementNS(SVG, 'svg')
      svg.setAttribute('viewBox', `0 0 100 10`)
      svg.setAttribute('preserveAspectRatio', 'none')
      svg.setAttribute('width', String(L))
      svg.setAttribute('height', String(w))
      // soft px: a feathered light beam (blurred, fading toward the tip, additive) instead of a crisp wedge.
      svg.style.cssText = `position:absolute;left:0;top:${-w / 2}px;width:${L}px;height:${w}px;overflow:visible;pointer-events:none;transform-origin:0 50%${gradient && !soft ? ';-webkit-mask-image:linear-gradient(90deg,#000 0%,rgba(0,0,0,0.5) 60%,transparent 100%);mask-image:linear-gradient(90deg,#000 0%,rgba(0,0,0,0.5) 60%,transparent 100%)' : ''}${halo && !soft ? `;filter:drop-shadow(0 0 ${halo}px ${col})` : ''}${soft ? `;filter:blur(${soft}px);mix-blend-mode:plus-lighter;-webkit-mask-image:linear-gradient(90deg,#000 30%,transparent);mask-image:linear-gradient(90deg,#000 30%,transparent)` : ''}`
      // arm: a thick arm with a round end (blood splash arms) instead of a pointed spike.
      // lens: thickest in the middle with pointed ends (a bright sword slash).
      const geo = lens ? '<path d="M0,5 Q50,-5 100,5 Q50,15 0,5 Z"' : parallel ? '<polygon points="0,0 100,0 100,10 0,10"' : arm ? '<path d="M0,1.5 L84,0.5 C100,0.5 100,9.5 84,9.5 L0,8.5 Z"' : '<polygon points="0,0 100,5 0,10"'
      svg.innerHTML = hollow
        ? `${geo} fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" />`
        : `${geo} fill="${col}" stroke="${soft ? 'none' : ink()}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" />`
      c.appendChild(svg)
      const g = Math.min(0.9, Math.max(0.05, reach))
      const rot = `rotate(${a.toFixed(1)}deg)`
      const frames = [
        // instant: fully drawn on its first frame (no grow-in); halo px: a glow around a crisp ray.
        // enter 'fade': full length from the start, fading in until `reach` (ambient light shafts).
        { transform: `${rot} translateX(${inner}px) scaleX(${instant || enter === 'fade' ? 1 : 0})`, opacity: enter === 'fade' && !instant ? 0 : 1, offset: 0, easing: 'ease-out' },
        { transform: `${rot} translateX(${inner}px) scaleX(1)`, opacity: 1, offset: g, easing: 'linear' },
        ...(hold > g && hold < 1 ? [{ transform: `${rot} translateX(${inner}px) scaleX(1)`, opacity: 1, offset: hold, easing: 'ease-in' }] : []),
        // exit 'fade': stays at full length and fades out (a muzzle flash) instead of sliding off;
        // exit 'thin': stays in place, thinning to a hairline as it fades (anime hit spikes that dissolve).
        exit === 'thin' ? { transform: `${rot} translateX(${inner}px) scale(1.08, 0.05)`, opacity: 0, offset: 1 } :
        exit === 'fade' ? { transform: `${rot} translateX(${inner}px) scaleX(1)`, opacity: 0, offset: 1 } : { transform: `${rot} translateX(${inner + L}px) scaleX(0)`, opacity: 1, offset: 1 }
      ]
      const delay = t + (instant ? 0 : r() * dur * 0.06)
      out.push(anim(svg, frames, { delay, duration: dur, easing: 'linear' }))
      if (ramp) out.push(anim(svg.firstElementChild, ramp.map((f, j) => ({ [hollow ? 'stroke' : 'fill']: f, offset: j / Math.max(1, ramp.length - 1) })), { delay, duration: dur, easing: 'linear' }))
    }
    return out
  },
  // A runic band: n glyphs on a circle of radius r (squash flattens it onto the ground), turning `spin` degrees over
  // the part's life. Glyphs are light strokes with a glow; fadeIn ms ramps them in; a loop keeps them steady.
  runes({ n = 12, r = 120, size = 26, color = '#c4b5fd', glow = 6, squash = 0.35, spin = 90, width = 1.6, fadeIn = 0, seed = 1 }, t, dur, c, rnd) {
    const outer = el(c, 'div', { width: '0px', height: '0px', transform: `scale(1, ${squash})` })
    const inner = el(outer, 'div', { width: '0px', height: '0px' })
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 360
      const g = RUNES[Math.floor(rnd() * RUNES.length)]
      const svg = svgShape(inner, 20, `<path d="${g}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" />`, { width: `${size}px`, height: `${size}px`, left: `${-size / 2}px`, top: `${-size / 2}px`, filter: glow ? `drop-shadow(0 0 ${glow}px ${color})` : '' })
      svg.style.transform = `rotate(${a}deg) translateY(${-r}px) scale(1, ${(1 / squash).toFixed(3)})`
    }
    const fi = Math.min(0.9, fadeIn / dur)
    return [
      anim(inner, [{ transform: 'rotate(0deg)' }, { transform: `rotate(${spin}deg)` }], { delay: t, duration: dur, easing: 'linear' }),
      anim(outer, [{ opacity: fi ? 0 : 1, offset: 0 }, ...(fi ? [{ opacity: 1, offset: fi }] : []), { opacity: 1, offset: 1 }], { delay: t, duration: dur, easing: 'linear', fill: 'none' })
    ]
  },
  slash({ color = '#e0f2fe', glow = '#38bdf8', len = 140, angle = -35, thick = 9 }, t, dur, c) {
    const node = el(c, 'div', {
      width: `${len}px`, height: `${thick}px`, left: `${-len / 2}px`, top: `${-thick / 2}px`,
      background: `linear-gradient(90deg, transparent, ${color} 20%, #ffffff 50%, ${color} 80%, transparent)`,
      boxShadow: `${edge()}0 0 14px ${glow}`, transform: `rotate(${angle}deg)`, borderRadius: `${thick}px`
    })
    return [anim(node, [{ clipPath: 'inset(0 100% 0 0)', opacity: 1 }, { clipPath: 'inset(0 0 0 0)', opacity: 1, offset: 0.4 }, { clipPath: 'inset(0 0 0 100%)', opacity: 0 }], { delay: t, duration: dur, easing: EASE_OUT })]
  },
  // expand k: the arc's radius grows to k times over its life (an expanding half-ring), line width unchanged.
  arc({ r = 70, from = 200, to = 340, width = 6, color = '#fca5a5', glow = '#f87171', expand = 1 }, t, dur, c) {
    const a0 = (from * Math.PI) / 180
    const a1 = (to * Math.PI) / 180
    const x0 = Math.cos(a0) * r, y0 = Math.sin(a0) * r, x1 = Math.cos(a1) * r, y1 = Math.sin(a1) * r
    const L = Math.abs(to - from) * (Math.PI / 180) * r
    const d = `M${x0},${y0} A${r},${r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to >= from ? 1 : 0} ${x1},${y1}`
    const box = r * 2 + 40
    const svg = svgShape(c, box, `<path d="${d}" fill="none" stroke="${ink()}" stroke-width="${width + 4}" stroke-linecap="round" /><path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" style="filter:drop-shadow(0 0 6px ${glow})" />`)
    svg.querySelectorAll('path').forEach((p) => { p.setAttribute('stroke-dasharray', String(L)); p.setAttribute('stroke-dashoffset', String(L)) })
    const line = svg.querySelectorAll('path')[1]
    const grow = expand !== 1 ? [anim(svg, [{ transform: 'scale(1)' }, { transform: `scale(${expand})` }], { delay: t, duration: dur, easing: EASE_OUT })] : []
    if (expand !== 1) svg.querySelectorAll('path').forEach((p) => p.setAttribute('vector-effect', 'non-scaling-stroke'))
    return [...grow, anim(line, [{ strokeDashoffset: L, opacity: 1 }, { strokeDashoffset: 0, opacity: 1, offset: 0.4 }, { strokeDashoffset: 0, opacity: 0 }], { delay: t, duration: dur })]
  },
  beam({ color = '#fde68a', len = 320, angle = 0, width = 16 }, t, dur, c) {
    const node = el(c, 'div', {
      width: `${len}px`, height: `${width}px`, left: '0px', top: `${-width / 2}px`, transformOrigin: '0 50%',
      background: `linear-gradient(90deg, ${color}, #ffffff 40%, transparent)`, borderRadius: `${width}px`,
      boxShadow: `${edge()}0 0 18px ${color}`, transform: `rotate(${angle}deg)`
    })
    return [anim(node, [{ transform: `rotate(${angle}deg) scaleX(0)`, opacity: 1 }, { transform: `rotate(${angle}deg) scaleX(1)`, opacity: 1, offset: 0.3 }, { transform: `rotate(${angle}deg) scaleX(1)`, opacity: 0 }], { delay: t, duration: dur, easing: EASE_OUT })]
  },
  // variants > 1: that many different jagged paths take turns every `flick` ms (a living arc).
  // radius > 0 bends the bolt into a jagged closed ring (steps points around it); glow is the halo blur in px.
  bolt({ color = '#c4b5fd', len = 170, angle = 90, jag = 16, width = 5, steps = 7, variants = 1, flick = 50, core = null, radius = 0, glow = 6 }, t, dur, c, r) {
    const out = []
    const slots = Math.max(1, Math.round(dur / flick))
    for (let v = 0; v < variants; v++) {
      const pts = []
      if (radius > 0) {
        for (let i = 0; i <= steps; i++) {
          const a = ((i % steps) / steps) * Math.PI * 2
          const rr = radius + (i % steps === 0 ? 0 : (r() - 0.5) * 2 * jag)
          pts.push(`${(Math.cos(a) * rr + len / 2).toFixed(1)},${(Math.sin(a) * rr).toFixed(1)}`)
        }
      } else {
        for (let i = 0; i <= steps; i++) {
          const k = i / steps
          pts.push(`${(k * len).toFixed(1)},${i === 0 || i === steps ? 0 : ((r() - 0.5) * 2 * jag).toFixed(1)}`)
        }
      }
      const box = radius > 0 ? radius * 2 + jag * 2 + 40 : len + 40
      const line = pts.join(' ')
      const halo = glow > 0 ? `filter:drop-shadow(0 0 ${glow}px ${color}) drop-shadow(0 0 ${glow * 2}px ${color})` : ''
      const body = `<polyline points="${line}" fill="none" stroke="${ink()}" stroke-width="${width + 4}" stroke-linejoin="round" /><polyline points="${line}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" style="${halo}" />${core ? `<polyline points="${line}" fill="none" stroke="${core}" stroke-width="${Math.max(1, width * 0.4)}" stroke-linejoin="round" />` : ''}`
      const svg = svgShape(c, box, `<g transform="translate(${-len / 2},0)">${body}</g>`, { transform: radius > 0 ? 'none' : `rotate(${angle - 90}deg)` })
      if (variants === 1) {
        out.push(anim(svg, [{ opacity: 1 }, { opacity: 0.2, offset: 0.15 }, { opacity: 1, offset: 0.3 }, { opacity: 0.5, offset: 0.5 }, { opacity: 1, offset: 0.65 }, { opacity: 0.1, offset: 0.85 }, { opacity: 0 }], { delay: t, duration: dur, easing: 'steps(1, end)' }))
        continue
      }
      const frames = []
      for (let s = 0; s <= slots; s++) {
        const on = s < slots && s % variants === v
        const fadeOut = loopPeriod || s / slots <= 0.75 ? 1 : 1 - (s / slots - 0.75) / 0.25
        frames.push({ opacity: on ? fadeOut : 0, offset: s / slots, easing: 'steps(1, end)' })
      }
      out.push(anim(svg, frames, { delay: t, duration: dur }))
    }
    return out
  },
  // One shape that pops in and can bob, rise and spin (pickups, expression icons, a skull over a hit).
  // hollow: outline only, drawn in `ink` (resonance outlines, glass bubbles; light ink like '#e9d5ff' glows on dark).
  // scales [[k, sx, sy], ...]: a scale track over life (squash and stretch while growing) instead of the pop.
  // exit 'dissolve': it blurs and swells away at the end instead of a plain fade (burn-out, ghostly vanish).
  icon({ shape = 'star', color = '#fde047', size = 48, rise = 0, bob = 0, hz = 2, spin = 0, pop = 1.25, hollow = false, ink = null, scales = null, exit = 'fade', width = 1.1, steady = false }, t, dur, c) {
    const stroke = ink || color
    const body = hollow
      ? `<g fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round">${shapePath[shape] || shapePath.star}</g>`
      : `<g fill="${color}" stroke="${ink || inkNow()}" stroke-width="2.2" stroke-linejoin="round">${shapePath[shape] || shapePath.star}</g>`
    const node = svgShape(c, 20, body, { width: `${size}px`, height: `${size}px`, left: `${-size / 2}px`, top: `${-size / 2}px` })
    const track = (k) => {
      if (!scales) return null
      let a = scales[0]
      for (const p of scales) { if (p[0] <= k) a = p }
      const b = scales.find((p) => p[0] > k) || a
      const u = b[0] > a[0] ? (k - a[0]) / (b[0] - a[0]) : 0
      return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]
    }
    // steady: no pop-in and no fade (a shape that just turns or bobs in a loop).
    const frames = scales || steady ? [] : [{ transform: 'translate(0px, 0px) rotate(0deg) scale(0)', opacity: 0, offset: 0 }, { transform: `translate(0px, 0px) rotate(0deg) scale(${pop})`, opacity: 1, offset: 0.12 }]
    const ks = scales || steady ? Array.from({ length: 25 }, (_, i) => i / 24) : Array.from({ length: 9 }, (_, i) => 0.12 + (0.88 * (i + 1)) / 9)
    for (const k of ks) {
      const sec = (k * dur) / 1000
      const y = -rise * k + bob * Math.sin(2 * Math.PI * hz * sec)
      let op = steady ? 1 : k > 0.8 ? Math.max(0, 1 - (k - 0.8) / 0.2) : 1
      if (scales && k === 0) op = 0
      const [sx, sy] = track(k) || [1, 1]
      const f = { transform: `translate(0px, ${y.toFixed(1)}px) rotate(${(spin * k).toFixed(1)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`, opacity: op, offset: Math.min(1, k) }
      if (exit === 'dissolve') f.filter = `blur(${(k > 0.7 ? ((k - 0.7) / 0.3) * size * 0.12 : 0).toFixed(1)}px)`
      frames.push(f)
    }
    if (exit === 'dissolve') frames.forEach((f) => { if (!f.filter) f.filter = 'blur(0px)' })
    return [anim(node, frames, { delay: t, duration: dur, easing: 'linear' })]
  },
  puff({ n = 6, color = '#e9e4f0', size = [30, 60], spread = 120, rise = 60, seed = 1 }, t, dur, c, r) {
    const out = []
    for (let i = 0; i < n; i++) {
      const s = pick(r, size)
      const x = (r() - 0.5) * spread
      const y = (r() - 0.5) * spread * 0.6
      const node = svgShape(c, 40, `<circle r="16" fill="${color}" stroke="${ink()}" stroke-width="2" />`, { width: `${s}px`, height: `${s}px`, left: `${x - s / 2}px`, top: `${y - s / 2}px` })
      out.push(anim(node, [{ transform: 'scale(0.3)', opacity: 0 }, { transform: 'scale(1)', opacity: 0.9, offset: 0.4 }, { transform: `translateY(${-rise}px) scale(1.5)`, opacity: 0 }], { delay: t + r() * dur * 0.2, duration: dur, easing: 'ease-out' }))
    }
    return out
  },
  // endScale: size at the end (below 1 shrinks away); hold: life fraction it stays fully visible; ease: motion easing.
  // pop [sx, sy]: the overshoot scale of the pop-in (squash and stretch, e.g. [1.4, 0.8]); ink: outline colour;
  // skew: slant in degrees (negative leans right).
  // popDur ms: length of the pop-in (overshoot at 60% of it, settled at its end; default 20% of dur).
  // The keyframe offsets are real life fractions: ease shapes each segment, not the whole animation.
  text({ text = 'POW!', color = '#fde047', size = 56, rise = 40, endScale = 1, hold = 0.7, ease = EASE_OUT, pop = [1.25, 1.25], ink = OUTLINE, skew = 0, popDur = 0, fadeAt = 0, ramp = null, inkRamp = null, under = false, holdSize = false, letters = null }, t, dur, c) {
    const w = Math.max(2, size * 0.07)
    const node = el(c, 'div', {
      whiteSpace: 'nowrap', transform: 'translate(-50%, -50%)', zIndex: under ? '0' : '5', fontFamily: 'Bangers, Impact, "Arial Black", sans-serif',
      fontSize: `${size}px`, fontWeight: '900', color, letterSpacing: '0.04em',
      webkitTextStroke: `${(w * 2).toFixed(1)}px ${ink}`, paintOrder: 'stroke fill', textShadow: `0 ${(w * 0.6).toFixed(1)}px 0 ${ink}`
    })
    node.textContent = text
    // letters [from, to] (life fractions): the letters dissolve one by one, left to right, the first starting to fade
    // at `from` and the last gone by `to` (a word burning away).
    const letterAnims = []
    if (letters) {
      node.textContent = ''
      const chars = [...text]
      const span = (letters[1] - letters[0]) / chars.length
      chars.forEach((ch, i) => {
        const sp = document.createElement('span')
        sp.textContent = ch
        node.appendChild(sp)
        const a0 = Math.min(0.98, letters[0] + i * span * 0.6)
        const a1 = Math.min(1, Math.max(a0 + 0.01, letters[0] + (i + 1) * span))
        letterAnims.push(sp.animate([{ opacity: 1, offset: 0 }, { opacity: 1, offset: a0 }, { opacity: 0, offset: a1 }, { opacity: 0, offset: 1 }], { delay: t, duration: dur, fill: 'both', easing: 'linear' }))
        letterAnims[letterAnims.length - 1].pause()
      })
    }
    const ty = (k) => -50 - (rise / size) * 100 * k
    // endScale may be [sx, sy] (the label stretches taller or wider as it goes); holdSize keeps full size until
    // `hold`, then scales to endScale over the rest of its life.
    const [ex, ey] = Array.isArray(endScale) ? endScale : [endScale, endScale]
    const sc = (k) => {
      const q = holdSize ? Math.max(0, (k - hold) / (1 - hold)) : k
      return `${(1 + (ex - 1) * q).toFixed(3)}, ${(1 + (ey - 1) * q).toFixed(3)}`
    }
    const pe = Math.min(0.6, Math.max(0.03, popDur ? popDur / dur : 0.2))
    const h = Math.min(0.95, Math.max(pe + 0.05, hold))
    const sk = skew ? ` skewX(${skew}deg)` : ''
    const [px, py] = Array.isArray(pop) ? pop : [pop, pop]
    // ramp / inkRamp [c0, c1, ...]: the fill / outline colour blends through these over life (rainbow, cooling).
    const tint = []
    const at = (arr, j) => j / Math.max(1, arr.length - 1)
    if (ramp) tint.push(anim(node, ramp.map((cc, j) => ({ color: cc, offset: at(ramp, j) })), { delay: t, duration: dur, easing: 'linear' }))
    if (inkRamp) tint.push(anim(node, inkRamp.map((cc, j) => ({ webkitTextStrokeColor: cc, textShadow: `0 ${(w * 0.6).toFixed(1)}px 0 ${cc}`, offset: at(inkRamp, j) })), { delay: t, duration: dur, easing: 'linear' }))
    return [...tint, ...letterAnims, anim(node, [
      { transform: `translate(-50%, -50%) scale(0.2)${sk}`, opacity: 0, offset: 0, easing: ease },
      { transform: `translate(-50%, -50%) scale(${px}, ${py})${sk}`, opacity: 1, offset: pe * 0.6, easing: ease },
      { transform: `translate(-50%, -50%) scale(1)${sk}`, opacity: 1, offset: pe, easing: 'linear' },
      { transform: `translate(-50%, ${ty(h).toFixed(1)}%) scale(${sc(h)})${sk}`, opacity: 1, offset: h, easing: ease },
      // fadeAt: life fraction where the fade starts (later than hold: it keeps shrinking while still visible).
      ...(fadeAt > h && fadeAt < 1 ? [{ transform: `translate(-50%, ${ty(fadeAt).toFixed(1)}%) scale(${sc(h + (1 - h) * ((fadeAt - h) / (1 - h)))})${sk}`, opacity: 1, offset: fadeAt, easing: 'linear' }] : []),
      { transform: `translate(-50%, ${ty(1).toFixed(1)}%) scale(${sc(1)})${sk}`, opacity: 0, offset: 1 }
    ], { delay: t, duration: dur, easing: 'linear' })]
  },
  // angle: direction the flame travels, in degrees (-90 = up, 0 = right, as in a jet).
  flame({ n = 6, color = '#fb923c', inner = '#fef08a', size = [18, 40], rise = 90, spread = 60, angle = -90 }, t, dur, c, r) {
    const out = []
    const rad = (angle * Math.PI) / 180
    const dx = Math.cos(rad) * rise
    const dy = Math.sin(rad) * rise
    for (let i = 0; i < n; i++) {
      const s = pick(r, size)
      const x = (r() - 0.5) * spread
      const y = (r() - 0.5) * spread * 0.5
      const node = svgShape(c, 30, `<path d="M0,-12 C6,-4 8,2 8,6 A8,8 0 0 1 -8,6 C-8,2 -6,-4 0,-12 Z" fill="${color}" stroke="${ink()}" stroke-width="2" /><path d="M0,-5 C3,0 4,3 4,5 A4,4 0 0 1 -4,5 C-4,3 -3,0 0,-5 Z" fill="${inner}" />`, { width: `${s}px`, height: `${s * 1.3}px`, left: `${x - s / 2}px`, top: `${y - s * 0.65}px`, transform: `rotate(${angle + 90}deg)` })
      out.push(anim(node, [{ transform: `rotate(${angle + 90}deg) scale(0.5, 0.6)`, opacity: 0 }, { transform: `translate(${dx * 0.4}px, ${dy * 0.4}px) rotate(${angle + 90}deg) scale(1, 1.2)`, opacity: 1, offset: 0.4 }, { transform: `translate(${dx}px, ${dy}px) rotate(${angle + 90}deg) scale(0.5, 1.4)`, opacity: 0 }], { delay: t + r() * dur * 0.4, duration: dur * 0.8, easing: 'ease-out' }))
    }
    return out
  },
  sparkle({ n = 10, color = '#fef9c3', size = [6, 14], area = 160, seed = 1 }, t, dur, c, r) {
    const out = []
    for (let i = 0; i < n; i++) {
      const s = pick(r, size)
      const x = (r() - 0.5) * area
      const y = (r() - 0.5) * area
      const node = svgShape(c, 20, `<path d="M0,-9 C1,-2 2,-1 9,0 C2,1 1,2 0,9 C-1,2 -2,1 -9,0 C-2,-1 -1,-2 0,-9 Z" fill="${color}" stroke="${ink()}" stroke-width="1.6" />`, { width: `${s}px`, height: `${s}px`, left: `${x - s / 2}px`, top: `${y - s / 2}px` })
      out.push(anim(node, [{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.3 }, { transform: 'scale(0.4)', opacity: 0.6, offset: 0.6 }, { transform: 'scale(0)', opacity: 0 }], { delay: t + r() * dur * 0.6, duration: dur * 0.5, easing: 'ease-in-out' }))
    }
    return out
  },
  // hold: life fraction it stays before fading (linear timing, so a decal stays put).
  splat({ color = '#ef4444', size = 90, lobes = 9, seed = 1, hold = 0 }, t, dur, c, r) {
    const pts = []
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2
      const rad = 9 + r() * 4
      pts.push(`${(Math.cos(a) * rad).toFixed(2)},${(Math.sin(a) * rad).toFixed(2)}`)
    }
    const node = svgShape(c, 30, `<polygon points="${pts.join(' ')}" fill="${color}" stroke="${ink()}" stroke-width="2" stroke-linejoin="round" />`, { width: `${size}px`, height: `${size}px`, left: `${-size / 2}px`, top: `${-size / 2}px` })
    if (hold) {
      const h = Math.min(0.95, Math.max(0.2, hold))
      return [anim(node, [{ transform: 'scale(0.3)', opacity: 1, offset: 0, easing: EASE_OUT }, { transform: 'scale(1.08)', opacity: 1, offset: 0.12 }, { transform: 'scale(1)', opacity: 1, offset: 0.2 }, { transform: 'scale(1)', opacity: 1, offset: h }, { transform: 'scale(1)', opacity: 0, offset: 1 }], { delay: t, duration: dur, easing: 'linear' })]
    }
    return [anim(node, [{ transform: 'scale(0.3)', opacity: 1 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.3 }, { transform: 'scale(1)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 0 }], { delay: t, duration: dur, easing: EASE_OUT })]
  },
  // Particle emitter: n sprites spawn over `spawn` ms and fly with drag (per second) and gravity (px/s²).
  // soft = glowing dot (radial gradient, additive by default); any shape name draws an outlined shape.
  // Each particle's path is sampled into keyframes, so seek() stays exact. Lives are cut at the part's end.
  //   spawn area: line/lineAngle (a segment), box [w, h] (a rectangle, e.g. rain over a scene); travel [dx, dy]
  //   moves the source across the spawn window (a fireball's trail); ramp [c0, c1, ...] recolours a soft particle
  //   over its life (fire: white -> yellow -> red -> smoke grey); stretch k elongates it along its velocity (sparks,
  //   rain); wobble [amp px, hz] sways it (embers, bubbles); spin (deg over life, random sign) turns shapes;
  //   startScale/endScale size it over life; core false drops the white centre; blend 'normal' for dark smoke.
  //   In a looping recipe particles that run past the loop end wrap to its start, so the loop is seamless.
  emitter({ n = 16, colors = ['#fde68a', '#fb923c'], ramp = null, size = [8, 16], life = [350, 650], speed = [60, 160], dir = -90, spread = 120, drag = 2.2, gravity = 0, spawn = [0, 160], shape = 'soft', blend = 'plus-lighter', fade = 0.6, line = 0, lineAngle = 0, box = null, travel = null, twinkle = false, stretch = 0, wobble = null, spin = 0, startScale = 0.3, endScale = 0.35, core = true, circle = 0, radial = false, halo = 0, form = 'round', floor = null, sweep = 0, instant = false, travelArc = 0, popIn = 0, aspect = 1.8, orbit = null, circleSquash = 1, dissolve = 0, pop = null, flip = 0, orbitSync = false, trail = null, sphere = 0, minStretch = 1, orbitEase = 1, align = false }, t, dur, c, r) {
    const out = []
    const la = (lineAngle * Math.PI) / 180
    const P = loopPeriod
    const tall = shape === 'soft' && (form === 'tongue' || form === 'drop')
    const [s0, s1] = Array.isArray(spawn) ? spawn : [spawn, spawn]
    const dense = twinkle || stretch || wobble || ramp || spin || flip || trail
    const base = orbit ? Array.from({ length: 32 }, (_, i) => (i + 1) / 32) : dense ? [0.06, 0.13, 0.2, 0.27, 0.34, 0.41, 0.48, 0.55, 0.62, 0.69, 0.76, 0.83, 0.9, 1] : [0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 1]
    // Exact sample points at the fade start and the end of popIn, so fades and scale-ins start where asked.
    const samples = [...new Set([...base, ...[fade, popIn, popIn / 2].filter((k) => k > 0 && k < 1)])].sort((a, b) => a - b)
    const rampAt = (k) => ramp[Math.min(ramp.length - 1, Math.floor(k * ramp.length))]
    for (let i = 0; i < n; i++) {
      const u = (r() - 0.5) * line
      let ox = Math.cos(la) * u
      let oy = Math.sin(la) * u
      if (box) { ox += (r() - 0.5) * box[0]; oy += (r() - 0.5) * box[1] }
      // circle r: spawn on a circle (fire ring, portal rim); radial: each flies outward from the centre (spread jitters).
      const ca = circle ? r() * Math.PI * 2 : 0
      // circleSquash: the spawn circle lies on the ground plane (an ellipse) while the particles stay round.
      if (circle) { ox += Math.cos(ca) * circle; oy += Math.sin(ca) * circle * circleSquash }
      const d = pick(r, spawn)
      // travelArc px: the source path bows upward by this much at its middle (a lobbed projectile's trail).
      if (travel) { const f = s1 > s0 ? (d - s0) / (s1 - s0) : 0; ox += travel[0] * f; oy += travel[1] * f - travelArc * 4 * f * (1 - f) }
      // floor [y0, y1]: each particle lands at its own height (debris on a perspective floor).
      const fl = Array.isArray(floor) ? pick(r, floor) : floor
      const L = P ? Math.max(1, pick(r, life)) : Math.max(1, Math.min(pick(r, life), dur - d))
      // sweep deg: the emit direction turns by this much across the spawn window (a rotating nozzle, spirals).
      const sw = sweep && s1 > s0 ? sweep * ((d - s0) / (s1 - s0)) : 0
      const a = radial && circle ? ca + ((r() - 0.5) * spread * Math.PI) / 180 : ((dir + sw + (r() - 0.5) * spread) * Math.PI) / 180
      const v = pick(r, speed)
      // sphere 0..1: directions are uniform on a 3D sphere, projected (a firework shell); the near half draws
      // brighter and larger, the far half dimmer by this much.
      let vx = Math.cos(a) * v
      let vy = Math.sin(a) * v * (radial && circle ? circleSquash : 1)
      let uz = 0
      if (sphere) {
        uz = r() * 2 - 1
        const rr = Math.sqrt(1 - uz * uz)
        const ph = r() * Math.PI * 2
        vx = Math.cos(ph) * rr * v
        vy = Math.sin(ph) * rr * v
      }
      const zOp = sphere ? 1 - sphere * (1 - uz) * 0.5 : 1
      const zSc = sphere ? 1 + sphere * 0.25 * uz : 1
      const s = pick(r, size)
      const col = pickOf(r, colors)
      const wob = wobble ? { amp: wobble[0], hz: wobble[1], ph: r() * Math.PI * 2 } : null
      const turn = spin ? (r() < 0.5 ? -1 : 1) * spin * (0.5 + r() * 0.5) : 0
      const orbPh = orbit ? r() * Math.PI * 2 : 0
      // orbitEase p: the orbit slows to a stop (ease-out with power p; 1 = constant speed): a sword swing.
      const easeOut = (u) => (orbitEase === 1 ? u : 1 - (1 - u) ** orbitEase)
      const dSync = s1 > s0 ? s0 + easeOut((d - s0) / (s1 - s0)) * (s1 - s0) : d
      const orbitAt = (k) => {
        // orbitSync: each particle stays where the moving head was when it spawned, so a stream of short-lived
        // particles draws a comet trail chasing round the ellipse (shield swirls). orbit[3]: start angle (deg).
        const ph = orbitSync ? (2 * Math.PI * dSync) / orbit[2] + (orbit[3] ?? 0) * (Math.PI / 180) : orbPh + (2 * Math.PI * easeOut(k) * L) / orbit[2]
        // orbit[4]: radius factor reached by the end of life (below 1 spirals inward: funnels, whirls).
        const rf = 1 + ((orbit[4] ?? 1) - 1) * k
        return [orbit[0] * rf * Math.cos(ph), orbit[1] * rf * Math.sin(ph), 1 + 0.25 * Math.sin(ph)]
      }
      const o0 = orbit ? orbitAt(0) : [0, 0, 1]
      // stretch / align: the particle points along its velocity from the very first frame.
      const rot0 = stretch || align ? (Math.atan2(vy, vx) * 180) / Math.PI + (tall ? 90 : 0) : 0
      const first = { transform: `translate(${(ox + o0[0]).toFixed(1)}px, ${(oy + o0[1]).toFixed(1)}px) rotate(${rot0.toFixed(1)}deg) scale(${(startScale * (orbit ? o0[2] : zSc)).toFixed(3)})`, opacity: instant ? 1 : 0, offset: 0 }
      if (ramp && shape === 'soft') first.backgroundColor = ramp[0]
      if (dissolve) first.filter = 'blur(0px)'
      const frames = [first]
      let landed = null
      let landedK = null
      const orbPh2 = flip ? r() * Math.PI * 2 : 0
      const trailPts = []
      let endX = ox
      let endY = oy
      samples.forEach((k, j) => {
        const sec = (k * L) / 1000
        const decay = drag > 0 ? Math.exp(-drag * sec) : 1
        const travelled = drag > 0 ? (1 - decay) / drag : sec
        let x = ox + vx * travelled
        let y = oy + vy * travelled + (gravity * sec * sec) / 2
        if (wob) x += wob.amp * Math.sin(2 * Math.PI * wob.hz * sec + wob.ph)
        // orbit [rx, ry, periodMs]: the particle circles an ellipse (stun stars, orbiting motes); the near side
        // (bottom) draws larger, the far side smaller. Each particle starts at its own phase.
        let depth = zSc
        if (orbit) {
          const [dx, dy, dz] = orbitAt(k)
          x += dx
          y += dy
          depth = dz
        }
        // floor y: particles that fall to it stop there (drops landing, debris settling).
        if (fl != null && y >= fl) { if (landed == null) landed = x; x = landed; y = fl }
        endX = x
        endY = y
        if (trail) trailPts.push([x, y, k])
        // popIn: life fraction over which the size eases from startScale to 1 (then on to endScale).
        const sc = depth * (popIn > 0
          ? (k < popIn ? startScale + (1 - startScale) * (1 - (1 - k / popIn) ** 2) : 1 + (endScale - 1) * ((k - popIn) / (1 - popIn)))
          : 1 + (endScale - 1) * k)
        // spin stops once a particle lands on the floor (settled debris keeps its last angle).
        if (landed != null && landedK == null) landedK = k
        let rot = turn * (landedK ?? k)
        let sx = sc
        let sy = sc
        if (stretch) {
          const ux = vx * decay
          const uy = vy * decay + gravity * sec
          rot = (Math.atan2(uy, ux) * 180) / Math.PI
          // minStretch: the streak never gets shorter than this factor (sparks keep long streaks as they slow).
          const st = Math.max(minStretch, 1 + (stretch * Math.hypot(ux, uy)) / 100)
          // Flame tongues and drops point their tip along the velocity and lengthen along it.
          if (tall) { rot += 90; sy = sc * st } else sx = sc * st
        } else if (align) {
          // align: a shaped particle (blade, shard) keeps pointing along its velocity, without stretching.
          rot = (Math.atan2(vy * decay + gravity * sec, vx * decay) * 180) / Math.PI + (tall ? 90 : 0)
        }
        // flip hz: the particle tumbles (its width swings through zero, like a falling leaf or card).
        if (flip) sx *= Math.cos(2 * Math.PI * flip * sec + orbPh2)
        let op = k <= 0.08 ? 1 : k < fade ? 1 : Math.max(0, 1 - (k - fade) / (1 - fade))
        op *= zOp
        if (twinkle && j % 2 === 1) op *= 0.3 // glints flicker as they fall
        const f = { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`, opacity: op.toFixed(3), offset: k }
        // dissolve px: blurs away while it fades (souls, skulls, burn-outs).
        if (dissolve) f.filter = `blur(${(k > fade ? ((k - fade) / (1 - fade)) * dissolve : 0).toFixed(1)}px)`
        if (ramp && shape === 'soft') f.backgroundColor = rampAt(k)
        frames.push(f)
      })
      const make = () => {
        if (shape === 'soft' && form === 'tongue') {
          // form 'tongue': a crisp hard-edged flame tongue (pointed tip, round base) with a bright inner core low down.
          const hgt = s * aspect
          return el(c, 'div', {
            width: `${s}px`, height: `${hgt}px`, marginLeft: `${-s / 2}px`, marginTop: `${-hgt * 0.62}px`, clipPath: TONGUE,
            backgroundColor: ramp ? ramp[0] : col, backgroundImage: core ? 'radial-gradient(ellipse 34% 26% at 50% 74%, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0.35) 60%, transparent 100%)' : 'none',
            mixBlendMode: blend
          })
        }
        if (shape === 'soft' && form === 'glass') {
          // form 'glass': a see-through bubble (thin light rim, a highlight, clear middle).
          return el(c, 'div', {
            width: `${s}px`, height: `${s}px`, marginLeft: `${-s / 2}px`, marginTop: `${-s / 2}px`, borderRadius: '50%', boxSizing: 'border-box',
            border: `${Math.max(1.2, s * 0.05).toFixed(1)}px solid ${col}`,
            backgroundImage: `radial-gradient(circle at 32% 30%, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0.9) 9%, transparent 13%), radial-gradient(circle, transparent 55%, ${col}55 100%)`,
            mixBlendMode: blend
          })
        }
        if (shape === 'soft' && form === 'ring') {
          // form 'ring': an outline-only puff (a cloud fading into its own outline: cross-fade from a cloud emitter).
          return el(c, 'div', {
            width: `${s}px`, height: `${s}px`, marginLeft: `${-s / 2}px`, marginTop: `${-s / 2}px`, borderRadius: '50%',
            border: `${Math.max(1.5, s * 0.06).toFixed(1)}px solid ${ramp ? ramp[0] : col}`, boxSizing: 'border-box', mixBlendMode: blend
          })
        }
        if (shape === 'soft' && form === 'blob') {
          // form 'blob': a flat firm-edged disc (dark unshaded smoke that still reads on a dark stage).
          const mask = 'radial-gradient(circle, #000 0%, #000 62%, transparent 71%)'
          return el(c, 'div', {
            width: `${s}px`, height: `${s}px`, marginLeft: `${-s / 2}px`, marginTop: `${-s / 2}px`, borderRadius: '50%',
            backgroundColor: ramp ? ramp[0] : col, maskImage: mask, webkitMaskImage: mask, mixBlendMode: blend
          })
        }
        if (shape === 'soft' && form === 'cloud') {
          // form 'cloud': a shaded cartoon cloud puff (lit top-left, shaded bottom-right, firm edge, no ink line).
          const mask = 'radial-gradient(circle, #000 0%, #000 58%, transparent 71%)'
          return el(c, 'div', {
            width: `${s}px`, height: `${s}px`, marginLeft: `${-s / 2}px`, marginTop: `${-s / 2}px`, borderRadius: '50%',
            backgroundColor: ramp ? ramp[0] : col,
            backgroundImage: 'radial-gradient(circle at 36% 32%, rgba(255,255,255,0.55) 0%, transparent 42%), radial-gradient(circle at 62% 72%, rgba(0,0,0,0.28) 0%, transparent 55%)',
            maskImage: mask, webkitMaskImage: mask, mixBlendMode: blend
          })
        }
        if (shape === 'soft') {
          // form 'drop': a soft flame tongue, taller than wide, bright low and tapering to a point at the top.
          const drop = form === 'drop'
          const hgt = drop ? s * 1.7 : s
          const mask = drop ? 'radial-gradient(ellipse 50% 62% at 50% 64%, #000 0%, rgba(0,0,0,0.7) 40%, transparent 100%)' : 'radial-gradient(circle, #000 0%, rgba(0,0,0,0.65) 35%, transparent 70%)'
          return el(c, 'div', {
            width: `${s}px`, height: `${hgt}px`, marginLeft: `${-s / 2}px`, marginTop: `${-hgt / 2}px`, borderRadius: drop ? '50% 50% 50% 50% / 70% 70% 30% 30%' : '50%',
            backgroundColor: ramp ? ramp[0] : col, backgroundImage: core ? 'radial-gradient(circle, rgba(255,255,255,0.95) 0%, transparent 32%)' : 'none',
            maskImage: mask, webkitMaskImage: mask, mixBlendMode: blend
          })
        }
        // halo px: a glow around shaped particles (firework stars, glints).
        return svgShape(c, 20, `<g ${outlined(col)}>${shapePath[shape] || shapePath.dot}</g>`, { width: `${s}px`, height: `${s}px`, left: `${-s / 2}px`, top: `${-s / 2}px`, ...(halo ? { filter: `drop-shadow(0 0 ${halo}px ${col})` } : {}) })
      }
      // ramp on a shaped particle recolours its fill over life (hot chunks cooling white -> orange -> brown).
      const tint = (node, delay) => {
        if (ramp && shape !== 'soft' && node.firstElementChild) out.push(anim(node.firstElementChild, ramp.map((cc, j) => ({ fill: cc, offset: j / Math.max(1, ramp.length - 1) })), { delay, duration: L, easing: 'linear' }))
      }
      const n0 = make()
      out.push(anim(n0, frames, { delay: t + d, duration: L, easing: 'linear' }))
      tint(n0, t + d)
      if (P && t + d + L > P) { const n1 = make(); out.push(anim(n1, frames, { delay: t + d - P, duration: L, easing: 'linear' })); tint(n1, t + d - P) }
      // trail {size, life, color, every, line}: the particle drops fading dots along its path (firework trails);
      // line: true joins them into a continuous streak (willow fireworks).
      if (trail) {
        const tl = trail.life ?? 300
        const ts = trail.size ?? Math.max(3, s * 0.4)
        const tc = trail.color ?? col
        const step = trail.line ? 1 : trail.every ?? 1
        trailPts.forEach(([x, y, k], j) => {
          if (j % step) return
          const mk = () => {
          if (trail.line) {
            const [px, py] = j ? trailPts[j - 1] : [ox, oy]
            const len = Math.hypot(x - px, y - py) + ts
            const ang = (Math.atan2(y - py, x - px) * 180) / Math.PI
            return el(c, 'div', { width: `${len.toFixed(1)}px`, height: `${ts}px`, marginLeft: `${(-len / 2).toFixed(1)}px`, marginTop: `${-ts / 2}px`, borderRadius: `${ts / 2}px`, background: `linear-gradient(to bottom, transparent 0%, ${tc} 30%, #fff 50%, ${tc} 70%, transparent 100%)`, mixBlendMode: blend, transform: `translate(${((x + px) / 2).toFixed(1)}px, ${((y + py) / 2).toFixed(1)}px) rotate(${ang.toFixed(1)}deg)` })
          }
          return el(c, 'div', { width: `${ts}px`, height: `${ts}px`, marginLeft: `${-ts / 2}px`, marginTop: `${-ts / 2}px`, borderRadius: '50%', background: `radial-gradient(circle, #fff 0%, ${tc} 40%, transparent 70%)`, mixBlendMode: blend, transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` })
          }
          let st = t + d + k * L
          if (P && st >= P) st -= P
          out.push(anim(mk(), [{ opacity: 1 }, { opacity: 0 }], { delay: st, duration: tl, easing: 'linear' }))
          // In a loop, a trail piece still fading at the seam also fades in from the loop's start.
          if (P && st + tl > P) out.push(anim(mk(), [{ opacity: 1 }, { opacity: 0 }], { delay: st - P, duration: tl, easing: 'linear' }))
        })
      }
      // pop {n, len, width, colors, dur, inner}: a small burst of spike lines where each particle dies (bubble pops).
      if (pop) {
        const at0 = t + d + L
        const pd = pop.dur ?? 160
        const startAt = P && at0 >= P ? at0 - P : at0
        const holder = el(c, 'div', { left: `${endX.toFixed(1)}px`, top: `${endY.toFixed(1)}px`, width: '0px', height: '0px' })
        // pop.dots: the particle breaks into small soft dots instead of spike lines (puffs crumbling away).
        if (pop.dots) out.push(...B.emitter({ n: pop.n ?? 6, colors: pop.colors ?? [col], size: pop.size ?? [s * 0.15, s * 0.3], speed: pop.speed ?? [30, 90], spread: 360, drag: 2, spawn: [0, 0], life: [pd * 0.7, pd], blend, core: false, fade: 0.3, startScale: 1, endScale: 0.5 }, startAt, pd, holder, r))
        else out.push(...B.rays({ n: pop.n ?? 6, len: pop.len ?? [10, 18], width: pop.width ?? [3, 5], colors: pop.colors ?? [col], inner: pop.inner ?? s * 0.4, reach: 0.4, jitter: 0.4 }, startAt, pd, holder, r))
      }
    }
    return out
  },
  // Turbulent smoke: n noisy puffs (SVG fractal noise displaces the edge) that swell and rise with a drift.
  smoke({ n = 5, color = '#9ca3af', size = [50, 90], spread = 90, rise = 50, drift = 0.25, blur = 1.5, peak = 0.85 }, t, dur, c, r) {
    const out = []
    for (let i = 0; i < n; i++) {
      const s = pick(r, size)
      const id = `cfx-smoke-${++smokeUid}`
      const seed = 1 + Math.floor(r() * 500)
      const x = (r() - 0.5) * spread
      const y = (r() - 0.5) * spread * 0.5
      const body = `<defs><filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="3" seed="${seed}" result="n" /><feDisplacementMap in="SourceGraphic" in2="n" scale="16" xChannelSelector="R" yChannelSelector="G" /><feGaussianBlur stdDeviation="${blur}" /></filter></defs><g filter="url(#${id})"><circle r="16" fill="${color}" stroke="${ink()}" stroke-width="1.5" stroke-opacity="0.45" /><circle cx="-4" cy="-4" r="6" fill="#ffffff" fill-opacity="0.12" stroke="none" /></g>`
      const node = svgShape(c, 40, body, { width: `${s}px`, height: `${s}px`, left: `${x - s / 2}px`, top: `${y - s / 2}px` })
      const frames = []
      for (const k of [0, 0.25, 0.6, 1]) {
        const op = k === 0 ? 0 : k === 0.25 ? peak : k === 0.6 ? peak * 0.7 : 0
        const sc = 0.35 + 1.05 * k
        frames.push({ transform: `translate(${(drift * rise * k).toFixed(1)}px, ${(-rise * k).toFixed(1)}px) scale(${sc.toFixed(3)})`, opacity: op, offset: k })
      }
      out.push(anim(node, frames, { delay: t + r() * dur * 0.2, duration: dur * 0.8, easing: 'ease-out' }))
    }
    return out
  }
}

// Recipe -> container with every part built. Returns the handle the caller drives.
function build(host, recipe, opts) {
  const container = el(host, 'div', {
    left: `${opts.x}px`, top: `${opts.y}px`, width: '0px', height: '0px', overflow: 'visible',
    transform: `scale(${opts.scale})`, transformOrigin: '0 0'
  })
  container.className = 'vfx-recipe'
  const seed = recipe.seed ?? hashOf(recipe.id)
  const anims = []
  loopPeriod = recipe.loop ? recipeDuration(recipe) : 0
  // In a loop with an explicit `period`, a part that runs past the period end is also built one period earlier,
  // so it wraps across the loop seam (rising arcs, rings, glows that cross the wrap).
  const one = (part, i, tStart) => {
    const build = B[part.kind]
    if (!build) throw new Error(`vfx ${recipe.id}: unknown part "${part.kind}"`)
    const r = rngFor(seed + i * 7919)
    inked = part.outline !== false
    const dur = part.dur ?? 400
    const t = tStart
    // Every part may be placed and transformed as a whole: at [x, y], rotate (deg), grow (scale), tilt (y squash,
    // for ground-plane effects), mix (blend mode of the whole part), alpha, and move [dx, dy] over the part's
    // life (moveEase) for travelling effects (a fireball, rising teleporter rings).
    const g = part.grow ?? 1
    const base = part.rotate || g !== 1 || part.tilt != null ? `rotate(${part.rotate || 0}deg) scale(${g}, ${g * (part.tilt ?? 1)})` : ''
    let at = container
    // groupFade f: the whole part fades out as one piece from life fraction f (overlapping decals, no dark seams).
    if (part.at || base || part.mix || part.alpha != null || part.move || part.groupFade != null) {
      at = el(container, 'div', { left: `${part.at?.[0] ?? 0}px`, top: `${part.at?.[1] ?? 0}px`, width: '0px', height: '0px' })
      if (base) at.style.transform = base
      if (part.mix) at.style.mixBlendMode = part.mix
      if (part.alpha != null) at.style.opacity = String(part.alpha)
      if (part.groupFade != null) {
        const a0 = part.alpha ?? 1
        const gf = Math.min(0.99, Math.max(0, part.groupFade))
        anims.push(at.animate([{ opacity: a0, offset: 0 }, { opacity: a0, offset: gf }, { opacity: 0, offset: 1 }], { delay: t, duration: dur, fill: 'both', easing: 'linear' }))
        anims[anims.length - 1].pause()
      }
      if (part.move) anims.push(anim(at, [{ transform: `translate(0px, 0px) ${base}` }, { transform: `translate(${part.move[0]}px, ${part.move[1]}px) ${base}` }], { delay: t, duration: dur, easing: part.moveEase || 'linear' }))
    }
    // spinY hz: the whole part turns about its vertical axis (a flame ring spinning, seen from the side).
    if (part.spinY) {
      const inner = el(at, 'div', { width: '0px', height: '0px' })
      const steps = Math.max(8, Math.round((part.spinY * dur) / 1000) * 12)
      anims.push(anim(inner, Array.from({ length: steps + 1 }, (_, j) => ({ transform: `scaleX(${Math.cos((2 * Math.PI * part.spinY * (j / steps) * dur) / 1000).toFixed(3)})`, offset: j / steps })), { delay: t, duration: dur, easing: 'linear' }))
      at = inner
    }
    anims.push(...build(part, t, dur, at, r))
  }
  recipe.parts.forEach((part, i) => {
    const t = part.t ?? 0
    one(part, i, t)
    if (loopPeriod && part.kind !== 'emitter' && t + (part.dur ?? 400) > loopPeriod) one(part, i, t - loopPeriod)
  })
  loopPeriod = 0
  return { container, anims }
}

export function recipeDuration(recipe) {
  if (recipe.loop && recipe.period) return recipe.period
  return Math.max(1, ...recipe.parts.map((p) => (p.t ?? 0) + (p.dur ?? 400)))
}

export function playRecipe(host, recipe, opts = {}) {
  const o = { x: 0, y: 0, scale: 1, ...opts }
  const { container, anims } = build(host, recipe, o)
  const duration = recipeDuration(recipe)
  const loop = !!recipe.loop
  let removed = false
  let raf = 0
  const remove = () => {
    if (removed) return
    removed = true
    cancelAnimationFrame(raf)
    container.remove()
  }
  const wrapSeek = (ms) => {
    const at = loop ? ((ms % duration) + duration) % duration : Math.max(0, ms)
    anims.forEach((a) => { a.pause(); a.currentTime = at })
  }
  return {
    id: recipe.id,
    duration,
    loop,
    // Real-time play: runs to the end and removes its nodes. A loop is driven by its own clock (every
    // part wraps at the recipe's duration, so the loop is seamless) until stop().
    play() {
      if (loop) {
        const t0 = performance.now()
        const tick = () => { if (removed) return; wrapSeek(performance.now() - t0); raf = requestAnimationFrame(tick) }
        tick()
        return
      }
      anims.forEach((a) => a.play())
      Promise.all(anims.map((a) => a.finished.catch(() => {}))).then(remove)
    },
    // Exact frame for a given time in ms (films and the review player). Loops wrap.
    seek: wrapSeek,
    // Hides or shows the effect without touching its clock (films hide a layer before its shot starts).
    show(on) {
      container.style.display = on ? '' : 'none'
    },
    stop: remove
  }
}
