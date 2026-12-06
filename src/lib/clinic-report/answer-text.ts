/**
 * Spec 032 R-01: the one text cleaner for answer and page text. Every count,
 * evidence pack and quote check reads the body this returns. Images, footnote
 * links, link targets and bare site addresses are removed from the body; link
 * labels are kept apart so they can be counted separately (R-02).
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
  /** The visible labels of links, joined by spaces. */
  linkLabels: string;
  /** The link targets, in order. */
  urls: string[];
};

export function answerText(markdown: string | null | undefined): AnswerText {
  let t = (markdown ?? "").replace(IMAGE, " ").replace(FOOTNOTE, " ");
  const labels: string[] = [];
  const urls: string[] = [];
  t = t.replace(LINK, (_m, label: string, url: string) => {
    labels.push(label);
    urls.push(url);
    return " ";
  });
  t = t.replace(BARE_URL, " ").replace(ESCAPE, "$1").replace(HIGHLIGHT, "");
  return { body: t, linkLabels: labels.join(" "), urls };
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
  for (const tag of (html ?? "").matchAll(/<img\b[^>]*>/gi)) {
    images += 1;
    for (const a of tag[0].matchAll(
      /\b(?:alt|title)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    )) {
      const t = (a[1] ?? a[2] ?? "")
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;/g, "'")
        .trim();
      if (t) texts.push(t);
    }
  }
  return { texts, images };
}

/** Squash spacing and case, for quote matching. */
export function squash(s: string): string {
  return s.replace(/[*_`]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}
