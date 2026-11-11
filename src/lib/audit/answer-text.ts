/**
 * Spec 027 A-01: an answer's words, without its attachments. Before any name
 * is looked for, an answer is cleaned here: image markup with its caption
 * (alt text and title), bare link addresses and lines that hold only
 * addresses (citation pills) are removed. A link's words are the answer's
 * words and stay, without the address: a line that is only a linked
 * business name keeps the name. A name that appears only in removed
 * material is not named.
 *
 * The cleaned text is the text the report shows and the writer reads. The
 * saved raw answer is never changed: this is applied when the answer is
 * read. Pure, with no server imports.
 */

/** An address may hold brackets two deep ("(3-23AB)", "((Landscape))"). */
const ADDRESS = String.raw`(?:[^()\s]|\((?:[^()\s]|\([^()\s]*\))*\))*`;
/** An optional link or image title: `"…"`, `'…'` or `(…)`. */
const TITLE = String.raw`(?:\s+(?:"[^"\n]*"|'[^'\n]*'|\([^()\n]*\)))?`;
/** `![caption](address "title")`. */
const IMAGE = new RegExp(
  String.raw`!\[[^\]\n]*\]\(\s*${ADDRESS}${TITLE}\s*\)`,
  "g",
);
/** `![caption][ref]` and `![caption]`, an image by reference. */
const IMAGE_REFERENCE = /!\[[^\]\n]*\](?:\[[^\]\n]*\])?/g;
/** An HTML image tag. */
const HTML_IMAGE = /<img\b[^>]*>/gi;
/** `[words](address "title")`, not an image. */
const LINK = new RegExp(
  String.raw`(?<!!)\[([^\]\n]*)\]\(\s*${ADDRESS}${TITLE}\s*\)`,
  "g",
);
/** `[words][ref]`, a link by reference. */
const LINK_REFERENCE = /(?<!!)\[([^\]\n]+)\]\[[^\]\n]*\]/g;
/** The top-level domains a bare domain may end with (a short, explicit
 * list, so "dr.ayu" or "d.smile" in a business name is never an address).
 * "co.id", "my.id", "web.id", "or.id", "ac.id" and "go.id" end with "id". */
const TLD = String.raw`(?:com|id|net|org|io|ai|info|biz|app|me)`;
/** A bare domain ("klinikaruna.co.id", "contoh.com/harga"). */
const DOMAIN = String.raw`(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+${TLD}(?![\p{L}\p{N}-])(?:\/[^\s<>()[\]]*)?`;
/** A reference definition line: `[ref]: address`, the address a URL or a
 * domain. "[Rekomendasi]: Klinik Aruna buka setiap hari." is a sentence. */
const DEFINITION = new RegExp(
  String.raw`^\s*\[[^\]\n]+\]:\s*<?(?:(?:https?:\/\/|www\.)\S*|${DOMAIN})>?(?:\s+(?:"[^"\n]*"|'[^'\n]*'|\([^()\n]*\)))?\s*$`,
  "iu",
);
/** `<https://…>`. */
const AUTOLINK = /<(?:https?:\/\/|www\.)[^>\s]*>/gi;
/** A bare address. */
const BARE_URL =
  /\b(?:https?:\/\/|www\.)[^\s<>()[\]]*(?:\([^\s()]*\)[^\s<>()[\]]*)*/gi;
/** A bare domain in a text, ending with a listed top-level domain, so
 * "Jl.Sudirman", "Sp.KK", "Rp1.500.000", "dr.ayu" and "d.smile" stay. */
const BARE_DOMAIN = new RegExp(
  String.raw`(?<![\p{L}\p{N}@._/-])${DOMAIN}(?![\p{L}\p{N}@])`,
  "giu",
);

/** An address removed, the punctuation that ends its sentence kept. */
const dropAddress = (address: string) => /[.,;:!?]*$/.exec(address)![0];

/** Removed markup leaves a space when it sat between two words, so words
 * never join ("Aruna<img …>buka" reads "Aruna buka"). */
function gap(text: string, offset: number, whole: string): string {
  const before = whole.charAt(offset - 1);
  const after = whole.charAt(offset + text.length);
  return before && after && !/\s/.test(before) && !/\s/.test(after) ? " " : "";
}

/** A link's words are only an address or a domain ("aruna.co.id"). */
function addressOnly(words: string): boolean {
  const text = words.trim();
  return (
    text.length > 0 &&
    text.replace(BARE_URL, "").replace(BARE_DOMAIN, "").trim().length === 0
  );
}

/** A table row keeps its cells, even empty. */
const TABLE_ROW = /^\s*\|/;
/** Nothing to read: bullets, numbers that only mark a list item, brackets
 * and punctuation. */
const NOTHING_TO_READ =
  /^[\s\-*+•·–—|>()[\]{}.,;:!?"'`_~#]*(?:\d+[.)])?[\s\-*+•·–—|>()[\]{}.,;:!?"'`_~#]*$/;

function withoutAttachments(line: string): string {
  return line
    .replace(IMAGE, gap)
    .replace(IMAGE_REFERENCE, gap)
    .replace(HTML_IMAGE, gap);
}

/** A link keeps its words unless they are only an address (a citation
 * pill); addresses go. */
function wordsOnly(line: string): string {
  const link = (
    whole: string,
    words: string,
    offset: number,
    text: string,
  ): string => (addressOnly(words) ? gap(whole, offset, text) : words);
  return line
    .replace(LINK, link)
    .replace(LINK_REFERENCE, link)
    .replace(AUTOLINK, gap)
    .replace(BARE_URL, dropAddress)
    .replace(BARE_DOMAIN, dropAddress);
}

/** What a removal left behind: empty brackets, doubled spaces, a space
 * before punctuation. The indentation that makes a list stays. */
function tidy(line: string): string {
  const indent = /^\s*/.exec(line)![0];
  const body = line
    .slice(indent.length)
    .replace(/\(\s*\)|\[\s*\]/g, "")
    .replace(/(\S)[ \t]{2,}/g, "$1 ")
    .replace(/(\S)[ \t]+([.,;:!?])/g, "$1$2")
    .replace(/[ \t]+$/, "");
  return `${indent}${body}`;
}

/**
 * A-01: the answer's words. Lines that held something to read and hold
 * nothing after the cleaning (an image line, a line of citation pills) are
 * dropped; every other line keeps its place and its Markdown. Applying it
 * twice gives the same text.
 */
export function answerWords(raw: string): string {
  if (!raw) return "";
  const kept: string[] = [];
  for (const original of raw.split("\n")) {
    if (!original.trim()) {
      kept.push(original);
      continue;
    }
    if (DEFINITION.test(original)) continue;
    const bare = withoutAttachments(original);
    const table = TABLE_ROW.test(bare);
    const words = wordsOnly(bare);
    if (words === original) {
      kept.push(original);
      continue;
    }
    const line = tidy(words);
    if (!table && NOTHING_TO_READ.test(line)) continue;
    kept.push(line);
  }
  return kept
    .join("\n")
    .replace(/\n(?:[ \t]*\r?\n){2,}/g, "\n\n")
    .trim();
}

/** A-01: the text a report shows for a saved answer: its words, or the
 * answer as saved when no words are left (an answer of images or links
 * only), so no answer is shown empty. */
export function shownAnswer(raw: string): string {
  const words = answerWords(raw);
  return words.trim() ? words : raw;
}
