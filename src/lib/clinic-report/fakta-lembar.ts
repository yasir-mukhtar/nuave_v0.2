/**
 * Spec 032 R-05, R-16 (PR E3, Astra `80-astra-e3.md`): the investigator's
 * sheet (L1) as structured data. The investigator writes JSON, never the
 * sheet's text; code checks every sentence and suggestion against the fact
 * book and the search index, returns what fails ONCE by its number, drops
 * what still fails, and assembles the sheet text the writer (L3) reads.
 *
 * Every finding and sentence has a fixed number: `T3.2` is the second
 * sentence of finding 3 (its "lihat", "penilaian" and "arti" sentences in
 * that order), `T3.judul` its title, `S2` suggestion 2, `C1` and `K1` the
 * synthesis' story and answer to the owner's decision. Each sentence says
 * what kind of claim it is and what it rests on:
 *
 * - `hitungan`: a count, written as `{{kunci}}` from the fact book
 *   (`harga:` and `rating:` included);
 * - `kutipan`: a quote, `{{kutip:ID:"teks persis"}}`; a price, a rating or
 *   an opening hour is shown only this way;
 * - `ketiadaan`: "tidak tertulis / tidak ada / tidak tahu", with the search
 *   CODE runs (`cari`: a phrase and its scope: one evidence id, the whole
 *   clinic site, or the whole case). Found: the claim is refused and the
 *   place is returned. A failed source or a page that is (almost) only
 *   images in the scope: "belum dapat dipastikan" (R-16);
 * - `dugaan`: an interpretation, resting on finding numbers.
 *
 * A suggestion names its target as data (`sasaran_bukti`), the state now
 * (a quote from the target, or a search), the change, and the findings it
 * rests on. Code can prove PRESENCE, never ABSENCE (Fable, PR #265):
 *
 * - A1: what a search found on the first answer stays with the item's
 *   number through the return to the card; a correction cannot wash it out;
 * - A2: an "add X" suggestion is an absence claim by type: code searches the
 *   target itself ("harga:*" for any price); a quote, or an AI answer, is
 *   never the state of the clinic's page;
 * - A3: code widens every absence search to the clinic's site and profile
 *   and to the whole case: found in the target, refused; found elsewhere on
 *   the clinic's site or profile, "belum dapat dipastikan"; a failed or
 *   image-only target, "belum dapat dipastikan"; other failed sources are
 *   listed, not fatal;
 * - A4: an exact phrase not found is "frasa persis tidak ditemukan", never
 *   "lolos", with the target passages closest to the change put in front of
 *   the founder and the reader; absence in prose (any negation of saying,
 *   having or showing) outside a `ketiadaan` sentence is returned.
 */
import { renderRefs } from "./fact-refs";
import { lookupFact, compactFacts, type FactBook } from "./fact-book";
import {
  cari,
  imageOnly,
  PhraseError,
  searchQuery,
  shortUrl,
  type SearchDoc,
  type SearchHit,
  type SearchIndex,
} from "./evidence-table";
import { hostOf } from "./answer-text";
import { berkasBaris, type BerkasSaran } from "./fakta-berkas";
import { bacaJam, selisihJam, type SelisihJam } from "./jam-buka";
import { namesValue, readNumbers, readValue } from "./numbers";
import { periksa, uraiMasalah } from "./periksa";

// ------------------------------------------------------------------ shapes

export type JenisKlaim = "hitungan" | "kutipan" | "ketiadaan" | "dugaan";

/** A search code runs for a `ketiadaan` claim: a phrase (or `harga:…`,
 * `rating:…`) and its scope: an evidence id (`H-2`, `P-1`, `S-60`), `situs`
 * (every page of the clinic's own site) or `semua` (the whole case). */
export type Cari = { frasa: string; lingkup: string };

export type Kalimat = {
  /** Set by code (`applyKoreksi`): the sentence's number in the first
   * answer, kept through the return so its search trace stays with it. */
  nomorAsli?: string;
  teks: string;
  jenis: JenisKlaim;
  /** `ketiadaan` only: one to three searches, all of which must find
   * nothing. */
  cari?: Cari[];
  /** `dugaan` only: the findings it rests on. */
  temuan?: number[];
  /** Set by the parser: fields missing or of the wrong type (a problem). */
  kurang?: string[];
};

export type TemuanL1 = {
  /** Set by the parser: fields missing or of the wrong type (a problem). */
  kurang?: string[];
  nomor: number;
  judul: string;
  lihat: Kalimat[];
  penilaian: Kalimat[];
  arti: Kalimat[];
};

export type SaranL1 = {
  nomor: number;
  /** What is to change ("halaman pasang behel di situs Anda"). */
  sasaran: string;
  /** The target as data (Fable, PR #265, A2): evidence ids (`H-2`), `situs`
   * (the clinic's whole site), `profil` (its Google profile, P-1). Code
   * searches here, whatever scope the state now names. */
  sasaran_bukti: string[];
  /** The state now, with its own evidence: a quote from the target, or a
   * search code runs in the target ("add X" is always a search). */
  keadaan_sekarang: Kalimat;
  perubahan: string;
  /** "tambah": something new is to be written; "ubah": something there
   * changes. */
  jenis_perubahan: "tambah" | "ubah";
  temuan: number[];
  /** PR E4 round 2 (P1): the kind of value the change is about, when it is
   * one code reads ("harga", "jam", "rating"); code checks the change's own
   * text names it. */
  jenis_nilai?: JenisNilai;
  /** PR E4 round 2 (P2): a gap the fact book can show for the target:
   * "profil-hilang" (no Google profile of the clinic in the data),
   * "halaman-tak-terbaca" (the target page could not be read as text),
   * "nol-sebutan" (a count of 0 for the clinic, named in `kunci`). */
  celah?: "profil-hilang" | "halaman-tak-terbaca" | "nol-sebutan";
  kunci?: string;
  /** PR E4 round 2 (P3): a quote from outside the clinic (an AI answer or
   * another clinic's page) showing what the change would add. */
  pembanding?: string;
  /** Set by the parser: fields missing or of the wrong type (a problem). */
  kurang?: string[];
};

export type BagianL1 = { temuan: TemuanL1[]; saran: SaranL1[] };

export type RencanaL1 = {
  keputusan_pemilik: string;
  pertanyaan: string[];
  dugaan_awal: string;
  /** Evidence that could prove the first guess wrong. */
  bukti_pembantah: string[];
  /** Four parts: what each looks at, and the evidence ids whose texts it
   * receives. */
  bagian: Array<{ fokus: string; bukti: string[] }>;
};

export type SintesisL1 = {
  cerita: Kalimat[];
  jawaban_keputusan: Kalimat[];
  /** Suggestion numbers, most important first (three at most). */
  prioritas: number[];
  belum_prioritas?: Array<{ saran: number; alasan: string }>;
  /** Why each priority comes where it does (bundles and suggestions). */
  alasan_prioritas?: Array<{ saran: number; alasan: string }>;
  /** At most two of the investigator's own suggestions, kept as labelled
   * observations after the proven ones (a priority only when Yasir
   * approves on the card, P3). */
  pengamatan?: Array<{ saran: number; alasan: string }>;
};

/** The one return: a replacement (or null, withdrawn) per number. */
export type KoreksiL1 = {
  kalimat?: Record<string, Kalimat | null>;
  saran?: Record<string, SaranL1 | null>;
};

/** An answer that is not the JSON asked for: a technical failure of the
 * call (it is tried again), not a content problem. */
export class UnreadableSheetError extends Error {
  constructor(readonly detail: string) {
    super(
      `Spec 032 R-05: the investigator's answer is not readable: ${detail}`,
    );
    this.name = "UnreadableSheetError";
  }
}

/**
 * The first whole JSON object of a model answer (PR E4): from the first
 * "{" to the brace that closes it, read character by character with
 * strings and escapes respected, so text after the object (even with a "}"
 * in it) never cuts or widens it.
 */
