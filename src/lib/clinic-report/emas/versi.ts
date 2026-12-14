/**
 * The gold recipe ("emas"), PR 7a of its port to the engine: the version
 * of a finished report, frozen exactly as the founder reads it.
 *
 * The step's four final records (`e-isi`, `e-lampiran`, `e-cek`,
 * `e-laporan`; `percobaan.ts`) are read only when they belong together
 * (`bacaLaporan`: all four, one build, the summary's hashes those of the
 * body and the appendix). From them code builds the report as the pages
 * show it:
 *
 * - the body, with the marker `[[ringkasan-ai-google]]` where the assembly
 *   put the mock-up as a quoted block. The summary saves the mock-up only
 *   as the id of the answer picked; that id is resolved against the frozen
 *   answer ONCE, here, and the resulting object is part of the version;
 * - the appendix, as its own text.
 *
 * The version is the full SHA-256 over the title, the body, the mock-up
 * object and the appendix's SHA-256 (`hitungVersi`): a change to any of
 * them is another version. The fact checker's flags (`e-cek`) are not part
 * of it, and nothing in this file returns them: they never reach the
 * customer, and the founder sees them only after his verdict (PR 7b).
 *
 * A version is frozen as rows of `clinic_records`, written once and never
 * changed, the two that hold it addressed by the version:
 *
 * - `e-versi` `<version>`: the report document and what it was made from;
 * - `e-versi-lampiran` `<version>`: the appendix, in a row of its own. The
 *   body and the appendix are never put together in one row (two texts
 *   that each fit a D1 row can pass the row limit together), and each is
 *   measured in UTF-8 bytes before it is written (`muatSatuBaris`);
 * - `e-versi-dari` `<key of the records>`: which version these very
 *   records were frozen as, and how the mock-up was resolved. The first
 *   freeze of a set of records stands.
 *
 * Only a report READY passed is frozen (both READY statuses count). A
 * report READY held can still be read (`dokumenDitahan`), as the step saved
 * it, but it has no version, so nothing of it can be printed as a proof or
 * released.
 *
 * `dokumenRilis` reads a released pair, by the shape written down in
 * `RilisEmas`. Nothing in this file releases anything: since PR 7b the
 * founder's Kirim does, in that shape (`rilisEmas` in kirim.ts).
 */
import { sha256Hex } from "../../orders/link-secret";
import type { SpendDb } from "../../spending/spend-ledger";
import type { ReportQuestion } from "../count";
import { JUDUL_LAMPIRAN } from "../fakta-rakit";
import { FrozenCaseError } from "../fakta-case";
import { parseClinicIntake, type ClinicIntake } from "../intake";
import { OVERVIEW_MARKER, type OverviewMock } from "../recipe-report";
import { getRecord } from "../records";
import {
  KIND_LAMPIRAN_V2,
  KIND_LAPORAN_V2,
  isLaporanV2,
  type DokumenEmas,
  type LampiranV2,
  type LaporanV2,
} from "./dokumen";
import {
  BuktiTerpotongError,
  kasusDariBeku,
  TanpaBentukNamaError,
} from "./kasus";
import {
  adaCatatanLaporan,
  bacaLaporan,
  muatSatuBaris,
  type LaporanTersimpan,
} from "./percobaan";
import { gambarTiruan, kutipanGambar } from "./rakit";

/** The record kinds of a frozen version. */
export const JENIS_VERSI = {
  /** Which version these records were frozen as, by what names the
   * records (`kunciAsal`). */
  dari: "e-versi-dari",
  versi: "e-versi",
  lampiran: "e-versi-lampiran",
} as const;

/** How the version is reckoned. A later way of building the report from
 * the same records would be another number, and so another version. */
export const ALGORITMA_VERSI = 1;

/** READY passed: both statuses count (the founder reads the writer's
 * draft as it came when no editor pair was applied). */
export const STATUS_SIAP: readonly string[] = [
  "SIAP DIBACA",
  "SIAP DIBACA (TANPA PENYUNTING)",
];

