/**
 * Spec 029 R-04: facts about the clinic's own site, computed by code from
 * the saved pages, with no model. A port of
 * `experiments/report-format-baru/jalur/situs.py`, checked against the
 * verified Estetika site facts (`site-facts.test.ts`).
 */

export interface SitePage {
  /** Stable page key, e.g. "estetikadental_com_kontak_". */
  key: string;
  /** The page as fetched, without running JavaScript. */
  html: string;
}

export interface RenderedPage {
  key: string;
  /** Visible text after JavaScript ran. */
  text: string;
}

export interface LogoSeries {
  count: number;
  meaningfulAlt: number;
  sampleAlt: string[];
  images: string[];
}

export interface SiteFacts {
  pages: number;
  articles: number;
  pricePages: string[];
  rupiahSentences: Record<string, string[]>;
  /** [version as written, number of pages, up to three page keys]. */
  openingHourVersions: Array<[string, number, string[]]>;
  structuredDataTypes: Array<[string, number]>;
  structuredClinic: Record<string, unknown> | null;
  partnerLogos: Record<string, LogoSeries>;
  onlyWithJavaScript: Record<string, { lines: number; sample: string[] }>;
  wordsOnSite: Record<string, boolean>;
}

export const DEFAULT_WORDS = [
  "cicilan",
  "harga",
  "asuransi",
  "promo",
  "booking",
  "reservasi",
];

const DAY =
  "(senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu|mo|tu|we|th|fr|sa|su)";
const TIME = "\\d{1,2}[.:]\\d{2}";

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  sbquo: "‚",
  ldquo: "“",
  rdquo: "”",
  bdquo: "„",
  hellip: "…",
  bull: "•",
  middot: "·",
  copy: "©",
  reg: "®",
  trade: "™",
  deg: "°",
  times: "×",
  laquo: "«",
  raquo: "»",
  eacute: "é",
  egrave: "è",
  aacute: "á",
  agrave: "à",
  oacute: "ó",
  uacute: "ú",
  iacute: "í",
  ccedil: "ç",
  ntilde: "ñ",
  uuml: "ü",
  ouml: "ö",
  auml: "ä",
  rarr: "→",
  larr: "←",
  check: "✓",
  star: "☆",
  starf: "★",
  zwj: "‍",
  zwnj: "‌",
  shy: "­",
  thinsp: " ",
  ensp: " ",
  emsp: " ",
};

/** Decodes HTML entities, close to Python's `html.unescape`. */
export function unescapeHtml(value: string): string {
  return value.replace(
    /&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]*);?/g,
    (match, body: string) => {
      if (body.startsWith("#")) {
        const hex = body[1] === "x" || body[1] === "X";
        const n = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
        if (!Number.isFinite(n) || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff))
          return "�";
        return n === 0 ? "�" : String.fromCodePoint(n);
      }
      const named = NAMED[body] ?? NAMED[body.toLowerCase()];
      return named ?? match;
    },
  );
}

export function textFromHtml(html: string): string {
  let t = html.replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, " ");
  t = t.replace(/<(br|\/p|\/h\d|\/li|\/div|\/tr)[^>]*>/gi, "\n");
  t = unescapeHtml(t.replace(/<[^>]+>/g, " "));
  t = t.replace(/[ \t]+/g, " ");
  return t.replace(/\n\s*\n+/g, "\n");
}

type Ld = Record<string, unknown>;

export function structuredData(html: string): Ld[] {
  const out: Ld[] = [];
  for (const m of html.matchAll(
    /<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g,
  )) {
    let d: unknown;
    try {
      d = JSON.parse(m[1]);
    } catch {
      continue;
    }
    const isObject = (v: unknown): v is Ld =>
      typeof v === "object" && v !== null && !Array.isArray(v);
    const graph =
      isObject(d) && "@graph" in d && Array.isArray(d["@graph"])
        ? (d["@graph"] as unknown[])
        : [d];
    for (const g of graph) if (isObject(g)) out.push(g);
  }
  return out;
}