export function jsonObject(text: string): unknown {
  const t = text.replace(/^\s*```(?:json)?\s*/i, "");
  const start = t.indexOf("{");
  if (start < 0) throw new UnreadableSheetError("bukan JSON");
  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;
  for (let i = start; i < t.length; i++) {
    const ch = t[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new UnreadableSheetError("JSON tidak tertutup");
  try {
    return JSON.parse(t.slice(start, end + 1));
  } catch (error) {
    throw new UnreadableSheetError(
      error instanceof Error ? error.message.slice(0, 120) : "JSON rusak",
    );
  }
}
const json = jsonObject;

const obj = (x: unknown): Record<string, unknown> =>
  x && typeof x === "object" && !Array.isArray(x)
    ? (x as Record<string, unknown>)
    : {};
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const str = (x: unknown): string => (typeof x === "string" ? x : "");
const nums = (x: unknown): number[] =>
  arr(x)
    .map((n) => Number(n))
    .filter((n) => Number.isInteger(n) && n > 0);

/** PR E4 (outside review): fields a model left out or gave the wrong type.
 * They are filled so the item can be read, and listed so code returns the
 * item as a problem instead of reading "" or 0 as an answer. */
function kurangOf(
  o: Record<string, unknown>,
  text: string[],
  lists: string[] = [],
): string[] {
  const out = text.filter((f) => typeof o[f] !== "string");
  for (const f of lists) {
    const v = o[f];
    if (v === undefined) continue;
    if (
      !Array.isArray(v) ||
      v.some((n) => !Number.isInteger(Number(n)) || Number(n) <= 0)
    )
      out.push(f);
  }
  return out;
}

function asKalimat(x: unknown): Kalimat {
  const o = obj(x);
  const cariRaw = o.cari;
  const list = Array.isArray(cariRaw) ? cariRaw : cariRaw ? [cariRaw] : [];
  const kurang = [
    ...kurangOf(o, ["teks", "jenis"], ["temuan"]),
    ...list.flatMap((c, i) =>
      kurangOf(obj(c), ["frasa", "lingkup"]).map((f) => `cari[${i}].${f}`),
    ),
  ];
  return {
    ...(kurang.length ? { kurang } : {}),
    teks: str(o.teks),
    jenis: str(o.jenis) as JenisKlaim,
    ...(list.length
      ? {
          cari: list.map((c) => ({
            frasa: str(obj(c).frasa),
            lingkup: str(obj(c).lingkup),
          })),
        }
      : {}),
    ...(o.temuan !== undefined ? { temuan: nums(o.temuan) } : {}),
  };
}

function asSaran(x: unknown): SaranL1 {
  const o = obj(x);
  const kurang = [
    ...(!Number.isInteger(o.nomor) || (o.nomor as number) <= 0
      ? ["nomor"]
      : []),
    ...kurangOf(o, ["sasaran", "perubahan", "jenis_perubahan"], ["temuan"]),
    ...(o.keadaan_sekarang && typeof o.keadaan_sekarang === "object"
      ? []
      : ["keadaan_sekarang"]),
    // Optional fields: absent is fine; present with a wrong value is not.
    ...(o.jenis_nilai !== undefined &&
    !["harga", "jam", "rating"].includes(o.jenis_nilai as string)
      ? ["jenis_nilai"]
      : []),
    ...(o.celah !== undefined &&
    !["profil-hilang", "halaman-tak-terbaca", "nol-sebutan"].includes(
      o.celah as string,
    )
      ? ["celah"]
      : []),
    ...(o.celah === "nol-sebutan" && typeof o.kunci !== "string"
      ? ["kunci"]
      : []),
    ...(o.pembanding !== undefined && typeof o.pembanding !== "string"
      ? ["pembanding"]
      : []),
  ];
  const opt = {
    ...(typeof o.jenis_nilai === "string"
      ? { jenis_nilai: o.jenis_nilai as JenisNilai }
      : {}),
    ...(typeof o.celah === "string"
      ? { celah: o.celah as NonNullable<SaranL1["celah"]> }
      : {}),
    ...(typeof o.kunci === "string" ? { kunci: o.kunci } : {}),
    ...(typeof o.pembanding === "string" ? { pembanding: o.pembanding } : {}),
  };
  return {
    ...(kurang.length ? { kurang } : {}),
    ...opt,
    nomor: Number(o.nomor) || 0,
    sasaran: str(o.sasaran),
    sasaran_bukti: (Array.isArray(o.sasaran_bukti)
      ? o.sasaran_bukti
      : o.sasaran_bukti
        ? [o.sasaran_bukti]
        : []
    )
      .map(str)
      .filter(Boolean),
    keadaan_sekarang: asKalimat(o.keadaan_sekarang),
    perubahan: str(o.perubahan),
    jenis_perubahan: str(o.jenis_perubahan) as SaranL1["jenis_perubahan"],
    temuan: nums(o.temuan),
  };
}

export function parseRencana(text: string): RencanaL1 {
  const o = obj(json(text));
  const bagian = arr(o.bagian).map((b) => ({
    fokus: str(obj(b).fokus),
    bukti: arr(obj(b).bukti).map(str).filter(Boolean),
  }));
  if (bagian.length !== BAGIAN)
    throw new UnreadableSheetError(`rencana harus memuat ${BAGIAN} bagian`);
  return {
    keputusan_pemilik: str(o.keputusan_pemilik),
    pertanyaan: arr(o.pertanyaan).map(str).filter(Boolean),
    dugaan_awal: str(o.dugaan_awal),
    bukti_pembantah: arr(o.bukti_pembantah).map(str).filter(Boolean),
    bagian,
  };
}

export function parseBagian(text: string): BagianL1 {
  const o = obj(json(text));
  if (!Array.isArray(o.temuan))
    throw new UnreadableSheetError("tidak ada daftar temuan");
  return {
    temuan: arr(o.temuan).map((t) => {
      const f = obj(t);
      const kurang = [
        ...(!Number.isInteger(f.nomor) || (f.nomor as number) <= 0
          ? ["nomor"]
          : []),
        ...kurangOf(f, ["judul"]),
        ...["lihat", "penilaian", "arti"].filter(
          (k) => f[k] !== undefined && !Array.isArray(f[k]),
        ),
      ];
      return {
        ...(kurang.length ? { kurang } : {}),
        nomor: Number(f.nomor) || 0,
        judul: str(f.judul),
        lihat: arr(f.lihat).map(asKalimat),
        penilaian: arr(f.penilaian).map(asKalimat),
        arti: arr(f.arti).map(asKalimat),
      };
    }),
    saran: arr(o.saran).map(asSaran),
  };
}

/** A suggestion number as the synthesis may write it: 5 or "S5". */
const saranNo = (x: unknown): number => {
  const n = Number(typeof x === "string" ? x.trim().replace(/^S/i, "") : x);
  return Number.isInteger(n) && n > 0 ? n : 0;
};

export function parseSintesis(text: string): SintesisL1 {
  const o = obj(json(text));
  const reasons = (x: unknown) =>
    arr(x).map((b) => ({
      saran: saranNo(obj(b).saran),
      alasan: str(obj(b).alasan),
    }));
  return {
    cerita: arr(o.cerita).map(asKalimat),
    jawaban_keputusan: arr(o.jawaban_keputusan).map(asKalimat),
    prioritas: arr(o.prioritas)
      .map(saranNo)
      .filter((n) => n > 0),
    belum_prioritas: reasons(o.belum_prioritas),
    ...(o.alasan_prioritas !== undefined
      ? { alasan_prioritas: reasons(o.alasan_prioritas) }
      : {}),
    ...(o.pengamatan !== undefined
      ? { pengamatan: reasons(o.pengamatan) }
      : {}),
  };
}

export function parseKoreksi(text: string): KoreksiL1 {
  const o = obj(json(text));
  const map = <T>(x: unknown, f: (v: unknown) => T) =>
    Object.fromEntries(
      Object.entries(obj(x)).map(([k, v]) => [k, v === null ? null : f(v)]),
    );
  return {
    kalimat: map(o.kalimat, asKalimat),
    saran: map(o.saran, asSaran),
  };
}

// ------------------------------------------------------------------ checks

/** One problem of one numbered item, in plain words. `belum-pasti` alone
 * keeps a suggestion as "belum dapat dipastikan"; any other kind is a
 * fault the investigator gets back once. */
export type MasalahL1 = {
  jenis:
    | "bentuk"
    | "periksa"
    | "ditemukan"
    | "belum-pasti"
    | "ketiadaan"
    | "angka"
    | "dasar";
  teks: string;
};

/** A hit as the card and the sheet show it. */
export type TempatTemuan = {
  id: string;
  sumber: string;
  teks: string;
  /** Found only in an image's alt or title text. */
  gambar?: true;
};

/**
 * A search code ran (Fable, PR #265, A3): the phrase is searched in the
 * whole case once, and every hit is sorted by where it stands. In the
 * TARGET (the claim's or the suggestion's place) a hit refuses the claim;
 * elsewhere on the clinic's own site or profile it makes the claim "belum
 * dapat dipastikan"; anywhere else in the case it is listed. A failed or
 * image-only target makes the claim "belum dapat dipastikan"; a failed
 * source elsewhere is only listed.
 */
export type HasilCari = {
  frasa: string;
  /** The target as given (an id, `situs`, `profil`, `semua`, or several). */
  lingkup: string;
  /** The target in words. */
  tempat: string;
  /** Documents in the target. */
  dicari: number;
  /** Hits in the target. */
  ditemukan: SearchHit[];
  /** Hits on the clinic's own site or profile outside the target. */
  diSitus: SearchHit[];
  /** Hits anywhere else in the case (AI answers, other clinics' pages). */
  diLuar: SearchHit[];
  /** Sources outside the target that could not be searched (listed, not
   * fatal): "kecuali N sumber yang gagal diambil". */
  dilewati: string[];
  /** Why "tidak ada" cannot be sure in the target, when it cannot. */
  belumPasti: string[];
  /** The phrase stands nowhere in the case: no evidence either way. */
  tidakDiManaPun: boolean;
};

export type KonteksL1 = {
  book: FactBook;
  index: SearchIndex;
  /** The clinic's own site (`intake.website`). */
  situs: string;
  /** Finding numbers that exist (for `dugaan` and suggestions). */
  temuan: Set<number>;
};

const QUOTE_OR_REF = /\{\{[^]*?\}\}/g;
const NEGATED = [
  "ada",
  "menulis(?:kan)?",
  "ditulis",
  "mencantumkan",
  "dicantumkan",
  "tercantum",
  "tertulis",
  "memuat",
  "dimuat",
  "menjelaskan",
  "dijelaskan",
  "menampilkan",
  "ditampilkan",
  "tampil",
  "tahu",
  "diketahui",
  "ditemukan",
  "menemukan",
  "menyebut(?:kan)?",
  "disebut(?:kan)?",
  "punya",
  "mempunyai",
  "memiliki",
  "dimiliki",
  "muncul",
  "menjawab",
  "dijawab",
  "lengkap",
  "jelas",
  "terbaca",
  "membahas",
  "dibahas",
  "tersedia",
  "menyediakan",
  "disediakan",
  "memberi(?:kan)?",
  "diberikan",
  "mengisi",
  "diisi",
  "mencakup",
  "menyertakan",
  "disertakan",
  "terlihat",
].join("|");
/**
 * An absence claim in prose, by type rather than by phrase list (Fable, PR
 * #265, finding 2): a negation before a verb of saying, having, showing or
 * being there (up to two words between), "tanpa / minim / kurang
 * keterangan", "terpotong", "hanya di gambar", "kosong". Only a `ketiadaan`
 * sentence (with its search) may make one.
 */
const ABSENCE = new RegExp(
  `\\b(?:tidak|belum|tak)\\s+(?:[a-z]+\\s+){0,2}?(?:${NEGATED})\\b` +
    "|\\b(?:tanpa|minim|kurang|sedikit)\\s+(?:[a-z]+\\s+)?(?:keterangan|penjelasan|info|informasi|jelas|lengkap|harga|detail|rincian)\\b" +
    "|\\bterpotong\\b|\\bhanya\\s+(?:ada\\s+)?(?:di|dalam)\\s+(?:sebuah\\s+)?gambar\\b|\\bkosong\\b|\\btidak\\s+satu\\s+pun\\b",
  "i",
);
const CLAUSE_SPLIT =
  /[.;!?](?:\s|$)|\s(?:tetapi|namun|sedangkan|padahal|meskipun|walaupun)\s/i;

/**
 * The absence words of a sentence that only a search may carry. A count
 * sentence is exempt only where the absence sits in a clause whose own
 * reference is 0 ("Ringkasan AI Google tidak menyebut Nirmala, {{… = 0}}"),
 * as for absolute words (Fable, PR #265).
 */
export function absenceIn(
  teks: string,
  jenis: JenisKlaim | "judul",
  book: FactBook,
): string | null {
  if (jenis === "ketiadaan") return null;
  for (const clause of teks.split(CLAUSE_SPLIT)) {
    const plain = clause.replace(QUOTE_OR_REF, " ");
    const m = ABSENCE.exec(plain);
    if (!m) continue;
    if (jenis === "hitungan") {
      const zero = [
        ...clause.matchAll(/\{\{(?!kutip:)([^{}|]+?)(?:\s*\|\s*[xy])?\s*\}\}/g),
      ].some((r) => lookupFact(book, r[1].trim())?.x === 0);
      if (zero) continue;
    }
    return m[0];
  }
  return null;
}

/** Pages of the clinic's own site: crawled pages, and read pages on the
 * same host. */
function siteHosts(ctx: KonteksL1): Set<string> {
  const hosts = new Set<string>();
  const own = hostOf(ctx.situs);
  if (own) hosts.add(own);
  for (const d of ctx.index.docs)
    if (d.kind === "situs" && d.url) hosts.add(hostOf(d.url));
  hosts.delete("");
  return hosts;
}

/** The clinic's own documents: its site pages and its own profile (P-1). */
function ownDocs(ctx: KonteksL1): Set<string> {
  const hosts = siteHosts(ctx);
  return new Set(
    ctx.index.docs
      .filter(
        (d) =>
          d.id === "P-1" ||
          ((d.kind === "situs" || d.kind === "halaman") &&
            !!d.url &&
            hosts.has(hostOf(d.url))),
      )
      .map((d) => d.id),
  );
}

type Target = { docs: SearchDoc[]; tempat: string; luas: boolean };

/** The documents one scope covers, and the scope in words; a string when
 * the scope is unknown. `luas`: a wide scope (site, whole case), where a
 * failed member is listed, not fatal. */
function scope(ctx: KonteksL1, lingkup: string): Target | string {
  const l = lingkup.trim();
  const docs = ctx.index.docs;
  if (l === "semua")
    return {
      docs: [...docs],
      tempat:
        "seluruh berkas kasus (jawaban AI, halaman yang kami baca, profil Google, dan halaman situs klinik)",
      luas: true,
    };
  if (l === "situs") {
    const hosts = siteHosts(ctx);
    const own = docs.filter(
      (d) =>
        (d.kind === "situs" || d.kind === "halaman") &&
        !!d.url &&
        hosts.has(hostOf(d.url)),
    );
    return {
      docs: own,
      tempat: `seluruh situs ${[...hosts].join(", ")} yang kami baca (${new Set(own.map((d) => shortUrl(d.url!))).size} halaman)`,
      luas: true,
    };
  }
  const id = l === "profil" ? "P-1" : l;
  const one = docs.find((d) => d.id === id);
  if (!one)
    return `Lingkup pencarian tidak dikenal: "${l}" (pakai nomor bukti, "situs", "profil", atau "semua").`;
  // One page is searched under all its ids (`H-2` and the crawled copy).
  const same = one.url
    ? docs.filter((d) => d.url && shortUrl(d.url) === shortUrl(one.url!))
    : [one];
  return { docs: same, tempat: one.label, luas: false };
}

/** Several scopes as one target (a suggestion's `sasaran_bukti`). */
export function targetOf(ctx: KonteksL1, lingkup: string[]): Target | string {
  const parts: Target[] = [];
  for (const l of lingkup) {
    const t = scope(ctx, l);
    if (typeof t === "string") return t;
    parts.push(t);
  }
  if (!parts.length) return "Sasaran tanpa nomor bukti (sasaran_bukti).";
  const docs = new Map<string, SearchDoc>();
  for (const p of parts) for (const d of p.docs) docs.set(d.id, d);
  return {
    docs: [...docs.values()],
    tempat: parts.map((p) => p.tempat).join(" dan "),
    luas: parts.every((p) => p.luas),
  };
}

/** "harga:*", "rating:*", "jam:*": any value of that kind at all (the
 * number reader; for "jam", the opening-hours reader), for "the page writes
 * no price / rating / opening hours"; never a phrase (PR E4: P1). */
export const ANY_VALUE = /^\s*(harga|rating|jam)\s*:\s*\*\s*$/i;
/** Kept for the price-only paths and the tests. */
const ANY_PRICE = ANY_VALUE;
export type JenisNilai = "harga" | "rating" | "jam";
export const NILAI_KATA: Record<JenisNilai, string> = {
  harga: "harga",
  rating: "rating",
  jam: "jam buka",
};
const kindOf = (frasa: string) =>
  (ANY_VALUE.exec(frasa)?.[1].toLowerCase() as JenisNilai | undefined) ?? null;

export function anyValue(
  index: SearchIndex,
  kind: JenisNilai,
): {
  found: SearchHit[];
  uncertain: SearchHit[];
} {
  if (kind === "jam") return anyHours(index);
  return anyNumber(index, kind);
}

/** Opening hours anywhere in a document: a day followed by a time range. */
function anyHours(index: SearchIndex): {
  found: SearchHit[];
  uncertain: SearchHit[];
} {
  const found: SearchHit[] = [];
  for (const doc of index.docs) {
    if (doc.status !== "terambil") continue;
    for (const [text, gambar] of [
      [doc.text, false],
      [doc.gambar?.teks ?? "", true],
    ] as const) {
      const hours = bacaJam(text);
      if (!hours.size) continue;
      const at = /\d{1,2}[.:]\d{2}/.exec(text)?.index ?? 0;
      found.push({
        id: doc.id,
        kind: doc.kind,
        label: doc.label,
        around: text
          .slice(Math.max(0, at - 60), at + 60)
          .replace(/\s+/g, " ")
          .trim(),
        ...(gambar ? { gambar: true as const } : {}),
      });
      break;
    }
  }
  return { found, uncertain: [] };
}

function anyNumber(
  index: SearchIndex,
  kind: "harga" | "rating",
): {
  found: SearchHit[];
  uncertain: SearchHit[];
} {
  const found: SearchHit[] = [];
  const uncertain: SearchHit[] = [];
  for (const doc of index.docs) {
    if (doc.status !== "terambil") continue;
    const parts = [
      { text: doc.text, numbers: doc.numbers, gambar: undefined },
      ...(doc.gambar
        ? [
            {
              text: doc.gambar.teks,
              numbers: doc.gambar.numbers,
              gambar: true as const,
            },
          ]
        : []),
    ];
    const at = (text: string, m: { start: number; end: number }) =>
      text
        .slice(Math.max(0, m.start - 60), m.end + 60)
        .replace(/\s+/g, " ")
        .trim();
    let done = false;
    for (const p of parts) {
      const m = p.numbers.find((n) => n.kind === kind && !n.words);
      if (!m) continue;
      found.push({
        id: doc.id,
        kind: doc.kind,
        label: doc.label,
        around: at(p.text, m),
        ...(p.gambar ? { gambar: p.gambar } : {}),
      });
      done = true;
      break;
    }
    if (done) continue;
    for (const p of parts) {
      const m = p.numbers.find(
        (n) =>
          (n.kind === "ambigu" && n.could?.includes(kind)) ||
          (n.kind === kind && n.words),
      );
      if (!m) continue;
      uncertain.push({
        id: doc.id,
        kind: doc.kind,
        label: doc.label,
        around: at(p.text, m),
        ...(p.gambar ? { gambar: p.gambar } : {}),
      });
      break;
    }
  }
  return { found, uncertain };
}

function phraseProblem(frasa: string, error: PhraseError): MasalahL1 {
  return {
    jenis: "bentuk",
    teks: `Frasa "${frasa}" tidak bisa dicari (${
      error.reason === "telepon"
        ? "nomor telepon belum bisa dicari: kutip dari bukti"
        : error.reason === "nilai"
          ? "harga atau rating dicari sendiri: harga:…, harga:* (harga apa pun), atau rating:…"
          : error.reason === "angka"
            ? "angka di frasa hanya jam atau tahun"
            : "terlalu pendek"
    }).`,
  };
}

/**
 * Runs one search of an absence claim against its target, and code widens
 * it to the clinic's site and profile and to the whole case (A3).
 */
export function cariKlaim(
  ctx: KonteksL1,
  frasa: string,
  target: Target,
  lingkup: string,
): HasilCari | MasalahL1 {
  if (!frasa.trim()) return { jenis: "bentuk", teks: "Pencarian tanpa frasa." };
  const valueKind = kindOf(frasa);
  const price = valueKind !== null;
  let r: { found: SearchHit[]; uncertain: SearchHit[] };
  try {
    r = valueKind ? anyValue(ctx.index, valueKind) : cari(ctx.index, frasa);
  } catch (error) {
    if (!(error instanceof PhraseError)) throw error;
    return phraseProblem(frasa, error);
  }
  const inTarget = new Set(target.docs.map((d) => d.id));
  const own = ownDocs(ctx);
  const ditemukan = r.found.filter((h) => inTarget.has(h.id));
  // "Any price" elsewhere on the site says nothing about the target page.
  const diSitus = r.found.filter((h) => !inTarget.has(h.id) && own.has(h.id));
  const diLuar = r.found.filter((h) => !inTarget.has(h.id) && !own.has(h.id));
  const belumPasti: string[] = [];
  const dilewati: string[] = [];
  for (const d of target.docs) {
    const why =
      d.status === "gagal"
        ? `${d.id} (${d.label}) gagal diambil`
        : imageOnly(d)
          ? `${d.id} (${d.label}) hampir hanya berisi gambar; tulisan di dalam gambar tidak kami baca`
          : null;
    if (!why) continue;
    // In a wide target a failed member is listed; a failed page that IS
    // the target makes the claim unsure (R-16).
    if (target.luas) dilewati.push(why);
    else belumPasti.push(why);
  }
  for (const d of ctx.index.docs)
    if (!inTarget.has(d.id) && own.has(d.id) && d.status === "gagal")
      dilewati.push(`${d.id} (${d.label}) gagal diambil`);
  for (const h of r.uncertain.filter((u) => inTarget.has(u.id)))
    belumPasti.push(`angka di ${h.id} belum jelas maksudnya: "${h.around}"`);
  // A phrase that stands nowhere in the case proves nothing (Fable, PR
  // #265 round 2): a made-up phrase is never evidence of absence.
  let textPhrase = false;
  if (!price)
    try {
      textPhrase = "text" in searchQuery(frasa);
    } catch {
      textPhrase = false;
    }
  if (textPhrase && r.found.length === 0 && r.uncertain.length === 0)
    belumPasti.push(
      `frasa "${frasa}" tidak muncul di mana pun dalam berkas kasus, jadi bukan bukti ketiadaan`,
    );
  if (!price && diSitus.length)
    belumPasti.push(
      `tertulis di bagian lain situs atau profil Anda: ${diSitus
        .slice(0, 3)
        .map(
          (h) =>
            `${h.id} (${h.label}${h.gambar ? ", teks alternatif gambar" : ""}): "…${h.around.replace(/\s+/g, " ").trim()}…"`,
        )
        .join("; ")}`,
    );
  return {
    frasa,
    lingkup,
    tempat: target.tempat,
    dicari: target.docs.length,
    ditemukan,
    diSitus,
    diLuar,
    dilewati,
    belumPasti,
    tidakDiManaPun: r.found.length === 0 && r.uncertain.length === 0,
  };
}

const isHasil = (x: HasilCari | MasalahL1): x is HasilCari => "dicari" in x;

const hitText = (f: SearchHit) =>
  `${f.id} (${f.label}${f.gambar ? ", teks alternatif gambar" : ""}): "…${f.around.replace(/\s+/g, " ").trim()}…"`;

/** Where a search found the phrase, as the investigator gets it back. */
function foundText(h: HasilCari): string {
  const where = h.ditemukan.slice(0, 3).map(hitText).join("; ");
  const more =
    h.ditemukan.length > 3 ? `; dan ${h.ditemukan.length - 3} tempat lain` : "";
  return `"${h.frasa}" tertulis di ${where}${more}`;
}

/** Numbers that may stand outside a quote: a price or rating its own
 * `harga:`/`rating:` reference counts, an hour inside a `frasa:` reference,
 * or the value a search of the sentence looks for. */
function looseNumbers(k: Kalimat): string[] {
  const plain = k.teks.replace(QUOTE_OR_REF, (m) => " ".repeat(m.length));
  const refs = [
    ...k.teks.matchAll(/\{\{(?!kutip:)([^{}|]+?)(?:\s*\|\s*[xy])?\s*\}\}/g),
  ].map((m) => m[1].trim());
  const values: Array<{ kind: "harga" | "rating"; v: number }> = [];
  const spelled: string[] = [];
  for (const r of refs) {
    const m = /(?:^|\.)(harga|rating):(.+)$/.exec(r);
    if (m) {
      const v = readValue(m[1] as "harga" | "rating", m[2]);
      if (v !== undefined) values.push({ kind: m[1] as "harga", v });
    }
    const f = /(?:^|\.)frasa:(.+)$/.exec(r);
    if (f) spelled.push(f[1]);
  }
  for (const c of k.cari ?? []) {
    if (ANY_PRICE.test(c.frasa)) continue;
    try {
      const q = searchQuery(c.frasa);
      if ("kind" in q) values.push({ kind: q.kind, v: q.value });
      else spelled.push(c.frasa);
    } catch {
      // A search that cannot run is its own problem.
    }
  }
  const norm = (s: string) => s.replace(/:/g, ".").replace(/\s+/g, "");
  const out: string[] = [];
  for (const m of readNumbers("L1", plain)) {
    if (m.kind === "angka_lain" && m.why !== "jam") continue;
    const ok =
      m.kind === "angka_lain"
        ? spelled.some((s) => norm(s).includes(norm(m.text)))
        : values.some(
            (x) =>
              (m.kind === x.kind || m.kind === "ambigu") &&
              namesValue(m, x.kind, x.v),
          );
    if (!ok) out.push(m.text.trim());
  }
  return out;
}

export type HasilKalimat = {
  masalah: MasalahL1[];
  cari: HasilCari[];
};

/** The problems a set of searches adds to its claim. */
function searchProblems(hasil: HasilCari[]): MasalahL1[] {
  const out: MasalahL1[] = [];
  for (const r of hasil) {
    if (r.ditemukan.length)
      out.push({
        jenis: "ditemukan",
        teks: `Klaim ketiadaan ditolak: ${foundText(r)}.`,
      });
    else if (r.belumPasti.length)
      out.push({
        jenis: "belum-pasti",
        teks: `Belum dapat dipastikan: ${r.belumPasti.slice(0, 3).join("; ")}.`,
      });
  }
  return out;
}

/**
 * One sentence: `periksa` (references, quotes, typed counts, absolute
 * words), its kind's own basis, absence words only through a search, and
 * no price, rating or hour outside a quote or its own reference. `target`
 * replaces the sentence's own scopes (a suggestion's state now is searched
 * in the suggestion's target, whatever scope the writer named).
 */
export function checkKalimat(
  k: Kalimat,
  ctx: KonteksL1,
  peran: "temuan" | "judul" | "keadaan" | "sintesis",
  target?: { t: Target; lingkup: string },
): HasilKalimat {
  const masalah: MasalahL1[] = [];
  const hasil: HasilCari[] = [];
  if (k.kurang?.length)
    masalah.push({
      jenis: "bentuk",
      teks: `Kolom tidak ada atau salah jenis: ${k.kurang.join(", ")}.`,
    });
  if (!k.teks.trim())
    return {
      masalah: [{ jenis: "bentuk", teks: "Kalimat kosong." }],
      cari: [],
    };
  for (const p of periksa({ tahap: "L1", text: k.teks, book: ctx.book })
    .problems)
    masalah.push({ jenis: "periksa", teks: uraiMasalah(p) });
  const hasRef = /\{\{(?!kutip:)[^{}]+\}\}/.test(k.teks);
  const hasQuote = /\{\{kutip:/.test(k.teks);
  if (peran !== "judul") {
    const jenis = k.jenis;
    if (!["hitungan", "kutipan", "ketiadaan", "dugaan"].includes(jenis))
      masalah.push({
        jenis: "bentuk",
        teks: `Jenis klaim tidak dikenal: "${jenis}" (hitungan, kutipan, ketiadaan, atau dugaan).`,
      });
    if (peran === "keadaan" && jenis !== "kutipan" && jenis !== "ketiadaan")
      masalah.push({
        jenis: "bentuk",
        teks: "Keadaan sekarang harus berupa kutipan atau hasil pencarian (ketiadaan).",
      });
    if (jenis === "hitungan" && !hasRef)
      masalah.push({
        jenis: "bentuk",
        teks: "Kalimat hitungan tanpa rujukan {{kunci}}.",
      });
    if (jenis === "kutipan" && !hasQuote)
      masalah.push({
        jenis: "bentuk",
        teks: 'Kalimat kutipan tanpa {{kutip:ID:"teks"}}.',
      });
    if (jenis === "dugaan") {
      const t = k.temuan ?? [];
      if (!t.length)
        masalah.push({
          jenis: "dasar",
          teks: "Dugaan tanpa nomor temuan yang mendasarinya.",
        });
      for (const n of t)
        if (!ctx.temuan.has(n))
          masalah.push({
            jenis: "dasar",
            teks: `Dugaan bersandar pada Temuan ${n}, yang tidak ada.`,
          });
    }
    if (jenis === "ketiadaan") {
      const list = k.cari ?? [];
      if (!list.length || list.length > 3)
        masalah.push({
          jenis: "bentuk",
          teks: "Klaim ketiadaan butuh satu sampai tiga pencarian (frasa dan lingkup).",
        });
      for (const c of list.slice(0, 3)) {
        let t = target;
        if (!t) {
          const s = scope(ctx, c.lingkup);
          if (typeof s === "string") {
            masalah.push({ jenis: "bentuk", teks: s });
            continue;
          }
          t = { t: s, lingkup: c.lingkup };
        }
        const r = cariKlaim(ctx, c.frasa, t.t, t.lingkup);
        if (!isHasil(r)) masalah.push(r);
        else hasil.push(r);
      }
      masalah.push(...searchProblems(hasil));
    }
  }
  const absent = absenceIn(
    k.teks,
    peran === "judul" ? "judul" : k.jenis,
    ctx.book,
  );
  if (absent)
    masalah.push({
      jenis: "ketiadaan",
      teks:
        peran === "judul"
          ? `Judul memuat klaim ketiadaan "${absent}"; tulis sebagai kalimat ketiadaan dengan pencarian.`
          : `Klaim ketiadaan "${absent}": tulis sebagai kalimat ketiadaan dengan pencarian.`,
    });
  const loose = looseNumbers(k);
  if (loose.length)
    masalah.push({
      jenis: "angka",
      teks: `Angka di luar kutipan dan rujukan: ${loose.map((x) => `"${x}"`).join(", ")} (harga, rating, dan jam hanya lewat kutipan).`,
    });
  return { masalah, cari: hasil };
}

/** "tambah/sebutkan/tulis/tampilkan…": something is to be ADDED, so the
 * suggestion is an absence claim by type (A2), whatever its label. */
const ADD_VERB =
  /^\s*(?:tambah(?:kan)?|sebut(?:kan)?|tulis(?:kan)?|tampilkan|cantumkan|muat(?:kan)?|lengkapi|jelaskan|beri(?:kan)?|pasang|sertakan|tautkan|buat)\b/i;
export function isTambah(s: SaranL1): boolean {
  return s.jenis_perubahan === "tambah" || ADD_VERB.test(s.perubahan);
}

export type HasilSaranCek = {
  masalah: MasalahL1[];
  keadaan: HasilKalimat;
  /** The target in words, when known. */
  tempat: string | null;
  /** The target passages closest to the change (A4): for the card and the
   * reader, when the exact phrase was not found. */
  dekat: TempatTemuan[];
  /** PR E4: the ids of the target's documents (where the reader's passage
   * must stand). */
  sasaranIds: string[];
  /** PR E4 round 2: what code itself shows about the work (P1–P3). */
  bukti: BuktiPrioritas | null;
};

const STOP = new Set([
  "yang",
  "untuk",
  "dengan",
  "dari",
  "atau",
  "pada",
  "juga",
  "akan",
  "bisa",
  "sudah",
  "belum",
  "tidak",
  "anda",
  "halaman",
  "situs",
  "klinik",
  "kami",
  "menulis",
  "tulis",
  "selesai",
  "bila",
  "sebagai",
  "dalam",
  "apakah",
  "keadaan",
  "sekarang",
]);
/** A word's key: lower case, "th" as "t" (orthodontist / ortodonti), and
 * its first six letters. */
const keyOf = (w: string) => w.toLowerCase().replace(/th/g, "t").slice(0, 6);
const keysOf = (text: string) =>
  new Set(
    (text.toLowerCase().match(/\p{L}{4,}/gu) ?? [])
      .filter((w) => !STOP.has(w))
      .map(keyOf),
  );

/**
 * The passages of the target that share the most rare words with the
 * change and the claim (A4): code cannot judge meaning, but it can put the
 * closest lines in front of the reader ("Dokter Gigi Spesialis
 * Orthodontist" for "sebut dokter spesialis ortodonti"). Alt texts count as
 * passages too.
 */
export function terdekat(
  docs: SearchDoc[],
  query: string,
  n = 3,
): TempatTemuan[] {
  const want = keysOf(query);
  const passages: Array<TempatTemuan & { keys: Set<string> }> = [];
  const seen = new Set<string>();
  for (const d of docs) {
    if (d.status !== "terambil") continue;
    const sources: Array<[string, boolean]> = [[d.text, false]];
    if (d.gambar) sources.push([d.gambar.teks, true]);
    for (const [text, gambar] of sources)
      for (const raw of text.split(/\n+|(?<=[.!?])\s+/)) {
        const t = raw.replace(/[*#_]/g, "").replace(/\s+/g, " ").trim();
        if (t.length < 15 || seen.has(t.toLowerCase())) continue;
        seen.add(t.toLowerCase());
        passages.push({
          id: d.id,
          sumber: d.label,
          teks: t.length > 300 ? `${t.slice(0, 297)}…` : t,
          ...(gambar ? { gambar: true as const } : {}),
          keys: keysOf(t),
        });
      }
  }
  const df = new Map<string, number>();
  for (const p of passages)
    for (const k of p.keys) df.set(k, (df.get(k) ?? 0) + 1);
  const total = passages.length || 1;
  return passages
    .map((p) => ({
      p,
      score: [...want]
        .filter((k) => p.keys.has(k))
        .reduce((s, k) => s + Math.log(1 + total / (df.get(k) ?? 1)), 0),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map(({ p }) => ({
      id: p.id,
      sumber: p.sumber,
      teks: p.teks,
      ...(p.gambar ? { gambar: p.gambar } : {}),
    }));
}

/**
 * A suggestion (A2): its target is data (`sasaran_bukti`: evidence ids,
 * `situs`, `profil`). An "add X" suggestion is an absence claim by type:
 * its state now must be a `ketiadaan` sentence, searched by code in the
 * target (and widened, A3), whatever scope the writer named; "harga:*"
 * looks for any price. A quote in the state now must come from the
 * target, never from an AI answer.
 */
export function checkSaran(s: SaranL1, ctx: KonteksL1): HasilSaranCek {
  const masalah: MasalahL1[] = [];
  if (s.kurang?.length)
    masalah.push({
      jenis: "bentuk",
      teks: `Kolom saran tidak ada atau salah jenis: ${s.kurang.join(", ")}.`,
    });
  if (!s.sasaran.trim())
    masalah.push({ jenis: "bentuk", teks: "Saran tanpa sasaran." });
  if (!s.perubahan.trim())
    masalah.push({
      jenis: "bentuk",
      teks: "Saran tanpa perubahan yang diusulkan.",
    });
  if (s.jenis_perubahan !== "tambah" && s.jenis_perubahan !== "ubah")
    masalah.push({
      jenis: "bentuk",
      teks: 'jenis_perubahan harus "tambah" atau "ubah".',
    });
  if (!s.temuan.length)
    masalah.push({ jenis: "dasar", teks: "Saran tanpa nomor temuan." });
  for (const n of s.temuan)
    if (!ctx.temuan.has(n))
      masalah.push({
        jenis: "dasar",
        teks: `Saran bersandar pada Temuan ${n}, yang tidak ada.`,
      });
  for (const text of [s.sasaran, s.perubahan, s.pembanding ?? ""])
    for (const p of periksa({ tahap: "L1", text, book: ctx.book }).problems)
      masalah.push({ jenis: "periksa", teks: uraiMasalah(p) });
  const target = targetOf(ctx, s.sasaran_bukti);
  if (typeof target === "string") {
    masalah.push({ jenis: "bentuk", teks: target });
    return {
      masalah,
      keadaan: checkKalimat(s.keadaan_sekarang, ctx, "keadaan"),
      tempat: null,
      dekat: [],
      sasaranIds: [],
      bukti: null,
    };
  }
  const k = s.keadaan_sekarang;
  const inTarget = new Set(target.docs.map((d) => d.id));
  for (const m of k.teks.matchAll(/\{\{kutip:([A-Z]-[A-Z0-9]+(?:-\d+)?):/g)) {
    if (/^[CG]-/.test(m[1]))
      masalah.push({
        jenis: "bentuk",
        teks: `Kutipan jawaban AI (${m[1]}) bukan bukti keadaan halaman klinik; kutip dari sasaran (${s.sasaran_bukti.join(", ")}).`,
      });
    else if (!inTarget.has(m[1]))
      masalah.push({
        jenis: "bentuk",
        teks: `Kutipan keadaan sekarang harus dari sasaran (${s.sasaran_bukti.join(", ")}), bukan ${m[1]}.`,
      });
  }
  const at = { t: target, lingkup: s.sasaran_bukti.join(", ") };
  const keadaan = checkKalimat(k, ctx, "keadaan", at);
  // B1 (Fable, PR #265 round 2): the label is not a gate. EVERY suggestion
  // searches the new content it asks for in its target (widened, A3),
  // whatever its label, verb or the kind of its state-now sentence.
  if (k.jenis !== "ketiadaan") {
    const extra: HasilCari[] = [];
    for (const c of (k.cari ?? []).slice(0, 3)) {
      const r = cariKlaim(ctx, c.frasa, target, at.lingkup);
      if (isHasil(r)) extra.push(r);
      else keadaan.masalah.push(r);
    }
    keadaan.cari.push(...extra);
    keadaan.masalah.push(...searchProblems(extra));
  }
  if (!(k.cari ?? []).length)
    keadaan.masalah.push({
      jenis: "belum-pasti",
      teks: 'Belum dapat dipastikan: isi baru yang diminta saran ini tidak dicari (tulis "cari" dengan frasa isi baru itu, atau harga:*). Periksa potongan sasaran terdekat.',
    });
  for (const m of keadaan.masalah)
    masalah.push(
      m.jenis === "ditemukan"
        ? {
            jenis: "ditemukan",
            teks: `Saran meminta hal yang sudah ada. ${m.teks.replace(/^Klaim ketiadaan ditolak: /, "Keadaan sekarang ditolak: ")}`,
          }
        : m,
    );
  // A4 for every suggestion: the closest target passages.
  const dekat = !keadaan.cari.some((c) => c.ditemukan.length)
    ? terdekat(
        target.docs,
        [
          s.perubahan,
          k.teks.replace(QUOTE_OR_REF, " "),
          ...(k.cari ?? []).map((c) => c.frasa),
        ].join(" "),
      )
    : [];
  return {
    masalah,
    keadaan,
    tempat: target.tempat,
    dekat,
    sasaranIds: [...inTarget],
    bukti: buktiPrioritas(s, ctx, target, keadaan),
  };
}

/**
 * PR E4 round 2: what code itself can show about the work a suggestion asks
 * for. Whether that evidence is bound to the exact change is decided in
 * `kelayakanPrioritas`; this only gathers it, with evidence ids.
 */
export type BuktiPrioritas = {
  /** P1: value kinds whose "any value" search found none in a readable
   * target. */
  nilaiKosong: Array<{ nilai: JenisNilai; tempat: string }>;
  /** P2: gaps the fact book measures, each with its evidence ids. */
  celah: Array<{
    jenis:
      | "selisih-jam"
      | "selisih-rating"
      | "profil-hilang"
      | "halaman-tak-terbaca"
      | "nol-sebutan";
    teks: string;
    ids: string[];
    /** The value kind the gap is about (a mismatch). */
    nilai?: JenisNilai;
    /** Words a change about this gap names (the question's words, for a
     * count of 0). */
    kata?: string[];
  }>;
  /** P3: words in the outside quote and in the change that stand nowhere on
   * the clinic's site, profile or image texts. Never a priority by itself. */
  kata: {
    kata: string[];
    kutipan: { id: string; teks: string };
  } | null;
};

const QUOTE_ALL = /\{\{kutip:([A-Z]-[A-Z0-9]+(?:-\d+)?):"([^"{}]*)"\}\}/g;
const WORD_OF = (text: string) =>
  new Set(
    (text
      .replace(QUOTE_OR_REF, " ")
      .toLowerCase()
      .match(/\p{L}{4,}/gu) ?? []) as string[],
  );

function buktiPrioritas(
  s: SaranL1,
  ctx: KonteksL1,
  target: Target,
  keadaan: HasilKalimat,
): BuktiPrioritas {
  const own = ownDocs(ctx);
  const inTarget = new Set(target.docs.map((d) => d.id));
  const out: BuktiPrioritas = { nilaiKosong: [], celah: [], kata: null };
  // P1: an "any value" search with no hit and nothing unsure in the target.
  for (const c of keadaan.cari) {
    const kind = kindOf(c.frasa);
    if (kind && !c.ditemukan.length && !c.belumPasti.length)
      out.nilaiKosong.push({ nilai: kind, tempat: c.tempat });
  }
  // P2: a mismatch between the clinic's own site and its own profile (P-1,
  // the profile of this branch) in the state now's quotes, both in the
  // target: opening hours for the same day, or the rating.
  const quotes = [...s.keadaan_sekarang.teks.matchAll(QUOTE_ALL)]
    .map((m) => ({ id: m[1], teks: m[2] }))
    .filter((q) => inTarget.has(q.id) && own.has(q.id));
  const profil = quotes.filter((q) => q.id === "P-1");
  const situs = quotes.filter((q) => q.id !== "P-1");
  for (const a of situs)
    for (const b of profil) {
      const j: SelisihJam | null = selisihJam(a, b);
      if (j && !out.celah.some((x) => x.jenis === "selisih-jam"))
        out.celah.push({
          jenis: "selisih-jam",
          nilai: "jam",
          ids: [a.id, b.id],
          teks: `selisih jam buka terukur: hari ${j.hari}, ${j.a.id} menulis ${j.a.jam}, ${j.b.id} menulis ${j.b.jam}`,
        });
      const ra = readNumbers(a.id, a.teks).filter((n) => n.kind === "rating");
      const rb = readNumbers(b.id, b.teks).filter((n) => n.kind === "rating");
      if (
        ra.length === 1 &&
        rb.length === 1 &&
        ra[0].low !== rb[0].low &&
        !out.celah.some((x) => x.jenis === "selisih-rating")
      )
        out.celah.push({
          jenis: "selisih-rating",
          nilai: "rating",
          ids: [a.id, b.id],
          teks: `selisih rating terukur: ${a.id} menulis ${ra[0].low}, ${b.id} menulis ${rb[0].low}`,
        });
    }
  // P2: the gap the writer names, checked against the data.
  if (s.celah === "profil-hilang") {
    const p = ctx.index.docs.find((d) => d.id === "P-1");
    if (!p || p.status !== "terambil")
      out.celah.push({
        jenis: "profil-hilang",
        ids: p ? ["P-1"] : [],
        kata: ["profil"],
        teks: p
          ? "profil Google klinik (P-1) gagal diambil"
          : "profil Google klinik tidak ada di data audit",
      });
  }
  if (s.celah === "halaman-tak-terbaca" && target.docs.length) {
    const bad = target.docs.filter((d) => d.status === "gagal" || imageOnly(d));
    if (bad.length === target.docs.length && !target.luas)
      out.celah.push({
        jenis: "halaman-tak-terbaca",
        ids: bad.map((d) => d.id),
        kata: ["teks", "tulisan"],
        teks: `${bad[0].id} (${bad[0].label}) ${bad[0].status === "gagal" ? "tidak bisa dibaca sebagai teks" : "hampir hanya berisi gambar"}`,
      });
  }
  if (s.celah === "nol-sebutan" && s.kunci) {
    const f = lookupFact(ctx.book, s.kunci);
    const code = /^(?:chatgpt|google|jawaban)\.([A-Z]\d+)\./.exec(s.kunci)?.[1];
    const ids = code
      ? Object.keys(ctx.book.evidence).filter((id) =>
          new RegExp(`^[CG]-${code}-`).test(id),
        )
      : [];
    const question = ids.length
      ? (/“([^”]+)”/.exec(ctx.book.evidence[ids[0]].label)?.[1] ?? "")
      : "";
    const words = [...WORD_OF(question)].filter((w) => !STOP.has(w));
    if (f && f.x === 0 && f.y > 0 && words.length)
      out.celah.push({
        jenis: "nol-sebutan",
        ids: ids.slice(0, 5),
        kata: words,
        teks: `${s.kunci} bernilai 0 dari ${f.y} untuk “${question}”`,
      });
  }
  // P3 (Fable's variant D): a quote from outside the clinic; the words it
  // shares with the change, minus the target's own words, that stand
  // nowhere on the clinic's site, profile or image texts.
  const luar = [...(s.pembanding ?? "").matchAll(QUOTE_ALL)]
    .map((m) => ({ id: m[1], teks: m[2] }))
    .filter((q) => !own.has(q.id) && ctx.book.evidence[q.id]);
  if (luar.length) {
    const ownText = ctx.index.docs
      .filter((d) => own.has(d.id))
      .map((d) => `${d.text}\n${d.gambar?.teks ?? ""}`.toLowerCase())
      .join("\n");
    const change = WORD_OF(s.perubahan);
    const skip = WORD_OF(s.sasaran);
    for (const q of luar) {
      const words = [...WORD_OF(q.teks)].filter(
        (w) =>
          change.has(w) &&
          !skip.has(w) &&
          !STOP.has(w) &&
          !new RegExp(`(?<![\\p{L}])${w}(?![\\p{L}])`, "u").test(ownText),
      );
      if (words.length) {
        out.kata = { kata: words, kutipan: q };
        break;
      }
    }
  }
  return out;
}

// ------------------------------------------------------------ one part

/** A sentence, judul or suggestion dropped by code after the one return. */
export type DibuangL1 = { bagian: string; kalimat: string; alasan: string[] };

/** A kept sentence with the searches behind it (for the sheet). */
export type KalimatLolos = Kalimat & { id: string; cariHasil: HasilCari[] };

export type TemuanLolos = {
  nomor: number;
  judul: string;
  lihat: KalimatLolos[];
  penilaian: KalimatLolos[];
  arti: KalimatLolos[];
};

/**
 * - `lolos`: a change to something the target quotes (presence, checked);
 * - `tidak-ditemukan`: an "add X" whose exact phrases code did not find in
 *   the target, its site or profile: never "lolos" on the writer's phrase
 *   alone; the card shows the closest target passages (A4);
 * - `belum-pasti`: the target failed, is images only, or the phrase stands
 *   elsewhere on the clinic's site or profile;
 * - `ditolak`: found in the target, or a fault that survived the return.
 */
export type StatusSaran =
  "lolos" | "tidak-ditemukan" | "belum-pasti" | "ditolak";

export type CariTampil = {
  frasa: string;
  tempat: string;
  dicari: number;
  ditemukan: TempatTemuan[];
  diSitus: TempatTemuan[];
  diLuar: TempatTemuan[];
  dilewati: string[];
  belumPasti: string[];
  tidakDiManaPun: boolean;
};

export type SaranHasil = {
  nomor: number;
  sasaran: string;
  /** The target as data (evidence ids, `situs`, `profil`). */
  sasaranBukti: string[];
  perubahan: string;
  jenisPerubahan: "tambah" | "ubah";
  temuan: number[];
  status: StatusSaran;
  /** 1 to 3 when it is a priority; null otherwise. */
  prioritas: number | null;
  /** Why it was refused, why it is not sure, or why it left the
   * priorities. */
  alasan: string[];
  keadaan: {
    /** As written, with its `{{…}}` (the sheet keeps them for L3). */
    teks: string;
    /** As the card shows it, filled by code. */
    tampil: string;
    jenis: JenisKlaim;
    kutipan: Array<{ id: string; sumber: string; teks: string }>;
    cari: CariTampil[];
  };
  /** The target passages closest to the change (A4). */
  dekat: TempatTemuan[];
  /** A1: what code found on the FIRST answer for this number; a
   * correction can never remove it. */
  jejak: string[];
  /** Sentences dropped from the findings it names (the E2 card field). */
  dasarDibuang: string[];
  /** PR E4: the ids of the target's documents (the reader's passage must
   * stand in one of them). */
  sasaranIds?: string[];
  /** PR E4 round 2: what code itself shows about the work (P1–P3). */
  bukti?: BuktiPrioritas | null;
  /** The value kind the writer said the change is about (P1). */
  jenisNilai?: JenisNilai;
  /** PR E4 (Astra; round 2): whether code lets it be a priority, and why,
   * in the founder's words. `bentuk`: the evidence form that made it one
   * (P1 a value kind absent, P2 a measured gap); `calon`: word evidence
   * only (P3), a priority only when Yasir approves it on the card. */
  kelayakan?: {
    layak: boolean;
    alasan: string;
    bentuk?: "P1" | "P2";
    calon?: boolean;
    /** What code proved, bound to the change ("tidak ada harga di H-2"). */
    terbukti?: string;
  };
  /** PR E4 round 2: Yasir approved this word-evidence candidate on the
   * card (report version it was approved on). */
  disetujui?: string;
  /** A bundle code built from the frozen case (`fakta-berkas.ts`): its
   * gap is proven by code, whoever proposed it. */
  berkas?: BerkasSaran;
  /** The investigator's own suggestion proves the same gap as this
   * bundle: it is shown on the card, never written apart. */
  gabungKe?: number;
  /** Kept by the synthesis as a labelled observation (at most two, after
   * the proven suggestions); a priority only when Yasir approves (P3). */
  pengamatan?: boolean;
  /** The investigator's outside quote for this suggestion. */
  pembanding?: string;
};

/** Every numbered item of a part with its first problems. */
export type DaftarMasalah = Array<{
  id: string;
  teks: string;
  masalah: MasalahL1[];
}>;

/** The ids of a part's sentences, in order. */
function itemsOf(
  b: BagianL1,
): Array<
  | { id: string; t: TemuanL1; k: Kalimat; peran: "temuan" | "judul" }
  | { id: string; s: SaranL1 }
> {
  const out: ReturnType<typeof itemsOf> = [];
  for (const t of b.temuan) {
    out.push({
      id: `T${t.nomor}.judul`,
      t,
      k: {
        teks: t.judul,
        jenis: "kutipan",
        ...(t.kurang?.length ? { kurang: t.kurang } : {}),
      },
      peran: "judul",
    });
    [...t.lihat, ...t.penilaian, ...t.arti].forEach((k, i) =>
      out.push({ id: `T${t.nomor}.${i + 1}`, t, k, peran: "temuan" }),
    );
  }
  for (const s of b.saran) out.push({ id: `S${s.nomor}`, s });
  return out;
}

/** Fact keys and evidence ids a text names, and how many of them code
 * knows (AC-07 measures this on the FIRST answer, before any return). */
export function knownRefs(
  texts: string[],
  book: FactBook,
): { total: number; dikenal: number } {
  let total = 0;
  let dikenal = 0;
  for (const t of texts) {
    for (const m of t.matchAll(
      /\{\{(?!kutip:)([^{}|]+?)(?:\s*\|\s*[xy])?\s*\}\}/g,
    )) {
      total += 1;
      if (lookupFact(book, m[1].trim())) dikenal += 1;
    }
    for (const m of t.matchAll(/\{\{kutip:([A-Z]-[A-Z0-9]+(?:-\d+)?):/g)) {
      total += 1;
      if (book.evidence[m[1]]) dikenal += 1;
    }
  }
  return { total, dikenal };
}

function textsOf(b: BagianL1): string[] {
  const out: string[] = [];
  for (const t of b.temuan)
    for (const k of [...t.lihat, ...t.penilaian, ...t.arti]) out.push(k.teks);
  for (const s of b.saran)
    out.push(s.sasaran, s.perubahan, s.keadaan_sekarang.teks);
  return out;
}

/** The numbers a part's findings take: the next after those before it. */
export function findingNumbers(parts: BagianL1[]): Set<number> {
  return new Set(parts.flatMap((p) => p.temuan.map((t) => t.nomor)));
}

/** The first check of a part: its problems by number (empty: no return). */
export function masalahBagian(b: BagianL1, ctx: KonteksL1): DaftarMasalah {
  const out: DaftarMasalah = [];
  const seen = new Set<string>();
  for (const item of itemsOf(b)) {
    const masalah: MasalahL1[] = [];
    if (seen.has(item.id))
      masalah.push({
        jenis: "bentuk",
        teks: `Nomor ${item.id} dipakai dua kali.`,
      });
    seen.add(item.id);
    if ("s" in item) {
      masalah.push(...checkSaran(item.s, ctx).masalah);
      if (masalah.length)
        out.push({ id: item.id, teks: item.s.sasaran, masalah });
      continue;
    }
    masalah.push(...checkKalimat(item.k, ctx, item.peran).masalah);
    if (masalah.length) out.push({ id: item.id, teks: item.k.teks, masalah });
  }
  return out;
}

/** The part after the one return: replacements put in place by number. */
export function applyKoreksi(b: BagianL1, k: KoreksiL1 | null): BagianL1 {
  if (!k) return b;
  const kal = k.kalimat ?? {};
  const sar = k.saran ?? {};
  return {
    temuan: b.temuan.map((t) => {
      const pick = (list: Kalimat[], offset: number) =>
        list.flatMap((x, i) => {
          const id = `T${t.nomor}.${offset + i + 1}`;
          if (!(id in kal)) return [{ ...x, nomorAsli: id }];
          const r = kal[id];
          return r ? [{ ...r, nomorAsli: id }] : [];
        });
      const judulId = `T${t.nomor}.judul`;
      return {
        ...t,
        judul: judulId in kal ? (kal[judulId]?.teks ?? "") : t.judul,
        lihat: pick(t.lihat, 0),
        penilaian: pick(t.penilaian, t.lihat.length),
        arti: pick(t.arti, t.lihat.length + t.penilaian.length),
      };
    }),
    saran: b.saran.flatMap((s) => {
      const id = `S${s.nomor}`;
      if (!(id in sar)) return [s];
      const r = sar[id];
      return r ? [{ ...r, nomor: s.nomor }] : [];
    }),
  };
}

/** A1: what the first answer's searches found, by item number: hits in
 * the target ("ditemukan") and elsewhere on the clinic's own site, with
 * the ids of the places found. */
function firstFinds(
  asli: BagianL1,
  ctx: KonteksL1,
): Map<string, { teks: string[]; ids: Set<string> }> {
  const out = new Map<string, { teks: string[]; ids: Set<string> }>();
  for (const item of itemsOf(asli)) {
    const r =
      "s" in item
        ? (() => {
            const c = checkSaran(item.s, ctx);
            return { masalah: c.masalah, cari: c.keadaan.cari };
          })()
        : checkKalimat(item.k, ctx, item.peran);
    const teks = r.masalah
      .filter(
        (m) =>
          m.jenis === "ditemukan" ||
          (m.jenis === "belum-pasti" &&
            m.teks.includes("tertulis di bagian lain")),
      )
      .map((m) => m.teks);
    if (!teks.length) continue;
    const ids = new Set(
      r.cari.flatMap((c) => [...c.ditemukan, ...c.diSitus].map((h) => h.id)),
    );
    out.set(item.id, { teks, ids });
  }
  return out;
}

/**
 * The final check of a part, after its one return: what still fails is
 * dropped (a title with a problem keeps only its number); a suggestion
 * whose only problem is "belum dapat dipastikan" stays with that status.
 * `asli` is the part as first written: what its searches found stays
 * attached to the item number (A1), so a correction that swaps the phrase
 * or the scope cannot wash a hit out.
 */
export function finalBagian(
  asli: BagianL1,
  b: BagianL1,
  ctx: KonteksL1,
  koreksi: KoreksiL1 | null,
): {
  temuan: TemuanLolos[];
  saran: Array<{
    s: SaranL1;
    status: StatusSaran;
    alasan: string[];
    keadaan: HasilKalimat;
    dekat: TempatTemuan[];
    jejak: string[];
    sasaranIds?: string[];
    bukti?: BuktiPrioritas | null;
  }>;
  dropped: DibuangL1[];
} {
  const dropped: DibuangL1[] = [];
  const first = firstFinds(asli, ctx);
  const replaced = (id: string) =>
    !!koreksi && (id in (koreksi.kalimat ?? {}) || id in (koreksi.saran ?? {}));
  const withdrawn = (id: string, teks: string, label: string) => {
    const k = koreksi?.kalimat ?? {};
    const s = koreksi?.saran ?? {};
    if ((id in k && k[id] === null) || (id in s && s[id] === null))
      dropped.push({
        bagian: label,
        kalimat: teks,
        alasan: [
          "Ditarik penyelidik sesudah dikembalikan.",
          ...(first.get(id)?.teks ?? []),
        ],
      });
  };
  for (const t of asli.temuan) {
    [...t.lihat, ...t.penilaian, ...t.arti].forEach((k, i) =>
      withdrawn(`T${t.nomor}.${i + 1}`, k.teks, `Temuan ${t.nomor}`),
    );
  }
  for (const s of asli.saran)
    withdrawn(`S${s.nomor}`, s.sasaran, `Saran ${s.nomor}`);
  /** B3: a sentence whose first search found text keeps that trace under
   * its ORIGINAL number, whatever replaces it; the only replacement that
   * stands is a quote of a place the search found. */
  const kept = (id: string, k: Kalimat) => {
    const f = replaced(id) ? first.get(id) : undefined;
    if (!f) return [];
    const quotes = [
      ...k.teks.matchAll(/\{\{kutip:([A-Z]-[A-Z0-9]+(?:-\d+)?):/g),
    ].map((m) => m[1]);
    if (k.jenis === "kutipan" && quotes.some((q) => f.ids.has(q))) return [];
    return [
      `Pencarian jawaban pertama (${id}) tetap berlaku: ${f.teks.join(" ")} Kalimat ini hanya boleh ditarik atau diganti kutipan dari tempat yang ditemukan.`,
    ];
  };

  const temuan: TemuanLolos[] = b.temuan.map((t) => {
    const keep = (list: Kalimat[], offset: number) =>
      list.flatMap((k, i): KalimatLolos[] => {
        const id = k.nomorAsli ?? `T${t.nomor}.${offset + i + 1}`;
        const r = checkKalimat(k, ctx, "temuan");
        const stays = kept(id, k);
        if (!r.masalah.length && !stays.length)
          return [{ ...k, id, cariHasil: r.cari }];
        dropped.push({
          bagian: `Temuan ${t.nomor}. ${t.judul}`.trim(),
          kalimat: k.teks,
          alasan: [...stays, ...r.masalah.map((m) => m.teks)],
        });
        return [];
      });
    const judul = checkKalimat(
      {
        teks: t.judul,
        jenis: "kutipan",
        ...(t.kurang?.length ? { kurang: t.kurang } : {}),
      },
      ctx,
      "judul",
    );
    if (judul.masalah.length)
      dropped.push({
        bagian: `Temuan ${t.nomor}`,
        kalimat: t.judul,
        alasan: judul.masalah.map((m) => m.teks),
      });
    return {
      nomor: t.nomor,
      judul: judul.masalah.length ? "" : t.judul,
      lihat: keep(t.lihat, 0),
      penilaian: keep(t.penilaian, t.lihat.length),
      arti: keep(t.arti, t.lihat.length + t.penilaian.length),
    };
  });
  const saran = b.saran.map((s) => {
    const id = `S${s.nomor}`;
    const r = checkSaran(s, ctx);
    const jejak = first.get(id)?.teks ?? [];
    // A1 / B2: a suggestion whose first search found it in the target stays
    // refused, whatever the correction says (label, phrase, scope, kind).
    const washed =
      replaced(id) &&
      jejak.some((j) => j.startsWith("Saran meminta hal yang sudah ada"))
        ? [
            `Pencarian jawaban pertama (${id}) sudah menemukannya; koreksi tidak bisa menghapus temuan itu.`,
          ]
        : [];
    const faults = [
      ...washed,
      ...r.masalah.filter((m) => m.jenis !== "belum-pasti").map((m) => m.teks),
    ];
    const unsure = r.masalah
      .filter((m) => m.jenis === "belum-pasti")
      .map((m) => m.teks);
    // Searched and not found, whatever the label: never "lolos" (B1).
    const status: StatusSaran = faults.length
      ? "ditolak"
      : unsure.length
        ? "belum-pasti"
        : "tidak-ditemukan";
    return {
      s,
      status,
      alasan: faults.length ? faults : unsure,
      keadaan: r.keadaan,
      dekat: r.dekat,
      jejak,
      sasaranIds: r.sasaranIds,
      bukti: r.bukti,
    };
  });
  return { temuan, saran, dropped };
}

// ------------------------------------------------------------ the sheet

/** What a search basis reads like in the sheet, written by code: the
 * phrases searched, where, what could not be searched, and the fixed
 * wording of a "tidak tertulis" (Fable, PR #264 round 3; PR #265, A4). */
function basisText(list: HasilCari[] | CariTampil[]): string {
  const byPlace = new Map<string, string[]>();
  for (const h of list)
    byPlace.set(h.tempat, [
      ...(byPlace.get(h.tempat) ?? []),
      kindOf(h.frasa)
        ? `${NILAI_KATA[kindOf(h.frasa)!]} apa pun`
        : `"${h.frasa}"`,
    ]);
  const skipped = new Set(list.flatMap((h) => h.dilewati));
  const kinds = [...new Set(list.map((h) => kindOf(h.frasa)))];
  return `(${[...byPlace]
    .map(([tempat, f]) => `dicari ${f.join(", ")} di ${tempat}`)
    .join(
      "; ",
    )}: ${kinds.length === 1 && kinds[0] ? `tidak ada ${NILAI_KATA[kinds[0]]} yang terbaca` : "frasa persis tidak ditemukan"}; tidak tertulis sebagai teks di halaman yang kami baca${skipped.size ? `, kecuali ${skipped.size} sumber yang gagal diambil atau hanya berisi gambar` : ""})`;
}

function sentenceText(k: KalimatLolos): string {
  const t = k.teks.trim();
  if (k.jenis !== "ketiadaan" || !k.cariHasil.length) return t;
  return `${t} ${basisText(k.cariHasil)}`;
}

/** One item returned to the investigator, and what came back for it. */
export type Dikembalikan = {
  id: string;
  teks: string;
  masalah: string[];
  /** The replacement's text; null: withdrawn; undefined: left as it was. */
  pengganti?: string | null;
};

export type HasilLembar = {
  /** The assembled sheet the writer (L3) reads. */
  text: string;
  dropped: DibuangL1[];
  saran: SaranHasil[];
  /** `dugaan` sentences kept, for the card (AC-02 last row). */
  dugaan: Array<{ id: string; teks: string; temuan: number[] }>;
  /** Items returned to the investigator once. */
  dikembalikan: number;
  /** The returned items, with their problems and replacements. */
  kembali?: Dikembalikan[];
  /** Known references in the investigator's FIRST answers. */
  rujukan: { total: number; dikenal: number };
  /** PR E4: every kept sentence by its number, as the writer (L3) gets it:
   * `T3.2` (finding 3), `C1` (story), `K1` (answer to the owner). */
  klaim?: KlaimLembar[];
  /** PR E4: the titles of the findings that stand, by number. */
  judulTemuan?: Record<number, string>;
};

/** One kept sentence of the sheet with its number (PR E4). `teks` keeps its
 * `{{…}}` and, for an absence, the search basis code wrote. */
export type KlaimLembar = {
  id: string;
  /** The finding it belongs to; null for the story and the answer. */
  temuan: number | null;
  jenis: JenisKlaim;
  teks: string;
  /** `dugaan` only: the findings it rests on. */
  dasar?: number[];
};

/** A finding stands when at least one sentence other than a guess is kept. */
function stands(t: TemuanLolos): boolean {
  return [...t.lihat, ...t.penilaian, ...t.arti].some(
    (k) => k.jenis !== "dugaan",
  );
}

const tampilHit = (f: SearchHit): TempatTemuan => ({
  id: f.id,
  sumber: f.label,
  teks: f.around.replace(/\s+/g, " ").trim(),
  ...(f.gambar ? { gambar: true as const } : {}),
});

function evidenceOf(
  keadaan: HasilKalimat,
  k: Kalimat,
  book: FactBook,
): SaranHasil["keadaan"] {
  return {
    teks: k.teks,
    // As the founder reads it: references and quotes filled by code.
    tampil: renderRefs(k.teks, book).text,
    jenis: k.jenis,
    kutipan: [
      ...k.teks.matchAll(
        /\{\{kutip:([A-Z]-[A-Z0-9]+(?:-\d+)?):"([^"{}]*)"\}\}/g,
      ),
    ].map((m) => ({
      id: m[1],
      sumber: book.evidence[m[1]]?.label ?? `bukti ${m[1]} tidak dikenal`,
      teks: m[2],
    })),
    cari: keadaan.cari.map((h) => ({
      frasa: h.frasa,
      tempat: h.tempat,
      dicari: h.dicari,
      ditemukan: h.ditemukan.slice(0, 5).map(tampilHit),
      diSitus: h.diSitus.slice(0, 5).map(tampilHit),
      diLuar: h.diLuar.slice(0, 3).map(tampilHit),
      dilewati: h.dilewati,
      belumPasti: h.belumPasti,
      tidakDiManaPun: h.tidakDiManaPun,
    })),
  };
}

/**
 * PR E4 (Astra `84-astra-e4.md`, point 3): may this suggestion be a
 * priority? Only when code itself has shown the new work, before L3
 * writes, so a wrong suggestion never depends on the reader noticing it:
 *
 * - "harga apa pun" (`harga:*`) searched in a target code could read, and
 *   no price read there: the number reader reads every price form, not one
 *   phrase;
 * - or a measured mismatch: the clinic's own site and its own Google
 *   profile give two different opening hours for the same day (the change
 *   is "confirm the right hours, then make them the same").
 *
 * "Frasa persis tidak ditemukan" and "belum dapat dipastikan" are not
 * proof: an empty phrase search only says the writer's words are not
 * there. Two arbitrary quotes or the label `ubah` are not proof either.
 */
export function kelayakanPrioritas(
  s: SaranHasil,
): NonNullable<SaranHasil["kelayakan"]> {
  if (s.status === "ditolak")
    return { layak: false, alasan: "saran ini ditolak kode." };
  const b = s.bukti;
  const ubah = instruction(s.perubahan);
  const unbound: string[] = [];
  // P1: a value kind absent, bound to the change.
  for (const n of b?.nilaiKosong ?? []) {
    if (s.jenisNilai && s.jenisNilai !== n.nilai) {
      unbound.push(
        `kode tidak menemukan ${NILAI_KATA[n.nilai]} di ${n.tempat}, tetapi saran ini menyatakan dirinya tentang ${NILAI_KATA[s.jenisNilai]}`,
      );
      continue;
    }
    const bound = bindsTo(ubah, VALUE_WORDS[n.nilai], NILAI_KATA[n.nilai]);
    if (bound !== true) {
      unbound.push(
        `kode tidak menemukan ${NILAI_KATA[n.nilai]} apa pun di ${n.tempat}, tetapi ${bound}`,
      );
      continue;
    }
    const terbukti = `tidak ada ${NILAI_KATA[n.nilai]} yang terbaca di ${n.tempat}`;
    return {
      layak: true,
      bentuk: "P1",
      terbukti,
      alasan: `${terbukti} (kode membaca semua ${NILAI_KATA[n.nilai]} di sana), dan perubahan ini tentang ${NILAI_KATA[n.nilai]}: pekerjaan baru.`,
    };
  }
  // P2: a measured gap in the fact book, bound to the change. A count of 0
  // is not one (Fable, PR #267 round 2): it proves the clinic is not named,
  // not that the work is undone; it is word-level evidence (P3) below.
  let nol: string | null = null;
  for (const c of b?.celah ?? []) {
    if (c.jenis === "nol-sebutan") {
      const bound = bindsTo(
        ubah,
        new RegExp(
          `(?<!\\p{L})(?:${(c.kata ?? []).join("|")})(?!\\p{L})`,
          "iu",
        ),
        (c.kata ?? []).join(" / "),
      );
      if (bound === true)
        nol = `${c.teks} (${c.ids.join(", ") || "data audit"}): klinik tidak disebut untuk pertanyaan itu, tetapi ini belum membuktikan pekerjaan ini belum dikerjakan`;
      continue;
    }
    const bound = c.nilai
      ? bindsTo(ubah, VALUE_WORDS[c.nilai], NILAI_KATA[c.nilai])
      : bindsTo(
          ubah,
          new RegExp(
            `(?<!\\p{L})(?:${(c.kata ?? []).join("|")})(?!\\p{L})`,
            "iu",
          ),
          (c.kata ?? []).join(" / "),
        );
    if (bound !== true) {
      unbound.push(
        `${c.teks} (${c.ids.join(", ") || "tanpa nomor bukti"}), tetapi ${bound}`,
      );
      continue;
    }
    return {
      layak: true,
      bentuk: "P2",
      terbukti: c.teks,
      alasan: `${c.teks} (${c.ids.join(", ") || "data audit"}).${c.jenis.startsWith("selisih") ? " Yang layak disarankan: konfirmasi nilai yang benar, lalu samakan." : ""}`,
    };
  }
  // P3: word-level evidence only (words absent from the site, or a count of
  // 0 for a question the change names). Never a priority by itself; Yasir
  // may approve.
  if (b?.kata || nol) {
    const why = b?.kata
      ? `kata ${b.kata.kata.map((w) => `"${w}"`).join(", ")} ada di perubahan dan di ${b.kata.kutipan.id}, tetapi tidak ada di situs, profil, atau teks gambar klinik yang kami baca. Bisa saja tertulis dengan kata lain`
      : nol!;
    if (s.disetujui)
      return {
        layak: true,
        calon: true,
        terbukti: why,
        alasan: `calon prioritas dengan bukti kata, disetujui Yasir pada versi ${s.disetujui}: ${why}.`,
      };
    return {
      layak: false,
      calon: true,
      terbukti: why,
      alasan: `calon prioritas, bukti kata: ${why}. Menjadi prioritas hanya bila Yasir menyetujuinya di kartu.`,
    };
  }
  return {
    layak: false,
    alasan: unbound.length
      ? `${unbound.join("; ")}.`
      : s.status === "tidak-ditemukan"
        ? "frasa persis tidak ditemukan bukan bukti bahwa klinik belum menuliskannya; tidak ada bukti kode yang terikat pada perubahan ini."
        : "keadaan sekarang belum dapat dipastikan; tidak ada nilai yang terbukti kosong, tidak ada celah terukur, dan tidak ada bukti kata untuk perubahan ini.",
  };
}

/** The value reader's own names for its kinds (not a list of suggestion
 * types): a change "about" a kind names it. */
const VALUE_WORDS: Record<JenisNilai, RegExp> = {
  harga: /(?<!\p{L})(?:(?:harga|biaya|tarif)(?:nya)?|rp)(?!\p{L})/iu,
  jam: /(?<!\p{L})jam(?:nya)?(?!\p{L})/iu,
  rating: /(?<!\p{L})(?:rating|bintang)(?:nya)?(?!\p{L})/iu,
};

/** The instruction part of a change: its sentences, without "Selesai
 * bila …" (how the clinic knows it is done). */
function instruction(perubahan: string): string[] {
  return perubahan
    .split(/(?<=[.!?])\s+/)
    .map((x) => x.trim())
    .filter((x) => x && !/^selesai\s+bila\b/i.test(x));
}

/**
 * Is the change itself about this? Its instruction must name it. A list
 * inside the change ("harga tiap jenis behel: metal, keramik,
 * self-ligating, clear aligner") is detail of ONE job, never several: the
 * comma split that read it as four jobs is gone (AC-07). A change that also
 * names another value kind is two jobs. Returns true, or why not.
 */
function bindsTo(ubah: string[], words: RegExp, name: string): true | string {
  if (!ubah.some((x) => words.test(x)))
    return `perubahan ini tidak tentang ${name}`;
  // Another value kind named in the same change is a combined change too.
  for (const [k, re] of Object.entries(VALUE_WORDS))
    if (re !== words && ubah.some((x) => re.test(x)))
      return `saran ini gabungan: juga menyebut ${NILAI_KATA[k as JenisNilai]}. Pecah saran ini`;
  return true;
}

/** A bundle as a suggestion of the sheet: proven by code, so it may be a
 * priority; its "change" is the proven gap (the writer writes the work). */
function saranOfBerkas(b: BerkasSaran, book: FactBook): SaranHasil {
  const teks = b.keadaan.join(" ") || b.inti;
  return {
    nomor: b.nomor,
    sasaran: b.sasaran,
    sasaranBukti: b.sasaranIds,
    perubahan: b.inti,
    jenisPerubahan: b.jenis === "selisih-jam" ? "ubah" : "tambah",
    temuan: [],
    status: "lolos",
    prioritas: null,
    alasan: [],
    keadaan: {
      teks,
      tampil: renderRefs(teks, book).text,
      jenis: "kutipan",
      kutipan: [...teks.matchAll(QUOTE_ALL)].map((m) => ({
        id: m[1],
        sumber: book.evidence[m[1]]?.label ?? m[1],
        teks: m[2],
      })),
      cari: [],
    },
    dekat: [],
    jejak: b.jejak,
    dasarDibuang: [],
    sasaranIds: b.sasaranIds,
    bukti: null,
    kelayakan: {
      layak: true,
      bentuk: b.jenis === "harga-halaman" ? "P1" : "P2",
      terbukti: b.inti,
      alasan: `berkas kode: ${b.inti}.`,
    },
    berkas: b,
  };
}

/** Does the investigator's suggestion prove the same gap as the bundle? */
function sameGap(s: SaranHasil, b: BerkasSaran): boolean {
  const ids = new Set([...(s.sasaranIds ?? []), ...s.sasaranBukti]);
  switch (b.jenis) {
    case "harga-halaman":
      return (
        (s.jenisNilai === "harga" ||
          !!s.bukti?.nilaiKosong.some((n) => n.nilai === "harga")) &&
        b.sasaranIds.some((id) => ids.has(id))
      );
    case "selisih-jam":
      return (
        s.jenisNilai === "jam" ||
        !!s.bukti?.celah.some((c) => c.jenis === "selisih-jam")
      );
    case "kata-profil":
      return (
        (ids.has("P-1") || ids.has("profil")) &&
        !!b.kata &&
        new RegExp(`(?<!\\p{L})${b.kata}`, "iu").test(
          `${s.sasaran} ${s.perubahan}`,
        )
      );
  }
}

/**
 * Assembles the sheet from the final parts and the synthesis: the story and
 * the answer to the owner's decision, the findings that stand (with their
 * search basis written by code), and the suggestions with their state now,
 * priorities first. A guess resting only on findings that fell is dropped;
 * a suggestion whose findings all fell is refused.
 *
 * Bundles (`fakta-berkas.ts`) join the suggestions as proven work. The
 * synthesis ranks them; a bundle it neither ranks nor gives a reason for is
 * never dropped silently: code ranks it while there is room (at most
 * three), and otherwise records why it is not a priority. The
 * investigator's own suggestion that proves the same gap as a bundle joins
 * that bundle. At most two other suggestions the synthesis keeps as
 * observations are labelled, never priorities without Yasir (P3).
 */
export function rakitLembar(input: {
  book: FactBook;
  parts: ReturnType<typeof finalBagian>[];
  sintesis: {
    cerita: KalimatLolos[];
    jawaban: KalimatLolos[];
    prioritas: number[];
    belumPrioritas: Array<{ saran: number; alasan: string }>;
    alasanPrioritas?: Array<{ saran: number; alasan: string }>;
    pengamatan?: Array<{ saran: number; alasan: string }>;
  };
  /** The bundles of the frozen case, numbered after the suggestions. */
  berkas?: BerkasSaran[];
  dropped: DibuangL1[];
  dikembalikan: number;
  kembali?: Dikembalikan[];
  rujukan: { total: number; dikenal: number };
}): HasilLembar {
  const dropped = [...input.dropped];
  const temuan = input.parts.flatMap((p) => p.temuan);
  const standing = new Set(temuan.filter(stands).map((t) => t.nomor));
  // A guess on fallen findings only goes.
  const guessOk = (k: KalimatLolos, bagian: string) => {
    if (k.jenis !== "dugaan") return true;
    if ((k.temuan ?? []).some((n) => standing.has(n))) return true;
    dropped.push({
      bagian,
      kalimat: k.teks,
      alasan: ["Temuan dasar dugaan ini gugur."],
    });
    return false;
  };
  const kept = temuan
    .filter((t) => standing.has(t.nomor))
    .map((t) => ({
      ...t,
      lihat: t.lihat.filter((k) => guessOk(k, `Temuan ${t.nomor}. ${t.judul}`)),
      penilaian: t.penilaian.filter((k) =>
        guessOk(k, `Temuan ${t.nomor}. ${t.judul}`),
      ),
      arti: t.arti.filter((k) => guessOk(k, `Temuan ${t.nomor}. ${t.judul}`)),
    }));
  const cerita = input.sintesis.cerita.filter((k) =>
    guessOk(k, "2. Cerita utama"),
  );
  const jawaban = input.sintesis.jawaban.filter((k) =>
    guessOk(k, "2. Cerita utama"),
  );
  const dasarOf = (nums: number[]) =>
    dropped
      .filter((d) => {
        const m = /^Temuan\s+(\d+)\b/.exec(d.bagian);
        return !!m && nums.includes(Number(m[1]));
      })
      .map((d) => `${d.bagian}: ${d.kalimat}`);

  const saran: SaranHasil[] = input.parts
    .flatMap((p) => p.saran)
    .map(({ s, status, alasan, keadaan, dekat, jejak, sasaranIds, bukti }) => {
      let st = status;
      const why = [...alasan];
      if (st !== "ditolak" && !s.temuan.some((n) => standing.has(n))) {
        st = "ditolak";
        why.push("Semua temuan dasar saran ini gugur.");
      }
      return {
        nomor: s.nomor,
        sasaran: s.sasaran,
        sasaranBukti: s.sasaran_bukti,
        perubahan: s.perubahan,
        jenisPerubahan: isTambah(s) ? "tambah" : s.jenis_perubahan,
        temuan: s.temuan,
        status: st,
        prioritas: null,
        alasan: why,
        keadaan: evidenceOf(keadaan, s.keadaan_sekarang, input.book),
        dekat,
        jejak,
        dasarDibuang: dasarOf(s.temuan),
        ...(sasaranIds ? { sasaranIds } : {}),
        bukti: bukti ?? null,
        ...(s.jenis_nilai ? { jenisNilai: s.jenis_nilai } : {}),
        ...(s.pembanding ? { pembanding: s.pembanding } : {}),
      };
    });
  // Priorities (PR E4, Astra point 3): only a suggestion whose new work
  // code has shown may be one, both in the synthesis' order and when code
  // fills an empty list. An empty phrase search is not that proof.
  for (const s of saran) s.kelayakan = kelayakanPrioritas(s);
  const berkas = input.berkas ?? [];
  const bundles = berkas.map((b) => saranOfBerkas(b, input.book));
  // The investigator's suggestion that proves a bundle's gap joins it.
  for (const s of saran) {
    if (s.status === "ditolak") continue;
    const b = berkas.find((x) => sameGap(s, x));
    if (!b) continue;
    s.gabungKe = b.nomor;
    s.kelayakan = {
      layak: false,
      alasan: `membuktikan celah yang sama dengan berkas kode S${b.nomor}; ditulis lewat berkas itu.`,
    };
    s.alasan.push(`Digabung ke berkas kode S${b.nomor}.`);
  }
  // Yasir's decision (Fable, PR #277 B5): an investigator's suggestion is
  // never a priority by itself, even one code proves; it is a candidate he
  // may approve on the card (the P3 path). Only bundles are ranked.
  for (const s of saran) {
    if (s.gabungKe || s.status === "ditolak" || !s.kelayakan!.layak) continue;
    if (s.disetujui) continue;
    s.kelayakan = {
      ...s.kelayakan!,
      layak: false,
      calon: true,
      alasan: `${s.kelayakan!.alasan} Usulan penyelidik: menjadi prioritas hanya bila Yasir menyetujuinya di kartu.`,
    };
  }
  const all = [...saran, ...bundles];
  const find = (n: number) => {
    const s = all.find((x) => x.nomor === n);
    return s?.gabungKe ? all.find((x) => x.nomor === s.gabungKe) : s;
  };
  let rank = 0;
  for (const n of input.sintesis.prioritas) {
    const s = find(n);
    if (!s || s.status === "ditolak" || s.prioritas !== null || rank >= 3)
      continue;
    if (!s.kelayakan!.layak) {
      s.alasan.push(`Dikeluarkan dari prioritas: ${s.kelayakan!.alasan}`);
      continue;
    }
    s.prioritas = ++rank;
  }
  for (const a of input.sintesis.alasanPrioritas ?? []) {
    const s = find(a.saran);
    if (s && s.prioritas !== null && a.alasan.trim())
      s.alasan.push(`Alasan penyelidik: ${a.alasan.trim()}`);
  }
  // A bundle needs its OWN reason: one given for a suggestion that joined
  // it is not one.
  for (const b of input.sintesis.belumPrioritas) {
    const s = all.find((x) => x.nomor === b.saran);
    if (s && s.prioritas === null && b.alasan.trim())
      s.alasan.push(`Belum prioritas menurut penyelidik: ${b.alasan.trim()}`);
  }
  // A proven bundle is never dropped without a recorded reason.
  for (const b of bundles) {
    if (b.prioritas !== null) continue;
    if (b.alasan.some((a) => a.startsWith("Belum prioritas menurut"))) continue;
    if (rank < 3) {
      b.prioritas = ++rank;
      b.alasan.push(
        "Prioritas dipilih kode: berkas terbukti ini tidak diberi peringkat atau alasan oleh sintesis.",
      );
    } else
      b.alasan.push(
        "Bukan prioritas: sudah ada tiga prioritas, dan sintesis tidak memberi alasan untuk berkas ini.",
      );
  }
  for (const s of saran)
    if (
      s.prioritas === null &&
      s.status !== "ditolak" &&
      !s.gabungKe &&
      !s.kelayakan!.layak &&
      !s.alasan.some((a) => a.startsWith("Dikeluarkan dari prioritas"))
    )
      s.alasan.push(`Bukan prioritas: ${s.kelayakan!.alasan}`);
  // At most two observations: the investigator's own suggestions with a
  // quote of the target and an outside quote, after the proven ones.
  let seen = 0;
  for (const p of input.sintesis.pengamatan ?? []) {
    const s = saran.find((x) => x.nomor === p.saran);
    if (
      seen >= 2 ||
      !s ||
      s.status === "ditolak" ||
      s.prioritas !== null ||
      s.gabungKe ||
      s.pengamatan
    )
      continue;
    const outside = /\{\{kutip:[A-Z]-[A-Z0-9-]+:"/.test(s.pembanding ?? "");
    if (!s.keadaan.kutipan.length || !outside) {
      s.alasan.push(
        "Bukan pengamatan: pengamatan butuh kutipan dari sasaran dan kutipan dari jawaban AI atau halaman pesaing.",
      );
      continue;
    }
    s.pengamatan = true;
    seen++;
    s.kelayakan = {
      ...s.kelayakan!,
      calon: true,
      alasan: `pengamatan penyelidik${p.alasan.trim() ? `: ${p.alasan.trim()}` : ""}. Menjadi prioritas hanya bila Yasir menyetujuinya di kartu.`,
    };
  }
  saran.push(...bundles);

  // The sheet text.
  const o: string[] = ["## 2. Cerita utama", ""];
  if (cerita.length) o.push(cerita.map(sentenceText).join(" "), "");
  if (jawaban.length) o.push(jawaban.map(sentenceText).join(" "), "");
  o.push("## 8. Temuan", "");
  for (const t of kept) {
    o.push(`### Temuan ${t.nomor}.${t.judul ? ` ${t.judul}` : ""}`, "");
    if (t.lihat.length) {
      o.push("**Yang kami lihat.**");
      for (const k of t.lihat) o.push(`- ${sentenceText(k)}`);
      o.push("");
    }
    if (t.penilaian.length)
      o.push(
        `**Penilaian kami.** ${t.penilaian.map(sentenceText).join(" ")}`,
        "",
      );
    if (t.arti.length)
      o.push(
        `**Artinya bagi klinik Anda.** ${t.arti.map(sentenceText).join(" ")}`,
        "",
      );
  }
  const ranked = saran
    .filter((s) => s.prioritas !== null)
    .sort((a, b) => a.prioritas! - b.prioritas!);
  const rest = saran.filter(
    (s) => s.prioritas === null && s.status !== "ditolak",
  );
  const saranText = (s: SaranHasil) => {
    if (s.berkas)
      return [
        `- Sasaran: ${s.sasaran} (berkas kode)`,
        ...berkasBaris(s.berkas, input.book),
      ];
    const unsure = s.keadaan.cari.flatMap((c) => c.belumPasti);
    const keadaan =
      s.keadaan.jenis !== "ketiadaan" || !s.keadaan.cari.length
        ? s.keadaan.teks
        : unsure.length
          ? `${s.keadaan.teks} (belum dapat dipastikan: ${unsure.slice(0, 3).join("; ")})`
          : `${s.keadaan.teks} ${basisText(s.keadaan.cari)}`;
    return [
      `- Sasaran: ${s.sasaran}`,
      `- Keadaan sekarang: ${keadaan}`,
      ...(s.dekat.length
        ? [
            `- Potongan sasaran yang paling dekat dengan perubahan ini (periksa apakah sudah menjawabnya): ${s.dekat
              .map(
                (d) =>
                  `"${d.teks}" (${d.id}${d.gambar ? ", teks alternatif gambar" : ""})`,
              )
              .join("; ")}`,
          ]
        : []),
      `- Perubahan: ${s.perubahan}`,
      `- Dasar: ${s.temuan.map((n) => `Temuan ${n}`).join(", ")}`,
    ];
  };
  o.push("## 10. Saran", "");
  ranked.forEach((s) => {
    o.push(`### Saran ${s.prioritas}. ${s.sasaran}`, "", ...saranText(s), "");
  });
  if (rest.length) {
    o.push("## 11. Belum menjadi prioritas", "");
    for (const s of rest)
      o.push(
        `### ${s.sasaran}`,
        "",
        ...saranText(s),
        ...s.alasan.map((a) => `- ${a}`),
        "",
      );
  }
  const dugaan = [
    ...cerita,
    ...jawaban,
    ...kept.flatMap((t) => [...t.lihat, ...t.penilaian, ...t.arti]),
  ]
    .filter((k) => k.jenis === "dugaan")
    .map((k) => ({ id: k.id, teks: k.teks, temuan: k.temuan ?? [] }));
  const klaimOf = (k: KalimatLolos, temuan: number | null): KlaimLembar => ({
    id: k.id,
    temuan,
    jenis: k.jenis,
    teks: sentenceText(k),
    ...(k.jenis === "dugaan" ? { dasar: k.temuan ?? [] } : {}),
  });
  const klaim: KlaimLembar[] = [
    ...cerita.map((k) => klaimOf(k, null)),
    ...jawaban.map((k) => klaimOf(k, null)),
    ...kept.flatMap((t) =>
      [...t.lihat, ...t.penilaian, ...t.arti].map((k) => klaimOf(k, t.nomor)),
    ),
  ];
  return {
    text:
      o
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim() + "\n",
    dropped,
    saran,
    dugaan,
    dikembalikan: input.dikembalikan,
    ...(input.kembali ? { kembali: input.kembali } : {}),
    rujukan: input.rujukan,
    klaim,
    judulTemuan: Object.fromEntries(kept.map((t) => [t.nomor, t.judul])),
  };
}

