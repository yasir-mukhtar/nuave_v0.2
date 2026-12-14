/**
 * The gold recipe ("emas"), PR 9: a crawled page of the clinic's site
 * (`page`), as the case keeps it: its address, its text and its images'
 * alt and title texts, the three things the search index reads of it
 * (`buildSearchIndex`). Never its HTML.
 *
 * Why it is read this way: a page record holds up to 400,000 characters of
 * HTML, and an order holds up to 100 pages (NV-ZQB3UF: 22.5 million
 * characters). `JSON.parse` of a record makes a second copy of that HTML
 * while the record itself is still held, so each copy lived long enough
 * to stay in the Worker's memory until a full garbage collection; the
 * first paid gold recipe order outgrew its 128 MB that way. Here the
 * record's JSON is only scanned: the HTML is searched for `<img>` tags
 * where it lies in the record, and only each tag found is decoded. The
 * result is the one `JSON.parse` and `htmlImageTexts` give, character for
 * character (`halaman.test.ts` checks both ways on hard cases). Whatever
 * this reader is not sure of, the record is read with `JSON.parse`, as
 * before, which then throws where it always threw.
 */
import { htmlImageTexts, imgTagPattern, imgTagTexts } from "../answer-text";
import { textFromHtml } from "../site-facts";

/** A crawled page as the case keeps it. */
export type HalamanSitus = {
  url: string;
  text: string;
  /** The images' texts (`htmlImageTexts`), only for a page with text. */
  gambarTeks?: { texts: string[]; images: number };
};

/**
 * A copy that holds nothing else. In V8 a part cut from a string (a
 * regular expression's match, `slice`, `trim`) can keep the whole string
 * alive. Exact for every string.
 */
const salinan = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** One page record's body, as the search index reads it: the rendered
 * text, or the plain HTML's text when it has none (as `site-pages` is
 * made), and the images' texts, which the index reads only for a page
 * with text. */
export function halamanSitus(body: string): HalamanSitus {
  const f = bidangObjek(body);
  const nilai = (key: string): unknown => {
    const s = f!.get(key);
    return s ? JSON.parse(body.slice(s.a, s.b)) : undefined;
  };
  const plain = f?.get("plain");
  // The HTML is only scanned when it is a string with no escape that could
  // stand for a character the tag search reads.
  const pindai = !!plain && body[plain.a] === '"' && aman(body, plain);
  if (!f || (plain && !pindai)) return dariObjek(JSON.parse(body));
  const rendered = nilai("rendered") as string | null | undefined;
  // A string's truth is its length: the HTML itself is not made.
  const adaPlain = !!plain && plain.b - plain.a > 2;
  const text =
    rendered ?? (adaPlain ? textFromHtml(nilai("plain") as string) : "");
  return salinan({
    url: nilai("url") as string,
    text,
    ...(text.trim()
      ? {
          gambarTeks: plain ? gambarDiJson(body, plain) : htmlImageTexts(null),
        }
      : {}),
  });
}

/** The same from the parsed body, as the case read it before PR 9. */
function dariObjek(p: {
  url: string;
  plain?: string | null;
  rendered?: string | null;
}): HalamanSitus {
  const url = p.url;
  const text = p.rendered ?? (p.plain ? textFromHtml(p.plain) : "");
  return salinan({
    url,
    text,
    ...(text.trim() ? { gambarTeks: htmlImageTexts(p.plain ?? null) } : {}),
  });
}

type Rentang = { a: number; b: number };

/**
 * `htmlImageTexts` of the string whose JSON lies at `s` in `t`, without
 * making the string. JSON escapes neither `<` nor `>`, and an escape never
 * holds either, so each `<img …>` tag of the string lies whole in the JSON,
 * escapes and all, and nothing else in the JSON reads as one (`aman` has
 * ruled out a `\u` escape that stands for a character the search reads).
 * Each tag found is decoded on its own. A tag that would run past the
 * string's end has no `>` in the string: there, and after it, the string
 * has no tag.
 */
function gambarDiJson(
  t: string,
  s: Rentang,
): { texts: string[]; images: number } {
  const texts: string[] = [];
  let images = 0;
  const akhir = s.b - 1;
  const re = imgTagPattern();
  re.lastIndex = s.a + 1;
  for (let m = re.exec(t); m && m.index < akhir; m = re.exec(t)) {
    if (m.index + m[0].length > akhir) break;
    images += 1;
    texts.push(...imgTagTexts(JSON.parse(`"${m[0]}"`) as string));
  }
  return { texts, images };
}

