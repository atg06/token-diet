// token-diet: shrink web pages, logs and JSON before they go into an AI model. No dependencies.
export const estimateTokens = (s) => Math.ceil(String(s).length / 4);   // the usual rule of thumb for English-like text

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', copy: '©' };
const code = (e) => (e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1));
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] === '#' ? (code(e) <= 0x10ffff ? String.fromCodePoint(code(e)) : m) : ENT[e.toLowerCase()] ?? m);   // an impossible character number is left as it is

export function detect(text) {
  const t = text.trimStart();
  if (/^<(!doctype|html|head|body|div|p|meta)\b/i.test(t) || (t.match(/<\/?[a-z][^>]*>/gi) || []).length > 20) return 'html';
  if (/^[[{]/.test(t)) { try { JSON.parse(t); return 'json'; } catch {} }
  const lines = text.split('\n').slice(0, 200);
  if (lines.filter((l) => /^\s*(\[?\d{4}-\d\d-\d\d|\d\d:\d\d:\d\d|\[?(INFO|WARN|ERROR|DEBUG|TRACE)\b)|\bat .+\(.+:\d+:\d+\)/.test(l)).length > lines.length * 0.3) return 'log';
  return 'text';
}

export function html(src, { links = false, full = false } = {}) {
  let s = src.replace(/<!--[\s\S]*?-->/g, '');
  if (!full) {   // a page that marks its main content: keep only that (plus the page title), not menus, language lists and sidebars
    const main = /<main\b[^>]*>([\s\S]*)<\/main>/i.exec(s), title = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(s);
    if (main && main[1].replace(/<[^>]+>/g, '').trim().length > 200) s = (title && !/<h1\b/i.test(main[1]) ? `<h1>${title[1]}</h1>` : '') + main[1];
  }
  for (const tag of ['script', 'style', 'noscript', 'svg', 'template', 'iframe', 'nav', 'footer', 'aside', 'form', 'button', 'select']) s = s.replace(new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`, 'gi'), ' ');
  s = s.replace(/<header\b[\s\S]*?<\/header>/gi, (m) => (/<h1\b/i.test(m) ? m : ' '));   // keep a header only if it holds the page title
  s = s.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, t) => `\n${'#'.repeat(+n)} ${t}\n`);
  s = s.replace(/<li\b[^>]*>/gi, '\n- ').replace(/<\/(p|div|section|article|ul|ol|table|tr|blockquote|pre|h\d)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<t[dh]\b[^>]*>/gi, ' | ');
  s = links ? s.replace(/<a\b[^>]*href="([^"#][^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, h, t) => `${t.trim()} (${h})`) : s;
  s = decode(s.replace(/<[^>]+>/g, ' '));
  return tidy(s);
}
function tidy(s) {
  const out = []; let blank = false;
  for (let l of s.split('\n')) {
    l = l.replace(/[ \t\u00a0]+/g, ' ').trim();
    if (!l || /^[|\s-]+$/.test(l)) { if (!blank && out.length) out.push(''); blank = true; continue; }
    blank = false; out.push(l);
  }
  return out.join('\n').trim();
}

const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g;
const shape = (l) => l.replace(/\b0x[0-9a-f]+\b/gi, '<H>').replace(/\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/gi, '<ID>').replace(/\b[0-9a-f]{12,}\b/gi, '<H>').replace(/\d+/g, '<N>');   // lines that differ only in numbers, times, ids and hashes look the same
const IMPORTANT = /\b(error|err|fatal|fail(ed|ure)?|exception|panic|critical|warn(ing)?|denied|refused|timeout|traceback)\b/i;
export function log(src, { maxLine = 400, keepFrames = 3 } = {}) {
  const lines = src.replace(ANSI, '').split(/\r?\n/), out = [];
  let i = 0;
  while (i < lines.length) {
    let l = lines[i];
    if (/^\s+at\s/.test(l) || /^\s+File ".+", line \d+/.test(l)) {   // stack trace: keep the first frames
      let j = i; while (j < lines.length && (/^\s+at\s/.test(lines[j]) || /^\s+File ".+", line \d+/.test(lines[j]) || /^\s{4,}\S/.test(lines[j]) && /File "/.test(lines[j - 1] || ''))) j++;
      out.push(...lines.slice(i, i + keepFrames).map((x) => x.trimEnd())); if (j - i > keepFrames) out.push(`    ... ${j - i - keepFrames} more frames`);
      i = j; continue;
    }
    if (!l.trim()) { i++; continue; }
    const sh = shape(l); let j = i + 1;
    while (j < lines.length && lines[j].trim() && shape(lines[j]) === sh) j++;
    if (l.length > maxLine) l = l.slice(0, maxLine) + ` … [+${l.length - maxLine} chars]`;
    out.push(j - i > 1 ? `${l}   (×${j - i} similar lines)` : l);
    i = j;
  }
  return out.join('\n');
}

export function json(src, { maxArray = 5, maxString = 300 } = {}) {
  const walk = (v) => {
    if (Array.isArray(v)) { const a = v.slice(0, maxArray).map(walk); if (v.length > maxArray) a.push(`… ${v.length - maxArray} more items`); return a; }
    if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) { if (x == null || x === '' || (Array.isArray(x) && !x.length) || (typeof x === 'object' && !Array.isArray(x) && x && !Object.keys(x).length)) continue; o[k] = walk(x); } return o; }
    if (typeof v === 'string' && v.length > maxString) return v.slice(0, maxString) + `… [+${v.length - maxString} chars]`;
    return v;
  };
  let data; try { data = JSON.parse(src); } catch (e) { throw new Error(`not valid JSON (${e.message.split('\n')[0]}); try --mode text`); }
  return JSON.stringify(walk(data));
}

export function budget(text, maxTokens) {   // still too long: keep the start, the end and every important line in between
  if (estimateTokens(text) <= maxTokens) return text;
  const lines = text.split('\n'), keep = new Set(), maxChars = maxTokens * 4;
  let used = 0; const take = (i, limit = maxChars) => { if (keep.has(i) || used + lines[i].length + 1 > limit) return false; keep.add(i); used += lines[i].length + 1; return true; };
  // the start and the end get at most a third of the budget each, so error lines in the middle always have room
  for (let i = 0; i < Math.min(lines.length, 40); i++) if (!take(i, maxChars / 3)) break;
  for (let i = lines.length - 1; i >= Math.max(0, lines.length - 40); i--) if (!take(i, maxChars * 2 / 3)) break;
  for (let i = 0; i < lines.length; i++) if (IMPORTANT.test(lines[i])) take(i);
  const out = []; let gap = 0;
  for (let i = 0; i < lines.length; i++) { if (keep.has(i)) { if (gap) out.push(`[… ${gap} lines cut by token-diet …]`); gap = 0; out.push(lines[i]); } else gap++; }
  if (gap) out.push(`[… ${gap} lines cut by token-diet …]`);
  return out.join('\n');
}

export function diet(text, { mode = 'auto', maxTokens = 0, links = false, full = false, maxLine = 400 } = {}) {
  text = String(text).replace(/^﻿/, '');   // files saved by Notepad or PowerShell often start with a BOM, which JSON.parse rejects
  const m = mode === 'auto' ? detect(text) : mode;
  let out = m === 'html' ? html(text, { links, full }) : m === 'log' ? log(text, { maxLine }) : m === 'json' ? json(text) : tidy(text.replace(ANSI, ''));
  if (maxTokens > 0) out = budget(out, maxTokens);
  return { mode: m, text: out, before: estimateTokens(text), after: estimateTokens(out) };
}