/** The synthesis sentences after its one return: kept or dropped. */
export function finalSintesis(
  s: SintesisL1,
  koreksi: KoreksiL1 | null,
  ctx: KonteksL1,
): {
  cerita: KalimatLolos[];
  jawaban: KalimatLolos[];
  dropped: DibuangL1[];
} {
  const dropped: DibuangL1[] = [];
  const kal = koreksi?.kalimat ?? {};
  const run = (list: Kalimat[], p: string) =>
    list.flatMap((k0, i): KalimatLolos[] => {
      const id = `${p}${i + 1}`;
      if (id in kal && kal[id] === null) {
        dropped.push({
          bagian: "2. Cerita utama",
          kalimat: k0.teks,
          alasan: ["Ditarik penyelidik sesudah dikembalikan."],
        });
        return [];
      }
      const k = id in kal && kal[id] ? kal[id]! : k0;
      const r = checkKalimat(k, ctx, "sintesis");
      // A1: a hit of the first answer stays with its number.
      const firstHit =
        k !== k0 && k.jenis === "ketiadaan"
          ? checkKalimat(k0, ctx, "sintesis")
              .masalah.filter((m) => m.jenis === "ditemukan")
              .map(
                (m) =>
                  `Pencarian jawaban pertama (${id}) tetap berlaku: ${m.teks}`,
              )
          : [];
      if (!r.masalah.length && !firstHit.length)
        return [{ ...k, id, cariHasil: r.cari }];
      dropped.push({
        bagian: "2. Cerita utama",
        kalimat: k.teks,
        alasan: [...firstHit, ...r.masalah.map((m) => m.teks)],
      });
      return [];
    });
  return {
    cerita: run(s.cerita, "C"),
    jawaban: run(s.jawaban_keputusan, "K"),
    dropped,
  };
}

