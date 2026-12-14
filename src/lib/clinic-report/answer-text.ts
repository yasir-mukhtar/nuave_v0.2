/**
 * Spec 032 R-01: the one text cleaner for answer and page text. Every count,
 * evidence pack and quote check reads the body this returns. Images, footnote
 * links, link targets and bare site addresses are removed from the body; link
 * labels are kept apart so they can be counted separately (R-02).
 *
 * Counting rule (founder decision, 7 December 2026): a link whose label is
 * part of an answer sentence ("rating 4,8 di [Nirmala Dental Clinic](…)
 * yang berlokasi di …") counts as a mention. `countBody` is the body with
 * those labels in place, and only the fact book's mention counts read it.
 * A label that stands on its own does not count: a citation label, a label
 * on a sources line ("Sumber: …", "Website: …") or in a list under one
 * ("Sumber:", "### Sumber", "**Sumber**", a "- Sumber:" item; a sources
 * word alone or with a short qualifier, "Sumber harga", not any heading
 * that starts with one), a list item that is only a link, a "Label – note"
 * item, or a label that is a site address. Map cards are never in either text. `body` itself is
 * unchanged, so the evidence texts, quote checks and stored references
 * keep their reading.
 */

const IMAGE = /!\[[^\]]*\]\([^)]*\)/g;
const FOOTNOTE = /\[\[\d+\]\]\([^)]*\)/g;
const LINK = /\[([^\]]*)\]\(([^)]*)\)/g;
const BARE_URL =
  /https?:\/\/\S+|\b(?!(?:rp|idr)\.?\d)[\w-]*[a-z][\w-]*(?:\.[\w-]+)*\.(?:com|id|co\.id|net|org|clinic)(?:\/\S*)?/gi;
