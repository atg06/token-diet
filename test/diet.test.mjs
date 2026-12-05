import test from 'node:test';
import assert from 'node:assert/strict';
import { diet, detect, html, log, json, budget, estimateTokens } from '../src/diet.js';

test('html: scripts, menus and footers go; headings, lists and tables stay readable', () => {
  const page = `<!doctype html><html><head><style>body{}</style><script>track()</script></head><body>
  <nav><a href="/">Home</a><a href="/x">Menu</a></nav><header><h1>Kira artışı &amp; sözleşme</h1></header>
  <article><h2>Özet</h2><p>Artış oranı&nbsp;%25 ile sınırlı.</p><ul><li>Bir</li><li>İki</li></ul>
  <table><tr><th>Yıl</th><th>Oran</th></tr><tr><td>2025</td><td>%25</td></tr></table></article><footer>© 2025 site</footer></body></html>`;
  assert.equal(detect(page), 'html');
  const t = html(page);
  assert.match(t, /^# Kira artışı & sözleşme/m); assert.match(t, /^## Özet/m); assert.match(t, /Artış oranı %25 ile sınırlı\./); assert.match(t, /^- Bir$/m); assert.match(t, /Yıl \| Oran/);
  for (const gone of ['track()', 'Menu', '© 2025', 'body{}']) assert.ok(!t.includes(gone), gone);
  assert.match(html('<p><a href="https://x.org/a">docs</a></p>', { links: true }), /docs \(https:\/\/x\.org\/a\)/);
});
test('logs: repeated lines collapse, colours go, long stack traces are cut, errors stay', () => {
  const lines = []; for (let i = 0; i < 200; i++) lines.push(`2025-01-02T10:00:${String(i % 60).padStart(2, '0')}Z INFO fetched page ${i} in ${i * 3}ms`);
  lines.push('\x1b[31m2025-01-02T10:05:00Z ERROR connection refused to db:5432\x1b[0m', 'Error: boom', ...Array.from({ length: 12 }, (_, k) => `    at fn${k} (/app/x.js:${k}:1)`));
  const src = lines.join('\n'); assert.equal(detect(src), 'log');
  const t = log(src);
  assert.match(t, /fetched page 0 in 0ms {3}\(×200 similar lines\)/); assert.match(t, /ERROR connection refused/); assert.ok(!t.includes('\x1b')); assert.match(t, /\.\.\. 9 more frames/);
  assert.ok(estimateTokens(t) < estimateTokens(src) / 10);
});
test('json: nulls and empties go, long arrays and strings are shortened, stays valid JSON', () => {
  const o = { a: null, b: '', c: [], d: {}, items: Array.from({ length: 50 }, (_, i) => ({ id: i, tags: [] })), note: 'x'.repeat(1000) };
  const t = json(JSON.stringify(o, null, 2)), p = JSON.parse(t);
  assert.deepEqual(Object.keys(p), ['items', 'note']); assert.equal(p.items.length, 6); assert.equal(p.items[5], '… 45 more items'); assert.ok(p.note.length < 400);
});
test('budget keeps the start, the end and errors in the middle', () => {
  const lines = Array.from({ length: 2000 }, (_, i) => (i === 1000 ? 'FATAL: disk full' : `line ${i} ok ` + 'x'.repeat(40)));
  const t = budget(lines.join('\n'), 1000);
  assert.ok(estimateTokens(t) <= 1100); assert.match(t, /^line 0 ok/); assert.match(t, /FATAL: disk full/); assert.match(t, /line 1999 ok/); assert.match(t, /lines cut by token-diet/);
  const r = diet('plain   text\n\n\n\nmore', {}); assert.equal(r.mode, 'text'); assert.equal(r.text, 'plain text\n\nmore');
});
test('budget keeps error lines even when the start and the end alone would fill it', () => {
  const lines = Array.from({ length: 300 }, (_, i) => (i === 150 ? 'ERROR: payment service down' : `line ${i} ` + 'x'.repeat(390)));
  const t = budget(lines.join('\n'), 1000);
  assert.match(t, /ERROR: payment service down/); assert.match(t, /^line 0 /); assert.match(t, /line 299 /);
  assert.ok(estimateTokens(t) <= 1100, String(estimateTokens(t)));
});
test('html with a broken numeric entity does not crash', () => {
  assert.equal(html('<p>a &#99999999; b &#x110000; c &amp; d</p>'), 'a &#99999999; b &#x110000; c & d');
});
test('a JSON file that starts with a BOM (Notepad, PowerShell) is still read as JSON; broken JSON gives a clear error', () => {
  const r = diet('﻿{"a":null,"b":[1,2,3,4,5,6,7]}');
  assert.equal(r.mode, 'json'); assert.deepEqual(JSON.parse(r.text), { b: [1, 2, 3, 4, 5, '… 2 more items'] });
  assert.throws(() => diet('{bad', { mode: 'json' }), /not valid JSON/);
});
test('html: only the <main> content is kept when the page marks it, --full keeps everything', () => {
  const body = 'Kira artışı en fazla yüzde yirmi beş olabilir. '.repeat(8);
  const page = `<html><head><title>Kira rehberi</title></head><body><div class="sidebar">Popular posts: one two three</div><main><p>${body}</p></main><div class="related">Related links</div></body></html>`;
  const t = html(page);
  assert.match(t, /^# Kira rehberi/); assert.match(t, /Kira artışı/); assert.ok(!t.includes('Popular posts')); assert.ok(!t.includes('Related links'));
  assert.match(html(page, { full: true }), /Popular posts/);
});
