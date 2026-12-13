// Line breaks for Japanese pages (<html lang="ja">), applied to the rendered body.
// 1. Each sentence of a <p> or <figcaption> becomes <span class="sen">, which ja.css shows on its own line.
// 2. A space between a Latin word and the Japanese that follows ("Azure 側") becomes a no-break space, so the
//    line never ends on the word and starts the next with its particle.
// 3. A space between two capitalised words ("Cloud Shell", "Entra ID") becomes a no-break space, so a product name stays whole.
// Running it twice changes nothing: split paragraphs are skipped, and no-break spaces no longer match.

export const isJapanese = (lang) => /^ja\b/i.test(lang ?? "");

const RAW = /(<(svg|script|style|pre|textarea|template)\b[\s\S]*?<\/\2\s*>)/gi;
const CJK = "\\u3040-\\u30ff\\u3400-\\u9fff\\uff01-\\uff60";
const LATIN_THEN_CJK = new RegExp(`([A-Za-z0-9)\\]%_\\-]) (?=[${CJK}])`, "g");
const NAME_PAIR = /\b([A-Z][A-Za-z0-9.]*) (?=[A-Z][A-Za-z0-9]*\b)/g;
const INLINE_CLOSE = /^<\/(code|a|b|strong|em|span|kbd|var|i)\s*>$/i;
const CJK_START = new RegExp(`^ (?=[${CJK}])`);
const STOP = new Set(["。", "！", "？"]);
const VOID = /^<(br|wbr|img|input|hr|meta|link)\b/i;
const BLOCK = /<(div|ul|ol|pre|table|figure|section|p|blockquote|h\d)\b/i;

function glue(seg) {
  const toks = seg.split(/(<[^>]+>)/);
  let code = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.startsWith("<")) {
      if (/^<code\b/i.test(t)) code++;
      else if (/^<\/code/i.test(t)) code = Math.max(0, code - 1);
      continue;
    }
    if (code || !t) continue;
    let s = t.replace(LATIN_THEN_CJK, "$1&nbsp;").replace(NAME_PAIR, "$1&nbsp;");
    if (i >= 1 && INLINE_CLOSE.test(toks[i - 1] ?? "")) s = s.replace(CJK_START, "&nbsp;");
    toks[i] = s;
  }
  return toks.join("");
}

function splitSentences(inner) {
  if (/class="[^"]*\bsen\b/.test(inner) || BLOCK.test(inner)) return inner;
  const toks = inner.match(/<[^>]+>|&[#\w]+;|[\s\S]/g) ?? [];
  const out = [];
  let buf = "", depth = 0;
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    buf += t;
    if (t.startsWith("</")) depth--;
    else if (t.startsWith("<") && !t.endsWith("/>") && !VOID.test(t)) depth++;
    if (!STOP.has(t)) continue;
    let j = k + 1, d = depth, tail = "";
    while (j < toks.length && toks[j].startsWith("</")) { d--; tail += toks[j]; j++; }
    if (d !== 0) continue;
    out.push(buf + tail);
    buf = ""; depth = 0; k = j - 1;
  }
  if (buf.trim()) out.push(buf);
  if (out.length < 2) return inner;
  return out.map((s) => `<span class="sen">${s.trim()}</span>`).join("");
}

const sentences = (seg) => seg.replace(/(<(p|figcaption)\b[^>]*>)([\s\S]*?)(<\/\2\s*>)/gi, (m, open, _n, inner, close) => open + splitSentences(inner) + close);

/** The rendered page with its body's prose set for Japanese line breaking. */
export function japanize(html) {
  const at = html.search(/<body\b/i);
  if (at < 0) return html;
  const parts = html.slice(at).split(RAW);
  let body = "";
  for (let i = 0; i < parts.length; i += 3) {
    body += sentences(glue(parts[i]));
    if (i + 1 < parts.length) body += parts[i + 1];
  }
  return html.slice(0, at) + body;
}
