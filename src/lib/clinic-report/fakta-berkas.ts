/**
 * Suggestion bundles ("berkas saran", AC-07 follow-up): for each gap code
 * can MEASURE in the frozen case, code gathers the evidence a main
 * suggestion needs, before the synthesis, without waiting for the
 * investigator to propose it. Code never writes the suggestion: the
 * synthesis (L1) ranks the bundles and gives its reasons, and the writer
 * (L3) writes them, citing only the references and quotes of the bundle.
 *
 * Three kinds of gap, each proven by code:
 *
 * - `harga-halaman`: the clinic's own page for a service the owner named
 *   (the words of its path hold the service's words, `pathNames`) is read
 *   as text and the number reader finds no price in it, and nothing
 *   unsure. One bundle per service, each on its own page. A list of the
 *   kinds of that service on the page is detail of ONE job, never several.
 * - `selisih-jam`: the clinic's own site and its own Google profile (P-1)
 *   give different opening hours for the same day, read from the case.
 * - `kata-profil`: the description of the clinic's own Google profile does
 *   not hold the service word. A hit on the website is context, never proof
 *   about the profile; a profile that failed to fetch proves nothing.
 *
 * Each bundle carries the proven core with the search trace, the patient
 * questions it touches (full text), the clinic's position there, the
 * competitors named more often (with counts), candidate AI quotes and
 * competitor page quotes (code offers, the model picks), what AI says about
 * the clinic now, the clinic's strengths, and every reference key the
 * writer may cite (so R-08 holds: counts, prices and hours only through
 * references and quotes).
 */
import { squash, hostOf } from "./answer-text";
import {
  shortUrl,
  imageOnly,
  type EvidenceRow,
  type SearchIndex,
} from "./evidence-table";
import { lookupFact, type FactBook } from "./fact-book";
import { renderRefs } from "./fact-refs";
import { anyValue } from "./fakta-lembar";
import { bacaJam, DAY_NAME, jamText, type Jam } from "./jam-buka";
import { literalPattern, nameTokens } from "./name-forms";
import { textHolds } from "./phrase-match";
import type { ProfileRow } from "./recipe-evidence";

export type JenisBerkas = "harga-halaman" | "selisih-jam" | "kata-profil";

export type PertanyaanBerkas = {
  kode: string;
  teks: string;
  /** The question names the clinic. */
  bernama: boolean;
};

export type BerkasSaran = {
  jenis: JenisBerkas;
  /** The suggestion number (`S…`) the bundle has in the sheet. */
  nomor: number;
  /** What is to change, as data: the target in code's words. */
  sasaran: string;
  /** The ids of the target's documents (the reader's passage must stand
   * in one of them). */
  sasaranIds: string[];
  /** The proven core, in code's words. */
  inti: string;
  /** How code proved it: what was searched, where. */
  jejak: string[];
  pertanyaan: PertanyaanBerkas[];
  /** The clinic's position on those questions: lines with references. */
  posisi: string[];
  /** Competitors named more often than the clinic there. */
  pesaing: string[];
  /** Candidate quotes from AI answers (`{{kutip:…}}`). */
  kutipanAi: string[];
  /** Candidate quotes from competitors' pages or profiles. */
  kutipanPesaing: string[];
  /** What AI says about the clinic now (references and quotes). */
  kataAi: string[];
  /** What the clinic already has (quotes from its own site or profile). */
  kekuatan: string[];
  /** Quotes of the target as it is now. */
  keadaan: string[];
  /** `kata-profil`: the service word the description lacks. */
  kata?: string;
  /** Every reference key the writer may cite for this bundle. */
  kunci: string[];
};

type Engine = "chatgpt" | "google";
const ENGINES: Engine[] = ["chatgpt", "google"];
const MESIN: Record<Engine, string> = {
  chatgpt: "ChatGPT",
  google: "Ringkasan AI Google",
};

/** The path of a page's address, lower case: the service word is looked
 * for here, never in the host ("behelnirmala.test" is not a braces page). */