/**
 * The version of a report: the full SHA-256 over its title, its body (with
 * the mock-up's marker), the mock-up object, and the SHA-256 of its
 * appendix. A change to the title alone, the mock-up alone or the appendix
 * alone gives another version.
 */
export async function hitungVersi(v: {
  title: string;
  markdown: string;
  overview: OverviewMock | null;
  lampiranSha: string;
}): Promise<string> {
  return sha256Hex(
    JSON.stringify([
      "nuave-emas-versi",
      ALGORITMA_VERSI,
      v.title,
      v.markdown,
      v.overview
        ? [v.overview.query, v.overview.paragraphs, v.overview.highlight]
        : null,
      v.lampiranSha,
    ]),
  );
}

/**
 * What the four records give for reading, with the summary's fields the
 * review card may show picked one by one. The flags record (`e-cek`) is
 * read only to see that it belongs (its build); nothing of it, and none of
 * the summary's two fields about it (the count of flags, whether they were
 * saved cut), is ever copied here.
 */
export type Rakitan = {
  build: string;
  judul: string;
  isi: string;
  lampiran: string;
  isiSha: string;
  lampiranSha: string;
  status: string;
  /** READY passed (`STATUS_SIAP`). */
  siap: boolean;
  /** What READY found missing (`belumSiap`). Since 14 December 2026 these
   * are warnings for a ready report. */
  kurang: string[];
  /** What held the report (`tahanLaporan`). For a held report saved
   * before 14 December 2026 (no such field) it is `kurang`. */
  tahan: string[];
  /** What the run said on the side, in the runner's words. */
  peringatan: string[];
  /** What the assembly did on its own, and its notes for the reader. */
  catatanRakit: string[];
  /** The answer picked for the mock-up, and who picked it. */
  gambar: { id: string | null; oleh: string; catatan: string | null };
  /** The sheet's one correction ran; null: none was needed. */
  koreksiJalan: boolean | null;
  /** "selesai", "separuh" or "tidak jalan". */
  penyunting: string;
  /** Editor pairs: applied, and not found in the draft; null for a report
   * assembled before PR 7a saved them. */
  pasanganSunting: { diterapkan: number; takDitemukan: number } | null;
  /** Correction pairs: applied, and not found in the sheet; null when no
   * correction ran, or for a report assembled before PR 7a. */
  pasanganKoreksi: { diterapkan: number; takDitemukan: number } | null;
  /** PR 6b-3: the extra steps the run skipped because their next try did
   * not fit under the order's cap, with the try that was not made (1: the
   * step never ran). Empty: none, or a report assembled before PR 6b-3. */
  dilewatiBiaya: Array<{ langkah: string; nomor: number }>;
  /** How many counts code had flagged on the sheet before the correction;
   * null for a report assembled before PR 6b-3. */
  tandaLembar: number | null;
};

const teks = (v: unknown) => (typeof v === "string" ? v : "");
const daftar = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
const bilangan = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : 0;

function pasangan(
  v: unknown,
): { diterapkan: number; takDitemukan: number } | null {
  const p = v as { diterapkan?: unknown; takDitemukan?: unknown } | null;
  return p && typeof p === "object"
    ? {
        diterapkan: bilangan(p.diterapkan),
        takDitemukan: bilangan(p.takDitemukan),
      }
    : null;
}

