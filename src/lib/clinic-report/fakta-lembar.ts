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
 * A suggestion names its target, the state now (a quote or a search, as a
 * sentence of its own), the change, and the findings it rests on. A search
 * that finds the change already done refuses the suggestion; a state that
 * cannot be made sure keeps the suggestion as "belum dapat dipastikan", and
 * an "add X" suggestion resting on it leaves the priorities (it is listed,
 * never kept silently).
 */
import { renderRefs } from "./fact-refs";
import { lookupFact, compactFacts, type FactBook } from "./fact-book";
import {
  cari,
  imageOnly,
  narrowIndex,
  PhraseError,
  searchQuery,
  shortUrl,
  type SearchDoc,
  type SearchHit,
  type SearchIndex,
} from "./evidence-table";
import { hostOf } from "./answer-text";
import { namesValue, readNumbers, readValue } from "./numbers";
import { periksa, uraiMasalah } from "./periksa";

// ------------------------------------------------------------------ shapes

export type JenisKlaim = "hitungan" | "kutipan" | "ketiadaan" | "dugaan";

/** A search code runs for a `ketiadaan` claim: a phrase (or `harga:…`,
 * `rating:…`) and its scope: an evidence id (`H-2`, `P-1`, `S-60`), `situs`
 * (every page of the clinic's own site) or `semua` (the whole case). */
export type Cari = { frasa: string; lingkup: string };

export type Kalimat = {
  teks: string;
  jenis: JenisKlaim;
  /** `ketiadaan` only: one to three searches, all of which must find
   * nothing. */
  cari?: Cari[];
  /** `dugaan` only: the findings it rests on. */
  temuan?: number[];
};

export type TemuanL1 = {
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
  /** The state now, with its own evidence: a quote or a search. */
  keadaan_sekarang: Kalimat;
  perubahan: string;
  /** "tambah": something new is to be written; "ubah": something there
   * changes. */
  jenis_perubahan: "tambah" | "ubah";
  temuan: number[];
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

function json(text: string): unknown {
  const t = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start < 0 || end < start) throw new UnreadableSheetError("bukan JSON");
  try {
    return JSON.parse(t.slice(start, end + 1));
  } catch (error) {
    throw new UnreadableSheetError(
      error instanceof Error ? error.message.slice(0, 120) : "JSON rusak",
    );
  }
}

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