function pathOf(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname).toLowerCase();
  } catch {
    return "";
  }
}
/** The letter words of a text, lower case ("/cabut-gigi-bungsu" → cabut,
 * gigi, bungsu). */
const lettersOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
/** Does the page's path name the service? Every word of the service stands
 * inside a word of the path, in the same order and next to each other:
 * "gigi anak" names "/gigi-anak" and "cabut gigi bungsu" names
 * "/cabut-gigi-bungsu"; "/gigi-palsu" or "/anak-gigi" do not name
 * "gigi anak". For one word this is the rule as before ("behel" in
 * "/pasang-behel", "implan" in "/dental-implant"). */
export function pathNames(url: string, layanan: string): boolean {
  const path = lettersOf(pathOf(url));
  const want = lettersOf(layanan);
  if (!want.length) return false;
  for (let i = 0; i + want.length <= path.length; i++)
    if (want.every((w, j) => path[i + j].includes(w))) return true;
  return false;
}
/** An article or news page names a service without being its page. */
const ARTICLE_PATH = /\/(?:blog|artikel|article|news|berita|post)s?\//;
/** A sentence about a discount or a promotion, not the price itself. */
const DISCOUNT = /diskon|potongan|promo|cashback|voucher/i;

/** Words of a question or sentence that tie it to a value kind. */
const PRICE_WORDS = /(harga|biaya|tarif|murah|promo|cicil|diskon)/i;
const HOURS_WORDS = /(?<!\p{L})(jam|buka|malam|minggu)(?!\p{L})/iu;

const REF_KEY = /\{\{(?!kutip:)([^{}|]+?)(?:\s*\|\s*[xy])?\s*\}\}/g;
const keysIn = (lines: string[]) => [
  ...new Set(lines.flatMap((l) => [...l.matchAll(REF_KEY)].map((m) => m[1]))),
];

/** The service words the owner named ("Behel" → "behel"). */
export function kataLayanan(layanan: string[]): string[] {
  return [
    ...new Set(
      layanan
        .flatMap((s) => s.split(/[/,]|\bdan\b/))
        .map((s) => s.trim().toLowerCase())
        .filter((s) => /\p{L}{4,}/u.test(s)),
    ),
  ];
}

const holds = (text: string, word: string) => {
  try {
    return textHolds(text, word);
  } catch {
    return false;
  }
};

/** A quote code may offer: one whole sentence or line of the evidence
 * text, which the quote check finds (`fact-refs.ts`). */