function rakitanDari(l: LaporanTersimpan): Rakitan {
  const s = l.laporan as Record<string, unknown>;
  const g = (s.gambar ?? null) as {
    id?: unknown;
    oleh?: unknown;
    catatan?: unknown;
  } | null;
  const status = teks(s.status);
  return {
    build: l.laporan.build,
    judul: teks(l.isi.judul),
    isi: l.isi.teks,
    lampiran: l.lampiran.teks,
    isiSha: l.laporan.isiSha,
    lampiranSha: l.laporan.lampiranSha,
    status,
    siap: STATUS_SIAP.includes(status),
    kurang: daftar(s.kurang),
    tahan: Array.isArray(s.tahan)
      ? daftar(s.tahan)
      : STATUS_SIAP.includes(status)
        ? []
        : daftar(s.kurang),
    peringatan: daftar(s.peringatan),
    catatanRakit: daftar(s.catatanRakit),
    gambar: {
      id: typeof g?.id === "string" && g.id ? g.id : null,
      oleh: teks(g?.oleh),
      catatan: typeof g?.catatan === "string" ? g.catatan : null,
    },
    koreksiJalan: typeof s.koreksiJalan === "boolean" ? s.koreksiJalan : null,
    penyunting: teks(s.penyunting),
    pasanganSunting: pasangan(s.pasanganSunting),
    pasanganKoreksi: pasangan(s.pasanganKoreksi),
    dilewatiBiaya: (Array.isArray(s.dilewatiBiaya) ? s.dilewatiBiaya : [])
      .filter(
        (w): w is { langkah: string; nomor?: unknown } =>
          !!w &&
          typeof w === "object" &&
          typeof (w as { langkah?: unknown }).langkah === "string",
      )
      .map((w) => ({ langkah: w.langkah, nomor: bilangan(w.nomor) || 1 })),
    tandaLembar:
      typeof s.tandaLembar === "number" && Number.isFinite(s.tandaLembar)
        ? s.tandaLembar
        : null,
  };
}

/** Why the four records do not belong together, as a plain sentence for
 * the founder's card (review 293-N7): `bacaLaporan` names the record kinds
 * and the summary's fields, which mean nothing to him. */
function alasanPolos(alasan: string): string {
  if (alasan.startsWith("catatan laporan tidak lengkap"))
    return "sebagian catatan laporan hilang";
  if (alasan.startsWith("catatan laporan dari versi mesin yang berbeda"))
    return "catatan laporan berasal dari versi mesin yang berbeda";
  if (alasan.includes("isiSha")) return "isi laporan berubah sesudah dirakit";
  if (alasan.includes("lampiranSha")) return "lampiran berubah sesudah dirakit";
  return "catatan laporan tidak utuh";
}

export type HasilRakitan =
  /** No report record yet. */
  | { kind: "tidak_ada" }
  /** Records that do not belong together (a missing one, two builds, a
   * hash that does not match): no report is built from them. */
  | { kind: "tidak_cocok"; alasan: string }
  | { kind: "ada"; rakitan: Rakitan };

/** The finished report's records, only when they belong together. */
export async function bacaRakitan(
  db: SpendDb,
  orderId: string,
): Promise<HasilRakitan> {
  if (!(await adaCatatanLaporan(db, orderId)).length)
    return { kind: "tidak_ada" };
  const v = await bacaLaporan(db, orderId);
  if (!v.ok) return { kind: "tidak_cocok", alasan: alasanPolos(v.alasan) };
  if (
    typeof v.laporan.isi?.teks !== "string" ||
    typeof v.laporan.lampiran?.teks !== "string"
  )
    return {
      kind: "tidak_cocok",
      alasan: "isi laporan atau lampirannya tidak terbaca",
    };
  return { kind: "ada", rakitan: rakitanDari(v.laporan) };
}

/** The questions of an order (its `questions` record), as the appendix
 * and the appendix's PDF must list them. Null: no such record. */
export async function pertanyaanPesanan(
  db: SpendDb,
  orderId: string,
): Promise<string[] | null> {
  const q = await getRecord<{ questions?: ReportQuestion[] }>(
    db,
    orderId,
    "questions",
  );
  const list = (q?.questions ?? [])
    .map((x) => (typeof x?.text === "string" ? x.text : ""))
    .filter(Boolean);
  return list.length ? list : null;
}

/** A frozen version's report row (`e-versi`). */
type BodyVersi = {
  algoritma: number;
  versi: string;
  build: string;
  status: string;
  isiSha: string;
  lampiranSha: string;
  title: string;
  markdown: string;
  overview: OverviewMock | null;
  /** The order's questions, which the appendix's PDF must list. */
  pertanyaan: string[];
};

/** How the mock-up was resolved: shown from the object (`pasang`), or
 * left as the body's quoted block, with why. */
type GambarVersi = {
  id: string | null;
  pasang: boolean;
  catatan: string | null;
};

/** The row that names the version a set of records was frozen as
 * (`e-versi-dari`). */
