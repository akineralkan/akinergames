#!/usr/bin/env node
/* Generates one piece of game art with a Gemini image model through OpenRouter (see tools/ART.md).

   node tools/gen-art.mjs <game-dir> <asset> [--new] [--model google/gemini-3.1-flash-lite-image]

   The prompt comes from <game-dir>/art/prompts.json:
     { "<asset>": { "kind": "bg" | "sprites" | "object", "aspect": "16:9", "prompt": "what to draw" } }
   and gets the shared style text for its kind (tools/art-style.mjs) appended.
   Every answer is kept as a take in out/art-takes/<game-dir>/<asset>-<n>.png (+ .json with the prompt, model
   and cost); the newest take's path is printed. An asset that already has a take is not generated again
   unless --new is passed. Key: env OPENROUTER_API_KEY or the gitignored tools/.openrouter-key. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { styleFor } from './art-style.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = n => { const i = args.indexOf('--' + n); if (i < 0) return false; args.splice(i, 1); return true; };
const opt = (n, d) => { const i = args.indexOf('--' + n); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const fresh = flag('new');
const model = opt('model', 'google/gemini-3.1-flash-lite-image');
const [game, asset] = args;
if (!game || !asset) { console.error('usage: node tools/gen-art.mjs <game-dir> <asset> [--new] [--model id]'); process.exit(1); }

const promptsFile = path.join(ROOT, game, 'art', 'prompts.json');
const prompts = JSON.parse(fs.readFileSync(promptsFile, 'utf8'));
const spec = prompts[asset];
if (!spec) { console.error(`no "${asset}" in ${promptsFile}`); process.exit(1); }

const takesDir = path.join(ROOT, 'out', 'art-takes', game);
fs.mkdirSync(takesDir, { recursive: true });
const takes = fs.readdirSync(takesDir).filter(f => f.startsWith(asset + '-') && f.endsWith('.png')).sort((a, b) => parseInt(a.slice(asset.length + 1)) - parseInt(b.slice(asset.length + 1)));
if (takes.length && !fresh) { console.log(path.join(takesDir, takes[takes.length - 1])); process.exit(0); }

const keyFile = path.join(ROOT, 'tools', '.openrouter-key');
const key = (process.env.OPENROUTER_API_KEY || (fs.existsSync(keyFile) ? fs.readFileSync(keyFile, 'utf8') : '')).trim();
if (!key) { console.error('no OpenRouter key: set OPENROUTER_API_KEY or write tools/.openrouter-key'); process.exit(1); }

const text = `${spec.prompt.trim()}\n\n${styleFor(spec.kind, spec)}`;
const body = {
  model,
  messages: [{ role: 'user', content: text }],
  modalities: ['image', 'text'],
  image_config: { aspect_ratio: spec.aspect || (spec.kind === 'bg' ? '16:9' : '1:1') }
};
const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST',
  headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'X-Title': 'AkinerGames art' },
  body: JSON.stringify(body)
});
const json = await res.json().catch(() => ({}));
if (!res.ok) { console.error(`OpenRouter ${res.status}: ${JSON.stringify(json).slice(0, 400)}`); process.exit(1); }
const msg = json.choices && json.choices[0] && json.choices[0].message;
const url = msg && msg.images && msg.images[0] && msg.images[0].image_url && msg.images[0].image_url.url;
if (!url) { console.error('no image in the answer: ' + JSON.stringify(msg || json).slice(0, 400)); process.exit(1); }
const b64 = url.slice(url.indexOf(',') + 1);
const n = takes.length ? parseInt(takes[takes.length - 1].slice(asset.length + 1)) + 1 : 1;
const out = path.join(takesDir, `${asset}-${n}.png`);
fs.writeFileSync(out, Buffer.from(b64, 'base64'));
fs.writeFileSync(out.replace(/\.png$/, '.json'), JSON.stringify({
  game, asset, model: json.model || model, kind: spec.kind, aspect: body.image_config.aspect_ratio,
  prompt: text, reply: msg.content || '', usage: json.usage || null, at: new Date().toISOString()
}, null, 2));
const cost = json.usage && json.usage.cost != null ? `  $${(+json.usage.cost).toFixed(4)}` : '';
console.error(`${json.model || model}${cost}`);
console.log(out);