/** The synthesis' first problems by number. */
export function masalahSintesis(s: SintesisL1, ctx: KonteksL1): DaftarMasalah {
  const out: DaftarMasalah = [];
  const run = (list: Kalimat[], p: string) =>
    list.forEach((k, i) => {
      const m = checkKalimat(k, ctx, "sintesis").masalah;
      if (m.length) out.push({ id: `${p}${i + 1}`, teks: k.teks, masalah: m });
    });
  run(s.cerita, "C");
  run(s.jawaban_keputusan, "K");
  return out;
}

export function sintesisTexts(s: SintesisL1): string[] {
  return [...s.cerita, ...s.jawaban_keputusan].map((k) => k.teks);
}

export { textsOf as bagianTexts };

// ------------------------------------------------------------ the calls

/** Four bounded finding parts (Astra: plan → four parts → synthesis). */
export const BAGIAN = 4;
/** The evidence texts one part receives, at most (characters). */
export const PART_EVIDENCE_CHARS = 40_000;
/** One evidence text in a part, at most (characters). */
export const ONE_EVIDENCE_CHARS = 8_000;

export { L1_TOKENS } from "./call-table";

export const L1_SYSTEM = `Anda penyelidik laporan AI visibility Nuave untuk klinik gigi. Anda menulis lembar temuan sebagai data JSON, bukan sebagai teks bebas. Kode memeriksa setiap kalimat dan merakit lembarnya.

Aturan setiap kalimat (objek {"teks", "jenis", ...}):
- "hitungan": setiap jumlah ditulis sebagai rujukan {{kunci}} dari kamus fakta, misalnya {{chatgpt.P2.sendiri}}, {{jawaban.harga:650000}}, {{chatgpt.frasa:gigi palsu}}. Jangan mengetik "3 dari 5" atau "5 jawaban".
- "kutipan": {{kutip:ID:"teks persis"}} dari bukti bernomor (C-, G-, H-, P-). Harga, rating, dan jam hanya boleh tampil di dalam kutipan atau sebagai nilai rujukan harga:/rating:.
- "ketiadaan": klaim "tidak tertulis", "tidak ada", "belum menulis", "tidak tahu" hanya lewat pencarian yang dijalankan kode: "cari": [{"frasa": "...", "lingkup": "H-2" | "situs" | "semua"}]. Bila frasa ditemukan, klaim ditolak. Pilih lingkup sesuai klaim: satu halaman untuk klaim tentang halaman itu, "situs" untuk klaim tentang situs klinik, "semua" untuk seluruh berkas kasus.
- "dugaan": penilaian atau dugaan, dengan "temuan": [nomor temuan yang mendasarinya].
Klaim bahwa sesuatu tidak ada, tidak disebut, tidak tertulis, kurang jelas, terpotong, atau hanya ada di gambar (dengan kata apa pun) hanya boleh di kalimat ketiadaan. Kode juga mencari frasa Anda di seluruh situs, profil Google, dan seluruh berkas kasus; yang ditemukan di sana tetap tercatat walaupun Anda mengoreksi kalimatnya. Kata mutlak ("selalu", "tidak pernah", "sekali pun") butuh rujukannya sendiri di klausa yang sama.

Setiap saran: {"nomor", "sasaran", "sasaran_bukti": [nomor bukti halaman klinik, "situs", atau "profil"], "keadaan_sekarang": kalimat tentang keadaan sasaran itu sekarang, "perubahan", "jenis_perubahan": "tambah" | "ubah", "temuan": [nomor]}. Saran yang menambahkan, menyebut, menulis, atau menampilkan sesuatu adalah klaim ketiadaan: keadaan_sekarang wajib berjenis ketiadaan, dan kode mencari frasanya di sasaran_bukti (pakai "harga:*" untuk "tidak ada harga apa pun"). Kutipan untuk keadaan sekarang harus dari sasaran itu sendiri, bukan dari jawaban AI. Data yang gagal diambil tidak boleh menjadi dasar saran.

Satu saran, satu perubahan. Tulis keadaan sasaran apa adanya; kode yang menilai bukti dan prioritas. Kolom yang bisa Anda isi bila memang sesuai: "jenis_nilai": "harga" | "jam" | "rating" bila perubahannya tentang nilai itu (dengan "cari" "harga:*", "jam:*", atau "rating:*" di sasaran); "celah": "profil-hilang" bila profil Google klinik tidak ada di data, "halaman-tak-terbaca" bila halaman sasaran tidak terbaca sebagai teks, "nol-sebutan" (dengan "kunci" hitungan bernilai 0) bila saran menjawab pertanyaan yang tidak menyebut klinik; "pembanding": kutipan {{kutip:ID:"…"}} dari jawaban AI atau halaman klinik lain yang memuat isi yang diusulkan. Kode memeriksa setiap kolom terhadap data.

Jawab hanya dengan JSON, tanpa teks lain.`;

