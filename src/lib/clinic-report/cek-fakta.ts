/**
 * The fact checker of the gold recipe (design note 105, 8 December 2026):
 * a pure function that reads a finished report in plain prose (no
 * reference tokens) against the order's code-owned facts and returns
 * FLAGS. It never changes the text and never holds a report: its output is
 * a "perlu dilihat" list for the founder's card.
 *
 * Per sentence it checks:
 *
 * - counts "x dari y": through a source note when one matches the sentence
 *   (the investigator's sentence fragment and fact book key), otherwise by
 *   mapping the sentence's context (engine, question or cohort, the name
 *   mentioned, the verb) to a fact book key. Flags a wrong value, and a
 *   value that is right for ANOTHER measure (a site cited, written as a
 *   name mentioned);
 * - quotes: not found in the evidence, or found only in a source other
 *   than the one the sentence names;
 * - prices, opening hours, ratings and review counts outside quotes: not
 *   in the evidence the sentence names (`numbers.ts`);
 * - Google profile statements against the profile records;
 * - absence claims ("tidak menulis harga") against the code search;
 * - web addresses (an outside source's footnote, or one in the prose):
 *   not among the addresses the evidence holds. A footnote mark and the
 *   digits of an address are never read as a number of the sentence.
 *
 * Code's own box "Cara kerja audit ini" and the appendix of raw answers
 * are not read.
 *
 * A sentence with a number that cannot be mapped is listed apart as "tidak
 * bisa dicek otomatis". That is not a flag.
 *
 * Not promised (the founder reads every report): interpretation and cause,
 * generalisation, a true fact in the wrong story, a counting rule of the
 * fact book itself, advice the clinic already followed somewhere code does
 * not read.
 */
import { answerText, bareAddresses, hostOf, pageText } from "./answer-text";
import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";
import {
  cari,
  narrowIndex,
  type SearchDoc,
  type SearchIndex,
} from "./evidence-table";
import {
  lookupFact,
  type Fact,
  type FactBook,
  type NameForms,
} from "./fact-book";
import { literalPattern, NAME_FLAGS } from "./name-forms";
import { namesValue, approxCovers, readNumbers, wordsCover } from "./numbers";
import { cleanText, type ProfileRow } from "./recipe-evidence";

export type KasusCek = {
  clinic: string;
  website: string;
  questions: ReportQuestion[];
  book: FactBook;
  index: SearchIndex;
  profiles: ProfileRow[];
  own: NameForms;
  /** The competitors of the brand step (the clinic's own row left out). */
  brands: Array<{ brand: string; pattern: string }>;
  /** The raw answers, so a quote that runs over a link label is found. */
  jawaban?: { chatgpt: Ask<ChatgptRaw>[]; google: Ask<GoogleRaw>[] };
  /** Other quotable texts that are not evidence (the owner's intake). */
  teksLain?: Array<{ label: string; text: string }>;
  /** Other addresses known to exist (the clinic's site map), for the
   * address check. */
  alamatLain?: string[];
};

/** One line of the investigator's source notes. */
export type CatatanSumber = { kalimat: string; kunci: string };

export type JenisTanda =
  | "hitungan-nilai"
  | "hitungan-ukuran"
  | "kutipan-tidak-ada"
  | "kutipan-sumber-lain"
  | "nilai-tidak-ada"
  | "profil"
  | "ketiadaan"
  | "alamat-tidak-ada";

export type Tanda = {
  jenis: JenisTanda;
  /** Line of the report, from 1. */
  baris: number;
  kalimat: string;
  alasan: string;
};

export type TakTercek = { baris: number; kalimat: string; alasan: string };

export type HasilCek = {
  tanda: Tanda[];
  /** Sentences with a number no check could map: counted, never a flag. */
  takTercek: TakTercek[];
  /** Absence claims whose page or object could not be told. */
  ketiadaanTakTercek: TakTercek[];
  ringkas: {
    kalimat: number;
    hitungan: number;
    hitunganLewatCatatan: number;
    hitunganCocok: number;
    kutipan: number;
    kutipanCocok: number;
    nilai: number;
    nilaiCocok: number;
    ketiadaan: number;
    /** Web addresses (a footnote's, or in the prose) compared with the
     * evidence, and found there. */
    alamat: number;
    alamatCocok: number;
  };
};

type Engine = "chatgpt" | "google";
type Kohort = "bernama" | "tanpa_nama";
type Ukuran =
  | "sebut"
  | "situs"
  | "pertama"
  | "kartu"
  | "peta"
  | "muncul"
  | "tanpa_situs"
  | "pertanyaan";
type Sumber = "chatgpt" | "google" | "halaman" | "profil" | "isian";

const MESIN: Record<Engine, string> = {
  chatgpt: "ChatGPT",
  google: "Ringkasan AI Google",
};
const UKURAN_KATA: Record<Ukuran, string> = {
  sebut: "nama disebut",
  situs: "situs dikutip",
  pertama: "disebut pertama",
  kartu: "kartu klinik",
  peta: "peta Google",
  muncul: "Ringkasan AI Google muncul",
  tanpa_situs: "jawaban tanpa kutipan situs",
  pertanyaan: "pertanyaan yang memunculkan",
};

