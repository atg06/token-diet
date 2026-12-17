# token-diet

**Shrink web pages, logs and JSON before they go into an AI model.** Same meaning, a fraction of the tokens.

```
token-diet page.html > page.txt                       # 96% fewer tokens on a typical article page
cat build.log | token-diet --max-tokens 4000 | your-ai-tool
token-diet api-response.json
```

```
$ cat worker.log | token-diet
2025-01-02 10:00:1 INFO worker 1 done   (×300 similar lines)
2025-01-02 10:05:00 ERROR worker 7 crashed
token-diet [log]: ~3047 -> ~26 tokens (99% less)
```

## Install
**Install only from this GitHub repository.** We have no npm account, so `token-diet` is not on npm. A package with the same name there is not ours; do not use `npx token-diet` or `npm install token-diet`. Install from GitHub (needs Node.js 18+ and git):

```
npm install -g github:atg06/token-diet
```

Then run `token-diet ...`. To try it once without installing: `npx github:atg06/token-diet ...`

## What it does
It detects the kind of input by itself (or use `--mode html|log|json|text`).

- **HTML:** If the page marks its main content (`<main>`), only that is kept, with the page title (`--full` keeps the whole page). Scripts, styles, menus, footers, forms and comments are removed. Headings stay as `#`, lists as `-`, tables as `a | b`. Entities are decoded. `--links` keeps link addresses.
- **Logs:**
  - Lines that differ only in times, numbers, ids or hashes become one line with `(×N similar lines)`.
  - Terminal colours are removed.
  - Stack traces keep their first 3 frames.
  - Very long lines are cut (`--max-line`).
- **JSON:** Nulls and empty values are dropped, long arrays keep 5 items plus a count, and long strings are cut. The output is still valid JSON.
- **`--max-tokens N`:** If it is still too long, it keeps the start, the end and every error or warning line, and marks the gaps.

The token count is the usual estimate (4 characters ≈ 1 token), printed on stderr so it never mixes with the output.
Files that start with a BOM (as Notepad and PowerShell save them) are fine. `--version` prints the version.
No dependencies, no network. Windows, macOS, Linux, Node.js 18+.

## Limits (honest)
- Pages that build their text with JavaScript (many web apps) have little HTML to shrink; save the page from the browser first.
- Collapsing similar log lines hides how the numbers differed. For metrics, use the original log.

## Türkçe
Web sayfalarını, log dosyalarını ve JSON'u yapay zekâya vermeden önce küçültür; anlam aynı kalır, token (maliyet) düşer.
Benzer log satırlarını tek satıra indirir, hata satırlarını her zaman tutar; `--max-tokens` ile bir sınır verebilirsiniz.

## License
Apache-2.0

Previously released under MIT; since 2026-12-17 licensed under Apache-2.0.