/** The evidence ids with their sources and status, for the plan. */
export function evidenceList(book: FactBook): string {
  return Object.values(book.evidence)
    .map(
      (r) =>
        `${r.id} · ${r.label}${r.status === "terambil" ? "" : ` · ${r.status === "gagal" ? "gagal diambil" : "tidak muncul"}`}`,
    )
    .join("\n");
}

function dictionary(book: FactBook): string {
  return JSON.stringify(compactFacts(book));
}

export function rencanaPrompt(input: {
  book: FactBook;
  clinic: string;
  area: string;
  website: string;
  keputusan: string;
  layanan: string[];
}): string {
  return [
    `Klinik: ${input.clinic}, ${input.area} (${input.website}).`,
    `Layanan yang ingin dikembangkan pemilik: ${input.layanan.join(", ") || "tidak disebut"}.`,
    `Keputusan yang sedang ditimbang pemilik: ${input.keputusan || "tidak disebut"}.`,
    "",
    "=== KAMUS FAKTA ===",
    dictionary(input.book),
    "",
    "=== DAFTAR BUKTI ===",
    evidenceList(input.book),
    "",
    `Langkah 1 (rencana, singkat). Tulis JSON {"keputusan_pemilik", "pertanyaan": [pertanyaan yang harus dijawab laporan], "dugaan_awal", "bukti_pembantah": [bukti yang bisa membantah dugaan awal], "bagian": [${BAGIAN} objek {"fokus", "bukti": [nomor bukti yang teksnya Anda perlukan untuk bagian itu]}]}. Setiap bagian menerima paling banyak ${PART_EVIDENCE_CHARS} karakter teks bukti.`,
  ].join("\n");
}