function asKalimat(x: unknown): Kalimat {
  const o = obj(x);
  const cariRaw = o.cari;
  const list = Array.isArray(cariRaw) ? cariRaw : cariRaw ? [cariRaw] : [];
  return {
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
  return {
    nomor: Number(o.nomor) || 0,
    sasaran: str(o.sasaran),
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
      return {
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

export function parseSintesis(text: string): SintesisL1 {
  const o = obj(json(text));
  return {
    cerita: arr(o.cerita).map(asKalimat),
    jawaban_keputusan: arr(o.jawaban_keputusan).map(asKalimat),
    prioritas: nums(o.prioritas),
    belum_prioritas: arr(o.belum_prioritas).map((b) => ({
      saran: Number(obj(b).saran) || 0,
      alasan: str(obj(b).alasan),
    })),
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

/** A search code ran, for the card and the sheet. */
export type HasilCari = {
  frasa: string;
  lingkup: string;
  /** Where it searched, in words. */
  tempat: string;
  /** Documents searched. */
  dicari: number;
  ditemukan: SearchHit[];
  /** Why "tidak ada" cannot be sure here, when it cannot. */
  belumPasti: string[];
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
/** An absence claim outside a quote: only a search may make one (R-05). */
const ABSENCE =
  /\b(?:tidak|belum|tak)\s+(?:ada|menulis(?:kan)?|mencantumkan|tercantum|tertulis|memuat|menjelaskan|menampilkan|tahu|diketahui|ditemukan|menemukan)\b|\btanpa\s+(?:keterangan|penjelasan)\b/i;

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

/** The documents a scope covers, and the scope in words; a string when the
 * scope is unknown. */
function scope(
  ctx: KonteksL1,
  lingkup: string,
): { docs: SearchDoc[]; tempat: string } | string {
  const l = lingkup.trim();
  const docs = ctx.index.docs;
  if (l === "semua")
    return {
      docs: [...docs],
      tempat:
        "seluruh berkas kasus (jawaban AI, halaman yang kami baca, profil Google, dan halaman situs klinik)",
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
    };
  }
  const one = docs.find((d) => d.id === l);
  if (!one)
    return `Lingkup pencarian tidak dikenal: "${l}" (pakai nomor bukti, "situs", atau "semua").`;
  // One page is searched under all its ids (`H-2` and the crawled copy).
  const same = one.url
    ? docs.filter((d) => d.url && shortUrl(d.url) === shortUrl(one.url!))
    : [one];
  return { docs: same, tempat: one.label };
}

/** Runs one search of a `ketiadaan` claim in its scope. */
export function cariKlaim(ctx: KonteksL1, c: Cari): HasilCari | MasalahL1 {
  if (!c.frasa.trim())
    return { jenis: "bentuk", teks: "Pencarian tanpa frasa." };
  const s = scope(ctx, c.lingkup);
  if (typeof s === "string") return { jenis: "bentuk", teks: s };
  const ids = new Set(s.docs.map((d) => d.id));
  let r: ReturnType<typeof cari>;
  try {
    r = cari(
      narrowIndex(ctx.index, (d) => ids.has(d.id)),
      c.frasa,
    );
  } catch (error) {
    if (!(error instanceof PhraseError)) throw error;
    return {
      jenis: "bentuk",
      teks: `Frasa "${c.frasa}" tidak bisa dicari (${
        error.reason === "telepon"
          ? "nomor telepon belum bisa dicari: kutip dari bukti"
          : error.reason === "nilai"
            ? "harga atau rating dicari sendiri: harga:… atau rating:…"
            : error.reason === "angka"
              ? "angka di frasa hanya jam atau tahun"
              : "terlalu pendek"
      }).`,
    };
  }
  const belumPasti: string[] = [];
  const whole = c.lingkup.trim() === "semua";
  for (const d of s.docs) {
    // In the whole case, a failed AI answer is out of every count already
    // (the fact book says so); a failed page or profile is not.
    if (d.status === "gagal" && !(whole && /^[CG]-/.test(d.id)))
      belumPasti.push(`${d.id} (${d.label}) gagal diambil`);
    else if (imageOnly(d))
      belumPasti.push(
        `${d.id} (${d.label}) hampir hanya berisi gambar; tulisan di dalam gambar tidak kami baca`,
      );
  }
  for (const h of r.uncertain)
    belumPasti.push(`angka di ${h.id} belum jelas maksudnya: "${h.around}"`);
  return {
    frasa: c.frasa,
    lingkup: c.lingkup,
    tempat: s.tempat,
    dicari: s.docs.length,
    ditemukan: r.found,
    belumPasti,
  };
}

const isHasil = (x: HasilCari | MasalahL1): x is HasilCari => "dicari" in x;

/** Where a search found the phrase, as the investigator gets it back. */
function foundText(h: HasilCari): string {
  const where = h.ditemukan
    .slice(0, 3)
    .map(
      (f) =>
        `${f.id} (${f.label}${f.gambar ? ", teks alternatif gambar" : ""}): "…${f.around.replace(/\s+/g, " ").trim()}…"`,
    )
    .join("; ");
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

/**
 * One sentence: `periksa` (references, quotes, typed counts, absolute
 * words), its kind's own basis, absence words only through a search, and
 * no price, rating or hour outside a quote or its own reference.
 */
export function checkKalimat(
  k: Kalimat,
  ctx: KonteksL1,
  peran: "temuan" | "judul" | "keadaan" | "sintesis",
): HasilKalimat {
  const masalah: MasalahL1[] = [];
  const hasil: HasilCari[] = [];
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
  const plain = k.teks.replace(QUOTE_OR_REF, " ");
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
        const r = cariKlaim(ctx, c);
        if (!isHasil(r)) {
          masalah.push(r);
          continue;
        }
        hasil.push(r);
        if (r.ditemukan.length)
          masalah.push({
            jenis: "ditemukan",
            teks: `Klaim ketiadaan ditolak: ${foundText(r)}.`,
          });
        else if (r.belumPasti.length)
          masalah.push({
            jenis: "belum-pasti",
            teks: `Belum dapat dipastikan: ${r.belumPasti.slice(0, 3).join("; ")}.`,
          });
      }
    }
    if (jenis !== "ketiadaan" && jenis !== "hitungan" && ABSENCE.test(plain))
      masalah.push({
        jenis: "ketiadaan",
        teks: `Klaim "${ABSENCE.exec(plain)![0]}" hanya boleh lewat pencarian (jenis ketiadaan).`,
      });
  } else if (ABSENCE.test(plain)) {
    masalah.push({
      jenis: "ketiadaan",
      teks: `Judul memuat klaim "${ABSENCE.exec(plain)![0]}"; tulis klaim itu sebagai kalimat ketiadaan dengan pencarian.`,
    });
  }
  const loose = looseNumbers(k);
  if (loose.length)
    masalah.push({
      jenis: "angka",
      teks: `Angka di luar kutipan dan rujukan: ${loose.map((x) => `"${x}"`).join(", ")} (harga, rating, dan jam hanya lewat kutipan).`,
    });
  return { masalah, cari: hasil };
}

export type HasilSaranCek = {
  masalah: MasalahL1[];
  keadaan: HasilKalimat;
};

export function checkSaran(s: SaranL1, ctx: KonteksL1): HasilSaranCek {
  const masalah: MasalahL1[] = [];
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
  for (const text of [s.sasaran, s.perubahan])
    for (const p of periksa({ tahap: "L1", text, book: ctx.book }).problems)
      masalah.push({ jenis: "periksa", teks: uraiMasalah(p) });
  const keadaan = checkKalimat(s.keadaan_sekarang, ctx, "keadaan");
  for (const m of keadaan.masalah)
    masalah.push(
      m.jenis === "ditemukan"
        ? {
            jenis: "ditemukan",
            teks: `Saran meminta hal yang sudah ada. ${m.teks.replace(/^Klaim ketiadaan ditolak: /, "Keadaan sekarang ditolak: ")}`,
          }
        : m,
    );
  return { masalah, keadaan };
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

export type StatusSaran = "lolos" | "belum-pasti" | "ditolak";

export type SaranHasil = {
  nomor: number;
  sasaran: string;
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
    cari: Array<{
      frasa: string;
      tempat: string;
      dicari: number;
      ditemukan: Array<{
        id: string;
        sumber: string;
        teks: string;
        gambar?: true;
      }>;
      belumPasti: string[];
    }>;
  };
  /** Sentences dropped from the findings it names (the E2 card field). */
  dasarDibuang: string[];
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
      k: { teks: t.judul, jenis: "kutipan" },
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
          if (!(id in kal)) return [x];
          const r = kal[id];
          return r ? [r] : [];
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

/**
 * The final check of a part, after its one return: what still fails is
 * dropped (a title with a problem keeps only its number); a suggestion
 * whose only problem is "belum dapat dipastikan" stays with that status.
 * `asli` is the part as first written, to name what the return removed.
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
  }>;
  dropped: DibuangL1[];
} {
  const dropped: DibuangL1[] = [];
  const withdrawn = (id: string, teks: string, label: string) => {
    const k = koreksi?.kalimat ?? {};
    const s = koreksi?.saran ?? {};
    if ((id in k && k[id] === null) || (id in s && s[id] === null))
      dropped.push({
        bagian: label,
        kalimat: teks,
        alasan: ["Ditarik penyelidik sesudah dikembalikan."],
      });
  };
  for (const t of asli.temuan) {
    [...t.lihat, ...t.penilaian, ...t.arti].forEach((k, i) =>
      withdrawn(`T${t.nomor}.${i + 1}`, k.teks, `Temuan ${t.nomor}`),
    );
  }
  for (const s of asli.saran)
    withdrawn(`S${s.nomor}`, s.sasaran, `Saran ${s.nomor}`);

  const temuan: TemuanLolos[] = b.temuan.map((t) => {
    const keep = (list: Kalimat[], offset: number) =>
      list.flatMap((k, i): KalimatLolos[] => {
        const id = `T${t.nomor}.${offset + i + 1}`;
        const r = checkKalimat(k, ctx, "temuan");
        if (!r.masalah.length) return [{ ...k, id, cariHasil: r.cari }];
        dropped.push({
          bagian: `Temuan ${t.nomor}. ${t.judul}`.trim(),
          kalimat: k.teks,
          alasan: r.masalah.map((m) => m.teks),
        });
        return [];
      });
    const judul = checkKalimat(
      { teks: t.judul, jenis: "kutipan" },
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
    const r = checkSaran(s, ctx);
    const faults = r.masalah.filter((m) => m.jenis !== "belum-pasti");
    const unsure = r.masalah.filter((m) => m.jenis === "belum-pasti");
    const status: StatusSaran = faults.length
      ? "ditolak"
      : unsure.length
        ? "belum-pasti"
        : "lolos";
    return {
      s,
      status,
      alasan: (faults.length ? faults : unsure).map((m) => m.teks),
      keadaan: r.keadaan,
    };
  });
  return { temuan, saran, dropped };
}

// ------------------------------------------------------------ the sheet

/** What a search basis reads like in the sheet, written by code: the
 * phrases searched, where, and the fixed wording of a "tidak tertulis"
 * (Fable, PR #264 round 3). */
function basisText(list: Array<{ frasa: string; tempat: string }>): string {
  const byPlace = new Map<string, string[]>();
  for (const h of list)
    byPlace.set(h.tempat, [...(byPlace.get(h.tempat) ?? []), `"${h.frasa}"`]);
  return `(${[...byPlace]
    .map(([tempat, f]) => `dicari ${f.join(", ")} di ${tempat}`)
    .join("; ")}: tidak tertulis sebagai teks di halaman yang kami baca)`;
}

function sentenceText(k: KalimatLolos): string {
  const t = k.teks.trim();
  if (k.jenis !== "ketiadaan" || !k.cariHasil.length) return t;
  return `${t} ${basisText(k.cariHasil)}`;
}

export type HasilLembar = {
  /** The assembled sheet the writer (L3) reads. */
  text: string;
  dropped: DibuangL1[];
  saran: SaranHasil[];
  /** `dugaan` sentences kept, for the card (AC-02 last row). */
  dugaan: Array<{ id: string; teks: string; temuan: number[] }>;
  /** Items returned to the investigator once. */
  dikembalikan: number;
  /** Known references in the investigator's FIRST answers. */
  rujukan: { total: number; dikenal: number };
};

/** A finding stands when at least one sentence other than a guess is kept. */
function stands(t: TemuanLolos): boolean {
  return [...t.lihat, ...t.penilaian, ...t.arti].some(
    (k) => k.jenis !== "dugaan",
  );
}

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
      ditemukan: h.ditemukan.slice(0, 5).map((f) => ({
        id: f.id,
        sumber: f.label,
        teks: f.around.replace(/\s+/g, " ").trim(),
        ...(f.gambar ? { gambar: true as const } : {}),
      })),
      belumPasti: h.belumPasti,
    })),
  };
}