type BodyAsal = { versi: string; gambar: GambarVersi; dibekukanAt: string };

/** A frozen version's appendix row (`e-versi-lampiran`). */
type BodyLampiranVersi = { versi: string; sha256: string; teks: string };

/** A frozen version, as read back. */
export type VersiEmas = {
  versi: string;
  build: string;
  status: string;
  laporan: LaporanV2;
  pertanyaan: string[];
  gambar: GambarVersi;
  dibekukanAt: string;
};

function laporanDari(b: BodyVersi): LaporanV2 {
  return {
    kind: KIND_LAPORAN_V2,
    version: b.versi,
    title: b.title,
    markdown: b.markdown,
    overview: b.overview ?? null,
    appendix: { sha256: b.lampiranSha },
  };
}

/** The appendix opens with code's own heading, on its own line. */
const AWAL_LAMPIRAN = `${JUDUL_LAMPIRAN}\n`;

/**
 * What stops these records from being frozen as a version, in words for
 * the founder; empty when nothing does. The plan's two checks for the
 * split (section 4): the body holds no appendix, and the appendix lists
 * every question. And the sizes, in UTF-8 bytes: the report row and the
 * appendix row must each fit one D1 row.
 */
export function masalahVersi(
  r: Rakitan,
  pertanyaan: string[] | null,
): string[] {
  const out: string[] = [];
  if (r.isi.split("\n").some((l) => l.trim() === JUDUL_LAMPIRAN))
    out.push("Isi laporan masih memuat judul lampiran.");
  if (!r.lampiran.startsWith(AWAL_LAMPIRAN))
    out.push("Lampiran tidak diawali judul lampiran dari mesin.");
  if (!pertanyaan) out.push("Daftar pertanyaan pesanan ini tidak ditemukan.");
  else {
    const baris = new Set(r.lampiran.split("\n"));
    const hilang = pertanyaan.filter((q) => !baris.has(barisPertanyaan(q)));
    if (hilang.length)
      out.push(
        `Lampiran tidak memuat ${hilang.length} dari ${pertanyaan.length} pertanyaan, misalnya "${hilang[0]}".`,
      );
  }
  if (
    !muatSatuBaris(
      bodyVersi(r, {
        versi: "0".repeat(64),
        markdown: r.isi,
        overview: null,
        pertanyaan: pertanyaan ?? [],
      }),
    )
  )
    out.push(
      "Isi laporan terlalu panjang untuk disimpan utuh sebagai satu versi.",
    );
  if (
    !muatSatuBaris({
      versi: "0".repeat(64),
      sha256: r.lampiranSha,
      teks: r.lampiran,
    } satisfies BodyLampiranVersi)
  )
    out.push(
      "Lampiran terlalu panjang untuk disimpan utuh sebagai satu versi.",
    );
  return out;
}

/** The line that opens one question's answers in the appendix
 * (`appendixB` in fakta-rakit.ts). */
export const barisPertanyaan = (q: string) => `**Pertanyaan:** ${q}`;

function bodyVersi(
  r: Rakitan,
  v: {
    versi: string;
    markdown: string;
    overview: OverviewMock | null;
    pertanyaan: string[];
  },
): BodyVersi {
  return {
    algoritma: ALGORITMA_VERSI,
    versi: v.versi,
    build: r.build,
    status: r.status,
    isiSha: r.isiSha,
    lampiranSha: r.lampiranSha,
    title: r.judul,
    markdown: v.markdown,
    overview: v.overview,
    pertanyaan: v.pertanyaan,
  };
}

export type HasilVersi =
  | { kind: "ada"; versi: VersiEmas }
  /** READY passed and nothing is frozen yet. */
  | { kind: "belum" }
  /** A frozen row that no longer holds together: never used. */
  | { kind: "rusak"; alasan: string };

/** What names the records a version was made from: the way of reckoning,
 * the build, the body's and the appendix's hashes, the title and the
 * mock-up's pick. A change to any of them is asked for anew. */
async function kunciAsal(r: Rakitan): Promise<string> {
  return sha256Hex(
    JSON.stringify([
      "nuave-emas-asal",
      ALGORITMA_VERSI,
      r.build,
      r.isiSha,
      r.lampiranSha,
      r.judul,
      r.gambar.id,
    ]),
  );
}