/** The evidence texts a part asked for, cut to the part's bound. */
export function evidenceTexts(book: FactBook, ids: string[]): string {
  const out: string[] = [];
  let used = 0;
  for (const id of [...new Set(ids)]) {
    const r = book.evidence[id];
    if (!r) {
      out.push(`=== ${id} ===\n(tidak dikenal)`);
      continue;
    }
    if (r.status !== "terambil") {
      out.push(
        `=== ${id} · ${r.label} ===\n(${r.status === "gagal" ? "gagal diambil: tidak boleh menjadi dasar klaim atau saran" : "tidak muncul"})`,
      );
      continue;
    }
    const room = PART_EVIDENCE_CHARS - used;
    if (room <= 200) {
      out.push(
        `=== ${id} · ${r.label} ===\n(tidak dikirim: batas bagian ini penuh)`,
      );
      continue;
    }
    const text = r.text.slice(0, Math.min(ONE_EVIDENCE_CHARS, room));
    used += text.length;
    out.push(
      `=== ${id} · ${r.label} ===\n${text}${text.length < r.text.length ? "\n(dipotong)" : ""}`,
    );
  }
  return out.join("\n\n");
}

export function bagianPrompt(input: {
  book: FactBook;
  rencana: RencanaL1;
  rencanaText: string;
  ke: number;
  temuanMulai: number;
  saranMulai: number;
  /** PR E5b: one half of a part whose answer was cut: its evidence ids
   * (numbers unchanged) and which half (1 or 2). The focus stays. */
  bukti?: string[];
  paruh?: 1 | 2;
}): string {
  const part = input.rencana.bagian[input.ke - 1];
  const half = input.paruh && input.bukti ? input.paruh : null;
  return [
    "=== RENCANA ANDA ===",
    input.rencanaText.trim(),
    "",
    "=== KAMUS FAKTA ===",
    dictionary(input.book),
    "",
    half
      ? `=== TEKS BUKTI UNTUK BAGIAN ${input.ke}, PARUH ${half} DARI 2 ===`
      : `=== TEKS BUKTI UNTUK BAGIAN ${input.ke} ===`,
    evidenceTexts(input.book, half ? input.bukti! : part.bukti),
    "",
    half
      ? `Langkah 2.${input.ke} (bagian ${input.ke} dari ${BAGIAN}, paruh ${half} dari 2): ${part.fokus}\nJawaban pertama untuk bagian ini terpotong, jadi buktinya dibagi dua. Paruh ini hanya menerima bukti ${input.bukti!.join(", ")}; tulis temuan dan saran dari bukti ini saja.`
      : `Langkah 2.${input.ke} (bagian ${input.ke} dari ${BAGIAN}): ${part.fokus}`,
    `Tulis JSON {"temuan": [{"nomor", "judul", "lihat": [kalimat], "penilaian": [kalimat], "arti": [kalimat]}], "saran": [saran]}. Nomor temuan mulai ${input.temuanMulai}; nomor saran mulai ${input.saranMulai}. Judul temuan tidak memuat angka atau klaim ketiadaan.`,
  ].join("\n");
}