/** No `\u` escape in the JSON string at `s` stands for anything but a
 * control character or a lone surrogate half (the only ones
 * `JSON.stringify` writes): the tag search reads neither. */
function aman(t: string, s: Rentang): boolean {
  for (let i = t.indexOf("\\u", s.a); i >= 0 && i < s.b;) {
    // `\\u` is an escaped backslash and a "u", not a `\u` escape.
    let garis = 0;
    for (let k = i - 1; k > s.a && t[k] === "\\"; k--) garis++;
    if (garis % 2 === 0) {
      const c = parseInt(t.slice(i + 2, i + 6), 16);
      if (!(c < 0x20 || (c >= 0xd800 && c <= 0xdfff))) return false;
    }
    i = t.indexOf("\\u", i + 2);
  }
  return true;
}

/**
 * Where each value of a JSON object lies, by key (the last of a key
 * written twice, as `JSON.parse` keeps it), checked against the JSON
 * grammar `JSON.parse` reads (ECMA-404) without making any of its
 * strings. Null: not one JSON object, or nested too deep to be sure.
 */
export function bidangObjek(t: string): Map<string, Rentang> | null {
  const n = t.length;
  let i = 0;
  const ws = () => {
    while (i < n) {
      const c = t.charCodeAt(i);
      if (c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d) i++;
      else break;
    }
  };
  const string = (): boolean => {
    if (t.charCodeAt(i) !== 0x22) return false;
    i++;
    while (i < n) {
      const c = t.charCodeAt(i);
      if (c === 0x22) {
        i++;
        return true;
      }
      if (c < 0x20) return false;
      if (c === 0x5c) {
        const e = t[i + 1];
        if (e === "u") {
          if (!/^[0-9a-fA-F]{4}$/.test(t.slice(i + 2, i + 6))) return false;
          i += 6;
        } else if (e !== undefined && '"\\/bfnrt'.includes(e)) i += 2;
        else return false;
      } else i++;
    }
    return false;
  };
  const digits = (): boolean => {
    const from = i;
    while (i < n && t.charCodeAt(i) >= 0x30 && t.charCodeAt(i) <= 0x39) i++;
    return i > from;
  };
  const number = (): boolean => {
    if (t[i] === "-") i++;
    if (t[i] === "0") i++;
    else if (!digits()) return false;
    if (t[i] === ".") {
      i++;
      if (!digits()) return false;
    }
    if (t[i] === "e" || t[i] === "E") {
      i++;
      if (t[i] === "+" || t[i] === "-") i++;
      if (!digits()) return false;
    }
    return true;
  };
  const value = (depth: number): boolean => {
    if (depth > 64) return false;
    const c = t[i];
    if (c === '"') return string();
    if (c === "{" || c === "[") {
      const tutup = c === "{" ? "}" : "]";
      i++;
      ws();
      if (t[i] === tutup) {
        i++;
        return true;
      }
      for (;;) {
        if (c === "{") {
          if (!string()) return false;
          ws();
          if (t[i] !== ":") return false;
          i++;
          ws();
        }
        if (!value(depth + 1)) return false;
        ws();
        if (t[i] === ",") {
          i++;
          ws();
          continue;
        }
        if (t[i] !== tutup) return false;
        i++;
        return true;
      }
    }
    for (const kata of ["true", "false", "null"])
      if (t.startsWith(kata, i)) {
        i += kata.length;
        return true;
      }
    return number();
  };
  const out = new Map<string, Rentang>();
  ws();
  if (t[i] !== "{") return null;
  i++;
  ws();
  if (t[i] === "}") i++;
  else
    for (;;) {
      const k = i;
      if (!string()) return null;
      const key = JSON.parse(t.slice(k, i)) as string;
      ws();
      if (t[i] !== ":") return null;
      i++;
      ws();
      const a = i;
      if (!value(1)) return null;
      out.set(key, { a, b: i });
      ws();
      if (t[i] === ",") {
        i++;
        ws();
        continue;
      }
      if (t[i] !== "}") return null;
      i++;
      break;
    }
  ws();
  return i === n ? out : null;
}