/**
 * The frozen version of these records, read only: the version their own
 * row names (`e-versi-dari`), its report row made from this very build,
 * title, body and appendix, with its hash reckoned again, and its appendix
 * row there with the same appendix hash. The appendix's own text is
 * checked when it is served (`lampiranVersi`).
 */
export async function bacaVersi(
  db: SpendDb,
  orderId: string,
  r: Rakitan,
): Promise<HasilVersi> {
  const asal = await getRecord<BodyAsal>(
    db,
    orderId,
    JENIS_VERSI.dari,
    await kunciAsal(r),
  );
  if (!asal) return { kind: "belum" };
  const b = await getRecord<BodyVersi>(
    db,
    orderId,
    JENIS_VERSI.versi,
    typeof asal.versi === "string" ? asal.versi : "",
  );
  if (!b) return { kind: "rusak", alasan: "isi versi itu hilang" };
  const dok = laporanDari(b);
  if (
    b.algoritma !== ALGORITMA_VERSI ||
    b.build !== r.build ||
    b.isiSha !== r.isiSha ||
    b.lampiranSha !== r.lampiranSha ||
    b.title !== r.judul ||
    !isLaporanV2(dok) ||
    b.versi !== asal.versi ||
    (await hitungVersi({ ...dok, lampiranSha: b.lampiranSha })) !== asal.versi
  )
    return {
      kind: "rusak",
      alasan: "isi versi itu berubah sesudah dibekukan",
    };
  const lampiran = await db
    .prepare(
      `SELECT json_extract(body, '$.sha256') AS sha FROM clinic_records
       WHERE order_id = ?1 AND kind = ?2 AND item = ?3`,
    )
    .bind(orderId, JENIS_VERSI.lampiran, b.versi)
    .first<{ sha: string | null }>();
  if (lampiran?.sha !== b.lampiranSha)
    return {
      kind: "rusak",
      alasan: "lampiran versi itu hilang atau berubah",
    };
  return {
    kind: "ada",
    versi: {
      versi: b.versi,
      build: b.build,
      status: b.status,
      laporan: dok,
      pertanyaan: daftar(b.pertanyaan),
      gambar: {
        id: typeof asal.gambar?.id === "string" ? asal.gambar.id : null,
        pasang: asal.gambar?.pasang === true,
        catatan:
          typeof asal.gambar?.catatan === "string" ? asal.gambar.catatan : null,
      },
      dibekukanAt: teks(asal.dibekukanAt),
    },
  };
}

/** What can be read of a finished report now. */
export type BacaanEmas =
  | { kind: "tidak_ada" }
  | { kind: "tidak_cocok"; alasan: string }
  /** READY held it: readable as saved, with no version. */
  | { kind: "ditahan"; rakitan: Rakitan }
  /** READY passed. `versi` is the frozen version; null with `masalah`
   * saying why none can be made, or empty when it is only not frozen
   * yet. */
  | {
      kind: "siap";
      rakitan: Rakitan;
      versi: VersiEmas | null;
      masalah: string[];
    };

/** The finished report as it can be read now, read only. */
export async function bacaanEmas(
  db: SpendDb,
  orderId: string,
): Promise<BacaanEmas> {
  const h = await bacaRakitan(db, orderId);
  if (h.kind !== "ada") return h;
  const r = h.rakitan;
  if (!r.siap) return { kind: "ditahan", rakitan: r };
  const v = await bacaVersi(db, orderId, r);
  if (v.kind === "ada")
    return { kind: "siap", rakitan: r, versi: v.versi, masalah: [] };
  if (v.kind === "rusak")
    return {
      kind: "siap",
      rakitan: r,
      versi: null,
      masalah: [`Versi yang tersimpan tidak utuh (${v.alasan}).`],
    };
  return {
    kind: "siap",
    rakitan: r,
    versi: null,
    masalah: masalahVersi(r, await pertanyaanPesanan(db, orderId)),
  };
}

