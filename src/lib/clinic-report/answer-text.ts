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
  /https?:\/\/\S+|\b[\w.-]+\.(?:com|id|co\.id|net|org|clinic)(?:\/\S*)?/gi;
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

/** The host of a URL without "www.", lower case; "" when it has none. */
export function hostOf(url: string | null | undefined): string {
  const m = /^https?:\/\/(?:www\.)?([^/?#]+)/i.exec(url ?? "");
  return m ? m[1].toLowerCase() : "";
}

/** Squash spacing and case, for quote matching. */
export function squash(s: string): string {
  return s.replace(/[*_`]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}