export function koreksiPrompt(input: {
  asli: string;
  masalah: DaftarMasalah;
}): string {
  return [
    "=== JAWABAN ANDA ===",
    input.asli.trim(),
    "",
    "=== YANG DITOLAK KODE ===",
    ...input.masalah.map(
      (m) =>
        `${m.id}: "${m.teks.slice(0, 300)}"\n${m.masalah.map((x) => `  - ${x.teks}`).join("\n")}`,
    ),
    "",
    'Langkah koreksi (satu kali). Tulis JSON {"kalimat": {"<nomor>": kalimat baru atau null}, "saran": {"S<n>": saran baru atau null}} hanya untuk nomor di atas. null berarti ditarik. Yang masih gagal sesudah ini dibuang kode dan dicatat.',
  ].join("\n");
}

/** The suggestion's real status for the synthesis (an outside review on
 * PR E4: since B1 no suggestion is "lolos", so "not lolos" is not "unsure"). */
const STATUS_SINTESIS: Record<StatusSaran, string> = {
  lolos: "lolos",
  "tidak-ditemukan": "dicari kode di sasaran: tidak ditemukan",
  "belum-pasti": "belum dapat dipastikan",
  ditolak: "ditolak",
};

export function sintesisPrompt(input: {
  rencanaText: string;
  temuan: string;
  saran: SaranHasil[];
  /** The bundles code built from the frozen case, with the fact book to
   * show their numbers. */
  berkas?: { list: BerkasSaran[]; book: FactBook };
}): string {
  const berkas = input.berkas?.list ?? [];
  const saran = input.saran.filter((s) => s.status !== "ditolak" && !s.berkas);
  return [
    "=== RENCANA ANDA ===",
    input.rencanaText.trim(),
    "",
    "=== TEMUAN YANG LOLOS PEMERIKSAAN KODE ===",
    input.temuan.trim(),
    "",
    "=== BERKAS SARAN DARI KODE (kekurangan yang terbukti) ===",
    ...(berkas.length
      ? berkas.flatMap((b) => [
          `S${b.nomor}. ${b.sasaran}`,
          ...berkasBaris(b, input.berkas!.book, true),
          "",
        ])
      : ["(tidak ada: kode tidak menemukan kekurangan yang terukur)", ""]),
    "=== SARAN DARI BAGIAN ANDA ===",
    ...saran.map(
      (s) =>
        `S${s.nomor} [${s.gabungKe ? `sama dengan berkas S${s.gabungKe}` : `${STATUS_SINTESIS[s.status]}; ${s.jenisPerubahan}; ${s.kelayakan?.layak ? "boleh menjadi prioritas" : "tidak boleh menjadi prioritas"}`}] ${s.sasaran}: ${s.perubahan} (Temuan ${s.temuan.join(", ")})`,
    ),
    "",
    `Langkah 3 (sintesis, singkat). Tulis JSON {"cerita": [kalimat], "jawaban_keputusan": [kalimat], "prioritas": [paling banyak 3 nomor dari berkas atau saran yang boleh menjadi prioritas, yang terpenting dulu], "alasan_prioritas": [{"saran", "alasan"}], "belum_prioritas": [{"saran", "alasan"}], "pengamatan": [paling banyak 2 {"saran", "alasan"}]}. Kalimat dugaan menyebut nomor temuan yang lolos.`,
    "Urutkan berkas menurut keputusan pemilik dan pertanyaan pasien yang terdampak; tulis alasannya di alasan_prioritas. Setiap berkas yang tidak masuk prioritas wajib ada di belum_prioritas dengan alasannya. Kode tidak menulis kalimat saran; penulis laporan menulisnya dari berkas ini.",
    "pengamatan: paling banyak dua saran dari bagian Anda yang tidak terbukti kode tetapi berguna, masing-masing dengan kutipan halaman klinik dan kutipan jawaban AI atau halaman pesaing. Pengamatan ditulis sesudah saran terbukti, diberi label, dan tidak menjadi prioritas kecuali disetujui pemilik Nuave.",
  ].join("\n");
}