/**
 * The mock-up object of the saved pick, resolved against the frozen
 * answer, and the body with the marker in the place of the quoted block
 * the assembly wrote from that same answer. The block must stand in the
 * body exactly once, to the letter; otherwise, or when the frozen case
 * cannot be read as the assembly read it, the body is left as saved (the
 * quoted block stays a quoted block). The mock-up is only a picture: it
 * never holds a report (the founder, 10 December 2026). A database error
 * throws: nothing is frozen on a guess.
 */
async function pasangGambar(
  db: SpendDb,
  input: {
    orderId: string;
    intake: ClinicIntake;
    startedAt: string | null;
    r: Rakitan;
  },
): Promise<{
  markdown: string;
  overview: OverviewMock | null;
  catatan: string | null;
}> {
  const { r } = input;
  const biarkan = (catatan: string | null) => ({
    markdown: r.isi,
    overview: null,
    catatan,
  });
  if (!r.gambar.id) return biarkan(null);
  if (!input.startedAt) return biarkan("waktu mulai pesanan tidak tercatat");
  let overview: OverviewMock | null;
  try {
    overview = gambarTiruan(
      await kasusDariBeku(db, {
        orderId: input.orderId,
        intake: input.intake,
        startedAt: input.startedAt,
      }),
      r.gambar.id,
    );
  } catch (error) {
    if (
      error instanceof FrozenCaseError ||
      error instanceof BuktiTerpotongError ||
      error instanceof TanpaBentukNamaError
    )
      return biarkan("data beku pesanan tidak bisa dibaca lagi");
    throw error;
  }
  if (!overview)
    return biarkan("jawaban yang dipilih bukan Ringkasan AI Google");
  const blok = kutipanGambar(overview);
  const kali = r.isi.split(blok).length - 1;
  if (kali !== 1)
    return biarkan(
      kali === 0
        ? "kutipan jawaban itu tidak ditemukan di isi laporan"
        : "kutipan jawaban itu ada lebih dari sekali di isi laporan",
    );
  return {
    markdown: r.isi.replace(blok, () => OVERVIEW_MARKER),
    overview,
    catatan: null,
  };
}

export type HasilBeku =
  | { ok: true; versi: VersiEmas; baru: boolean }
  | { ok: false; masalah: string[] };

/**
 * Freezes the version of a finished report READY passed, once: the report
 * row and the appendix row, both addressed by the version, and the row
 * that names it for these records, in one D1 batch. A version already frozen for these records is returned as it
 * is; nothing is resolved or written again. Nothing is frozen for a held
 * report, for records that do not belong together, or when `masalahVersi`
 * finds anything.
 */