const ESCAPE = /\\([:.\-!#*_()|[\]])/g;
const HIGHLIGHT = /\[Awal sorotan\]|\[Akhir sorotan\]/g;

export type AnswerText = {
  /** The answer as a reader sees it, without links or site addresses. */
  body: string;
  /** The body with the labels of links that are part of a sentence kept
   * in place: what the fact book counts mentions in. */
  countBody: string;
  /** The visible labels of all links, joined by spaces. */
  linkLabels: string;
  /** The link targets, in order. */
  urls: string[];
};

/** A label that is a site address, not words ("orangedentalhouse.com"). */
const ADDRESS_LABEL =
  /^\s*(?:https?:\/\/|www\.)|^\s*[\w-]+(?:\.[\w-]+)*\.(?:com|id|co\.id|net|org|clinic)(?:\/\S*)?\s*$/i;
/**
 * A sources name: a sources word alone, or with one or two short
 * qualifiers from this list ("Sumber harga", "Referensi tambahan",
 * "Website harga resmi", "Sumber dan referensi"). Any other words make it
 * a heading about something else: "Rujukan ke dokter gigi" is a referral,
 * not a list of sources (second review of PR #282).
 */
const SOURCES_WORD =
  "(?:sumber|referensi|rujukan|sources?|website|situs|link|tautan|baca juga)";
const SOURCES_QUALIFIER =
  "(?:tambahan|lain|lainnya|lengkap|terkait|utama|resmi|pendukung|berguna|informasi|info|data|harga|ulasan|referensi|rujukan|sumber|web|online)";
const SOURCES_NAME_TEXT = `${SOURCES_WORD}(?:(?:\\s+dan\\s+|\\s*[&/,]\\s*|\\s+)${SOURCES_QUALIFIER}){0,2}\\b`;
/** A sources line: a sources name and a colon ("Sumber: …", "Sumber
 * harga: …", "Website resmi: …"). */
const SOURCES_LINE = new RegExp(`^${SOURCES_NAME_TEXT}\\s*:`, "i");
/** A sources name with no colon ("Sumber", "Referensi tambahan"): it
 * heads a list of sources only as a heading or a wholly bold line. */
const SOURCES_NAME = new RegExp(`^${SOURCES_NAME_TEXT}\\s*:?$`, "i");
const HEADING_OR_BOLD = /^\s*(?:#+\s|(\*\*|__)[^*_]+\1\s*:?\s*$)/;
/** Where a sentence part starts or ends: a full stop, question or
 * exclamation mark before a space or the line end, a colon, semicolon,
 * middle dot, bar, bracket, or a dash between spaces ("[Klinik A](…) –
 * tercantum menerima BPJS" is a label with a note, not a sentence). */
const BOUNDARY = /[.!?](?=\s|$)|[:;·|()]|\s[-–—]\s/g;
const LIST_ITEM = /^\s*(?:[-*+]|\d+\.)\s+/;

/** Words of two letters or more, links and markup left out. */
function words(text: string): number {
  return (text.replace(HIGHLIGHT, " ").match(/\p{L}{2,}/gu) ?? []).length;
}

/** Other links and site addresses on a line are neither words nor
 * boundaries (their targets hold brackets and colons). */
function clean(s: string): string {
  return s
    .replace(LINK, " ")
    .replace(BARE_URL, " ")
    .replace(ESCAPE, "$1")
    .replace(/[*_`]/g, "");
}

/** Whether a line (an item without its list mark) heads a list of
 * sources: a sources line ("Sumber:", "**Referensi:**"), or a heading or
 * a wholly bold line that is only a sources name ("### Sumber",
 * "**Sumber**"). */
function headsSources(raw: string): boolean {
  const l = clean(raw)
    .trim()
    .replace(/^#+\s*/, "");
  return (
    SOURCES_LINE.test(l) || (HEADING_OR_BOLD.test(raw) && SOURCES_NAME.test(l))
  );
}

/**
 * The starts of the lines whose list item stands under a sources line,
 * read in one pass down the text. An item is under one when the nearest
 * line above it that is neither empty nor a list item heads sources
 * ("Sumber tambahan:", "### Sumber", "**Sumber**", then items), or when an
 * item it is nested in does ("- Sumber:" with items indented under it).
 * An item at the same depth after a "Sumber:" item is not under it. The
 * list marks are read on the raw lines: once links and emphasis are taken
 * out, an item that is only a link is a bare "-" and a "*" item has no
 * mark left.
 */
function sourcesListLines(text: string): Set<number> {
  const out = new Set<number>();
  let sources = false;
  // The items above that are still open, outermost first: their indent,
  // and whether they or an item they are nested in head sources.
  let open: Array<{ indent: number; sources: boolean }> = [];
  let start = 0;
  for (const raw of text.split("\n")) {
    const mark = LIST_ITEM.exec(raw);
    if (mark) {
      const indent = raw.length - raw.trimStart().length;
      while (open.length && open[open.length - 1].indent >= indent) open.pop();
      const parent = open.length > 0 && open[open.length - 1].sources;
      if (sources || parent) out.add(start);
      open.push({
        indent,
        sources: parent || headsSources(raw.slice(mark[0].length)),
      });
    } else if (clean(raw).trim()) {
      sources = headsSources(raw);
      open = [];
    }
    start += raw.length + 1;
  }
  return out;
}

/**
 * Whether the link at `at` (of `length` characters) in `text` is part of a
 * sentence: its label is not a site address, its line is not a sources
 * line, and the sentence part it stands in holds at least two words
 * besides it, before and after it together.
 */
export function linkInSentence(
  text: string,
  at: number,
  length: number,
  label: string,
): boolean {
  return inSentence(text, at, length, label, () => sourcesListLines(text));
}

/** `linkInSentence`, with the sources lists of the text read once for all
 * its links (`answerText`), and only when a list item needs them. */
function inSentence(
  text: string,
  at: number,
  length: number,
  label: string,
  sourcesLists: () => Set<number>,
): boolean {
  if (!label.trim() || ADDRESS_LABEL.test(label)) return false;
  const from = text.lastIndexOf("\n", at - 1) + 1;
  const end = text.indexOf("\n", at + length);
  const to = end < 0 ? text.length : end;
  const before = clean(text.slice(from, at));
  const after = clean(text.slice(at + length, to));
  const line = before.replace(/^\s*(?:#+|[-*+]|\d+\.)\s+/, "").trimStart();
  if (SOURCES_LINE.test(line)) return false;
  // A list item under a sources line.
  if (LIST_ITEM.test(text.slice(from, at)) && sourcesLists().has(from))
    return false;
  const cut = [...before.matchAll(BOUNDARY)].pop();
  const head = cut ? before.slice(cut.index! + cut[0].length) : before;
  const stop = new RegExp(BOUNDARY.source).exec(after);
  const tail = stop ? after.slice(0, stop.index) : after;
  // "Kunjungi [Nirmala Dental] besok." holds two words around the label;
  // a citation after a full stop, a label line ("Website: …") and a
  // "Label – note" item hold none in their sentence part.
  return words(head) + words(tail) >= 2;
}

export function answerText(markdown: string | null | undefined): AnswerText {
  const t = (markdown ?? "").replace(IMAGE, " ").replace(FOOTNOTE, " ");
  const labels: string[] = [];
  const urls: string[] = [];
  let lists: Set<number> | undefined;
  const sourcesLists = () => (lists ??= sourcesListLines(t));
  const counted = t.replace(
    LINK,
    (m: string, label: string, _url: string, at: number) =>
      inSentence(t, at, m.length, label, sourcesLists) ? ` ${label} ` : " ",
  );
  const body = t.replace(LINK, (_m, label: string, url: string) => {
    labels.push(label);
    urls.push(url);
    return " ";
  });
  const rest = (x: string) =>
    x.replace(BARE_URL, " ").replace(ESCAPE, "$1").replace(HIGHLIGHT, "");
  return {
    body: rest(body),
    countBody: rest(counted),
    linkLabels: labels.join(" "),
    urls,
  };
}

/**
 * A read page as a reader sees it (Spec 032 E1): the same cleaning as
 * `answerText`, except that a link keeps its visible label in place. On a
 * page, the label is the text ("Scaling mulai Rp269.000" as a link); in an
 * AI answer it is a source name, counted apart (R-02).
 */
export function pageText(markdown: string | null | undefined): string {
  const t = (markdown ?? "")
    .replace(IMAGE, " ")
    .replace(FOOTNOTE, " ")
    .replace(LINK, (_m, label: string) => label);
  return answerText(t).body;
}

/** The bare site addresses `answerText` removes from the body (for the
 * search, which looks for them; never counted). */
export function bareAddresses(markdown: string | null | undefined): string[] {
  const t = (markdown ?? "").replace(IMAGE, " ").replace(LINK, " ");
  return t.match(BARE_URL) ?? [];
}

/** The host of a URL without "www.", lower case; "" when it has none. */
export function hostOf(url: string | null | undefined): string {
  const m = /^https?:\/\/(?:www\.)?([^/?#]+)/i.exec(url ?? "");
  return m ? m[1].toLowerCase() : "";
}

/**
 * Spec 032 R-05 (PR E3, Fable PR #264 round 3): the alt and title texts of
 * the images in a page, for the SEARCH INDEX only. They are never part of
 * the counted or quoted text (`pageText` drops images), so the E1 counts
 * do not move; they only let a "tidak tertulis" claim be refused when the
 * page says it in an image's alternative text. Text drawn inside the image
 * itself is never read (a stated limit in Lampiran A).
 */
export function imageTexts(markdown: string | null | undefined): {
  texts: string[];
  images: number;
} {
  const texts: string[] = [];
  let images = 0;
  for (const m of (markdown ?? "").matchAll(
    /!\[([^\]]*)\]\(\s*[^)\s]*(?:\s+["'“]([^"'”]*)["'”])?\s*\)/g,
  )) {
    images += 1;
    for (const t of [m[1], m[2]]) if (t?.trim()) texts.push(t.trim());
  }
  return { texts, images };
}

/** The same from a page's HTML: `alt` and `title` of every `<img>`. */
export function htmlImageTexts(html: string | null | undefined): {
  texts: string[];
  images: number;
} {
  const texts: string[] = [];
  let images = 0;
  for (const tag of (html ?? "").matchAll(imgTagPattern())) {
    images += 1;
    texts.push(...imgTagTexts(tag[0]));
  }
  return { texts, images };
}

/** A new matcher of the `<img>` tags of a page's HTML, as
 * `htmlImageTexts` finds them. */
export function imgTagPattern(): RegExp {
  return /<img\b[^>]*>/gi;
}

/** The `alt` and `title` texts of one `<img>` tag (`htmlImageTexts`). */
export function imgTagTexts(tag: string): string[] {
  const texts: string[] = [];
  for (const a of tag.matchAll(
    /\b(?:alt|title)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
  )) {
    const t = (a[1] ?? a[2] ?? "")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#0?39;/g, "'")
      .trim();
    if (t) texts.push(t);
  }
  return texts;
}

/** Squash spacing and case, for quote matching. */
export function squash(s: string): string {
  return s.replace(/[*_`]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}