/** Python's `str()` of an LD type, enough for substring tests and labels. */
function typeLabel(t: unknown): string {
  if (t === undefined || t === null) return "None";
  if (Array.isArray(t)) return `[${t.map((x) => `'${String(x)}'`).join(", ")}]`;
  return String(t);
}

const norm = (s: string) => s.replace(/\s+/g, " ");

/** The key a page is stored under in the site facts. */
export const pageKey = (url: string) =>
  url.replace(/^https?:\/\//, "").replace(/[^a-z0-9]+/gi, "_");

export function siteFacts(
  pages: SitePage[],
  rendered: RenderedPage[],
  words: string[] = DEFAULT_WORDS,
): SiteFacts {
  const site = new Map<
    string,
    { title: string; text: string; ld: Ld[]; html: string }
  >();
  for (const p of pages) {
    const title = unescapeHtml(
      p.html.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1] ?? "",
    ).trim();
    site.set(p.key, {
      title,
      text: textFromHtml(p.html),
      ld: structuredData(p.html),
      html: p.html,
    });
  }

  // Page kinds.
  const articles = [...site.entries()]
    .filter(([, h]) =>
      h.ld.some(
        (g) =>
          typeLabel(g["@type"]).includes("BlogPosting") ||
          g["@type"] === "Article",
      ),
    )
    .map(([k]) => k);
  const priceWord = /\b(harga|biaya|tarif|price|pricelist)\b/i;
  const pricePages = [...site.entries()]
    .filter(
      ([k, h]) =>
        !articles.includes(k) &&
        priceWord.test(h.title + " " + k.replace(/_/g, " ")),
    )
    .map(([k]) => k);

  // Rupiah sentences; a dot between digits is a thousands mark, not an end.
  const rupiahSentences: Record<string, string[]> = {};
  for (const [k, h] of site) {
    const found: string[] = [];
    for (const raw of h.text.split(/(?<!\d)\.(?!\d)|\n/)) {
      if (!/Rp\s?\d/.test(raw)) continue;
      const s = Array.from(norm(raw).trim()).slice(0, 240).join("");
      if (!found.includes(s)) found.push(s);
    }
    if (found.length) rupiahSentences[k] = found;
  }

  // Opening hours: every written version that has a day and a time.
  const versions = new Map<string, Set<string>>();
  const add = (v: string, k: string) => {
    const key = norm(v);
    if (!versions.has(key)) versions.set(key, new Set());
    versions.get(key)!.add(k);
  };
  const dayWord = new RegExp(`\\b${DAY}\\b`, "i");
  const timeOrNote = new RegExp(TIME);
  const closedNote = /\b(tutup|libur|perjanjian|appointment|24 jam)\b/i;
  const split = new RegExp(
    // \\b: a day code must not start inside a word ("Damessa" holds "sa").
    `(\\b${DAY}\\b[^\\n]{0,40})\\n\\s*(${TIME}[^\\n]{0,30})`,
    "gi",
  );
  for (const [k, h] of site) {
    for (const line of h.text.split("\n")) {
      const b = line.trim();
      const hasTime = timeOrNote.test(b) || closedNote.test(b);
      if (dayWord.test(b) && hasTime && b.length < 160 && !/\b20\d\d\b/.test(b))
        add(b, k);
    }
    for (const m of h.text.matchAll(split)) add(m[1] + " " + m[3], k);
  }
  const openingHourVersions = [...versions.entries()]
    .map(([v, ks]): [string, number, string[]] => [
      v,
      ks.size,
      [...ks].sort().slice(0, 3),
    ])
    .sort((a, b) => b[1] - a[1]);

  // Structured data.
  const typeCounts = new Map<string, number>();
  for (const h of site.values())
    for (const g of h.ld) {
      const t = typeLabel(g["@type"]);
      typeCounts.set(t, (typeCounts.get(t) ?? 0) + 1);
    }
  const structuredDataTypes = [...typeCounts.entries()].sort(
    (a, b) => b[1] - a[1],
  );
  let structuredClinic: Record<string, unknown> | null = null;
  outer: for (const h of site.values())
    for (const g of h.ld) {
      const t = typeLabel(g["@type"]);
      if (
        ["MedicalClinic", "Dentist", "LocalBusiness", "MedicalBusiness"].some(
          (x) => t.includes(x),
        )
      ) {
        structuredClinic = {};
        for (const key of [
          "@type",
          "name",
          "telephone",
          "openingHours",
          "openingHoursSpecification",
          "address",
          "priceRange",
        ]) {
          const v = g[key];
          if (
            v !== undefined &&
            v !== null &&
            v !== "" &&
            !(Array.isArray(v) && !v.length)
          )
            structuredClinic[key] = v;
        }
        break outer;
      }
    }

  // Images in the insurance or partner section, and their alt text.
  const partnerLogos: Record<string, LogoSeries> = {};
  for (const [k, h] of site) {
    const s = h.html;
    for (const m of s.matchAll(/(asuransi|rekanan|insurance|partner)/gi)) {
      const seg = s.slice(m.index, m.index + 20000);
      const imgs = seg.match(/<img[^>]*>/g) ?? [];
      if (!imgs.length) continue;
      const first = (re: RegExp, x: string) => x.match(re)?.[1] ?? "";
      const alts = imgs.map((i) => first(/alt="([^"]*)"/, i));
      // A lazy-loading site puts a placeholder in src and the real image in
      // data-src (or data-lazy-src, data-original).
      const srcs = imgs.map((i) => {
        const lazy = first(/data-(?:lazy-)?(?:src|original)="([^"]+)"/, i);
        const src = first(/\ssrc="([^"]+)"/, i);
        return lazy && (!src || src.startsWith("data:")) ? lazy : src;
      });
      const classes = imgs.map((i) => first(/class="([^"]*)"/, i));
      const k0 = classes[0];
      const series = alts
        .map((a, i) => ({ alt: a, src: srcs[i], cls: classes[i] }))
        .filter((x) => x.cls === k0);
      if (series.length >= 5) {
        partnerLogos[k] = {
          count: series.length,
          meaningfulAlt: series.filter(
            (x) => /[a-zA-Z]{3,}/.test(x.alt) && !/^\s*\d+\s*$/.test(x.alt),
          ).length,
          sampleAlt: series.slice(0, 5).map((x) => x.alt),
          images: series.map((x) => x.src),
        };
        break;
      }
    }
  }

  // Content that appears only after JavaScript runs.
  const onlyWithJavaScript: SiteFacts["onlyWithJavaScript"] = {};
  const notContent = [
    "URL ",
    "STATUS ",
    "TITLE ",
    "http",
    "{",
    "tel:",
    "mailto:",
    "---",
  ];
  for (const r of rendered) {
    const page = site.get(r.key);
    if (!page) continue;
    const plain = norm(page.text);
    const lines = new Set(
      r.text
        .split("\n")
        .filter((b) => b.trim().length > 12)
        .map((b) => norm(b).trim()),
    );
    const missing = [...lines]
      .filter(
        (b) =>
          !plain.includes(b) &&
          !notContent.some((p) => b.startsWith(p)) &&
          !b.toLowerCase().includes("copyright"),
      )
      .sort();
    if (missing.length >= 3)
      onlyWithJavaScript[r.key] = {
        lines: missing.length,
        sample: missing.slice(0, 8),
      };
  }

  const all = [...site.values()]
    .map((h) => h.text)
    .join("\n")
    .toLowerCase();
  const wordsOnSite: Record<string, boolean> = {};
  for (const w of words) wordsOnSite[w] = all.includes(w.toLowerCase());

  return {
    pages: site.size,
    articles: articles.length,
    pricePages,
    rupiahSentences,
    openingHourVersions,
    structuredDataTypes,
    structuredClinic,
    partnerLogos,
    onlyWithJavaScript,
    wordsOnSite,
  };
}