export async function bekukanVersi(
  db: SpendDb,
  input: {
    orderId: string;
    intake: ClinicIntake;
    startedAt: string | null;
    now: Date;
  },
): Promise<HasilBeku> {
  const h = await bacaRakitan(db, input.orderId);
  if (h.kind === "tidak_ada")
    return { ok: false, masalah: ["Belum ada laporan."] };
  if (h.kind === "tidak_cocok")
    return {
      ok: false,
      masalah: [
        `Catatan laporan tidak cocok satu sama lain (${h.alasan}), jadi laporan tidak disusun darinya.`,
      ],
    };
  const r = h.rakitan;
  if (!r.siap)
    return {
      ok: false,
      masalah: ["Laporan ini ditahan mesin, jadi tidak dibekukan."],
    };
  const ada = await bacaVersi(db, input.orderId, r);
  if (ada.kind === "ada") return { ok: true, versi: ada.versi, baru: false };
  if (ada.kind === "rusak")
    return {
      ok: false,
      masalah: [`Versi yang tersimpan tidak utuh (${ada.alasan}).`],
    };
  const pertanyaan = await pertanyaanPesanan(db, input.orderId);
  const masalah = masalahVersi(r, pertanyaan);
  if (masalah.length || !pertanyaan) return { ok: false, masalah };

  const at = input.now.toISOString();
  const susun = async (g: Awaited<ReturnType<typeof pasangGambar>>) => {
    const versi = await hitungVersi({
      title: r.judul,
      markdown: g.markdown,
      overview: g.overview,
      lampiranSha: r.lampiranSha,
    });
    return bodyVersi(r, {
      versi,
      markdown: g.markdown,
      overview: g.overview,
      pertanyaan,
    });
  };
  let gambar = await pasangGambar(db, {
    orderId: input.orderId,
    intake: input.intake,
    startedAt: input.startedAt,
    r,
  });
  let body = await susun(gambar);
  // The mock-up never holds a report: when its object is what makes the
  // row too long, the body keeps its quoted block (`masalahVersi` saw that
  // one fit).
  if (!muatSatuBaris(body)) {
    gambar = {
      markdown: r.isi,
      overview: null,
      catatan: "gambar tiruan membuat versi terlalu panjang",
    };
    body = await susun(gambar);
  }
  const lampiran: BodyLampiranVersi = {
    versi: body.versi,
    sha256: r.lampiranSha,
    teks: r.lampiran,
  };
  if (!muatSatuBaris(body) || !muatSatuBaris(lampiran))
    return {
      ok: false,
      masalah: [
        "Laporan terlalu panjang untuk disimpan utuh sebagai satu versi.",
      ],
    };
  // Written once, in one batch. A row already there for this version
  // holds the same content (the version is its hash), and a row already
  // there for these records names the version they were first frozen as:
  // both are left as they are.
  const asal: BodyAsal = {
    versi: body.versi,
    gambar: {
      id: r.gambar.id,
      pasang: !!gambar.overview,
      catatan: gambar.catatan,
    },
    dibekukanAt: at,
  };
  const sisip = (kind: string, item: string, isi: unknown) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO clinic_records
           (order_id, kind, item, body, cost_usd, ms, created_at)
         VALUES (?1, ?2, ?3, ?4, 0, 0, ?5)`,
      )
      .bind(input.orderId, kind, item, JSON.stringify(isi), at);
  await db.batch([
    sisip(JENIS_VERSI.lampiran, body.versi, lampiran),
    sisip(JENIS_VERSI.versi, body.versi, body),
    sisip(JENIS_VERSI.dari, await kunciAsal(r), asal),
  ]);
  const jadi = await bacaVersi(db, input.orderId, r);
  if (jadi.kind !== "ada")
    return {
      ok: false,
      masalah: [
        jadi.kind === "rusak"
          ? `Versi yang tersimpan tidak utuh (${jadi.alasan}).`
          : "Versi laporan tidak tersimpan.",
      ],
    };
  return { ok: true, versi: jadi.versi, baru: jadi.versi.versi === body.versi };
}

/** The appendix of a frozen version, from its own row, only when its text
 * still has the hash the version was reckoned with. */
export async function lampiranVersi(
  db: SpendDb,
  orderId: string,
  versi: string,
  sha256: string,
): Promise<string | null> {
  const row = await getRecord<BodyLampiranVersi>(
    db,
    orderId,
    JENIS_VERSI.lampiran,
    versi,
  );
  if (!row || typeof row.teks !== "string") return null;
  return (await sha256Hex(row.teks)) === sha256 ? row.teks : null;
}

/**
 * One document of the frozen version of an order, as the pages draw it:
 * only when `versi` is the version these records have now. Null for any
 * other version, a held report, or an appendix row that no longer matches.
 */
export async function dokumenVersi(
  db: SpendDb,
  input: { orderId: string; versi: string; dokumen: DokumenEmas },
): Promise<LaporanV2 | LampiranV2 | null> {
  const b = await bacaanEmas(db, input.orderId);
  if (b.kind !== "siap" || !b.versi || b.versi.versi !== input.versi)
    return null;
  if (input.dokumen === "laporan") return b.versi.laporan;
  const teksLampiran = await lampiranVersi(
    db,
    input.orderId,
    b.versi.versi,
    b.versi.laporan.appendix.sha256,
  );
  return teksLampiran === null
    ? null
    : {
        kind: KIND_LAMPIRAN_V2,
        version: b.versi.versi,
        title: b.versi.laporan.title,
        markdown: teksLampiran,
      };
}

/** A document of a report READY held, for the founder to read as the step
 * saved it. It has no version, its mock-up stays the body's quoted block,
 * and nothing of it can be printed as a proof or released. */
export type DokumenDitahan =
  | (Omit<LaporanV2, "version"> & { version: null })
  | (Omit<LampiranV2, "version"> & { version: null });

export function dokumenDitahan(
  r: Rakitan,
  dokumen: DokumenEmas,
): DokumenDitahan {
  return dokumen === "laporan"
    ? {
        kind: KIND_LAPORAN_V2,
        version: null,
        title: r.judul,
        markdown: r.isi,
        overview: null,
        appendix: { sha256: r.lampiranSha },
      }
    : {
        kind: KIND_LAMPIRAN_V2,
        version: null,
        title: r.judul,
        markdown: r.lampiran,
      };
}

/**
 * The shape of a released gold recipe pair, as the readers below take it.
 * Kirim's release writes exactly this (`rilisEmas` in kirim.ts, PR 7b):
 *
 * - `orders.report_json`: a `LaporanV2` as JSON (`kind` "clinic-v2",
 *   `version`, `title`, `markdown`, `overview`, `appendix.sha256`). The
 *   body only, never the appendix;
 * - `orders.release_version`: the same version (64 hex characters);
 * - the appendix in the row the freeze wrote: `clinic_records` of that
 *   order, kind `e-versi-lampiran`, item the version, body `{ versi,
 *   sha256, teks }`;
 * - the link as for any released report: `link_hash`, `link_expires_at`,
 *   `link_off = 0` (and `release_link_pending` until the email is
 *   accepted);
 * - the order's stored recipe is "emas".
 *
 * The readers reckon the version again from what they read, so a body, a
 * mock-up or an appendix that is not the released one is never served.
 *
 * A released pair is WHOLE OR NOT SERVED (review 293-N1): the report is
 * answered only while the appendix row of its version is there with the
 * very text the version was reckoned with. A pair whose appendix row is
 * missing or changed gets the neutral answer on BOTH pages and for both
 * PDFs, so a clinic never holds a report that points to a file it cannot
 * open. The release therefore writes the report only while that appendix
 * row is there with the version's own text.
 */
export type RilisEmas = {
  report_json: string;
  intake_json: string;
  release_version: string | null;
};

/** The released report document of an order's row, or null when the row
 * does not hold a released gold recipe report that is whole. */
export async function laporanRilis(row: RilisEmas): Promise<LaporanV2 | null> {
  if (parseClinicIntake(row.intake_json)?.recipe !== "emas") return null;
  let report: unknown;
  try {
    report = JSON.parse(row.report_json);
  } catch {
    return null;
  }
  if (!isLaporanV2(report)) return null;
  if (!row.release_version || report.version !== row.release_version)
    return null;
  if (
    (await hitungVersi({
      title: report.title,
      markdown: report.markdown,
      overview: report.overview,
      lampiranSha: report.appendix.sha256,
    })) !== report.version
  )
    return null;
  // Only the named fields: a row made by a later build may hold more.
  return {
    kind: KIND_LAPORAN_V2,
    version: report.version,
    title: report.title,
    markdown: report.markdown,
    overview: report.overview,
    appendix: { sha256: report.appendix.sha256 },
  };
}

/** One document of a released pair: the report from the order's row, the
 * appendix from its own row of that version. Either is answered only when
 * BOTH are the ones the version was reckoned with: the pair is whole, or
 * nothing of it is served. */
export async function dokumenRilis(
  db: SpendDb,
  input: { orderId: string; row: RilisEmas; dokumen: DokumenEmas },
): Promise<LaporanV2 | LampiranV2 | null> {
  const laporan = await laporanRilis(input.row);
  if (!laporan) return null;
  const teksLampiran = await lampiranVersi(
    db,
    input.orderId,
    laporan.version,
    laporan.appendix.sha256,
  );
  if (teksLampiran === null) return null;
  return input.dokumen === "laporan"
    ? laporan
    : {
        kind: KIND_LAMPIRAN_V2,
        version: laporan.version,
        title: laporan.title,
        markdown: teksLampiran,
      };
}
