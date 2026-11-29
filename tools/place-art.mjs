#!/usr/bin/env node
/* Places Gemini art into a game folder (see tools/ART.md).

   node tools/place-art.mjs newest [--since <epoch ms>]
       prints the newest file in ~/Downloads (Gemini saves <uuid>.tmp JPEG/PNG files there)
   node tools/place-art.mjs bg <src> <dest.webp|.jpg> [--w 1920] [--h 1200] [--pos center|top|bottom]
       a full-screen background, cover-cropped to w x h
   node tools/place-art.mjs sprites <src> <cols>x<rows> <dest...> [--max 512]
       a sprite sheet on a flat background: one cut-out sprite per cell (use - to skip a cell)
   node tools/place-art.mjs frames <src> <cols>x<rows> <dest.webp> [--cells 0,1,2,3] [--max 256] [--anchor bottom|center|top]
       animation frames from the given cells, cut out and packed into one horizontal strip of equal frames
   node tools/place-art.mjs cutout <src> <dest.webp> [--max 512]
       one object on a flat background, cut out and trimmed
   node tools/place-art.mjs sheet <out.jpg> <files...>
       a contact sheet (checkerboard behind transparency) for reviewing the results

   Cut-outs flood-fill the background in from the cell border, so a white helmet inside a black outline stays. */
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const args = process.argv.slice(2);
const cmd = args.shift();
const opt = (name, def) => {
  const i = args.indexOf('--' + name);
  if (i < 0) return def;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const die = m => { console.error(m); process.exit(1); };
const ensureDir = f => fs.mkdirSync(path.dirname(path.resolve(f)), { recursive: true });

async function save(img, dest) {
  ensureDir(dest);
  const ext = path.extname(dest).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') await img.jpeg({ quality: 82, mozjpeg: true }).toFile(dest);
  else if (ext === '.png') await img.png({ compressionLevel: 9 }).toFile(dest);
  else await img.webp({ quality: 84, alphaQuality: 90, effort: 5 }).toFile(dest);
  const { size } = fs.statSync(dest);
  const m = await sharp(dest).metadata();
  console.log(`${dest}  ${m.width}x${m.height}  ${(size / 1024).toFixed(0)} KB`);
}

/* RGBA buffer of one region */
async function region(src, left, top, width, height) {
  const { data, info } = await sharp(src).extract({ left, top, width, height }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/* removes the flat background connected to the border; keeps the main object and parts near it */
function cutout(px) {
  const { data, w, h } = px;
  const n = w * h;
  // background colour: median of the border pixels
  const border = [];
  for (let x = 0; x < w; x++) { border.push(x, x + (h - 1) * w); }
  for (let y = 0; y < h; y++) { border.push(y * w, y * w + w - 1); }
  const med = c => { const v = border.map(i => data[i * 4 + c]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const bg = [med(0), med(1), med(2)];
  const dist = i => Math.hypot(data[i * 4] - bg[0], data[i * 4 + 1] - bg[1], data[i * 4 + 2] - bg[2]);
  const T = 48, T2 = 110;
  const gone = new Uint8Array(n);
  const q = new Int32Array(n);
  let qh = 0, qt = 0;
  for (const i of border) if (!gone[i] && dist(i) < T) { gone[i] = 1; q[qt++] = i; }
  while (qh < qt) {
    const i = q[qh++], x = i % w, y = (i / w) | 0;
    const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
    for (const j of nb) if (j >= 0 && !gone[j] && dist(j) < T) { gone[j] = 1; q[qt++] = j; }
  }
  for (let i = 0; i < n; i++) if (gone[i]) data[i * 4 + 3] = 0;
  // soft edge: pixels touching the removed area fade with their distance from the background colour
  for (let i = 0; i < n; i++) {
    if (gone[i]) continue;
    const x = i % w, y = (i / w) | 0;
    const touch = (x > 0 && gone[i - 1]) || (x < w - 1 && gone[i + 1]) || (y > 0 && gone[i - w]) || (y < h - 1 && gone[i + w]);
    if (touch) { const d = dist(i); if (d < T2) data[i * 4 + 3] = Math.round(255 * Math.max(0, (d - T) / (T2 - T))); }
  }
  // connected parts: keep the largest and any sizeable part that does not touch the border (spill from a neighbour cell does)
  const lab = new Int32Array(n).fill(-1);
  const parts = [];
  for (let s = 0; s < n; s++) {
    if (lab[s] >= 0 || data[s * 4 + 3] < 40) continue;
    const id = parts.length; let area = 0, edge = false; qh = qt = 0; q[qt++] = s; lab[s] = id;
    while (qh < qt) {
      const i = q[qh++], x = i % w, y = (i / w) | 0;
      area++;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
      const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
      for (const j of nb) if (j >= 0 && lab[j] < 0 && data[j * 4 + 3] >= 40) { lab[j] = id; q[qt++] = j; }
    }
    parts.push({ area, edge });
  }
  if (!parts.length) return px;
  const big = parts.reduce((a, p) => Math.max(a, p.area), 0);
  const keep = parts.map(p => p.area === big || (p.area > big * 0.015 && !p.edge) || (p.area > big * 0.25));
  for (let i = 0; i < n; i++) if (data[i * 4 + 3] > 0 && (lab[i] < 0 ? true : !keep[lab[i]])) {
    // faint edge pixels have no label: keep them only if a kept pixel is next to them
    if (lab[i] < 0) {
      const x = i % w, y = (i / w) | 0;
      const nearKept = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]
        .some(j => j >= 0 && lab[j] >= 0 && keep[lab[j]]);
      if (nearKept) continue;
    }
    data[i * 4 + 3] = 0;
  }
  return px;
}

function bbox(px) {
  const { data, w, h } = px;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 8) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
const toSharp = px => sharp(px.data, { raw: { width: px.w, height: px.h, channels: 4 } });

async function cells(src, grid) {
  const m = /^(\d+)x(\d+)$/.exec(grid || '');
  if (!m) die('grid must look like 3x3');
  const cols = +m[1], rows = +m[2];
  const meta = await sharp(src).metadata();
  const cw = Math.floor(meta.width / cols), ch = Math.floor(meta.height / rows);
  const out = [];
  // skip a thin band along every cell edge: models often draw faint grid lines there
  const ix = Math.round(cw * 0.025), iy = Math.round(ch * 0.025);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ left: c * cw + ix, top: r * ch + iy, width: cw - 2 * ix, height: ch - 2 * iy });
  return out;
}

async function trimmed(src, cell, max) {
  const px = cutout(await region(src, cell.left, cell.top, cell.width, cell.height));
  const b = bbox(px);
  if (!b) return null;
  const pad = 2;
  const x = Math.max(0, b.x - pad), y = Math.max(0, b.y - pad);
  const w = Math.min(px.w - x, b.w + pad * 2), h = Math.min(px.h - y, b.h + pad * 2);
  const buf = await toSharp(px).extract({ left: x, top: y, width: w, height: h }).png().toBuffer();
  const k = Math.min(1, max / Math.max(w, h));
  return { buf, w: Math.round(w * k), h: Math.round(h * k), k };
}

async function main() {
  if (cmd === 'newest') {
    const since = +opt('since', 0);
    const dir = path.join(os.homedir(), 'Downloads');
    const files = fs.readdirSync(dir).map(f => path.join(dir, f)).filter(f => fs.statSync(f).isFile())
      .map(f => [f, fs.statSync(f).mtimeMs]).filter(x => x[1] > since).sort((a, b) => b[1] - a[1]);
    if (!files.length) die('no new file in Downloads');
    console.log(files[0][0]);
  } else if (cmd === 'bg') {
    const w = +opt('w', 1920), h = +opt('h', 1200), pos = opt('pos', 'center');
    const [src, dest] = args;
    await save(sharp(src).resize(w, h, { fit: 'cover', position: pos }), dest);
  } else if (cmd === 'sprites') {
    const max = +opt('max', 512);
    const [src, grid, ...dests] = args;
    const cs = await cells(src, grid);
    for (let i = 0; i < dests.length && i < cs.length; i++) {
      if (dests[i] === '-') continue;
      const t = await trimmed(src, cs[i], max);
      if (!t) { console.log(`cell ${i}: empty`); continue; }
      await save(sharp(t.buf).resize(t.w, t.h), dests[i]);
    }
  } else if (cmd === 'cutout') {
    const max = +opt('max', 512);
    const [src, dest] = args;
    const meta = await sharp(src).metadata();
    const t = await trimmed(src, { left: 0, top: 0, width: meta.width, height: meta.height }, max);
    if (!t) die('nothing left after removing the background');
    await save(sharp(t.buf).resize(t.w, t.h), dest);
  } else if (cmd === 'frames') {
    const max = +opt('max', 256), anchor = opt('anchor', 'bottom');
    const pick = opt('cells', null);
    const [src, grid, dest] = args;
    const cs = await cells(src, grid);
    const idx = pick ? pick.split(',').map(Number) : cs.map((_, i) => i);
    const parts = [];
    for (const i of idx) { const t = await trimmed(src, cs[i], 100000); if (t) parts.push(t); }
    if (!parts.length) die('no frames found');
    const fw = Math.max(...parts.map(p => p.w)), fh = Math.max(...parts.map(p => p.h));
    const k = Math.min(1, max / Math.max(fw, fh));
    const W = Math.round(fw * k), H = Math.round(fh * k);
    const comp = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i], w = Math.max(1, Math.round(p.w * k)), h = Math.max(1, Math.round(p.h * k));
      comp.push({ input: await sharp(p.buf).resize(w, h).png().toBuffer(), left: i * W + Math.round((W - w) / 2), top: anchor === 'center' ? Math.round((H - h) / 2) : anchor === 'top' ? 0 : H - h });
    }
    const strip = sharp({ create: { width: W * parts.length, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(comp);
    await save(sharp(await strip.png().toBuffer()), dest);
    console.log(`  ${parts.length} frames of ${W}x${H}`);
  } else if (cmd === 'sheet') {
    const [out, ...files] = args;
    const cell = 300, cols = Math.min(4, files.length), rows = Math.ceil(files.length / cols);
    const tile = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cell}" height="${cell}"><defs><pattern id="p" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#ddd"/><rect width="10" height="10" fill="#fff"/><rect x="10" y="10" width="10" height="10" fill="#fff"/></pattern></defs><rect width="100%" height="100%" fill="url(#p)"/></svg>`);
    const comp = [];
    for (let i = 0; i < files.length; i++) {
      const left = (i % cols) * cell, top = Math.floor(i / cols) * cell;
      comp.push({ input: tile, left, top });
      comp.push({ input: await sharp(files[i]).resize(cell - 10, cell - 10, { fit: 'inside' }).png().toBuffer(), left: left + 5, top: top + 5 });
    }
    ensureDir(out);
    await sharp({ create: { width: cols * cell, height: rows * cell, channels: 3, background: '#888' } }).composite(comp).jpeg({ quality: 80 }).toFile(out);
    console.log(out);
  } else die('usage: see the comment at the top of tools/place-art.mjs');
}
main().catch(e => die(e.stack || e.message));