/**
 * Assembles the sheet from the final parts and the synthesis: the story and
 * the answer to the owner's decision, the findings that stand (with their
 * search basis written by code), and the suggestions with their state now,
 * priorities first. A guess resting only on findings that fell is dropped;
 * a suggestion whose findings all fell is refused.
 */
export function rakitLembar(input: {
  book: FactBook;
  parts: ReturnType<typeof finalBagian>[];
  sintesis: {
    cerita: KalimatLolos[];
    jawaban: KalimatLolos[];
    prioritas: number[];
    belumPrioritas: Array<{ saran: number; alasan: string }>;
  };
  dropped: DibuangL1[];
  dikembalikan: number;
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
    .map(({ s, status, alasan, keadaan }) => {
      let st = status;
      const why = [...alasan];
      if (st !== "ditolak" && !s.temuan.some((n) => standing.has(n))) {
        st = "ditolak";
        why.push("Semua temuan dasar saran ini gugur.");
      }
      return {
        nomor: s.nomor,
        sasaran: s.sasaran,
        perubahan: s.perubahan,
        jenisPerubahan: s.jenis_perubahan,
        temuan: s.temuan,
        status: st,
        prioritas: null,
        alasan: why,
        keadaan: evidenceOf(keadaan, s.keadaan_sekarang, input.book),
        dasarDibuang: dasarOf(s.temuan),
      };
    });
  // Priorities: the synthesis' order, kept suggestions only; an "add X"
  // on a state that is not sure leaves them, with its reason.
  let rank = 0;
  for (const n of input.sintesis.prioritas) {
    const s = saran.find((x) => x.nomor === n);
    if (!s || s.status === "ditolak" || s.prioritas !== null || rank >= 3)
      continue;
    if (s.status === "belum-pasti" && s.jenisPerubahan === "tambah") {
      s.alasan.push(
        "Dikeluarkan dari prioritas: keadaan sekarang belum dapat dipastikan, jadi belum pasti hal ini perlu ditambahkan.",
      );
      continue;
    }
    s.prioritas = ++rank;
  }
  // No usable number from the synthesis: code takes the kept suggestions in
  // order, and says so.
  if (rank === 0)
    for (const s of saran) {
      if (rank >= 3) break;
      if (
        s.status === "lolos" ||
        (s.status === "belum-pasti" && s.jenisPerubahan === "ubah")
      ) {
        s.prioritas = ++rank;
        s.alasan.push(
          "Prioritas dipilih kode: sintesis tidak memberi nomor saran yang berlaku.",
        );
      }
    }
  for (const s of saran)
    if (
      s.prioritas === null &&
      s.status === "belum-pasti" &&
      s.jenisPerubahan === "tambah" &&
      !s.alasan.some((a) => a.startsWith("Dikeluarkan dari prioritas"))
    )
      s.alasan.push(
        "Bukan prioritas: keadaan sekarang belum dapat dipastikan.",
      );
  for (const b of input.sintesis.belumPrioritas) {
    const s = saran.find((x) => x.nomor === b.saran);
    if (s && s.prioritas === null && b.alasan.trim())
      s.alasan.push(`Belum prioritas menurut penyelidik: ${b.alasan.trim()}`);
  }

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
    rujukan: input.rujukan,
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
      if (!r.masalah.length) return [{ ...k, id, cariHasil: r.cari }];
      dropped.push({
        bagian: "2. Cerita utama",
        kalimat: k.teks,
        alasan: r.masalah.map((m) => m.teks),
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
Kata "tidak ada", "belum menulis", "tanpa keterangan" di luar kutipan hanya boleh di kalimat ketiadaan. Kata mutlak ("selalu", "tidak pernah", "sekali pun") butuh rujukannya sendiri di klausa yang sama.

Setiap saran: {"nomor", "sasaran", "keadaan_sekarang": kalimat kutipan atau ketiadaan tentang keadaan sasaran itu sekarang, "perubahan", "jenis_perubahan": "tambah" | "ubah", "temuan": [nomor]}. Sebelum menyarankan menambahkan sesuatu, cari dulu apakah klinik sudah menuliskannya, di lingkup yang sesuai dengan sarannya. Data yang gagal diambil tidak boleh menjadi dasar saran.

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
}): string {
  const part = input.rencana.bagian[input.ke - 1];
  return [
    "=== RENCANA ANDA ===",
    input.rencanaText.trim(),
    "",
    "=== KAMUS FAKTA ===",
    dictionary(input.book),
    "",
    `=== TEKS BUKTI UNTUK BAGIAN ${input.ke} ===`,
    evidenceTexts(input.book, part.bukti),
    "",
    `Langkah 2.${input.ke} (bagian ${input.ke} dari ${BAGIAN}): ${part.fokus}`,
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

export function sintesisPrompt(input: {
  rencanaText: string;
  temuan: string;
  saran: SaranHasil[];
}): string {
  return [
    "=== RENCANA ANDA ===",
    input.rencanaText.trim(),
    "",
    "=== TEMUAN YANG LOLOS PEMERIKSAAN KODE ===",
    input.temuan.trim(),
    "",
    "=== SARAN ===",
    ...input.saran
      .filter((s) => s.status !== "ditolak")
      .map(
        (s) =>
          `S${s.nomor} [${s.status === "lolos" ? "lolos" : "belum dapat dipastikan"}; ${s.jenisPerubahan}] ${s.sasaran}: ${s.perubahan} (Temuan ${s.temuan.join(", ")})`,
      ),
    "",
    `Langkah 3 (sintesis, singkat). Tulis JSON {"cerita": [kalimat], "jawaban_keputusan": [kalimat], "prioritas": [paling banyak 3 nomor saran], "belum_prioritas": [{"saran", "alasan"}]}. Kalimat dugaan menyebut nomor temuan yang lolos.`,
  ].join("\n");
}
