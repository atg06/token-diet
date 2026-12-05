#!/usr/bin/env node
// token-diet: shrink web pages, logs and JSON before they reach an AI model.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { diet } from '../src/diet.js';

const argv = process.argv.slice(2), flags = new Set(argv.filter((a) => a.startsWith('--')));
const val = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const files = argv.filter((a, i) => !a.startsWith('--') && !['--mode', '--max-tokens', '--max-line'].includes(argv[i - 1]));
if (flags.has('--version')) { console.log(createRequire(import.meta.url)('../package.json').version); process.exit(0); }
if (flags.has('--help') || (!files.length && process.stdin.isTTY)) {
  console.log(`token-diet - shrink pages, logs and JSON before they reach an AI model

  token-diet page.html > page.txt
  cat build.log | token-diet --max-tokens 4000 | your-ai-tool
  token-diet --mode json response.json

  --mode auto|html|log|json|text   (default auto)
  --max-tokens N    still too long? keep start, end and every error/warning line
  --links           keep link addresses from HTML
  --full            keep the whole page, not only its <main> content
  --max-line 400    cut very long log lines
  --quiet           no summary on stderr
  --version`); process.exit(0);
}
const readStdin = async () => { const c = []; for await (const ch of process.stdin) c.push(ch); return Buffer.concat(c).toString('utf8'); };   // works for pipes on every OS (readFileSync(0) can fail with EAGAIN)
const die = (m) => { console.error('token-diet: ' + m); process.exit(1); };
let input, r;
try { input = files.length ? files.map((f) => fs.readFileSync(f, 'utf8')).join('\n') : await readStdin(); } catch (e) { die(e.code === 'ENOENT' ? 'file not found: ' + e.path : e.message); }
try { r = diet(input, { mode: val('--mode') || 'auto', maxTokens: +(val('--max-tokens') || 0), links: flags.has('--links'), full: flags.has('--full'), maxLine: +(val('--max-line') || 400) }); } catch (e) { die(e.message); }
process.stdout.write(r.text + '\n');
if (!flags.has('--quiet')) console.error(`token-diet [${r.mode}]: ~${r.before} -> ~${r.after} tokens (${((p) => (p >= 0 ? p + '% less' : -p + '% more'))(r.before ? Math.round((1 - r.after / r.before) * 100) : 0)})`);