/** Text made comparable: dashes, quotes, Markdown marks and spacing. */
export function rata(s: string): string {
  return s
    .replace(/[–—−]/g, "-")
    .replace(/[“”„]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\\([:.\-!#*_()|[\]])/g, "$1")
    .replace(/[\s*_\\`#>|]+/g, " ")
    .replace(/\s+([.,;:!?)])/g, "$1")
    .replace(/\(\s+/g, "(")
    .trim()
    .toLowerCase();
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type Kalimat = {
  baris: number;
  teks: string;
  /** Heading of the "###" (or "##") section the sentence is in. */
  judul: string;
  /** Depth of the list item (0: paragraph or top bullet). */
  dalam: number;
  /** First sentence of its paragraph or top-level bullet. */
  awalBlok: boolean;
  /** A table row: cells and the header cells. */
  tabel?: { sel: string[]; kepala: string[] };
  /** Inside "Yang dikerjakan" or "Cara memeriksa": advice, not evidence. */
  nasihat: boolean;
};

const SINGKATAN =
  /(?:^|[\s(])(?:drg|dr|No|Jl|Sp|Kec|Kel|Kab|dll|dsb|hlm|a\.n|Rp|Tn|Ny|Prof|St|vs|Ort|KG|M\.Kes)$/i;

/** Sentences of one line of prose; a full stop inside quotes or a number
 * does not end one. */
export function pecahKalimat(line: string): string[] {
  const out: string[] = [];
  let start = 0;
  let straight = false;
  let curly = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') straight = !straight;
    else if (ch === "“") curly += 1;
    else if (ch === "”") curly = Math.max(0, curly - 1);
    if (straight || curly) continue;
    // A quote that ends with its own full stop ends the sentence too.
    if (
      (ch === '"' || ch === "”") &&
      /[.!?]/.test(line[i - 1] ?? "") &&
      /^\s+[\p{Lu}]/u.test(line.slice(i + 1))
    ) {
      out.push(line.slice(start, i + 1).trim());
      start = i + 1;
      continue;
    }
    if (!/[.!?]/.test(ch)) continue;
    const next = line.slice(i + 1);
    if (!/^["”)]*\s+["“(]?[\p{Lu}\d]/u.test(next)) continue;
    if (ch === "." && SINGKATAN.test(line.slice(start, i))) continue;
    // "12.000" and "4.8": a digit on both sides.
    if (ch === "." && /\d$/.test(line.slice(0, i)) && /^\d/.test(next))
      continue;
    const close = /^["”)]*/.exec(next)?.[0].length ?? 0;
    out.push(line.slice(start, i + 1 + close).trim());
    start = i + 1 + close;
  }
  const rest = line.slice(start).trim();
  if (rest) out.push(rest);
  return out.filter(Boolean);
}

/** The appendix of raw answers: "Lampiran B", or the one "Lampiran." of
 * the founder's shape (`fakta-rakit.ts`, "kotak-depan"). */
const LAMPIRAN_JAWABAN = /^#{1,4}\s*(?:\d+\.\s*)?Lampiran(?:\s+B\b|\.\s)/m;
/** Code's own box in front ("kotak-depan"): written from the fact book,
 * never the writer's claim, so not read (as Lampiran A never was). */
const KOTAK_KODE = /^##\s+Cara kerja audit ini\s*$/;

/** The report up to its appendix of raw answers (not prose), as
 * sentences, without code's box "Cara kerja audit ini". */
export function kalimatLaporan(laporan: string): Kalimat[] {
  const cut = laporan.search(LAMPIRAN_JAWABAN);
  const lines = (cut >= 0 ? laporan.slice(0, cut) : laporan).split("\n");
  const out: Kalimat[] = [];
  // A front matter block (title, date) is not prose.
  let depan = lines[0]?.trim() === "---" ? 1 : 0;
  let judul = "";
  let kepala: string[] | null = null;
  let nasihat = false;
  let blank = true;
  let kotak = false;
  lines.forEach((raw, i) => {
    const baris = i + 1;
    if (depan) {
      if (i > 0 && raw.trim() === "---") depan = 0;
      return;
    }
    // Code's box runs to the next heading of its level or higher.
    if (KOTAK_KODE.test(raw)) {
      kotak = true;
      return;
    }
    if (kotak) {
      if (!/^#{1,2}\s/.test(raw)) return;
      kotak = false;
    }
    if (!raw.trim()) {
      blank = true;
      kepala = null;
      return;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(raw);
    if (h) {
      judul = h[2].replace(/\*/g, "").trim();
      nasihat = false;
      blank = true;
      // A heading that is a sentence (the report's own title line) is read.
      out.push({
        baris,
        teks: judul,
        judul,
        dalam: 0,
        awalBlok: true,
        nasihat: false,
      });
      return;
    }
    if (/^\s*\|/.test(raw)) {
      const sel = raw
        .trim()
        .replace(/^\||\|$/g, "")
        .split("|")
        .map((c) =>
          c
            .replace(/<br\s*\/?>/gi, " ")
            .replace(/\*/g, "")
            .trim(),
        );
      if (sel.every((c) => /^:?-{2,}:?$/.test(c))) return;
      if (!kepala) {
        kepala = sel;
        return;
      }
      // A row of prose (the "cek ulang" table): its cells are read as
      // sentences, the first cell giving the question they are about.
      if (sel.some((c) => c.length > 80)) {
        sel.forEach((cell, ci) =>
          pecahKalimat(cell).forEach((teks, n) =>
            out.push({
              baris,
              teks,
              judul,
              dalam: 0,
              awalBlok: ci === 0 && n === 0,
              nasihat: ci === sel.length - 1 && sel.length > 2,
            }),
          ),
        );
        return;
      }
      out.push({
        baris,
        teks: sel.join(" | "),
        judul,
        dalam: 0,
        awalBlok: true,
        tabel: { sel, kepala },
        nasihat,
      });
      return;
    }
    kepala = null;
    if (/^\s*(?:---+|\*\*\*+)\s*$/.test(raw)) return;
    const bullet = /^(\s*)(?:[-*+]|\d+[.)])\s+/.exec(raw);
    const quote = /^\s*>/.test(raw);
    const dalam = bullet ? (bullet[1].length >= 2 ? 1 : 0) : 0;
    const text = raw
      .replace(/^\s*>\s?/, "")
      .replace(/^(\s*)(?:[-*+]|\d+[.)])\s+/, "")
      .replace(/\*\*|__/g, "")
      .replace(/(?<![\w*])\*(?!\s)([^*\n]+?)\*(?![\w*])/g, "$1")
      .trim();
    if (/^(Yang dikerjakan|Cara memeriksa)\b/i.test(text)) nasihat = true;
    else if (
      !bullet &&
      /^(Mengapa\s|Penilaian kami|Artinya bagi|Yang kami lihat)/i.test(text)
    )
      nasihat = false;
    // A block quote is the mock-up or a quoted answer: checked as a quote
    // when it is in quotation marks, never as the report's own claim.
    const sentences = quote ? [text] : pecahKalimat(text);
    sentences.forEach((teks, k) =>
      out.push({
        baris,
        teks,
        judul,
        dalam,
        awalBlok: k === 0 && (dalam === 0 ? bullet !== null || blank : false),
        nasihat,
      }),
    );
    blank = false;
  });
  return out;
}

type Kutipan = { teks: string; start: number; end: number };

/** Quoted spans of a sentence, paired in order. */
function kutipanDi(s: string): Kutipan[] {
  const out: Kutipan[] = [];
  for (const m of s.matchAll(/"([^"\n]*)"|“([^”\n]*)”/g))
    out.push({
      teks: m[1] ?? m[2] ?? "",
      start: m.index!,
      end: m.index! + m[0].length,
    });
  return out;
}

/** The sentence with every quoted span blanked (places kept). */
function tanpaKutipan(s: string, quotes: Kutipan[]): string {
  let out = s;
  for (const q of quotes)
    out =
      out.slice(0, q.start + 1) +
      " ".repeat(Math.max(0, q.end - q.start - 2)) +
      out.slice(q.end - 1);
  return out;
}

/** A footnote mark ("…2023.[^1]", "[^1]: https://…"). */
const TANDA_KAKI = /\[\^[^\]\s]+\]:?/g;
/** A web address in the report (a footnote's, or one in the prose). It may
 * hold brackets ("…/wiki/Behel_(ortodonsia)"); `alamatDi` cuts the ones
 * that close around it. */
const ALAMAT_WEB = /(?:https?:\/\/|www\.)[^\s<>[\]"“”]+/gi;
/** What ends a sentence or marks text around an address, never part of it:
 * punctuation, and the code mark and emphasis of Markdown (`…`, _…_, *…*). */
const EKOR_ALAMAT = /[.,;:!?'’`_*]+$/;

/** The address a match holds: the marks around it cut, and a closing
 * bracket with no opening one in the address ("(https://…)", "[…](…)"). */
function alamatDi(m: string): string {
  let t = m.replace(EKOR_ALAMAT, "");
  while (
    t.endsWith(")") &&
    (t.match(/\)/g) ?? []).length > (t.match(/\(/g) ?? []).length
  )
    t = t.slice(0, -1).replace(EKOR_ALAMAT, "");
  return t;
}

/** Footnote marks blanked, and the digits of web addresses: neither is a
 * count, a price or a value of the sentence. An address keeps its words
 * (a host named in it is still named), and is compared on its own. */
function tanpaTandaKaki(s: string): string {
  return s
    .replace(TANDA_KAKI, (m) => " ".repeat(m.length))
    .replace(ALAMAT_WEB, (m) => m.replace(/\d/g, " "));
}

/** Query fields that never name a page: tracking marks ("utm_source",
 * "srsltid", "fbclid"), the language of the page, and Google Maps' own
 * marks ("entry", "g_ep"). */
const KUERI_LACAK =
  /^(?:utm_\w*|srsltid|fbclid|gclid|gbraid|wbraid|msclkid|mc_cid|mc_eid|igshid|igsh|si|ref|ref_src|entry|g_ep|hl|gl|_ga|_gl)$/i;
/** A switch to the mobile or AMP view of the same page ("?m=1", Blogger's
 * mobile page; "amp=1"): no other page (review 111 K8). "?m=202312" (a
 * month's archive) is another page and stays. */
const KUERI_TAMPILAN = /^(?:m|amp)(?:=(?:0|1|true)?)?$/i;

/** The query fields of an address that name its page ("?id=5", "?p=12",
 * "?query=…"), sorted, tracking fields out. "" when none is left. A value
 * is read without the punctuation at its end, as the address itself is
 * ("…?text=Halo." at the end of a sentence). */
function kueriHalaman(query: string): string {
  const baca = (x: string) => {
    let t = x;
    try {
      t = decodeURIComponent(x.replace(/\+/g, " "));
    } catch {
      // A value with a stray "%" is compared as written.
    }
    return t.replace(EKOR_ALAMAT, "");
  };
  return query
    .split("&")
    .filter(Boolean)
    .map((p) => {
      const at = p.indexOf("=");
      const kunci = baca(at < 0 ? p : p.slice(0, at)).toLowerCase();
      return at < 0 ? kunci : `${kunci}=${baca(p.slice(at + 1))}`;
    })
    .filter(
      (p) => p && !KUERI_LACAK.test(p.split("=")[0]) && !KUERI_TAMPILAN.test(p),
    )
    .sort()
    .join("&");
}

/** An address made comparable: no scheme, "www.", fragment, trailing slash
 * or "/amp" (the page read and the address an answer cites differ that
 * way); the host in lower case. A query stays only with the fields that
 * name the page ("forum.test/baca?id=5"), so another "?id=" is another
 * page and a tracking query is no page at all. "" when it holds no host. */
export function alamatRata(url: string | null | undefined): string {
  const t = alamatDi((url ?? "").trim());
  const m =
    /^(?:https?:\/\/)?(?:www\.)?([^/?#\s]+\.[^/?#\s]+)([^?#\s]*)(?:\?([^#\s]*))?/i.exec(
      t,
    );
  if (!m) return "";
  let path = m[2].replace(/\/amp\/?$/i, "").replace(/\/+$/, "");
  try {
    path = decodeURI(path);
  } catch {
    // An address with a stray "%" is compared as written.
  }
  const kueri = kueriHalaman(m[3] ?? "");
  return `${m[1].toLowerCase()}${path}${kueri ? `?${kueri}` : ""}`;
}

/** The page of a comparable address without the query that names it. */
const tanpaKueri = (a: string) => a.split("?")[0];

type Sebutan<T> = { nilai: T; start: number; end: number };

const GENERIK = new Set([
  "dental",
  "klinik",
  "gigi",
  "dokter",
  "depok",
  "behel",
  "halaman",
  "situs",
  "google",
  "clinic",
  "family",
  "center",
  "centre",
  "care",
  "house",
  "indonesia",
  "jakarta",
  "promo",
  "harga",
  "lokasi",
  "cabang",
  "artikel",
  "direktori",
  "blog",
  "untuk",
  "dengan",
  "tetapi",
  "karena",
  "jawaban",
  "pertanyaan",
  "chatgpt",
  "ringkasan",
]);

/** The words of a host that can name it in prose ("caribisnis"). */
function kataHost(host: string): string[] {
  const parts = host.split(".");
  const tld = new Set(["com", "id", "co", "net", "org", "clinic", "www", "go"]);
  return parts.filter((p) => !tld.has(p) && p.length >= 4);
}

type Konteks = {
  engine?: Engine;
  kode?: string;
  kohort?: Kohort;
  subjek?: Subjek;
  ukuran?: Ukuran;
  sumber?: Sumber[];
  /** Own site named as the source ("situs Anda"). */
  sumberSendiri?: boolean;
};

type Subjek =
  | { jenis: "sendiri"; bentuk?: string }
  | { jenis: "merek"; nama: string }
  | { jenis: "host"; host: string };

type Pembaca = ReturnType<typeof siapkan>;

/** Everything read once from the case. */
function siapkan(kasus: KasusCek) {
  const { book } = kasus;
  const own = new RegExp(
    kasus.own.forms.map((f) => `(?:${f})`).join("|"),
    `g${NAME_FLAGS}`,
  );
  const ownHost = hostOf(kasus.website);
  const brands = kasus.brands.map((b) => {
    let re: RegExp;
    try {
      re = new RegExp(b.pattern, "gi");
    } catch {
      re = new RegExp(escapeRe(b.brand), "gi");
    }
    return { nama: b.brand, re };
  });
  const hosts = [
    ...new Set([
      ...(book.known?.situs.chatgpt ?? []),
      ...(book.known?.situs.google ?? []),
      ownHost,
    ]),
  ].filter(Boolean);
  const hostWords = new Map<string, string[]>();
  for (const h of hosts)
    for (const w of kataHost(h)) {
      if (GENERIK.has(w)) continue;
      hostWords.set(w, [...(hostWords.get(w) ?? []), h]);
    }
  const qText = new Map(
    kasus.questions.map((q) => [rata(q.text).replace(/[?.!]$/, ""), q.code]),
  );
  const named = new Map(kasus.questions.map((q) => [q.code, !!q.named]));
  const rows = Object.values(book.evidence);
  /** Fetched answer rows of an engine and a scope, with their codes. */
  const baris = (engine: Engine, scope: string) =>
    rows.filter((r) => {
      if (r.kind !== engine || r.status !== "terambil") return false;
      const code = r.id.split("-")[1];
      if (scope === "bernama") return named.get(code) === true;
      if (scope === "tanpa_nama") return named.get(code) === false;
      if (scope === "semua") return true;
      return code === scope;
    });
  const codes = (scope: string) =>
    scope === "bernama" || scope === "tanpa_nama"
      ? kasus.questions
          .filter((q) => !!q.named === (scope === "bernama"))
          .map((q) => q.code)
      : scope === "semua"
        ? kasus.questions.map((q) => q.code)
        : [scope];
  /** A fact of a scope; for a cohort (or the whole case) with no total of
   * its own, the sum of its cells. */
  const fakta = (
    engine: Engine,
    scope: string,
    name: string,
  ): Fact | undefined => {
    if (scope !== "semua") {
      const f = lookupFact(book, `${engine}.${scope}.${name}`);
      if (f && (f.y > 0 || !/^(bernama|tanpa_nama)$/.test(scope))) return f;
      if (f && f.y > 0) return f;
    }
    if (!/^(bernama|tanpa_nama|semua)$/.test(scope)) return undefined;
    let x = 0;
    let y = 0;
    const ids: string[] = [];
    let any = false;
    for (const c of codes(scope)) {
      const f = lookupFact(book, `${engine}.${c}.${name}`);
      if (!f) continue;
      any = true;
      x += f.x;
      y += f.y;
      ids.push(...f.ids);
    }
    return any ? { x, y, ids } : undefined;
  };
  /** The text of each answer that the fact book counts mentions in
   * (`answerText(...).countBody`, the counting rule of 7 December): a link
   * label inside a sentence is kept. The evidence text (`r.text`) has every
   * link label taken out, so a spelling counted there follows the rule
   * before it (second review of PR #284). */
  const teksHitung = new Map<string, string>();
  for (const a of kasus.jawaban?.chatgpt ?? [])
    if (a.result)
      teksHitung.set(
        `C-${a.code}-${a.repeat}`,
        answerText(a.result.markdown).countBody,
      );
  for (const a of kasus.jawaban?.google ?? []) {
    const overviews = (a.result?.items ?? []).filter(
      (i) => i.type === "ai_overview",
    );
    if (overviews.length)
      teksHitung.set(
        `G-${a.code}-${a.repeat}`,
        answerText(overviews.map((i) => i.markdown ?? "").join("\n")).countBody,
      );
  }
  /** How many answers of a scope hold one spelling of a name, and in how
   * many of its questions, counted as the fact book counts (in the
   * evidence text only for a case without its raw answers). */
  const hitungBentuk = (engine: Engine, scope: string, bentuk: string) => {
    let re: RegExp;
    try {
      re = new RegExp(literalPattern(bentuk), NAME_FLAGS);
    } catch {
      return undefined;
    }
    const all = baris(engine, scope);
    const hit = all.filter((r) => re.test(teksHitung.get(r.id) ?? r.text));
    return {
      x: hit.length,
      y: all.length,
      q: new Set(hit.map((r) => r.id.split("-")[1])).size,
      nq: codes(scope).filter((c) => baris(engine, c).length > 0).length,
    };
  };
  // Every quotable text, made comparable once.
  type Dok = {
    id: string;
    sumber: Sumber;
    label: string;
    host: string;
    kode?: string;
    teks: string;
    doc?: SearchDoc;
  };
  const sumberOf = (k: SearchDoc["kind"]): Sumber =>
    k === "situs" ? "halaman" : (k as Sumber);
  const raw = new Map<string, string[]>();
  for (const a of kasus.jawaban?.chatgpt ?? [])
    if (a.result)
      raw.set(`C-${a.code}-${a.repeat}`, [
        pageText(a.result.markdown),
        cleanText(a.result.markdown),
      ]);
  for (const a of kasus.jawaban?.google ?? []) {
    const md = (a.result?.items ?? [])
      .filter((i) => i.type === "ai_overview")
      .map((i) => i.markdown ?? "")
      .join("\n");
    if (md.trim())
      raw.set(`G-${a.code}-${a.repeat}`, [pageText(md), cleanText(md)]);
  }
  const dok: Dok[] = kasus.index.docs
    .filter((d) => d.status !== "gagal")
    .map((d) => ({
      id: d.id,
      sumber: sumberOf(d.kind),
      label: d.label,
      host: d.url ? hostOf(d.url) : "",
      kode: /^[CG]-/.test(d.id) ? d.id.split("-")[1] : undefined,
      teks: rata(
        [d.text, d.gambar?.teks ?? "", ...(raw.get(d.id) ?? [])].join("\n"),
      ),
      doc: d,
    }));
  for (const t of kasus.teksLain ?? [])
    dok.push({
      id: `isian:${t.label}`,
      sumber: "isian",
      label: t.label,
      host: "",
      teks: rata(t.text),
    });
  // Every address the evidence holds: the pages read (and the ones that
  // failed to open), the links and sources of the answers, the clinic's
  // site and its site map. One whose query names its page is held with
  // that query and without it: a report may cite the page with the same
  // query or none, never with another value.
  const alamat = new Set<string>();
  const tambah = (u: string | null | undefined) => {
    const a = alamatRata(u);
    if (a) alamat.add(a).add(tanpaKueri(a));
  };
  for (const d of kasus.index.docs) tambah(d.url);
  tambah(kasus.website);
  for (const u of kasus.alamatLain ?? []) tambah(u);
  for (const a of kasus.jawaban?.chatgpt ?? []) {
    if (!a.result) continue;
    answerText(a.result.markdown).urls.forEach(tambah);
    bareAddresses(a.result.markdown).forEach(tambah);
    for (const s of a.result.sources ?? []) tambah(s?.url);
  }
  for (const a of kasus.jawaban?.google ?? [])
    for (const i of a.result?.items ?? []) {
      if (i.type !== "ai_overview") continue;
      answerText(i.markdown).urls.forEach(tambah);
      bareAddresses(i.markdown).forEach(tambah);
      for (const r of (i.references as Array<{ url?: string }> | undefined) ??
        [])
        tambah(r?.url);
    }
  const profil = (s: Subjek | undefined) => {
    if (!s) return undefined;
    const i = kasus.profiles.findIndex((p) =>
      s.jenis === "sendiri"
        ? p.own
        : s.jenis === "merek"
          ? !p.own &&
            (p.name === s.nama ||
              brands.find((b) => b.nama === s.nama)?.re.test(p.name) === true)
          : false,
    );
    for (const b of brands) b.re.lastIndex = 0;
    return i >= 0 ? { id: `P-${i + 1}`, row: kasus.profiles[i] } : undefined;
  };
  return {
    kasus,
    own,
    ownHost,
    brands,
    hostWords,
    qText,
    named,
    baris,
    codes,
    fakta,
    hitungBentuk,
    dok,
    alamat,
    /** The sites of those addresses. */
    situsAlamat: new Set([...alamat].map((a) => a.split(/[/?]/)[0])),
    profil,
    rounds: Math.max(
      1,
      ...rows
        .filter((r) => r.kind === "chatgpt")
        .map((r) => Number(r.id.split("-")[2]) || 1),
    ),
  };
}

/** Every mention a sentence makes, with its place. */
function sebutan(p: Pembaca, s: string, quotes: Kutipan[]) {
  const masked = tanpaTandaKaki(tanpaKutipan(s, quotes));
  const engines: Sebutan<Engine>[] = [];
  for (const m of masked.matchAll(/ChatGPT/g))
    engines.push({
      nilai: "chatgpt",
      start: m.index!,
      end: m.index! + m[0].length,
    });
  for (const m of masked.matchAll(/Ringkasan AI(?: Google)?|AI Overview/g))
    engines.push({
      nilai: "google",
      start: m.index!,
      end: m.index! + m[0].length,
    });
  engines.sort((a, b) => a.start - b.start);
  const questions: Sebutan<string>[] = [];
  for (const q of quotes) {
    const code = p.qText.get(rata(q.teks).replace(/[?.!]$/, ""));
    if (code) questions.push({ nilai: code, start: q.start, end: q.end });
  }
  // A question written without quotation marks (a table row).
  const low = rata(masked);
  if (!questions.length)
    for (const [text, code] of p.qText)
      if (text.length >= 12 && low.includes(text)) {
        const at = masked.toLowerCase().indexOf(text.slice(0, 12));
        questions.push({
          nilai: code,
          start: Math.max(0, at),
          end: Math.max(0, at) + text.length,
        });
      }
  const kohort: Sebutan<Kohort>[] = [];
  for (const m of masked.matchAll(
    /tanpa nama|tidak menyebut nama|belum (?:punya|tahu) nama/gi,
  ))
    kohort.push({
      nilai: "tanpa_nama",
      start: m.index!,
      end: m.index! + m[0].length,
    });
  for (const m of masked.matchAll(
    /(?:yang )?(?:memuat|menyebut|menyertakan|dengan) nama|bernama|sudah tahu nama/gi,
  ))
    if (
      !kohort.some(
        (k) => k.start <= m.index! && k.end >= m.index! + m[0].length,
      )
    )
      kohort.push({
        nilai: "bernama",
        start: m.index!,
        end: m.index! + m[0].length,
      });
  kohort.sort((a, b) => a.start - b.start);
  const subjek: Sebutan<Subjek>[] = [];
  // Names are read from the sentence with its quotes: "Nirmala Dental" in
  // quotation marks is still the clinic, and tells the spelling counted.
  p.own.lastIndex = 0;
  for (const m of s.matchAll(p.own)) {
    const inQuote = quotes.find(
      (q) => q.start <= m.index! && q.end >= m.index! + m[0].length,
    );
    // A question that names the clinic is not a mention of the clinic.
    if (inQuote && questions.some((q) => q.start === inQuote.start)) continue;
    subjek.push({
      nilai: {
        jenis: "sendiri",
        ...(inQuote && rata(inQuote.teks) === rata(m[0])
          ? { bentuk: inQuote.teks }
          : {}),
      },
      start: m.index!,
      end: m.index! + m[0].length,
    });
  }
  for (const m of masked.matchAll(
    /\b(?:klinik|situs) Anda\b|\bkartu klinik Anda\b/gi,
  ))
    subjek.push({
      nilai: { jenis: "sendiri" },
      start: m.index!,
      end: m.index! + m[0].length,
    });
  for (const b of p.brands) {
    b.re.lastIndex = 0;
    for (const m of masked.matchAll(b.re))
      if (m[0])
        subjek.push({
          nilai: { jenis: "merek", nama: b.nama },
          start: m.index!,
          end: m.index! + m[0].length,
        });
    b.re.lastIndex = 0;
  }
  const hostSebut: Sebutan<string>[] = [];
  for (const m of masked.matchAll(/\p{L}[\p{L}\d-]{3,}/gu)) {
    const w = m[0].toLowerCase();
    const direct = p.hostWords.get(w);
    let hs = direct ?? [];
    if (!hs.length && w.length >= 4 && !GENERIK.has(w))
      hs = [...p.hostWords]
        .filter(([k]) => k.includes(w))
        .flatMap(([, v]) => v);
    const uniq = [...new Set(hs)];
    if (uniq.length === 1)
      hostSebut.push({
        nilai: uniq[0],
        start: m.index!,
        end: m.index! + m[0].length,
      });
  }
  subjek.sort((a, b) => a.start - b.start);
  return { masked, engines, questions, kohort, subjek, hostSebut };
}

const CUE: Array<[Ukuran, RegExp]> = [
  [
    "tanpa_situs",
    /tidak mengutip situs apa ?pun|tanpa (?:kutipan|mengutip) situs/gi,
  ],
  ["kartu", /\bkartu\b/gi],
  ["peta", /\bpeta\b/gi],
  ["muncul", /Ringkasan AI(?: Google)? (?:muncul|tampil)(?= di)/g],
  // "x dari y kali Ringkasan AI Google muncul" is a unit, not a verb.

  ["pertama", /urutan pertama|disebut pertama|paling awal|paling atas/gi],
  [
    "situs",
    /\b(?:mengutip|dikutip|kutipan situs)\w*|\bmerujuk\b|\bmenautkan\b|\bsebagai sumber\b/gi,
  ],
  [
    "sebut",
    /\b(?:meny|dis)ebut\w*|\bmuncul\b|\bhadir\b|\b(?:me|di)rekomendasikan\b|\bmemunculkan\b|\bmenaruh\b|\bmenulis\b|\bditulis\b/gi,
  ],
];

function isyarat(text: string): Sebutan<Ukuran>[] {
  const masked = text.replace(
    /kali\s+(?:Ringkasan AI(?: Google)?\s+)?(?:muncul|tampil)/g,
    (m) => " ".repeat(m.length),
  );
  const out: Sebutan<Ukuran>[] = [];
  for (const [u, re] of CUE)
    for (const m of masked.matchAll(re)) {
      const start = m.index!;
      const end = start + m[0].length;
      // A stronger cue already covers this place ("urutan pertama" beats
      // "menaruh").
      if (out.some((o) => o.start <= start && o.end >= end)) continue;
      out.push({ nilai: u, start, end });
    }
  return out.sort((a, b) => a.start - b.start);
}

const samaXY = (
  f: { x: number; y: number } | undefined,
  x: number,
  y: number,
) => !!f && f.x === x && f.y === y;

const kelasKunci = (kunci: string): Ukuran | undefined => {
  const tail = kunci.split(".").slice(2).join(".");
  if (/^(sendiri|merek:)/.test(tail)) return "sebut";
  if (/^situs:/.test(tail)) return "situs";
  if (/^pertama:/.test(tail)) return "pertama";
  if (/^kartu_sendiri/.test(tail)) return "kartu";
  if (/^peta/.test(tail)) return "peta";
  if (/^muncul/.test(tail)) return "muncul";
  if (/^tanpa_situs/.test(tail)) return "tanpa_situs";
  if (/^pertanyaan_sendiri/.test(tail)) return "pertanyaan";
  return undefined;
};

type SumberDisebut = {
  /** Every kind of source named before the place. */
  set: Set<Sumber>;
  /** The clinic's own site is the page named. */
  sendiri: boolean;
  /** The sentence sets a source aside ("di luar situs Anda"): what the
   * sentences before it named no longer holds here. */
  kecuali: boolean;
};

/**
 * The sources a sentence names for a quote or a value at `at`. A sentence
 * such as "ChatGPT mengutip halaman X, yang menulis …" names two: the
 * quote may stand in either, and it is flagged only when it stands in
 * neither. A source the sentence sets aside ("di luar situs Anda") is not
 * named.
 */
function sumberDi(
  masked: string,
  at: number,
  engines: Sebutan<Engine>[],
  from = 0,
): SumberDisebut {
  const head = masked.slice(from, at);
  const set = new Set<Sumber>();
  let sendiri = false;
  let lain = false;
  let kecuali = false;
  for (const e of engines) if (e.start >= from && e.end <= at) set.add(e.nilai);
  // "jawaban AI", "AI menulis": either engine.
  if (/\bAI\b(?! Google| Overview)/.test(head.replace(/Ringkasan AI/g, ""))) {
    set.add("chatgpt");
    set.add("google");
  }
  if (/profil Google|nama profil/i.test(head)) set.add("profil");
  for (const m of head.matchAll(
    /situs (?:Anda|resmi)|beranda|kaki halaman|halaman|artikel|direktori|\bblog\b|\bsitus\b|\blaman\b/gi,
  )) {
    const before = head.slice(Math.max(0, m.index! - 14), m.index!);
    if (/(?:luar|bukan(?: dari)?|selain|tanpa)\s+$/i.test(before)) {
      kecuali = true;
      continue;
    }
    set.add("halaman");
    const own =
      /Anda|beranda|kaki halaman/i.test(m[0]) ||
      (/^(?: [\p{L}-]+){0,4} (?:di situs Anda|Anda)\b/u.test(
        head.slice(m.index! + m[0].length),
      ) &&
        !/^(?: [\p{L}-]+){0,4} (?:yang|tidak|bukan)\b/u.test(
          head.slice(m.index! + m[0].length),
        ));
    if (own) sendiri = true;
    else lain = true;
  }
  if (/pengelola (?:klinik )?(?:bertanya|menulis)|formulir/i.test(head))
    set.add("isian");
  return { set, sendiri: sendiri && !lain, kecuali };
}

export function cekFakta(input: {
  laporan: string;
  kasus: KasusCek;
  catatan?: CatatanSumber[];
}): HasilCek {
  const p = siapkan(input.kasus);
  const catatan = (input.catatan ?? [])
    .map((c) => ({ ...c, rata: rata(c.kalimat) }))
    .filter((c) => c.rata && c.kunci.trim());
  const tanda: Tanda[] = [];
  const takTercek: TakTercek[] = [];
  const ketiadaanTakTercek: TakTercek[] = [];
  const ringkas: HasilCek["ringkas"] = {
    kalimat: 0,
    hitungan: 0,
    hitunganLewatCatatan: 0,
    hitunganCocok: 0,
    kutipan: 0,
    kutipanCocok: 0,
    nilai: 0,
    nilaiCocok: 0,
    ketiadaan: 0,
    alamat: 0,
    alamatCocok: 0,
  };
  const sentences = kalimatLaporan(input.laporan);
  /** Context carried inside a paragraph or a bullet; `induk` is what a
   * sub-bullet inherits; `bagian` the last question of the section. */
  let bawa: Konteks = {};
  let induk: Konteks = {};
  let bagian: { judul: string; kode?: string } = { judul: "" };
  let barisLalu = 0;

  for (const k of sentences) {
    ringkas.kalimat += 1;
    if (k.judul !== bagian.judul) bagian = { judul: k.judul };
    if (k.awalBlok) bawa = {};
    else if (k.dalam > 0 && k.baris !== barisLalu) bawa = { ...induk };
    barisLalu = k.baris;
    const s = k.teks;
    const quotes = kutipanDi(s);
    const sb = sebutan(p, s, quotes);
    const { masked } = sb;
    const cues = isyarat(masked);
    const flag = (jenis: JenisTanda, alasan: string) =>
      tanda.push({ jenis, baris: k.baris, kalimat: s, alasan });
    const tak: string[] = [];
    /** Digits of the sentence a check has read. */
    const terbaca: Array<[number, number]> = [];
    const anafora =
      /pertanyaan (?:yang sama|itu|tersebut|ini)|jawaban (?:yang sama|itu|tersebut)/i.test(
        masked,
      );

    // ---- Counts "x dari y" -------------------------------------------
    const counts = k.tabel
      ? []
      : [...masked.matchAll(/(?<![\d.,/])(\d+)\s+dari\s+(\d+)(?![.,]?\d)/g)]
          .filter((m) => {
            const before = masked.slice(Math.max(0, m.index! - 12), m.index!);
            const after = masked.slice(m.index! + m[0].length).trimStart();
            // A rating ("rating 5 dari 5", "4 dari 5 bintang").
            return (
              !/rating\W*$/i.test(before) && !/^(bintang|ulasan)/i.test(after)
            );
          })
          .map((m) => ({
            x: Number(m[1]),
            y: Number(m[2]),
            start: m.index!,
            end: m.index! + m[0].length,
            teks: m[0],
          }));
    const used = new Set<object>();
    let prev: Konteks = {};
    const inSentence: Konteks = {};
    counts.forEach((c, i) => {
      ringkas.hitungan += 1;
      terbaca.push([c.start, c.end]);
      const headFrom = i === 0 ? 0 : counts[i - 1].end;
      const tailTo =
        i === counts.length - 1 ? masked.length : counts[i + 1].start;
      const tailText = masked.slice(c.end, tailTo);
      const comma = tailText.search(/[,;]|\sdan\s(?=[\p{Lu}"“])/u);
      const tailEnd = c.end + (comma >= 0 ? comma : tailText.length);
      const pick = <T>(
        list: Sebutan<T>[],
      ): { v?: T; dari: "kalimat" | "bawaan" | "" } => {
        const head = list.filter(
          (m) => m.start >= headFrom && m.end <= c.start && !used.has(m),
        );
        if (head.length)
          return { v: head[head.length - 1].nilai, dari: "kalimat" };
        const tail = list.find(
          (m) => m.start >= c.end && m.end <= tailEnd && !used.has(m),
        );
        if (tail) {
          used.add(tail);
          return { v: tail.nilai, dari: "kalimat" };
        }
        return { dari: "" };
      };
      const unit = /^\s*(?:kali\s+)?(\p{L}+)/u
        .exec(tailText)?.[1]
        ?.toLowerCase();
      if (
        unit &&
        /^(klinik|nama|halaman|butir|dokter|mitra|cabang|layanan|hari|orang|kata|merek|situs)$/.test(
          unit,
        )
      ) {
        tak.push(`hitungan "${c.teks}" bukan hitungan jawaban atau pertanyaan`);
        return;
      }
      const e = pick(sb.engines);
      // A question right after the count ("5 dari 5 jawaban "…"") is the
      // count's own, whatever stands before it.
      const qNext = sb.questions.find(
        (m) => m.start >= c.end && m.start - c.end <= 32 && !used.has(m),
      );
      if (qNext) used.add(qNext);
      const q = qNext
        ? { v: qNext.nilai, dari: "kalimat" as const }
        : pick(sb.questions);
      const ko = pick(sb.kohort);
      const cueHead = cues.filter(
        (m) => m.start >= headFrom && m.end <= c.start,
      );
      const cueTail = cues.find((m) => m.start >= c.end && m.end <= tailEnd);
      let ukuran: Ukuran | undefined =
        cueHead.length > 0
          ? // The strongest cue of the clause, not merely the last.
            (
              cueHead.find((m) => m.nilai !== "sebut") ??
              cueHead[cueHead.length - 1]
            ).nilai
          : cueTail?.nilai;
      if (
        /^\s*kali peta/i.test(tailText) ||
        /^\s*kali peta/i.test(masked.slice(c.end))
      )
        ukuran = "peta";
      if (unit === "pertanyaan" && ukuran !== "situs") ukuran = "pertanyaan";
      let ukuranDari: "kalimat" | "bawaan" | "" = ukuran ? "kalimat" : "";
      const subjHead = sb.subjek.filter(
        (m) => m.start >= headFrom && m.end <= c.start,
      );
      const hostHead = sb.hostSebut.filter(
        (m) => m.start >= headFrom && m.end <= c.start,
      );
      let subjek: Subjek | undefined = subjHead.length
        ? subjHead[subjHead.length - 1].nilai
        : undefined;
      // The clinic named with a spelling in quotation marks anywhere in
      // the clause keeps that spelling.
      const bentuk = subjHead
        .map((m) => m.nilai)
        .find((v) => v.jenis === "sendiri" && v.bentuk);
      if (subjek?.jenis === "sendiri" && bentuk) subjek = bentuk;
      let subjekDari: "kalimat" | "bawaan" | "" = subjek ? "kalimat" : "";
      const sameSubj = (a: Subjek, b: Subjek) =>
        a.jenis === b.jenis &&
        (a.jenis !== "merek" || a.nama === (b as { nama: string }).nama);
      const subjekLain = subjHead
        .map((m) => m.nilai)
        .filter((v, n, all) => all.findIndex((o) => sameSubj(o, v)) === n)
        .filter((v) => !subjek || !sameSubj(v, subjek));
      let engine = e.v;
      let engineDari = e.dari;
      let kode = q.v;
      let kodeDari = q.v ? q.dari : ko.v ? ko.dari : "";
      let kohort = ko.v;
      // Inherit, first from the sentence's earlier counts and mentions,
      // then from the sentences before it in the block.
      const inherit = <K extends keyof Konteks>(
        key: K,
      ): Konteks[K] | undefined => prev[key] ?? inSentence[key];
      if (!engine && inherit("engine")) {
        engine = inherit("engine");
        engineDari = "kalimat";
      }
      if (!engine && i === 0 && sb.engines.length) {
        engine = sb.engines[0].nilai;
        engineDari = "kalimat";
      }
      if (!engine && bawa.engine) {
        engine = bawa.engine;
        engineDari = "bawaan";
      }
      if (!kode && !kohort) {
        if (inherit("kode") || inherit("kohort")) {
          kode = inherit("kode");
          kohort = inherit("kohort");
          kodeDari = "kalimat";
        } else if (bawa.kode || bawa.kohort) {
          kode = bawa.kode;
          kohort = bawa.kohort;
          kodeDari = "bawaan";
        } else if (anafora && bagian.kode) {
          kode = bagian.kode;
          kodeDari = "bawaan";
        }
      }
      if (!ukuran) {
        ukuran = inherit("ukuran") ?? bawa.ukuran;
        ukuranDari = inherit("ukuran") ? "kalimat" : ukuran ? "bawaan" : "";
      }
      if (!subjek) {
        subjek = inherit("subjek") ?? bawa.subjek;
        subjekDari = inherit("subjek") ? "kalimat" : subjek ? "bawaan" : "";
      }
      // "Kartu", "peta" and the questions count are about this clinic.
      if (
        !subjek &&
        (ukuran === "kartu" || ukuran === "peta" || ukuran === "pertanyaan")
      )
        subjek = { jenis: "sendiri" };
      if (ukuran === "peta" || ukuran === "muncul") engine = "google";
      if (
        ukuran === "kartu" ||
        ukuran === "tanpa_situs" ||
        ukuran === "pertama"
      ) {
        engine = "chatgpt";
        engineDari = "kalimat";
      }
      // "x dari y jawaban" with no engine named: an answer is ChatGPT's,
      // "kali muncul" is the AI Overview's (a weak reading, never firm).
      if (!engine && unit === "jawaban") {
        engine = "chatgpt";
        engineDari = "bawaan";
      }
      if (!engine && /^\s*kali\s+(?:Ringkasan|muncul)/i.test(tailText)) {
        engine = "google";
        engineDari = "bawaan";
      }
      if (ukuran === "pertanyaan" && !sb.subjek.length && !bawa.subjek)
        return void tak.push(
          `hitungan "${c.teks}": hitungan pertanyaan tanpa nama klinik atau merek`,
        );
      prev = { engine, kode, kohort, subjek, ukuran };
      Object.assign(inSentence, prev);

      // 1. A source note that holds this count and matches the sentence.
      const sRata = rata(s);
      const words = (t: string) => t.match(/[\p{L}\d]+/gu) ?? [];
      const note = catatan
        .filter((n) => n.rata.includes(`${c.x} dari ${c.y}`))
        .map((n) => {
          const w = words(n.rata);
          const have = new Set(words(sRata));
          const share =
            w.filter((x) => have.has(x)).length / Math.max(1, w.length);
          return { n, share: sRata.includes(n.rata) ? 1 : share };
        })
        .filter((x) => x.share >= 0.7)
        .sort((a, b) => b.share - a.share)[0]?.n;
      if (note) {
        ringkas.hitunganLewatCatatan += 1;
        const kunci = note.kunci.trim();
        const [ne, ns, ...rest] = kunci.split(".");
        const f =
          lookupFact(p.kasus.book, kunci) ??
          (ne === "chatgpt" || ne === "google"
            ? p.fakta(ne, ns, rest.join("."))
            : undefined);
        if (!f) {
          flag(
            "hitungan-nilai",
            `Catatan sumber menunjuk kunci "${kunci}" untuk "${c.teks}", tetapi kunci itu tidak ada di buku fakta.`,
          );
          return;
        }
        if (!samaXY(f, c.x, c.y)) {
          flag(
            "hitungan-nilai",
            `Kalimat menulis ${c.teks}; buku fakta untuk ${kunci} mencatat ${f.x} dari ${f.y}.`,
          );
          return;
        }
        const kelas = kelasKunci(kunci);
        if (
          kelas &&
          ukuran &&
          ukuranDari === "kalimat" &&
          kelas !== ukuran &&
          !(kelas === "sebut" && ukuran === "pertanyaan")
        ) {
          flag(
            "hitungan-ukuran",
            `Angka ${c.teks} cocok dengan ${kunci} (${UKURAN_KATA[kelas]}), tetapi kalimat menulisnya sebagai ${UKURAN_KATA[ukuran]}.`,
          );
          return;
        }
        ringkas.hitunganCocok += 1;
        return;
      }

      // 2. The context mapping.
      if (!engine)
        return void tak.push(`hitungan "${c.teks}": mesin tidak disebut`);
      // "Rp349.000 disebut di 4 dari 5 jawaban": answers that name a
      // price, counted by value (`harga:` facts, one question only).
      const hargaHead = readNumbers("", masked.slice(headFrom, c.start)).filter(
        (m) => m.kind === "harga" && !m.range && !m.words && !m.approx,
      );
      if (hargaHead.length && !subjHead.length) {
        const f =
          hargaHead.length === 1 && kode
            ? lookupFact(
                p.kasus.book,
                `${engine}.${kode}.harga:${hargaHead[0].low}`,
              )
            : undefined;
        if (!f || f.uncertain?.length || f.approx?.length || f.unread?.length)
          return void tak.push(
            `hitungan "${c.teks}": jumlah jawaban yang memuat harga tidak bisa dipastikan kode`,
          );
        if (samaXY(f, c.x, c.y)) {
          ringkas.hitunganCocok += 1;
          return;
        }
        if (kodeDari !== "kalimat" && !(k.dalam > 0 || !k.awalBlok))
          return void tak.push(
            `hitungan "${c.teks}": pemetaan lewat konteks tidak pasti`,
          );
        flag(
          "hitungan-nilai",
          `Kalimat menulis ${c.teks} jawaban memuat ${hargaHead[0].text.trim()} (${MESIN[engine]}); kode menghitung ${f.x} dari ${f.y}.`,
        );
        return;
      }
      if (!ukuran)
        return void tak.push(`hitungan "${c.teks}": yang dihitung tidak jelas`);
      const scopes: string[] = [];
      if (kode) scopes.push(kode);
      if (kohort) scopes.push(kohort);
      if (!scopes.length) {
        // The denominator names one cohort only.
        const fit = (["tanpa_nama", "bernama"] as Kohort[]).filter(
          (kk) =>
            p.fakta(engine!, kk, ukuran === "peta" ? "peta_sendiri" : "sendiri")
              ?.y === c.y,
        );
        if (fit.length === 1 && c.y > p.rounds) {
          scopes.push(fit[0]);
          kodeDari = "kalimat";
        } else
          return void tak.push(
            `hitungan "${c.teks}": pertanyaan atau kelompok pertanyaan tidak disebut`,
          );
      }
      {
        const base = (sc: string) =>
          p.fakta(engine!, sc, ukuran === "peta" ? "peta_sendiri" : "sendiri")
            ?.y;
        if (
          ukuran !== "pertanyaan" &&
          ukuran !== "muncul" &&
          !scopes.some((sc) => base(sc) === c.y)
        ) {
          const fit = (["tanpa_nama", "bernama"] as Kohort[]).filter(
            (kk) => base(kk) === c.y,
          );
          if (fit.length === 1 && c.y > p.rounds && !scopes.includes(fit[0])) {
            scopes.length = 0;
            scopes.push(fit[0]);
            kodeDari = "bawaan";
          }
        }
      }
      type Calon = { f: { x: number; y: number }; nama: string; scope: string };
      const terima: Calon[] = [];
      const lain: Calon[] = [];
      let dikenal = true;
      for (const scope of scopes) {
        const add = (name: string, to: Calon[], nama: string) => {
          const f = p.fakta(engine!, scope, name);
          if (f) to.push({ f, nama, scope });
        };
        const ownAlt = (bentuk: string, to: Calon[]) => {
          const h = p.hitungBentuk(engine!, scope, bentuk);
          if (!h) return;
          to.push({
            f:
              ukuran === "pertanyaan"
                ? { x: h.q, y: h.nq }
                : { x: h.x, y: h.y },
            nama: `nama "${bentuk}" di teks jawaban`,
            scope,
          });
        };
        const hostOfBrand = (nama: string) => {
          const tokens = (nama.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter(
            (t) => !GENERIK.has(t),
          );
          const hs = [
            ...new Set(
              tokens.flatMap((t) =>
                [...p.hostWords]
                  .filter(([w]) => w === t || w.includes(t))
                  .flatMap(([, v]) => v),
              ),
            ),
          ];
          return hs.length === 1 ? hs[0] : undefined;
        };
        if (ukuran === "sebut" || ukuran === "pertanyaan") {
          const name =
            ukuran === "pertanyaan" ? "pertanyaan_sendiri" : "sendiri";
          if (!subjek) dikenal = false;
          else if (subjek.jenis === "sendiri") {
            add(name, terima, UKURAN_KATA[ukuran]);
            ownAlt(p.kasus.clinic, terima);
            if (subjek.bentuk) ownAlt(subjek.bentuk, terima);
            add(`situs:${p.ownHost}`, lain, "situs klinik dikutip");
            if (engine === "chatgpt") {
              add("kartu_sendiri", lain, "kartu klinik");
              add("pertama:sendiri", lain, "klinik disebut pertama");
            }
            add("label_tautan", lain, "nama hanya di label tautan");
          } else if (subjek.jenis === "merek") {
            if (ukuran === "pertanyaan") {
              const f = p.fakta(engine!, scope, `merek:${subjek.nama}`);
              if (f)
                terima.push({
                  f: {
                    x: new Set(f.ids.map((id) => id.split("-")[1])).size,
                    y: p.codes(scope).length,
                  },
                  nama: "pertanyaan yang memunculkan merek",
                  scope,
                });
            } else add(`merek:${subjek.nama}`, terima, "merek disebut");
            if (engine === "chatgpt")
              add(`pertama:${subjek.nama}`, lain, "merek disebut pertama");
            const h = hostOfBrand(subjek.nama);
            if (h) add(`situs:${h}`, lain, `situs ${h} dikutip`);
          } else dikenal = false;
        } else if (ukuran === "pertama") {
          if (engine !== "chatgpt" || !subjek || subjek.jenis === "host")
            dikenal = false;
          else {
            const n = subjek.jenis === "sendiri" ? "sendiri" : subjek.nama;
            add(`pertama:${n}`, terima, "disebut pertama");
            add(
              subjek.jenis === "sendiri" ? "sendiri" : `merek:${n}`,
              lain,
              "nama disebut",
            );
          }
        } else if (ukuran === "kartu") {
          add("kartu_sendiri", terima, "kartu klinik");
          add("sendiri", lain, "nama disebut di teks jawaban");
        } else if (ukuran === "peta" && subjek && subjek.jenis !== "sendiri") {
          dikenal = false;
        } else if (ukuran === "peta") {
          add("peta_sendiri", terima, "klinik di peta Google");
          add("peta", terima, "peta Google tampil");
        } else if (ukuran === "muncul") {
          add("muncul", terima, "Ringkasan AI Google muncul");
        } else if (ukuran === "tanpa_situs") {
          add("tanpa_situs", terima, "jawaban tanpa kutipan situs");
        } else if (ukuran === "situs") {
          const host =
            hostHead.length > 0
              ? hostHead[hostHead.length - 1].nilai
              : subjek?.jenis === "sendiri"
                ? p.ownHost
                : subjek?.jenis === "merek"
                  ? hostOfBrand(subjek.nama)
                  : subjek?.jenis === "host"
                    ? subjek.host
                    : undefined;
          if (!host) dikenal = false;
          else {
            add(`situs:${host}`, terima, `situs ${host} dikutip`);
            if (host === p.ownHost) add("sendiri", lain, "nama klinik disebut");
            const b = p.brands.find((x) => hostOfBrand(x.nama) === host);
            if (b) add(`merek:${b.nama}`, lain, `merek ${b.nama} disebut`);
            prev.subjek = { jenis: "host", host };
            inSentence.subjek = prev.subjek;
          }
        }
      }
      // Another name in the same clause may be the one counted: its fact
      // is accepted too, so a sentence is never flagged on a guess.
      for (const scope of scopes)
        for (const o of subjekLain) {
          const name =
            o.jenis === "sendiri"
              ? "sendiri"
              : o.jenis === "merek"
                ? `merek:${o.nama}`
                : "";
          const f = name ? p.fakta(engine!, scope, name) : undefined;
          if (f) terima.push({ f, nama: "nama lain di kalimat", scope });
        }
      if (!dikenal || !terima.length)
        return void tak.push(
          `hitungan "${c.teks}": nama atau situs yang dihitung tidak dikenali`,
        );
      if (terima.some((t) => samaXY(t.f, c.x, c.y))) {
        ringkas.hitunganCocok += 1;
        return;
      }
      // A denominator no fact of this scope has ("7 dari 9 jawaban itu",
      // two questions added up) counts something the fact book does not.
      if (
        ![...terima, ...lain].some((t) => t.f.y === c.y) &&
        !(q.v && q.dari === "kalimat" && c.y <= p.rounds)
      )
        return void tak.push(
          `hitungan "${c.teks}": penyebutnya bukan penyebut buku fakta untuk lingkup ini`,
        );
      const firm =
        engineDari === "kalimat" &&
        kodeDari === "kalimat" &&
        ukuranDari === "kalimat" &&
        subjekDari !== "bawaan";
      const near = k.dalam > 0 || !k.awalBlok;
      const wrongMeasure = lain.find((t) => samaXY(t.f, c.x, c.y));
      const scopeName = (sc: string) =>
        sc === "tanpa_nama"
          ? "pertanyaan tanpa nama"
          : sc === "bernama"
            ? "pertanyaan bernama"
            : `"${p.kasus.questions.find((qq) => qq.code === sc)?.text ?? sc}"`;
      // A mapping that leans on carried context is flagged only when the
      // carrying sentence is next to it in the same block.
      if (!firm && !near)
        return void tak.push(
          `hitungan "${c.teks}": pemetaan lewat konteks tidak pasti`,
        );
      const best = terima.find((t) => t.f.y === c.y) ?? terima[0];
      if (wrongMeasure)
        flag(
          "hitungan-ukuran",
          `Kalimat menulis ${c.teks} sebagai ${UKURAN_KATA[ukuran]} (${MESIN[engine]}, ${scopeName(best.scope)}), tetapi buku fakta mencatat ${best.f.x} dari ${best.f.y} untuk itu. Angka ${c.teks} cocok dengan ukuran lain: ${wrongMeasure.nama}.`,
        );
      else
        flag(
          "hitungan-nilai",
          `Kalimat menulis ${c.teks} untuk ${best.nama} (${MESIN[engine]}, ${scopeName(best.scope)}); buku fakta mencatat ${best.f.x} dari ${best.f.y}.`,
        );
    });

    // ---- Table rows ---------------------------------------------------
    if (k.tabel) cekTabel(p, k, flag, tak, ringkas, terbaca);

    // What later sentences of the block inherit.
    const lastEngine = sb.engines[sb.engines.length - 1]?.nilai;
    const lastQ = sb.questions[sb.questions.length - 1]?.nilai;
    const src = sumberDi(masked, masked.length, sb.engines);
    const srcList = [...src.set];
    const next: Konteks = {
      engine: prev.engine ?? lastEngine ?? bawa.engine,
      kode: prev.kode ?? lastQ ?? (sb.kohort.length ? undefined : bawa.kode),
      kohort:
        prev.kohort ??
        sb.kohort[sb.kohort.length - 1]?.nilai ??
        (lastQ ? undefined : bawa.kohort),
      subjek:
        prev.subjek ?? sb.subjek[sb.subjek.length - 1]?.nilai ?? bawa.subjek,
      ukuran: prev.ukuran ?? cues[cues.length - 1]?.nilai ?? bawa.ukuran,
      sumber: srcList.length ? srcList : bawa.sumber,
      sumberSendiri: srcList.length ? src.sendiri : bawa.sumberSendiri,
    };
    if (lastQ) bagian.kode = lastQ;

    // ---- Quotes -------------------------------------------------------
    if (!k.tabel)
      quotes.forEach((q, qi) => {
        const r = rata(q.teks).replace(/[.,;:!?]+$/, "");
        const isQuestion = sb.questions.some((x) => x.start === q.start);
        if (isQuestion || k.nasihat) return;
        const hasDigit = /\d/.test(r);
        if (r.length < 16 && !(hasDigit && r.length >= 4)) return;
        // A name in quotation marks is a spelling, not a quote.
        p.own.lastIndex = 0;
        if (r.length < 40 && rata(q.teks.replace(p.own, "")).length < 4) return;
        ringkas.kutipan += 1;
        const parts = r
          .split(/\[?(?:\.{3}|…)\]?/)
          .map((x) => x.replace(/^[\s.,;:!?]+|[\s.,;:!?]+$/g, ""))
          .filter((x) => x.length >= 6);
        if (!parts.length) return;
        const found = p.dok.filter((d) =>
          parts.every((x) => d.teks.includes(x)),
        );
        if (!found.length) {
          flag(
            "kutipan-tidak-ada",
            `Kutipan "${q.teks.slice(0, 120)}" tidak ditemukan di bukti (jawaban, halaman, atau profil).`,
          );
          return;
        }
        // "… "Rp 4.8–7.8 jt" di CariBisnis": the site named right after
        // the quote is its source.
        const sesudah = sb.hostSebut.find(
          (m) => m.start >= q.end && m.start - q.end <= 24,
        );
        if (sesudah && found.some((d) => d.host === sesudah.nilai)) {
          ringkas.kutipanCocok += 1;
          return;
        }
        const from = qi === 0 ? 0 : quotes[qi - 1].end;
        let named = sumberDi(masked, q.start, sb.engines, from);
        if (!named.set.size) named = sumberDi(masked, q.start, sb.engines);
        let sumber = [...named.set];
        let sendiri = named.sendiri;
        if (!sumber.length && bawa.sumber) {
          sumber = bawa.sumber;
          sendiri = !!bawa.sumberSendiri;
        }
        // No source named, or a profile (its name also stands on the map
        // and on ChatGPT's cards): being in the evidence is enough.
        if (!sumber.length || sumber.includes("profil")) {
          ringkas.kutipanCocok += 1;
          return;
        }
        const ofKind = found.filter((d) => sumber.includes(d.sumber));
        const where = (ds: typeof found) =>
          [...new Set(ds.map((d) => d.label))].slice(0, 3).join("; ");
        const disebut = sumber.map((x) => NAMA_SUMBER[x]).join(" atau ");
        if (!ofKind.length) {
          // The owner's own words quoted from the intake are theirs
          // whatever the sentence leans on.
          if (found.some((d) => d.sumber === "isian")) {
            ringkas.kutipanCocok += 1;
            return;
          }
          flag(
            "kutipan-sumber-lain",
            `Kalimat menyebut ${disebut} sebagai sumber kutipan "${q.teks.slice(0, 80)}", tetapi kutipan itu hanya ditemukan di: ${where(found)}.`,
          );
          return;
        }
        if (
          sumber.length === 1 &&
          sumber[0] === "halaman" &&
          sendiri &&
          !ofKind.some((d) => d.host === p.ownHost)
        ) {
          flag(
            "kutipan-sumber-lain",
            `Kalimat menyebut situs klinik sebagai sumber kutipan "${q.teks.slice(0, 80)}", tetapi kutipan itu hanya ditemukan di: ${where(ofKind)}.`,
          );
          return;
        }
        // The question named in the same sentence, for an AI answer.
        const inQ = sb.questions.filter((x) => x.start !== q.start);
        if (
          sumber.every((x) => x === "chatgpt" || x === "google") &&
          inQ.length === 1 &&
          !ofKind.some((d) => d.kode === inQ[0].nilai)
        ) {
          flag(
            "kutipan-sumber-lain",
            `Kalimat menyebut ${disebut} untuk "${p.kasus.questions.find((x) => x.code === inQ[0].nilai)?.text}", tetapi kutipan "${q.teks.slice(0, 80)}" hanya ditemukan di: ${where(ofKind)}.`,
          );
          return;
        }
        ringkas.kutipanCocok += 1;
      });

    // ---- Prices, ratings, review counts, hours outside quotes ---------
    if (!k.tabel && !k.nasihat) {
      const cekNilai = (
        at: number,
        end: number,
        tulis: string,
        ada: (d: (typeof p.dok)[number]) => boolean,
      ) => {
        if (terbaca.some(([a, b]) => at < b && end > a)) return;
        ringkas.nilai += 1;
        terbaca.push([at, end]);
        // A source named anywhere in the sentence may be the one that
        // says the value ("…Rp700.000, harga tertinggi di tabel ChatGPT",
        // "19.282 ulasan di profil Google FDC").
        const here = sumberDi(masked, masked.length, sb.engines);
        let sumber = [...here.set];
        let sendiri = here.sendiri;
        if (!sumber.length && bawa.sumber && !here.kecuali) {
          sumber = bawa.sumber;
          sendiri = !!bawa.sumberSendiri;
        }
        const all = p.dok.filter(ada);
        const where = [...new Set(all.map((d) => d.label))]
          .slice(0, 3)
          .join("; ");
        // A profile named by the sentence: the profile record must be read.
        if (sumber.includes("profil")) {
          const subj =
            [...sb.subjek].reverse().find((m) => m.start < at)?.nilai ??
            bawa.subjek;
          const pr = p.profil(subj);
          if (pr && !pr.row.profile) {
            flag(
              "profil",
              `Kalimat menulis ${tulis} dari profil Google ${pr.row.name}, tetapi profil itu gagal diambil (tidak ada isinya di catatan).`,
            );
            return;
          }
          if (pr && sumber.length === 1) {
            if (all.some((d) => d.id === pr.id)) ringkas.nilaiCocok += 1;
            else
              flag(
                "nilai-tidak-ada",
                `${tulis} tidak ada di profil Google ${pr.row.name} yang tersimpan${all.length ? ` (ada di: ${where})` : ""}.`,
              );
            return;
          }
        }
        if (!all.length) {
          flag(
            "nilai-tidak-ada",
            `${tulis} tidak ditemukan di bukti mana pun (jawaban, halaman, atau profil).`,
          );
          return;
        }
        if (!sumber.length) {
          ringkas.nilaiCocok += 1;
          return;
        }
        let pool = all.filter((d) => sumber.includes(d.sumber));
        if (sumber.length === 1 && sumber[0] === "halaman" && sendiri)
          pool = pool.filter((d) => d.host === p.ownHost);
        if (pool.length) {
          ringkas.nilaiCocok += 1;
          return;
        }
        // A page of another site that is not among the pages kept cannot
        // be checked: listed, never flagged.
        if (sumber.length === 1 && sumber[0] === "halaman" && !sendiri) {
          const hosts = new Set(sb.hostSebut.map((m) => m.nilai));
          const held = p.dok.some(
            (d) =>
              d.sumber === "halaman" &&
              d.host !== p.ownHost &&
              (!hosts.size || hosts.has(d.host)),
          );
          if (!held) {
            ringkas.nilai -= 1;
            tak.push(
              `${tulis}: halaman yang disebut tidak ada di halaman yang kami simpan`,
            );
            return;
          }
        }
        flag(
          "nilai-tidak-ada",
          `${tulis} tidak ada di ${sumber.map((x) => NAMA_SUMBER[x]).join(" atau ")}${sendiri ? " (situs klinik)" : ""} yang kami simpan; angka itu hanya ada di: ${where}.`,
        );
      };
      const nums = readNumbers("", masked);
      for (const m of nums) {
        if (
          m.kind === "harga" ||
          (m.kind === "ambigu" && m.could?.includes("harga"))
        ) {
          if (m.words || m.approx) continue;
          for (const v of m.range ? [m.low, m.high] : [m.low])
            cekNilai(
              m.start,
              m.end,
              `Harga ${m.text.trim()}`,
              (d) =>
                (d.doc
                  ? [...d.doc.numbers, ...(d.doc.gambar?.numbers ?? [])]
                  : []
                ).some(
                  (n) =>
                    namesValue(n, "harga", v) ||
                    approxCovers(n, v) ||
                    wordsCover(n, v) ||
                    (n.kind === "harga" &&
                      n.range &&
                      v >= n.low &&
                      v <= n.high &&
                      false),
                ) || adaAngka(d.teks, v),
            );
        } else if (m.kind === "rating") {
          cekNilai(
            m.start,
            m.end,
            `Rating ${m.text.trim()}`,
            (d) =>
              (d.doc?.numbers ?? []).some((n) =>
                namesValue(n, "rating", m.low),
              ) || adaDesimal(d.teks, m.low),
          );
        }
      }
      for (const m of masked.matchAll(
        /(?<![\d.,])(\d{1,3}(?:[.,]\d{3})*|\d+)\s+ulasan\b/g,
      )) {
        const n = Number(m[1].replace(/[.,]/g, ""));
        if (!Number.isFinite(n) || n < 10) continue;
        cekNilai(
          m.index!,
          m.index! + m[1].length,
          `Jumlah ulasan ${m[1]}`,
          (d) => adaAngka(d.teks, n),
        );
      }
      if (/jumlah ulasan/i.test(masked))
        for (const sj of sb.subjek) {
          const m = /^[\s:]*(\d{1,3}(?:[.,]\d{3})*|\d+)(?![.,]?\d)/.exec(
            masked.slice(sj.end),
          );
          if (!m) continue;
          const n = Number(m[1].replace(/[.,]/g, ""));
          const at = sj.end + m[0].length - m[1].length;
          if (n >= 10)
            cekNilai(at, at + m[1].length, `Jumlah ulasan ${m[1]}`, (d) =>
              adaAngka(d.teks, n),
            );
        }
      for (const m of masked.matchAll(
        /(?<![\d.,Rp])\b([01]?\d|2[0-3])[.:]([0-5]\d)\b(?![.,]?\d)/g,
      )) {
        const before = masked.slice(Math.max(0, m.index! - 8), m.index!);
        if (/Rp\s*$|rating\s*$/i.test(before)) continue;
        const hh = m[1].padStart(2, "0");
        cekNilai(m.index!, m.index! + m[0].length, `Jam ${m[0]}`, (d) =>
          new RegExp(`(?<!\\d)0?${Number(hh)}[.:]${m[2]}(?!\\d)`).test(d.teks),
        );
      }
    }

    // ---- Google profile status ---------------------------------------
    if (!k.tabel && /profil Google/i.test(masked)) {
      const at = masked.search(/profil Google/i);
      const near = [...sb.subjek]
        .filter((m) => Math.abs(m.start - at) < 80)
        .sort(
          (a, b) => Math.abs(a.start - at) - Math.abs(b.start - at),
        )[0]?.nilai;
      const subj =
        near ??
        (/\b(Anda|klinik ini)\b/.test(masked)
          ? ({ jenis: "sendiri" } as Subjek)
          : undefined);
      const pr = p.profil(subj);
      if (pr) {
        const ada = !!pr.row.profile;
        const noProfile =
          /(?:tidak|belum) (?:punya|memiliki|mempunyai) profil|profil Google[^.]{0,40}(?:tidak|belum) (?:ada|ditemukan|terdaftar|dibuat|diklaim)|(?:tidak|belum) (?:kami )?(?:temukan|menemukan) profil|(?:membuat|buat|mengklaim|klaim) profil Google/i.test(
            masked,
          );
        const failed =
          /profil Google[^.]{0,60}(?:gagal|tidak berhasil|tidak bisa|tidak dapat) (?:kami )?(?:ambil|diambil|buka|dibuka|baca|dibaca)|(?:gagal|tidak berhasil) (?:kami )?(?:mengambil|membuka|membaca) profil Google/i.test(
            masked,
          );
        if (ada && (noProfile || failed))
          flag(
            "profil",
            `Catatan profil Google ${pr.row.name} berhasil diambil, tetapi kalimat menulis profil itu ${failed ? "gagal diambil" : "tidak ada, belum dibuat, atau perlu dibuat"}.`,
          );
        if (
          !ada &&
          /(?:membuat|buat|mengklaim|klaim) profil Google|(?:tidak|belum) (?:punya|memiliki) profil/i.test(
            masked,
          )
        )
          flag(
            "profil",
            `Profil Google ${pr.row.name} gagal kami ambil. Itu bukan bukti bahwa profilnya tidak ada, jadi kalimat tidak boleh menyimpulkan klinik belum punya profil.`,
          );
      }
    }

    // ---- Absence claims -----------------------------------------------
    if (!k.tabel && !k.nasihat)
      cekKetiadaan(p, k, sb, quotes, bawa, flag, ketiadaanTakTercek, ringkas);

    // ---- Zero claims without a count ---------------------------------
    if (
      !k.tabel &&
      !counts.length &&
      /tidak pernah|tak pernah|sekali ?pun|satu ?pun/i.test(masked) &&
      /\b(?:meny|dis)ebut|\bmuncul\b|\bmenampilkan\b/i.test(masked)
    ) {
      const engine =
        sb.engines[0]?.nilai ??
        (/\bpeta\b/i.test(masked) ? "google" : undefined);
      const subj = sb.subjek.find((m) => m.nilai.jenis !== "host")?.nilai;
      const scope = sb.questions[0]?.nilai ?? sb.kohort[0]?.nilai;
      if (engine && subj && scope && !/\bpeta\b|\bkartu\b/i.test(masked)) {
        const name =
          subj.jenis === "sendiri"
            ? "sendiri"
            : subj.jenis === "merek"
              ? `merek:${subj.nama}`
              : "";
        const f = name ? p.fakta(engine, scope, name) : undefined;
        const alt =
          subj.jenis === "sendiri"
            ? [p.kasus.clinic, ...(subj.bentuk ? [subj.bentuk] : [])].map((b) =>
                p.hitungBentuk(engine, scope, b),
              )
            : [];
        if (f && f.x > 0 && !alt.some((a) => a && a.x === 0))
          flag(
            "hitungan-nilai",
            `Kalimat menulis tidak pernah disebut (${MESIN[engine]}), tetapi buku fakta mencatat ${f.x} dari ${f.y}.`,
          );
      }
    }

    // ---- Web addresses ------------------------------------------------
    // A footnote's address, or one in the prose or a table, must be one
    // the evidence holds; its digits are never read as numbers above. An
    // address inside a quote is checked with its quote; one that is only a
    // site's name ("www.alodokter.com") needs that site in the evidence.
    for (const m of s.matchAll(ALAMAT_WEB)) {
      if (quotes.some((q) => q.start <= m.index! && q.end > m.index!)) continue;
      const url = alamatDi(m[0]);
      const rataUrl = alamatRata(url);
      ringkas.alamat += 1;
      if (
        p.alamat.has(rataUrl) ||
        (!/[/?]/.test(rataUrl) && p.situsAlamat.has(rataUrl))
      )
        ringkas.alamatCocok += 1;
      else
        flag(
          "alamat-tidak-ada",
          `Alamat ${url} tidak ada di halaman yang kami baca, di jawaban AI yang kami simpan, maupun di situs klinik.`,
        );
    }

    // ---- Numbers nothing read ----------------------------------------
    const sisa = k.tabel ? [] : angkaSisa(p, masked, terbaca);
    if (sisa.length) tak.push(`angka tidak terpetakan: ${sisa.join(", ")}`);
    if (tak.length && k.teks !== k.judul)
      takTercek.push({ baris: k.baris, kalimat: s, alasan: tak.join("; ") });

    bawa = next;
    if (k.dalam === 0) induk = { ...next };
  }
  return { tanda, takTercek, ketiadaanTakTercek, ringkas };
}

const NAMA_SUMBER: Record<Sumber, string> = {
  chatgpt: "ChatGPT",
  google: "Ringkasan AI Google",
  halaman: "halaman situs",
  profil: "profil Google",
  isian: "masukan pengelola",
};

/** A whole number written in a text with or without thousand marks, or
 * as "x juta" / "x ribu" (a quote may write "Rp12 juta"). */
function adaAngka(teks: string, n: number): boolean {
  const s = String(Math.round(n));
  const grouped = s.replace(/\B(?=(\d{3})+(?!\d))/g, "[.,]?");
  if (new RegExp(`(?<![\\d.,])${grouped}(?![\\d]|[.,]\\d)`).test(teks))
    return true;
  if (n >= 1e6 && n % 1e5 === 0) {
    const jt = (n / 1e6).toString().replace(".", "[.,]");
    if (new RegExp(`(?<![\\d.,])${jt}\\s*(?:juta|jt)\\b`).test(teks))
      return true;
  }
  if (n >= 1e3 && n < 1e6 && n % 1e3 === 0) {
    const rb = (n / 1e3).toString();
    if (new RegExp(`(?<![\\d.,])${rb}\\s*(?:ribu|rb|k)\\b`).test(teks))
      return true;
  }
  return false;
}

function adaDesimal(teks: string, v: number): boolean {
  const [a, b = "0"] = v.toFixed(1).split(".");
  return new RegExp(`(?<![\\d.,])${a}[.,]${b}(?!\\d)`).test(teks);
}

type Flag = (jenis: JenisTanda, alasan: string) => void;

/** A row of a table: the first cells name the question, the brand or the
 * site; each "x dari y" cell is read with its column's heading. */
function cekTabel(
  p: Pembaca,
  k: Kalimat,
  flag: Flag,
  tak: string[],
  ringkas: HasilCek["ringkas"],
  terbaca: Array<[number, number]>,
) {
  const { sel, kepala } = k.tabel!;
  const label = sel.slice(0, 3).join(" | ");
  const head0 = rata(kepala[0] ?? "");
  const labelRata = rata(label);
  let kode: string | undefined;
  for (const [text, code] of p.qText) if (labelRata.includes(text)) kode = code;
  if (!kode && /^[A-Z]\d$/.test(sel[0]) && p.named.has(sel[0])) kode = sel[0];
  let brand: string | undefined;
  for (const b of p.brands) {
    b.re.lastIndex = 0;
    if (b.re.test(sel[0])) brand = b.nama;
    b.re.lastIndex = 0;
  }
  const host = /^[\w-]+(\.[\w-]+)+$/.test(sel[0].trim())
    ? sel[0].trim().toLowerCase()
    : undefined;
  if (host) brand = undefined;
  p.own.lastIndex = 0;
  const ownRow = !kode && !host && !brand && p.own.test(sel[0]);
  p.own.lastIndex = 0;
  let offset = 0;
  sel.forEach((cell, ci) => {
    const at = offset;
    offset += cell.length + 3;
    const head = kepala[ci] ?? "";
    for (const m of cell.matchAll(
      /(?<![\d.,/])(\d+)\s+dari\s+(\d+)(?![.,]?\d)/g,
    )) {
      const x = Number(m[1]);
      const y = Number(m[2]);
      ringkas.hitungan += 1;
      terbaca.push([at + m.index!, at + m.index! + m[0].length]);
      const engine: Engine | undefined = /ChatGPT/i.test(head)
        ? "chatgpt"
        : /Ringkasan AI|Google/i.test(head)
          ? "google"
          : /^situs/.test(head0) || /pertanyaan/i.test(head)
            ? "chatgpt"
            : undefined;
      if (!engine) {
        // A "hasil hari ini" cell is prose: its counts are not mapped.
        tak.push(`hitungan "${m[0]}" di tabel: kolom tidak menyebut mesin`);
        continue;
      }
      const terima: Array<{ x: number; y: number }> = [];
      const lain: Array<{ f: { x: number; y: number }; nama: string }> = [];
      let nama = "";
      if (kode) {
        nama = `klinik disebut, ${MESIN[engine]}`;
        const f = p.fakta(engine, kode, "sendiri");
        if (f) terima.push(f);
        const quoted = kutipanDi(cell).map((q) => q.teks);
        for (const b of [p.kasus.clinic, ...quoted]) {
          const h = p.hitungBentuk(engine, kode, b);
          if (h) terima.push({ x: h.x, y: h.y });
        }
        const s = p.fakta(engine, kode, `situs:${p.ownHost}`);
        if (s) lain.push({ f: s, nama: "situs klinik dikutip" });
        const kc =
          engine === "chatgpt"
            ? p.fakta(engine, kode, "kartu_sendiri")
            : undefined;
        if (kc) lain.push({ f: kc, nama: "kartu klinik" });
      } else if (brand) {
        const f = p.fakta(engine, "tanpa_nama", `merek:${brand}`);
        if (/pertanyaan/i.test(head)) {
          nama = `pertanyaan yang memunculkan ${brand}`;
          if (f)
            terima.push({
              x: new Set(f.ids.map((id) => id.split("-")[1])).size,
              y: p.codes("tanpa_nama").length,
            });
        } else {
          nama = `${brand} disebut, ${MESIN[engine]}`;
          if (f) terima.push(f);
        }
      } else if (ownRow) {
        nama = `klinik disebut, ${MESIN[engine]}`;
        const f = p.fakta(
          engine,
          "tanpa_nama",
          /pertanyaan/i.test(head) ? "pertanyaan_sendiri" : "sendiri",
        );
        if (f) terima.push(f);
        const h = p.hitungBentuk(engine, "tanpa_nama", sel[0]);
        if (h)
          terima.push(
            /pertanyaan/i.test(head) ? { x: h.q, y: h.nq } : { x: h.x, y: h.y },
          );
        const st = p.fakta(engine, "tanpa_nama", `situs:${p.ownHost}`);
        if (st && !/pertanyaan/i.test(head))
          lain.push({ f: st, nama: "situs klinik dikutip" });
      } else if (host) {
        nama = `situs ${host} dikutip`;
        const f = p.fakta(engine, "tanpa_nama", `situs:${host}`);
        if (f) terima.push(f);
      }
      if (!terima.length) {
        tak.push(`hitungan "${m[0]}" di tabel: baris tidak dikenali`);
        continue;
      }
      if (terima.some((t) => t.x === x && t.y === y)) {
        ringkas.hitunganCocok += 1;
        continue;
      }
      const other = lain.find((t) => t.f.x === x && t.f.y === y);
      const best = terima.find((t) => t.y === y) ?? terima[0];
      flag(
        other ? "hitungan-ukuran" : "hitungan-nilai",
        `Tabel, baris "${sel[kode ? Math.min(2, sel.length - 1) : 0]}", kolom "${head}": tertulis ${m[0]} untuk ${nama}; buku fakta mencatat ${best.x} dari ${best.y}.${other ? ` Angka ${m[0]} cocok dengan ukuran lain: ${other.nama}.` : ""}`,
      );
    }
  });
}

const BENDA: Array<{ re: RegExp; jenis: "harga" | "kata"; kata?: string }> = [
  { re: /\b(?:angka )?(?:harga|biaya|tarif)\b/i, jenis: "harga" },
  { re: /\bBPJS\b/i, jenis: "kata", kata: "BPJS" },
  { re: /\bcicilan\b/i, jenis: "kata", kata: "cicilan" },
  { re: /\basuransi\b/i, jenis: "kata", kata: "asuransi" },
  { re: /\bjadwal\b/i, jenis: "kata", kata: "jadwal" },
];

const NEGASI =
  /\b(?:tidak|belum)\s+(?:(?:juga|pernah|lagi|ikut|sama sekali)\s+)?(?:menulis|mencantumkan|memuat|menyebut|menampilkan|menuliskan|tertulis|tercantum|dicantumkan|ditulis)\b|\btanpa\s+(?=(?:angka\s+)?(?:harga|biaya|tarif)\b)/i;

/** "Halaman X tidak menulis harga": the code search on that page. */
function cekKetiadaan(
  p: Pembaca,
  k: Kalimat,
  sb: ReturnType<typeof sebutan>,
  quotes: Kutipan[],
  bawa: Konteks,
  flag: Flag,
  tak: TakTercek[],
  ringkas: HasilCek["ringkas"],
) {
  const { masked } = sb;
  const neg = NEGASI.exec(masked);
  if (!neg) return;
  const after = masked.slice(
    neg.index + neg[0].length,
    neg.index + neg[0].length + 90,
  );
  const clause = after.split(/[.,;]|\btetapi\b|\bdan\b(?= \p{Lu})/u)[0];
  const quoted = quotes.find(
    (q) => q.start >= neg.index && q.start < neg.index + neg[0].length + 60,
  );
  const benda = BENDA.find((b) => b.re.test(clause));
  if (!benda && !quoted) return;
  const before = masked.slice(0, neg.index);
  // The page the sentence names.
  const ownDocs = p.kasus.index.docs.filter(
    (d) =>
      (d.kind === "situs" || d.kind === "halaman") &&
      d.url &&
      hostOf(d.url) === p.ownHost,
  );
  let docs: SearchDoc[] | null = null;
  let sebut = "";
  const hal =
    /halaman ([\p{L} ]{3,40}?)(?: di situs Anda| Anda| itu| di situs)?(?=\s+(?:tidak|belum|hanya|menulis|sudah|yang|,)|$)/iu.exec(
      before,
    );
  const engineSubj = sb.engines.find((e) => e.end <= neg.index);
  if (/\bberanda\b/i.test(before)) {
    docs = ownDocs.filter((d) => {
      try {
        return new URL(d.url!).pathname.replace(/\/$/, "") === "";
      } catch {
        return false;
      }
    });
    sebut = "beranda situs klinik";
  } else if (hal && /Anda|situs/i.test(before)) {
    const tokens = (hal[1].toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter(
      (t) => !/^(situs|anda|yang|kami|baca|klinik)$/.test(t),
    );
    if (tokens.length) {
      docs = ownDocs.filter((d) => {
        let path = "";
        try {
          path = decodeURIComponent(new URL(d.url!).pathname).toLowerCase();
        } catch {
          return false;
        }
        return tokens.every((t) => path.includes(t));
      });
      sebut = `halaman ${hal[1].trim()} di situs klinik`;
    }
  } else if (/situs Anda/i.test(before) && !engineSubj) {
    docs = ownDocs;
    sebut = "situs klinik";
  } else if (
    !hal &&
    !engineSubj &&
    bawa.sumber?.includes("halaman") &&
    bawa.sumberSendiri
  ) {
    return void tak.push({
      baris: k.baris,
      kalimat: k.teks,
      alasan: "klaim ketiadaan: halaman yang dimaksud tidak disebut di kalimat",
    });
  } else return;
  ringkas.ketiadaan += 1;
  // "di halaman yang kami baca": only the pages read for the report.
  if (docs && /halaman yang kami baca/i.test(masked)) {
    docs = docs.filter((d) => d.kind === "halaman");
    sebut = `${sebut} (halaman yang kami baca)`;
  }
  if (!docs || !docs.length)
    return void tak.push({
      baris: k.baris,
      kalimat: k.teks,
      alasan: `klaim ketiadaan: ${sebut || "halaman"} tidak ditemukan di halaman yang kami simpan`,
    });
  const ids = new Set(docs.map((d) => d.id));
  const narrowed = narrowIndex(p.kasus.index, (d) => ids.has(d.id));
  if (benda?.jenis === "harga" && !quoted) {
    const hit = narrowed.docs
      .flatMap((d) =>
        d.numbers
          .filter((n) => n.kind === "harga" && !n.words)
          .map((n) => ({ d, n })),
      )
      .slice(0, 3);
    if (hit.length)
      flag(
        "ketiadaan",
        `Kalimat menulis ${sebut} tidak memuat harga, tetapi pencarian kode menemukan harga di sana: ${hit.map((h) => `"${h.n.text.trim()}" (${h.d.label})`).join("; ")}.`,
      );
    return;
  }
  const phrase = quoted?.teks ?? benda?.kata;
  if (!phrase) return;
  try {
    const r = cari(narrowed, phrase);
    const hit = r.found.filter((h) => !h.gambar).slice(0, 2);
    if (hit.length)
      flag(
        "ketiadaan",
        `Kalimat menulis ${sebut} tidak memuat "${phrase}", tetapi pencarian kode menemukannya: ${hit.map((h) => `"…${h.around.replace(/\s+/g, " ").trim().slice(0, 100)}…" (${h.label})`).join("; ")}.`,
      );
  } catch {
    tak.push({
      baris: k.baris,
      kalimat: k.teks,
      alasan: `klaim ketiadaan: "${phrase}" tidak bisa dicari kode`,
    });
  }
}

const BULAN =
  "Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember";

/** Digits of a sentence that no check read and that are not dates,
 * section numbers or the report's own data line. */
function angkaSisa(
  p: Pembaca,
  masked: string,
  terbaca: Array<[number, number]>,
): string[] {
  let t = masked;
  const blank = (re: RegExp) => {
    t = t.replace(re, (m) => " ".repeat(m.length));
  };
  for (const [a, b] of terbaca)
    t = t.slice(0, a) + " ".repeat(Math.max(0, b - a)) + t.slice(b);
  blank(new RegExp(`\\b\\d{1,2}\\s+(?:${BULAN})(?:\\s+\\d{4})?`, "g"));
  blank(new RegExp(`\\b(?:${BULAN})\\s+\\d{4}`, "g"));
  blank(/\b(?:19|20)\d{2}\b/g);
  blank(
    /\b(?:Temuan|Hal|Bagian|Lampiran|Langkah|putaran|urutan|nomor|bagian|temuan|hal|Tabel|tabel)\s+\d+(?:\s*(?:,|dan|sampai|–|-)\s*\d+)*/g,
  );
  blank(/^\s*\d+[.)]\s/g);
  blank(/Rp\s?249\.000/g);
  blank(/\b0%|\b24 jam\b/g);
  blank(/\b[CGHPS]-(?:[A-Z]\d-)?\d+\b/g);
  blank(/\bNo\.?\s?\d+\w*|\b\d{5}\b(?=[.,]?\s*$)/g);
  // The report's own data: questions asked and answers kept.
  const rows = Object.values(p.kasus.book.evidence);
  const nq = p.kasus.questions.length;
  const named = p.kasus.questions.filter((q) => q.named).length;
  const cg = rows.filter(
    (r) => r.kind === "chatgpt" && r.status === "terambil",
  ).length;
  const cgNamed = rows.filter(
    (r) =>
      r.kind === "chatgpt" &&
      r.status === "terambil" &&
      p.named.get(r.id.split("-")[1]),
  ).length;
  const ao = rows.filter(
    (r) => r.kind === "google" && r.status === "terambil",
  ).length;
  const aoNamed = rows.filter(
    (r) =>
      r.kind === "google" &&
      r.status === "terambil" &&
      p.named.get(r.id.split("-")[1]),
  ).length;
  const ok = (re: RegExp, allowed: number[]) => {
    t = t.replace(re, (m, n: string) =>
      allowed.includes(Number(n)) ? " ".repeat(m.length) : m,
    );
  };
  ok(/\b(\d+)\s+pertanyaan\b/g, [nq, named, nq - named]);
  ok(/\b(\d+)\s+jawaban(?:\s+ChatGPT)?\b/g, [cg, cgNamed, cg - cgNamed]);
  ok(/\b(\d+)\s+kali\s+Ringkasan AI(?: Google)?\b/g, [
    ao,
    aoNamed,
    ao - aoNamed,
  ]);
  ok(/\b(\d+)\s+kali\b/g, [p.rounds]);
  return [...new Set(t.match(/\d[\d.,:]*\d|\d/g) ?? [])].slice(0, 8);
}

/** The investigator's source notes as lines "potongan kalimat || kunci". */
export function bacaCatatan(text: string): CatatanSumber[] {
  const out: CatatanSumber[] = [];
  for (const line of text.split("\n")) {
    const at = line.lastIndexOf("||");
    if (at < 0) continue;
    const kalimat = line
      .slice(0, at)
      .replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "")
      .trim();
    const kunci = line
      .slice(at + 2)
      .replace(/[`*]/g, "")
      .trim();
    if (kalimat && /^(chatgpt|google|jawaban|halaman)\./.test(kunci))
      out.push({ kalimat, kunci });
  }
  return out;
}

/** One case of a frozen test set, and its verdict. */
export type KasusUji = {
  id: string;
  klinik: string;
  paragraf?: string;
  kalimat: string;
};
export type PutusanUji = {
  id: string;
  ditandai: boolean;
  jenis: string;
  alasan: string;
};

/**
 * The verdict on one sentence, read inside its paragraph (the paragraph
 * gives the context a sentence leans on). Flagged when a flag falls on the
 * sentence; "tidak-bisa-dicek" when only an unmapped number does.
 */
export function putusanKalimat(
  uji: KasusUji,
  kasus: KasusCek,
  catatan?: CatatanSumber[],
): PutusanUji {
  const target = rata(uji.kalimat);
  const para = uji.paragraf?.trim() ? uji.paragraf : uji.kalimat;
  const laporan = rata(para).includes(target)
    ? para
    : `${para}\n\n${uji.kalimat}`;
  const hasil = cekFakta({ laporan, kasus, catatan });
  const words = (t: string) => new Set(t.match(/[\p{L}\d]+/gu) ?? []);
  const tw = words(target);
  const about = (kalimat: string) => {
    const r = rata(kalimat);
    if (!r) return false;
    if (target.includes(r) || r.includes(target)) return true;
    const w = [...words(r)];
    return w.filter((x) => tw.has(x)).length / Math.max(1, w.length) >= 0.8;
  };
  const flags = hasil.tanda.filter((t) => about(t.kalimat));
  if (flags.length)
    return {
      id: uji.id,
      ditandai: true,
      jenis: [...new Set(flags.map((f) => f.jenis))].join(","),
      alasan: flags.map((f) => f.alasan).join(" "),
    };
  const tak = [...hasil.takTercek, ...hasil.ketiadaanTakTercek].filter((t) =>
    about(t.kalimat),
  );
  return {
    id: uji.id,
    ditandai: false,
    jenis: tak.length ? "tidak-bisa-dicek" : "",
    alasan: tak.map((t) => t.alasan).join("; "),
  };
}

/** What each kind of flag is called on the "perlu dilihat" list, in the
 * order the list shows them. */
export const NAMA_TANDA: Record<JenisTanda, string> = {
  "hitungan-nilai": "Hitungan berbeda dari buku fakta",
  "hitungan-ukuran": "Angka benar, tetapi untuk ukuran lain",
  "kutipan-tidak-ada": "Kutipan tidak ditemukan di bukti",
  "kutipan-sumber-lain": "Kutipan ada, tetapi di sumber lain",
  "nilai-tidak-ada":
    "Harga, jam, rating, atau jumlah ulasan tidak ada di bukti yang disebut",
  profil: "Profil Google bertentangan dengan catatan",
  ketiadaan: 'Klaim "tidak tertulis" yang dibantah pencarian',
  "alamat-tidak-ada": "Alamat situs yang tidak ada di bukti",
};

/** What the checker looked at, as the list's one sentence of counts. */
export function kalimatDiperiksa(r: HasilCek["ringkas"]): string {
  return `Diperiksa: ${r.kalimat} kalimat; ${r.hitungan} hitungan "x dari y" (${r.hitunganCocok} cocok, ${r.hitunganLewatCatatan} lewat catatan sumber); ${r.kutipan} kutipan (${r.kutipanCocok} cocok); ${r.nilai} harga, jam, rating, atau jumlah ulasan (${r.nilaiCocok} cocok); ${r.ketiadaan} klaim ketiadaan; ${r.alamat} alamat situs (${r.alamatCocok} cocok).`;
}

/** The "perlu dilihat" list, in Markdown, for the founder's card. */
export function perluDilihat(hasil: HasilCek, judul: string): string {
  const r = hasil.ringkas;
  const NAMA = NAMA_TANDA;
  const o = [
    `# Perlu dilihat: ${judul}`,
    "",
    "Daftar ini dibuat kode sesudah laporan selesai. Tidak ada yang diubah di laporan. Tanda berarti perlu dilihat, belum tentu salah.",
    "",
    `- Tanda: **${hasil.tanda.length}**`,
    `- Kalimat berangka yang tidak bisa dicek otomatis: **${hasil.takTercek.length}** (bukan tanda salah)`,
    `- ${kalimatDiperiksa(r)}`,
    "",
    "Yang tidak diperiksa daftar ini: tafsir dan sebab-akibat, generalisasi, fakta benar di cerita yang salah, aturan hitung buku fakta sendiri, dan saran yang sudah dikerjakan klinik di tempat yang tidak dibaca kode.",
    "",
  ];
  if (!hasil.tanda.length) o.push("Tidak ada tanda.", "");
  for (const jenis of Object.keys(NAMA) as JenisTanda[]) {
    const list = hasil.tanda.filter((t) => t.jenis === jenis);
    if (!list.length) continue;
    o.push(`## ${NAMA[jenis]} (${list.length})`, "");
    for (const t of list)
      o.push(`- Baris ${t.baris}: ${t.alasan}`, `  > ${t.kalimat}`, "");
  }
  const fold = (title: string, list: TakTercek[]) => {
    if (!list.length) return;
    o.push(
      "<details>",
      `<summary>${title} (${list.length})</summary>`,
      "",
      ...list.flatMap((t) => [
        `- Baris ${t.baris}: ${t.alasan}`,
        `  > ${t.kalimat}`,
      ]),
      "",
      "</details>",
      "",
    );
  };
  fold("Kalimat berangka yang tidak bisa dicek otomatis", hasil.takTercek);
  fold(
    "Klaim ketiadaan yang tidak bisa dicek otomatis",
    hasil.ketiadaanTakTercek,
  );
  return o.join("\n");
}