function quotable(text: string, line: string): string | null {
  const t = line
    .replace(/^(?:[\s>#*\-•]+|\d+[.)]\s+)+/, "")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (t.length < 20 || t.length > 260) return null;
  // No table rows, links or characters a quote cannot hold.
  if (/["{}[\]|]|https?:|\]\(/.test(t)) return null;
  if (!squash(text).includes(squash(t))) return null;
  return t;
}

/** The sentences and lines of an evidence text, as quote candidates. */
function sentencesOf(text: string): string[] {
  return text
    .split(/\n+/)
    .flatMap((l) => l.split(/(?<=[.!?])\s+(?=[A-Z“"(])/))
    .map((l) => quotable(text, l))
    .filter((l): l is string => !!l);
}

const kutip = (id: string, teks: string) => `{{kutip:${id}:"${teks}"}}`;

/** A fact that may be cited: known, a real denominator, and no unsure
 * number behind it. */
function citable(book: FactBook, key: string, minX = 0): boolean {
  const f = lookupFact(book, key);
  return (
    !!f &&
    f.y > 0 &&
    f.x >= minX &&
    !f.uncertain?.length &&
    !(f.x === 0 && (f.unread?.length || f.approx?.length))
  );
}

/** Competitor brands named in a question's cell, most first, above the
 * clinic's own count. */
function winners(
  book: FactBook,
  engine: Engine,
  kode: string,
  limit = 2,
): Array<{ nama: string; kunci: string; x: number }> {
  const own = lookupFact(book, `${engine}.${kode}.sendiri`)?.x ?? 0;
  const prefix = `${engine}.${kode}.merek:`;
  return Object.entries(book.facts)
    .filter(([k, f]) => k.startsWith(prefix) && f.x > own && f.x >= 2)
    .sort((a, b) => b[1].x - a[1].x || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([k, f]) => ({ nama: k.slice(prefix.length), kunci: k, x: f.x }));
}

/** A brand's name as it may stand in an answer: the whole name, or its
 * first word when that word is distinctive. */
function nameIn(text: string, nama: string): boolean {
  const lower = text.toLowerCase();
  if (lower.includes(nama.toLowerCase())) return true;
  const first = nama.split(/\s+/)[0];
  return (
    first.length >= 4 &&
    !/^(klinik|dental|gigi|dokter|clinic|rumah)$/i.test(first) &&
    new RegExp(
      `(?<!\\p{L})${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`,
      "iu",
    ).test(text)
  );
}

type Konteks = {
  book: FactBook;
  index: SearchIndex;
  /** The clinic's website (`intake.website`). */
  situs: string;
  clinic: string;
  /** The clinic's name forms, as the fact book counts the clinic
   * (`NameForms.forms`). Without them, the clinic's name as entered
   * (`literalPattern`). */
  bentukNama?: string[];
  layanan: string[];
  questions: Array<{ code: string; text: string; named: boolean }>;
  profiles: ProfileRow[];
};

/** Rows of one question (`C-A2-1`, `G-A2-3`), fetched. */
function answerRows(book: FactBook, kode: string) {
  return Object.values(book.evidence).filter(
    (r) =>
      (r.kind === "chatgpt" || r.kind === "google") &&
      r.status === "terambil" &&
      new RegExp(`^[CG]-${kode}-\\d+$`).test(r.id),
  );
}

const pertanyaanOf = (
  k: Konteks,
  test: (text: string) => boolean,
): PertanyaanBerkas[] =>
  k.questions
    .filter((q) => test(q.text))
    .map((q) => ({ kode: q.code, teks: q.text, bernama: q.named }));

/** The clinic's position and the competitors named more often, per
 * question, as lines with references (only facts that can be cited). */
function posisiDanPesaing(k: Konteks, qs: PertanyaanBerkas[], host: string) {
  const posisi: string[] = [];
  const pesaing: string[] = [];
  const names: string[] = [];
  for (const q of qs) {
    for (const e of ENGINES) {
      const own = `${e}.${q.kode}.sendiri`;
      if (citable(k.book, own))
        posisi.push(
          `${MESIN[e]} untuk “${q.teks}”: klinik Anda disebut di {{${own}}} jawaban.`,
        );
      if (q.bernama && host) {
        const site = `${e}.${q.kode}.situs:${host}`;
        if (citable(k.book, site, 1))
          posisi.push(
            `${MESIN[e]} untuk “${q.teks}”: situs Anda dirujuk di {{${site}}} jawaban.`,
          );
      }
      if (q.bernama) continue;
      for (const w of winners(k.book, e, q.kode)) {
        pesaing.push(
          `${w.nama}: disebut ${MESIN[e]} untuk “${q.teks}” di {{${w.kunci}}} jawaban.`,
        );
        names.push(w.nama);
      }
    }
  }
  return { posisi, pesaing, names: [...new Set(names)] };
}

/** Candidate AI quotes: sentences of the affected answers that name a
 * winning competitor and the value kind (or, on questions that name the
 * clinic, the clinic and the value kind). Code offers; the model picks. */
function kutipanAiOf(
  k: Konteks,
  qs: PertanyaanBerkas[],
  names: string[],
  nilai: (s: string) => boolean,
  /** About the clinic now: only a sentence that gives the value itself. */
  kuat: (s: string) => boolean,
  limit = 6,
): { pesaing: string[]; klinik: string[] } {
  const pesaing: string[] = [];
  const klinik: string[] = [];
  for (const q of qs) {
    let perQ = 0;
    for (const r of answerRows(k.book, q.kode)) {
      for (const s of sentencesOf(r.text)) {
        if (!nilai(s)) continue;
        if (q.bernama) {
          if (klinik.length < 3 && kuat(s)) {
            klinik.push(kutip(r.id, s));
            break;
          }
          continue;
        }
        if (
          perQ < 2 &&
          pesaing.length < limit &&
          names.some((n) => nameIn(s, n))
        ) {
          pesaing.push(kutip(r.id, s));
          perQ++;
          break;
        }
      }
    }
  }
  return { pesaing, klinik };
}

/**
 * Whether a page or profile of another host is about the clinic itself (a
 * directory listing, an article on it), never a competitor's: every
 * distinctive word of the clinic's name starts a word of its label or
 * address, also a host label ("nirmaladental.com"); or its label, the
 * words of its address, or the line to be quoted name the clinic by one of
 * its name forms. Generic words ("Klinik", "Gigi", "Dental": `nameTokens`)
 * never decide it: the first word of "Klinik Gigi Nirmala" once dropped
 * every "Klinik …" competitor's page and profile (review 114, 283-N1).
 * Nor does a word inside another: "Ayu Dental" is not "Bayu Dental" at
 * bayudental.com (review 121, 287-N6).
 */
function tentangKlinik(k: Konteks): (r: EvidenceRow, line: string) => boolean {
  const forms = k.bentukNama?.length
    ? k.bentukNama
    : [literalPattern(k.clinic)];
  const re = new RegExp(forms.map((f) => `(?:${f})`).join("|"), "iu");
  const tokens = nameTokens(k.clinic);
  return (r, line) => {
    const url = r.url ?? "";
    // The words of the label and the address: a host splits at its dots
    // and hyphens into labels ("www", "nirmaladental", "com").
    const words = `${r.label} ${url}`
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
    return (
      (tokens.length > 0 &&
        tokens.every((t) => words.some((w) => w.startsWith(t)))) ||
      re.test(r.label) ||
      re.test(url.replace(/[^\p{L}\p{N}]+/gu, " ")) ||
      re.test(line)
    );
  };
}

/** Lines of competitors' pages (other hosts) or profiles that hold the
 * value kind. */
function kutipanPesaingOf(
  k: Konteks,
  own: Set<string>,
  ambil: (text: string) => string | null,
  jenis: "halaman" | "profil",
  limit = 3,
): string[] {
  const out: string[] = [];
  const mine = tentangKlinik(k);
  for (const r of Object.values(k.book.evidence)) {
    if (out.length >= limit) break;
    if (r.kind !== jenis || r.status !== "terambil" || own.has(r.id)) continue;
    const line = ambil(r.text);
    if (line && !mine(r, line)) out.push(kutip(r.id, line));
  }
  return out;
}

/** The clinic's own pages and profile, by evidence id. */
function ownIds(k: Konteks): Set<string> {
  const host = hostOf(k.situs);
  return new Set(
    Object.values(k.book.evidence)
      .filter(
        (r) =>
          r.id === "P-1" ||
          (r.kind === "halaman" && !!r.url && hostOf(r.url) === host),
      )
      .map((r) => r.id),
  );
}

/** The search docs of one page, under all its ids (`H-2` and `S-49`). */
function docsOfPage(index: SearchIndex, id: string) {
  const one = index.docs.find((d) => d.id === id);
  if (!one) return [];
  return one.url
    ? index.docs.filter((d) => d.url && shortUrl(d.url) === shortUrl(one.url!))
    : [one];
}

function finish(b: Omit<BerkasSaran, "kunci" | "nomor">): BerkasSaran {
  return {
    ...b,
    nomor: 0,
    kunci: keysIn([
      ...b.posisi,
      ...b.pesaing,
      ...b.kataAi,
      ...b.kekuatan,
      ...b.keadaan,
    ]),
  };
}

// ------------------------------------------------------------ the gaps

/** No price on the clinic's own page for a service the owner named: one
 * bundle per service, each on its own page (two services on the same page
 * give one bundle, for the first). */
function hargaHalaman(k: Konteks): BerkasSaran[] {
  const own = ownIds(k);
  const out: BerkasSaran[] = [];
  const taken = new Set<string>();
  for (const word of kataLayanan(k.layanan)) {
    const pages = Object.values(k.book.evidence).filter(
      (r) =>
        own.has(r.id) &&
        r.kind === "halaman" &&
        !!r.url &&
        pathNames(r.url, word) &&
        !ARTICLE_PATH.test(pathOf(r.url)),
    );
    // One page per service: the shortest address that names it.
    const page = pages.sort(
      (a, b) => shortUrl(a.url!).length - shortUrl(b.url!).length,
    )[0];
    if (!page || taken.has(shortUrl(page.url!))) continue;
    taken.add(shortUrl(page.url!));
    out.push(...hargaHalamanSatu(k, own, word, page));
  }
  return out;
}

/** The price bundle of one service on its page, when the page gives no
 * price. */
function hargaHalamanSatu(
  k: Konteks,
  own: Set<string>,
  word: string,
  page: EvidenceRow,
): BerkasSaran[] {
  if (page.status !== "terambil") return [];
  const docs = docsOfPage(k.index, page.id);
  if (!docs.length || docs.some((d) => d.status !== "terambil" || imageOnly(d)))
    return [];
  const ids = new Set(docs.map((d) => d.id));
  const any = anyValue(k.index, "harga");
  if (any.found.some((h) => ids.has(h.id))) return [];
  if (any.uncertain.some((h) => ids.has(h.id))) return [];
  const host = hostOf(k.situs);
  const siteDocs = k.index.docs.filter(
    (d) =>
      (d.kind === "situs" || d.kind === "halaman") &&
      d.url &&
      hostOf(d.url) === host,
  );
  const siteHits = any.found.filter((h) => siteDocs.some((d) => d.id === h.id));
  const qs = pertanyaanOf(k, (t) => holds(t, word) && PRICE_WORDS.test(t));
  const { posisi, pesaing, names } = posisiDanPesaing(k, qs, host);
  const isPrice = (s: string) => PRICE_WORDS.test(s) || /\brp\s?\d/i.test(s);
  const ai = kutipanAiOf(k, qs, names, isPrice, (s) => /\brp\s?\d/i.test(s));
  // What AI says about the clinic's price now: the prices in answers to
  // the questions that name the clinic, by value, as references.
  const kataAi: string[] = [];
  for (const q of qs.filter((x) => x.bernama)) {
    // Only a price said of the service: its sentence names the service and
    // is not about a discount or a promotion (AC-07: "Rp500.000" was the
    // cap of a birthday discount, not the price of braces).
    const values = new Map<number, number>();
    for (const r of answerRows(k.book, q.kode))
      for (const n of r.numbers) {
        if (n.kind !== "harga" || n.words || n.approx) continue;
        const from = Math.max(
          r.text.lastIndexOf(".", n.start - 1),
          r.text.lastIndexOf("\n", n.start - 1),
        );
        const ends = [
          r.text.indexOf(".", n.end),
          r.text.indexOf("\n", n.end),
        ].filter((x) => x >= 0);
        const sentence = r.text.slice(
          from + 1,
          ends.length ? Math.min(...ends) : r.text.length,
        );
        if (!holds(sentence, word) || DISCOUNT.test(sentence)) continue;
        values.set(n.low, (values.get(n.low) ?? 0) + 1);
      }
    const top = [...values]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, 2);
    for (const [v] of top)
      for (const e of ENGINES) {
        const key = `${e}.${q.kode}.harga:${v}`;
        if (citable(k.book, key, 1))
          kataAi.push(
            `${MESIN[e]} untuk “${q.teks}”: jawaban yang memuat angka Rp${v.toLocaleString("id-ID")}: {{${key}}}.`,
          );
      }
  }
  kataAi.push(...ai.klinik);
  // A competitor's price for this service: a price line with the service
  // word on it or on the line just before.
  const priceLine = (text: string) => {
    const lines = text.split(/\n+/);
    for (let i = 0; i < lines.length; i++) {
      if (!/\bRp\s?\d/i.test(lines[i])) continue;
      if (!holds(lines[i], word) && !holds(lines[i - 1] ?? "", word)) continue;
      const q = quotable(text, lines[i]);
      if (q) return q;
    }
    return null;
  };
  const pageLines = page.text.split(/\n+/);
  const quoteLines = (keep: (l: string) => boolean, max: number) =>
    pageLines
      .filter(keep)
      .map((l) => quotable(page.text, l))
      .filter((l): l is string => !!l && l.length <= 120)
      .slice(0, max)
      .map((l) => kutip(page.id, l));
  // What the page already gives: the kinds of the service it lists.
  const kekuatan = quoteLines(
    (l) => /^\s*[-*]\s*\*\*/.test(l) && !/\d/.test(l),
    4,
  );
  // The state now: the lines that name a price without giving one ("Cek
  // Harga …"), then the list.
  const keadaan = [
    ...quoteLines((l) => /harga|biaya|tarif/i.test(l), 1),
    ...kekuatan.slice(0, 1),
  ];
  const jejak = [
    `Kode membaca semua angka di ${page.id} (${page.label})${
      docs.length > 1
        ? ` dan salinannya ${docs
            .filter((d) => d.id !== page.id)
            .map((d) => d.id)
            .join(", ")}`
        : ""
    }: tidak ada harga, dan tidak ada angka yang belum jelas maksudnya.`,
    siteHits.length
      ? `Harga di bagian lain situs: ${siteHits
          .slice(0, 3)
          .map((h) => `${h.id}${h.gambar ? " (teks alternatif gambar)" : ""}`)
          .join(", ")}.`
      : "Tidak ada harga di halaman situs lain yang kami baca.",
  ];
  return [
    finish({
      jenis: "harga-halaman",
      sasaran: page.label,
      sasaranIds: [...ids],
      inti: `tidak ada harga yang terbaca di ${page.id} (${page.label}); kode membaca semua angka di halaman itu`,
      jejak,
      pertanyaan: qs,
      posisi,
      pesaing,
      kutipanAi: ai.pesaing,
      kutipanPesaing: kutipanPesaingOf(k, own, priceLine, "halaman"),
      kataAi,
      kekuatan,
      keadaan,
    }),
  ];
}

/** The line of a text that gives these opening hours, as a quote. */
function hoursLines(text: string): string[] {
  return text
    .split(/\n+/)
    .filter((l) => bacaJam(l).size > 0)
    .map(
      (l) =>
        quotable(text, l) ??
        (l.trim().length >= 8 &&
        !/["{}]/.test(l) &&
        squash(text).includes(squash(l))
          ? l.trim()
          : null),
    )
    .filter((l): l is string => !!l);
}

/** The opening hours of the clinic's own site and its own profile differ
 * for at least one day. */
function selisihJamBerkas(k: Konteks): BerkasSaran[] {
  const own = ownIds(k);
  const profil = k.book.evidence["P-1"];
  if (!profil || profil.status !== "terambil") return [];
  const jp = bacaJam(profil.text);
  if (!jp.size) return [];
  // The site's hours: the first own page whose text gives them.
  const pages = Object.values(k.book.evidence).filter(
    (r) => own.has(r.id) && r.kind === "halaman" && r.status === "terambil",
  );
  // The page whose hours line is the plainest (shortest) reads best.
  const shortest = (r: { text: string }) =>
    Math.min(...hoursLines(r.text).map((l) => l.length), Infinity);
  const site = pages
    .map((r) => ({ r, jam: bacaJam(r.text) }))
    .filter((x) => x.jam.size)
    .sort((a, b) => shortest(a.r) - shortest(b.r))[0];
  if (!site) return [];
  const beda: Array<{ hari: number; situs: Jam; profil: Jam }> = [];
  for (let d = 1; d <= 7; d++) {
    const a = site.jam.get(d);
    const b = jp.get(d);
    if (a && b && (a.buka !== b.buka || a.tutup !== b.tutup))
      beda.push({ hari: d, situs: a, profil: b });
  }
  if (!beda.length) return [];
  const siteQuotes = hoursLines(site.r.text)
    .filter((l) =>
      [...bacaJam(l).keys()].some((d) => beda.some((x) => x.hari === d)),
    )
    .sort((a, b) => a.length - b.length)
    .slice(0, 1);
  const profilQuotes = hoursLines(profil.text)
    .filter((l) =>
      [...bacaJam(l).keys()].some((d) => beda.some((x) => x.hari === d)),
    )
    .slice(0, 2);
  const host = hostOf(k.situs);
  const qs = pertanyaanOf(k, (t) => HOURS_WORDS.test(t));
  const { posisi, pesaing, names } = posisiDanPesaing(k, qs, host);
  const isHours = (s: string) => bacaJam(s).size > 0 || HOURS_WORDS.test(s);
  const ai = kutipanAiOf(k, qs, names, isHours, (s) => bacaJam(s).size > 0);
  // What AI says about the clinic's hours now: how many answers to the
  // questions that name the clinic hold each closing time.
  const kataAi: string[] = [];
  const times = [
    ...new Set(
      beda.flatMap((x) => [
        jamText(x.situs).split("–")[1],
        jamText(x.profil).split("–")[1],
      ]),
    ),
  ];
  for (const q of qs.filter((x) => x.bernama))
    for (const e of ENGINES)
      for (const t of times) {
        const key = `${e}.${q.kode}.frasa:${t}`;
        if (citable(k.book, key, 1))
          kataAi.push(
            `${MESIN[e]} untuk “${q.teks}”: jawaban yang memuat “${t}”: {{${key}}}.`,
          );
      }
  kataAi.push(...ai.klinik);
  const profilLine = (text: string) => hoursLines(text)[0] ?? null;
  const first = beda[0];
  return [
    finish({
      jenis: "selisih-jam",
      sasaran: `jam buka di ${site.r.label} dan di ${profil.label}`,
      sasaranIds: [...docsOfPage(k.index, site.r.id).map((d) => d.id), "P-1"],
      inti: `jam buka berbeda: ${beda.length} hari, misalnya ${DAY_NAME[first.hari]} ${site.r.id} menulis ${jamText(first.situs)}, P-1 menulis ${jamText(first.profil)}`,
      jejak: [
        `Kode membaca jam buka per hari di ${site.r.id} (${site.r.label}) dan di P-1 (${profil.label}): berbeda untuk ${beda.map((x) => DAY_NAME[x.hari]).join(", ")}.`,
      ],
      pertanyaan: qs,
      posisi,
      pesaing,
      kutipanAi: ai.pesaing,
      kutipanPesaing: qs.some((q) => !q.bernama)
        ? kutipanPesaingOf(k, own, profilLine, "profil", 2)
        : [],
      kataAi,
      kekuatan: [],
      keadaan: [
        ...siteQuotes.map((l) => kutip(site.r.id, l)),
        ...profilQuotes.map((l) => kutip("P-1", l)),
      ],
    }),
  ];
}

/** The description of the clinic's own Google profile does not hold the
 * service word. */
function kataProfil(k: Konteks): BerkasSaran[] {
  const words = kataLayanan(k.layanan);
  if (!words.length) return [];
  const profil = k.book.evidence["P-1"];
  const raw = k.profiles.find((p) => p.own)?.profile;
  // A profile that failed to fetch proves nothing.
  if (!profil || profil.status !== "terambil" || !raw) return [];
  const desc =
    typeof raw.description === "string" ? raw.description.trim() : "";
  const missing = words.filter((w) => !holds(desc, w));
  if (!missing.length) return [];
  const word = missing[0];
  const host = hostOf(k.situs);
  const own = ownIds(k);
  // Context, never proof: where the website already writes the word.
  const onSite = Object.values(k.book.evidence)
    .filter(
      (r) =>
        own.has(r.id) &&
        r.kind === "halaman" &&
        r.status === "terambil" &&
        holds(r.text, word),
    )
    .map((r) => r.id);
  const qs = pertanyaanOf(k, (t) => holds(t, word));
  const { posisi, pesaing, names } = posisiDanPesaing(k, qs, host);
  const ai = kutipanAiOf(
    k,
    qs,
    names,
    (s) => holds(s, word),
    () => false,
  );
  const descQuote = desc
    ? sentencesOf(desc).find((s) => squash(profil.text).includes(squash(s)))
    : undefined;
  const rating = profil.text.split("\n").find((l) => /^Rating /.test(l));
  const wordLine = (text: string) =>
    text
      .split(/\n+/)
      .map((l) => (holds(l, word) ? quotable(text, l) : null))
      .find(Boolean) ?? null;
  return [
    finish({
      jenis: "kata-profil",
      kata: word,
      sasaran: `deskripsi ${profil.label}`,
      sasaranIds: ["P-1"],
      inti: desc
        ? `deskripsi profil Google klinik (P-1) tidak memuat kata "${word}"`
        : `profil Google klinik (P-1) tidak punya deskripsi`,
      jejak: [
        `Kode mencari "${word}" di deskripsi P-1 (${profil.label}): tidak ada.`,
        onSite.length
          ? `"${word}" tertulis di situs (${onSite.join(", ")}); itu tidak mengubah isi profil.`
          : `"${word}" juga tidak tertulis di halaman situs yang kami baca.`,
      ],
      pertanyaan: qs,
      posisi,
      pesaing,
      kutipanAi: ai.pesaing,
      kutipanPesaing: kutipanPesaingOf(k, own, wordLine, "profil", 2),
      kataAi: [],
      kekuatan: [
        ...(rating && quotable(profil.text, rating)
          ? [kutip("P-1", rating)]
          : []),
        ...onSite
          .slice(0, 1)
          .map((id) => {
            const r = k.book.evidence[id];
            const l = wordLine(r.text);
            return l ? kutip(id, l) : null;
          })
          .filter((x): x is string => !!x),
      ],
      keadaan: descQuote ? [kutip("P-1", descQuote)] : [],
    }),
  ];
}

/**
 * Every bundle of a frozen case, in a fixed order (price, hours, profile),
 * numbered from `mulai`. The same case gives the same bundles.
 */
export function bangunBerkas(k: Konteks, mulai: number): BerkasSaran[] {
  return [...hargaHalaman(k), ...selisihJamBerkas(k), ...kataProfil(k)].map(
    (b, i) => ({ ...b, nomor: mulai + i }),
  );
}

/** A bundle as lines of a sheet. `angka`: references filled with their
 * numbers (for the synthesis, which ranks); otherwise left as references
 * (for the writer, who copies them). */
export function berkasBaris(
  b: BerkasSaran,
  book: FactBook,
  angka = false,
): string[] {
  const fill = (s: string) => (angka ? renderRefs(s, book).text : s);
  const list = (label: string, items: string[]) =>
    items.length ? [`- ${label}:`, ...items.map((x) => `  - ${fill(x)}`)] : [];
  return [
    `- Yang terbukti kode: ${b.inti}.`,
    ...b.jejak.map((j) => `- Jejak pencarian: ${j}`),
    ...list(
      "Pertanyaan pasien yang terdampak",
      b.pertanyaan.map(
        (q) => `“${q.teks}”${q.bernama ? " (menyebut nama klinik)" : ""}`,
      ),
    ),
    ...list("Keadaan sasaran sekarang", b.keadaan),
    ...list("Posisi klinik", b.posisi),
    ...list("Pesaing yang lebih sering disebut", b.pesaing),
    ...list("Kata AI tentang klinik sekarang", b.kataAi),
    ...list("Kutipan jawaban AI yang bisa dipilih", b.kutipanAi),
    ...list("Kutipan halaman atau profil pesaing", b.kutipanPesaing),
    ...list("Yang sudah dimiliki klinik", b.kekuatan),
  ];
}
