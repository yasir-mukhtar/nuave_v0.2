/**
 * The gold recipe ("emas"), PR 7a of its port to the engine: what the
 * founder's review card shows of a gold recipe order besides why it waits
 * (`reviewCard` in release.ts), for reading:
 *
 * - the finished report's READY status, and what held the report when
 *   something did, in plain Indonesian; for a report READY passed, the
 *   format problems it found, as warnings before the verdict (the founder,
 *   14 December 2026: format never holds a report);
 * - the warnings: no editor, a failed correction, pairs not found, paid
 *   steps past 192 seconds, a mock-up left as a quoted block;
 * - the frozen version and the proof print of each of its two documents,
 *   with the notes on their content, the latest download that failed, and
 *   "Kirim tanpa PDF" (PR 8);
 * - every paid step of the recipe, of every build, with its cost READ FROM
 *   THE SPEND LEDGER (review 290b-N5: after an approved new build the
 *   summary lists only the assembling build's attempts, and a record's
 *   cost is not what the ledger holds; record costs are never added up
 *   here), and the order's billed and held totals.
 *
 * Since PR 7b the card also carries the founder's verdict on the frozen
 * version (`putusan.ts`) and, ONLY once a verdict on that version exists,
 * the fact checker's flags as the list "perlu dilihat"
 * (`perluDilihatDari`). Before the verdict nothing here reads a field of
 * the flags record (`e-cek`), their count or whether they were saved cut,
 * and the card's answer has no key for them at all. `bacaanEmas` picks the
 * summary's fields one by one, and never the two it keeps about the flags.
 * The flags never hold a report and never change it: nothing of Kirim's
 * gate (`kirim.ts`) looks at them.
 */
import { SPEND_UNITS_PER_USD, type SpendDb } from "../../spending/spend-ledger";
import { kalimatDiperiksa, NAMA_TANDA, type HasilCek } from "../cek-fakta";
import { getRecord } from "../records";
import {
  bolehTanpaPdf,
  buktiPdf,
  tanpaPdf,
  unduhanTerakhir,
  type BuktiPdf,
} from "./bukti-pdf";
import type { DokumenEmas } from "./dokumen";
import { BATAS_ORDER_EMAS_USD, idReservasi, JENIS_EMAS } from "./percobaan";
import { putusanVersi, type CatatanPutusan } from "./putusan";
import { peringatanBentuk } from "./siap";
import {
  bacaanEmas,
  lampiranVersi,
  type BacaanEmas,
  type Rakitan,
} from "./versi";

/** One paid step of the recipe on the card. */
export type LangkahKartu = {
  langkah: string;
  /** "penyelidik", "penulis" or "penyunting". */
  peran: string;
  percobaan: number;
  /** The build that made it. */
  versiMesin: string;
  /** How it ended, in the founder's words. */
  hasil: string;
  /** Null: no outcome on record. */
  ms: number | null;
  /** Past 192 seconds: flagged, never failed. */
  lewat192: boolean;
  /** What the ledger holds for it; null: no ledger row (a synthetic order
   * writes none). */
  biayaUsd: number | null;
  /** The ledger row is settled to a bill. False: the amount is the
   * ceiling, still held (no bill came back). Null: no ledger row. */
  ditagih: boolean | null;
};

/** The order's money, from the ledger alone. */
export type BiayaKartu = {
  /** Settled to what the provider billed. */
  ditagihUsd: number;
  /** Still held at a ceiling: no bill came back for these. */
  ditahanUsd: number;
  /** Of both: the recipe's own steps. */
  resepUsd: number;
  /** Of both: everything else of the order (the data steps and the name
   * classifier), and how many ledger rows that is. */
  lainUsd: number;
  lainJumlah: number;
};

/** The proof of one document, as the card shows it. PR 8: `ok` means a
 * real PDF reader opened it; `catatan` are the notes on its content (never
 * a condition); `gagalCetak`: the printer failed. */
export type BuktiKartu = Pick<
  BuktiPdf,
  "ok" | "problems" | "pages" | "printedAt"
> & { catatan: string[]; gagalCetak: boolean };

/** PR 8: the latest download of one document, shown only when it failed:
 * when it was, and whether the printer failed or the PDF did not open. It
 * changes no proof. */
export type UnduhGagalKartu = { printedAt: string; gagalCetak: boolean };

/** PR 8: "Kirim tanpa PDF" for the frozen version: chosen (and when), and
 * whether it may be chosen (a proof print of the version failed at the
 * printer or did not open). */
export type TanpaPdfKartu = {
  dipilih: boolean;
  at: string | null;
  boleh: boolean;
};

export type BacaKartu = {
  /** READY passed. */
  siap: boolean;
  /** The READY status in the founder's words. An extra step the run
   * skipped is part of it (the founder, 12 December 2026): "Siap dibaca,
   * tanpa penyunting dan tanpa koreksi lembar temuan". */
  status: string;
  /** The extra steps the run skipped, as the status names them; empty
   * when none was. */
  dilewati: string[];
  /** PR 6b-3: the extra steps skipped because their next try did not fit
   * under the order's USD 10 cap, each as a sentence; for the sheet's
   * correction, with the counts code had flagged and nobody corrected.
   * Shown with the status. Empty when none was. */
  lewatBiaya: string[];
  /** PR 6b-3 (the founder, 12 December 2026): a report with a step
   * skipped for the cap is not counted as a result of the clinic test. */
  bukanHasilUji: boolean;
  /** What held the report (an empty writer's text, a missing appendix),
   * for a held report; else empty. */
  alasan: string[];
  /** PR 8 (the founder, 14 December 2026): the format problems READY found
   * in a report it passed, each as a sentence. Warnings shown before the
   * verdict, never a hold and never a condition of Kirim. Empty for a held
   * report (its reasons are `alasan`) and when READY found none. */
  bentuk: string[];
  peringatan: string[];
  /** What the assembly did on its own, and its notes for the reader. */
  catatan: string[];
  /** The frozen version; null: none (held, not frozen yet, or
   * `masalahVersi`). */
  versi: string | null;
  /** Why no version can be made of a report READY passed. */
  masalahVersi: string[];
  /** The build that assembled it. */
  versiMesin: string;
  /** The proof of each document of the version: its LATEST proof print;
   * null: not printed. */
  pdf: Record<DokumenEmas, BuktiKartu | null>;
  /** PR 8: the latest download of each document of the version, only when
   * it failed; null otherwise. */
  unduhGagal: Record<DokumenEmas, UnduhGagalKartu | null>;
  /** PR 8: "Kirim tanpa PDF" for the version. */
  tanpaPdf: TanpaPdfKartu;
  /** PR 7b: the appendix row of the version is there with the very text
   * the version was reckoned with. False: the pair is not whole, so it
   * cannot be sent (and the appendix cannot be read). */
  lampiranUtuh: boolean;
};

/** One verdict as the card shows it. */
export type PutusanTampil = Pick<CatatanPutusan, "putusan" | "catatan" | "at">;

/** PR 7b: the founder's verdict on the frozen version. */
export type PutusanKartu = {
  /** The current verdict: the last one recorded. */
  sekarang: PutusanTampil;
  /** The first verdict, when it was changed since; else null. */
  pertama: PutusanTampil | null;
};

/** One sentence the fact checker flagged, or could not check. */
export type BarisTanda = { baris: number; kalimat: string; alasan: string };

/**
 * PR 7b: the fact checker's flags as the card shows them AFTER the
 * founder's verdict, the list "perlu dilihat". Both shapes of the flags
 * record are read: whole, and saved cut (`cekUntukSimpan`: the counts, the
 * summary and as many flags as fit one row; the sentences that could not
 * be checked are then not kept).
 */
export type PerluDilihat = {
  /** The record was saved cut: `kelompok` holds fewer flags than
   * `jumlah.tanda`, and the two lists below are empty. */
  dipotong: boolean;
  /** How many there are in all, whatever is shown. */
  jumlah: { tanda: number; takTercek: number; ketiadaanTakTercek: number };
  /** How many flags are shown here. */
  tampil: number;
  /** What the checker looked at, in one sentence; null: not on record. */
  diperiksa: string | null;
  /** The flags, by kind, in the list's order. */
  kelompok: Array<{ judul: string; tanda: BarisTanda[] }>;
  /** Sentences with a number that could not be checked: not flags. */
  takTercek: BarisTanda[];
  /** Absence claims that could not be checked: not flags. */
  ketiadaanTakTercek: BarisTanda[];
};

export type KartuEmas = {
  /** Null: no finished report (or its records do not belong together:
   * `tidakCocok`). */
  baca: BacaKartu | null;
  /** The report records do not belong together: why. */
  tidakCocok: string | null;
  langkah: LangkahKartu[];
  biaya: BiayaKartu;
  /** PR 7b: the founder's verdict on the frozen version; null: none yet
   * (or no version). */
  putusan: PutusanKartu | null;
  /** PR 7b: the list "perlu dilihat". The key is THERE ONLY once a verdict
   * on the frozen version exists; null: the flags record cannot be read as
   * a list. */
  perluDilihat?: PerluDilihat | null;
};

const STATUS_KARTU: Record<string, string> = {
  "SIAP DIBACA": "Siap dibaca",
  "SIAP DIBACA (TANPA PENYUNTING)": "Siap dibaca",
  TERHENTI: "Ditahan mesin",
};

/** The extra steps a run skipped, each as the status names it: no editor
 * (it did not run, or none of its pairs went in), an editor that did only
 * the first half, and a sheet correction that was not made (its step
 * failed, or none of its pairs went in). */
function dilewati(r: Rakitan): string[] {
  const out: string[] = [];
  if (r.penyunting === "separuh") out.push("penyunting hanya separuh jalan");
  else if (
    r.penyunting === "tidak jalan" ||
    r.status === "SIAP DIBACA (TANPA PENYUNTING)"
  )
    out.push("tanpa penyunting");
  // The correction was not made: its step failed, or it ran and none of
  // its pairs was found in the sheet (review 293-N3).
  if (
    r.koreksiJalan === false ||
    (r.pasanganKoreksi !== null &&
      r.pasanganKoreksi.diterapkan === 0 &&
      r.pasanganKoreksi.takDitemukan > 0)
  )
    out.push("tanpa koreksi lembar temuan");
  return out;
}

/** The founder's hard cap, as the card writes it. */
const BATAS_KARTU = `USD ${BATAS_ORDER_EMAS_USD}`;

/** PR 6b-3: each extra step skipped for the cap, as a sentence for the
 * founder. A step that had a failed try says its retry did not fit; one
 * that never ran says its cost did not. For the sheet's correction: code
 * had flagged counts on the sheet, and they were not corrected. */
function lewatBiaya(r: Rakitan): string[] {
  return r.dilewatiBiaya.map((w) => {
    const sebab = `karena ${w.nomor > 1 ? "pengulangannya" : "biayanya"} tidak muat lagi di batas ${BATAS_KARTU}`;
    if (w.langkah === "koreksi-lembar")
      return `Koreksi lembar temuan dilewati ${sebab}. Mesin sudah menandai ${r.tandaLembar ?? "beberapa"} hitungan di lembar temuan, dan hitungan itu tidak dikoreksi.`;
    if (w.langkah === "sunting-1")
      return `Penyunting dilewati ${sebab}. Yang Anda baca adalah naskah penulis apa adanya.`;
    return `Paruh kedua penyuntingan dilewati ${sebab}. Paruh kedua laporan adalah naskah penulis apa adanya.`;
  });
}

/** One thing READY found missing, as a sentence for the founder: "kode"
 * is "mesin" on the card, and the internal names are said in words. */
export function uraiKurang(kurang: string): string {
  const s = kurang
    .replace(/\bkode\b/g, "mesin")
    .replace(/\bdari mesin\b/g, "buatan mesin")
    .replace(/\bkunci buku fakta\b/g, "kode data internal")
    .replace(/\bteks pengganti mode kering\b/g, "teks pengganti dari gladi")
    .trim();
  const kalimat = s.charAt(0).toUpperCase() + s.slice(1);
  return /[.!?]$/.test(kalimat) ? kalimat : `${kalimat}.`;
}

/** The warnings of a finished report, composed from the summary's own
 * fields (never from the runner's lines about a correction, which count
 * the sheet checker's flags). */
function peringatan(r: Rakitan, langkah: LangkahKartu[]): string[] {
  const out: string[] = [];
  // A step skipped for the cap has its own sentence, with the status
  // (`lewatBiaya`); the general one is not said twice.
  const biaya = new Set(r.dilewatiBiaya.map((w) => w.langkah));
  const suntingBiaya = biaya.has("sunting-1") || biaya.has("sunting-2");
  const penyunting = suntingBiaya
    ? null
    : r.penyunting === "tidak jalan"
      ? "Penyunting tidak berjalan. Yang Anda baca adalah naskah penulis apa adanya."
      : r.penyunting === "separuh"
        ? "Penyunting hanya menyelesaikan paruh pertama laporan. Paruh kedua adalah naskah penulis apa adanya."
        : r.status === "SIAP DIBACA (TANPA PENYUNTING)"
          ? "Tidak ada suntingan penyunting yang masuk. Yang Anda baca adalah naskah penulis apa adanya."
          : null;
  if (penyunting) out.push(penyunting);
  if (r.pasanganSunting?.takDitemukan)
    out.push(
      `${r.pasanganSunting.takDitemukan} usulan penyunting tidak ditemukan di naskah, jadi tidak diterapkan.`,
    );
  if (r.koreksiJalan === false && !biaya.has("koreksi-lembar"))
    out.push(
      "Koreksi lembar temuan gagal dijalankan, jadi lembar temuan asli yang dipakai.",
    );
  if (r.pasanganKoreksi?.takDitemukan)
    out.push(
      `${r.pasanganKoreksi.takDitemukan} usulan koreksi lembar temuan tidak ditemukan di lembar, jadi tidak diterapkan.`,
    );
  // The run's other lines (a plan with more findings than are written).
  for (const p of r.peringatan)
    if (!/^(KOREKSI LEMBAR|PENYUNTING)\b/.test(p)) out.push(uraiKurang(p));
  const lewat = langkah.filter((l) => l.lewat192);
  if (lewat.length)
    out.push(
      `${lewat.length} langkah berbayar berjalan lebih dari 192 detik, yaitu ${lewat
        .map((l) => `${l.langkah} (percobaan ${l.percobaan})`)
        .join(", ")}. Batas waktunya 240 detik.`,
    );
  return out;
}

/** How one attempt ended, in the founder's words. */
function hasilLangkah(h: {
  ada: boolean;
  ragu: boolean;
  sebab: string | null;
  waktuHabis: boolean;
  belumTerkirim: boolean;
}): string {
  if (!h.ada)
    return h.ragu
      ? "tanpa hasil, mungkin sudah terkirim"
      : "belum ada hasil tercatat";
  if (h.sebab === null) return "selesai";
  if (h.belumTerkirim) return "tidak terkirim";
  if (h.waktuHabis) return "berhenti pada batas waktu";
  return (
    {
      terpotong: "jawaban terpotong",
      menolak: "ditolak penyedia",
      putus: "jawaban terputus",
      "tidak terbaca": "jawaban tidak terbaca",
    }[h.sebab] ?? "gagal"
  );
}

type BarisCoba = {
  kind: string;
  item: string;
  langkah: string | null;
  peran: string | null;
  nomor: number | null;
  build: string | null;
  sebab: string | null;
  ms: number | null;
  lewat: number | null;
  waktuHabis: number | null;
  belumTerkirim: number | null;
};

/** Every attempt of the recipe, of every build, in the order made, with
 * the ledger's amount for each; and the order's totals from the ledger. */
async function langkahDanBiaya(
  db: SpendDb,
  orderId: string,
): Promise<{ langkah: LangkahKartu[]; biaya: BiayaKartu }> {
  const { results: buku } = await db
    .prepare(
      `SELECT id, status, held_units FROM provider_spend
       WHERE kind = 'order_call' AND order_id = ?1`,
    )
    .bind(orderId)
    .all<{ id: string; status: string; held_units: number }>();
  const baris = new Map(buku.map((b) => [b.id, b]));
  // Only the fields the card shows: never an answer's text.
  const { results } = await db
    .prepare(
      `SELECT kind, item,
              json_extract(body, '$.langkah') AS langkah,
              json_extract(body, '$.peran') AS peran,
              json_extract(body, '$.nomor') AS nomor,
              json_extract(body, '$.build') AS build,
              json_extract(body, '$.sebab') AS sebab,
              json_extract(body, '$.ms') AS ms,
              json_extract(body, '$.lewatTarget') AS lewat,
              json_extract(body, '$.waktuHabis') AS waktuHabis,
              json_extract(body, '$.belumTerkirim') AS belumTerkirim
       FROM clinic_records
       WHERE order_id = ?1 AND kind IN (?2, ?3, ?4)
       ORDER BY rowid`,
    )
    .bind(orderId, JENIS_EMAS.coba, JENIS_EMAS.hasil, JENIS_EMAS.ragu)
    .all<BarisCoba>();
  const hasil = new Map(
    results.filter((r) => r.kind === JENIS_EMAS.hasil).map((r) => [r.item, r]),
  );
  const ragu = new Set(
    results.filter((r) => r.kind === JENIS_EMAS.ragu).map((r) => r.item),
  );
  const resep = new Set<string>();
  const langkah = results
    .filter((r) => r.kind === JENIS_EMAS.coba)
    .map((c): LangkahKartu => {
      const h = hasil.get(c.item);
      const id = idReservasi(orderId, c.item);
      const b = baris.get(id);
      if (b) resep.add(id);
      return {
        langkah: c.langkah ?? c.item,
        peran: c.peran ?? "",
        percobaan: c.nomor ?? 0,
        versiMesin: c.build ?? "",
        hasil: hasilLangkah({
          ada: !!h,
          ragu: ragu.has(c.item),
          sebab: h?.sebab ?? null,
          waktuHabis: !!h?.waktuHabis,
          belumTerkirim: !!h?.belumTerkirim,
        }),
        ms: h ? (h.ms ?? 0) : null,
        lewat192: !!h?.lewat,
        biayaUsd: b ? b.held_units / SPEND_UNITS_PER_USD : null,
        ditagih: b ? b.status === "settled" : null,
      };
    });
  const jumlah = (rows: typeof buku) =>
    rows.reduce((s, b) => s + b.held_units, 0) / SPEND_UNITS_PER_USD;
  const lain = buku.filter((b) => !resep.has(b.id));
  return {
    langkah,
    biaya: {
      ditagihUsd: jumlah(buku.filter((b) => b.status === "settled")),
      ditahanUsd: jumlah(buku.filter((b) => b.status !== "settled")),
      resepUsd: jumlah(buku.filter((b) => resep.has(b.id))),
      lainUsd: jumlah(lain),
      lainJumlah: lain.length,
    },
  };
}

const buktiKartu = (b: BuktiPdf | null): BuktiKartu | null =>
  b
    ? {
        ok: b.ok,
        problems: b.problems,
        pages: b.pages,
        printedAt: b.printedAt,
        catatan: Array.isArray(b.catatan) ? b.catatan : [],
        gagalCetak: b.gagalCetak === true,
      }
    : null;

/** The latest download, on the card only when it failed. */
const unduhGagal = (b: BuktiPdf | null): UnduhGagalKartu | null =>
  b && !b.ok
    ? { printedAt: b.printedAt, gagalCetak: b.gagalCetak === true }
    : null;

async function bacaKartu(
  db: SpendDb,
  orderId: string,
  b: Extract<BacaanEmas, { kind: "ditahan" | "siap" }>,
  langkah: LangkahKartu[],
): Promise<BacaKartu> {
  const r = b.rakitan;
  const versi = b.kind === "siap" ? b.versi : null;
  const gambar = versi?.gambar;
  const lewat = dilewati(r);
  return {
    siap: r.siap,
    status: [STATUS_KARTU[r.status] ?? r.status, lewat.join(" dan ")]
      .filter(Boolean)
      .join(", "),
    dilewati: lewat,
    lewatBiaya: lewatBiaya(r),
    bukanHasilUji: r.dilewatiBiaya.length > 0,
    alasan: r.siap ? [] : r.tahan.map(uraiKurang),
    bentuk: r.siap ? peringatanBentuk(r.kurang).map(uraiKurang) : [],
    peringatan: [
      ...peringatan(r, langkah),
      ...(gambar && gambar.id && !gambar.pasang
        ? [
            `Gambar tiruan Ringkasan AI Google tidak dipasang (${gambar.catatan ?? "tanpa keterangan"}). Kutipannya tampil sebagai teks biasa.`,
          ]
        : []),
    ],
    catatan: r.catatanRakit.map(uraiKurang),
    versi: versi?.versi ?? null,
    masalahVersi: b.kind === "siap" ? b.masalah : [],
    versiMesin: r.build,
    pdf: {
      laporan: versi
        ? buktiKartu(await buktiPdf(db, orderId, versi.versi, "laporan"))
        : null,
      lampiran: versi
        ? buktiKartu(await buktiPdf(db, orderId, versi.versi, "lampiran"))
        : null,
    },
    unduhGagal: {
      laporan: versi
        ? unduhGagal(await unduhanTerakhir(db, orderId, versi.versi, "laporan"))
        : null,
      lampiran: versi
        ? unduhGagal(
            await unduhanTerakhir(db, orderId, versi.versi, "lampiran"),
          )
        : null,
    },
    tanpaPdf: versi
      ? await (async () => {
          const t = await tanpaPdf(db, orderId, versi.versi);
          return {
            dipilih: t !== null,
            at: t?.at ?? null,
            boleh: await bolehTanpaPdf(db, orderId, versi.versi),
          };
        })()
      : { dipilih: false, at: null, boleh: false },
    lampiranUtuh: versi
      ? (await lampiranVersi(
          db,
          orderId,
          versi.versi,
          versi.laporan.appendix.sha256,
        )) !== null
      : false,
  };
}

/** One flag as the card shows it. The report's own sentence (`kalimat`)
 * is quoted as it is. The checker's reason is the checker's, with its
 * one builder's word said as the card says it: "kode" is "mesin" (as in
 * `uraiKurang`). */
const barisTanda = (v: unknown): BarisTanda[] =>
  (Array.isArray(v) ? v : []).flatMap((x) => {
    const t = x as Partial<BarisTanda> | null;
    return t && typeof t === "object" && typeof t.kalimat === "string"
      ? [
          {
            baris: typeof t.baris === "number" ? t.baris : 0,
            kalimat: t.kalimat,
            alasan:
              typeof t.alasan === "string"
                ? t.alasan.replace(/\bkode\b/g, "mesin")
                : "",
          },
        ]
      : [];
  });

const KUNCI_RINGKAS: Array<keyof HasilCek["ringkas"]> = [
  "kalimat",
  "hitungan",
  "hitunganLewatCatatan",
  "hitunganCocok",
  "kutipan",
  "kutipanCocok",
  "nilai",
  "nilaiCocok",
  "ketiadaan",
  "alamat",
  "alamatCocok",
];

/**
 * The flags record (`e-cek`) as the list "perlu dilihat", in both its
 * shapes. Null: the record holds no list. Called only once a verdict on
 * the version exists (`kartuEmas`).
 */
export function perluDilihatDari(catatan: unknown): PerluDilihat | null {
  const c = catatan as { dipotong?: unknown; cek?: unknown } | null;
  const isi = c?.cek as Record<string, unknown> | null | undefined;
  if (!isi || typeof isi !== "object" || !Array.isArray(isi.tanda)) return null;
  const dipotong = c?.dipotong === true;
  const tanda = (isi.tanda as unknown[]).filter(
    (t): t is Record<string, unknown> => !!t && typeof t === "object",
  );
  const takTercek = barisTanda(isi.takTercek);
  const ketiadaanTakTercek = barisTanda(isi.ketiadaanTakTercek);
  const j = (isi.jumlah ?? null) as Record<string, unknown> | null;
  const bilang = (v: unknown, lain: number) =>
    typeof v === "number" && Number.isFinite(v) ? v : lain;
  const kenal = Object.keys(NAMA_TANDA);
  const kelompok = [
    ...kenal.map((jenis) => ({
      judul: NAMA_TANDA[jenis as keyof typeof NAMA_TANDA],
      tanda: barisTanda(tanda.filter((t) => t.jenis === jenis)),
    })),
    {
      judul: "Tanda lain",
      tanda: barisTanda(
        tanda.filter(
          (t) => typeof t.jenis !== "string" || !kenal.includes(t.jenis),
        ),
      ),
    },
  ].filter((k) => k.tanda.length);
  const r = isi.ringkas as Record<string, unknown> | null | undefined;
  return {
    dipotong,
    jumlah: {
      tanda: bilang(j?.tanda, tanda.length),
      takTercek: bilang(j?.takTercek, takTercek.length),
      ketiadaanTakTercek: bilang(
        j?.ketiadaanTakTercek,
        ketiadaanTakTercek.length,
      ),
    },
    tampil: kelompok.reduce((n, k) => n + k.tanda.length, 0),
    diperiksa:
      r && KUNCI_RINGKAS.every((k) => typeof r[k] === "number")
        ? kalimatDiperiksa(r as HasilCek["ringkas"])
        : null,
    kelompok,
    takTercek,
    ketiadaanTakTercek,
  };
}

const putusanTampil = (p: CatatanPutusan): PutusanTampil => ({
  putusan: p.putusan,
  catatan: p.catatan,
  at: p.at,
});

/** What the card shows of a gold recipe order for reading, read only. */
export async function kartuEmas(
  db: SpendDb,
  orderId: string,
): Promise<KartuEmas> {
  const { langkah, biaya } = await langkahDanBiaya(db, orderId);
  const b = await bacaanEmas(db, orderId);
  // PR 7b: the verdict belongs to the frozen version, and the flags are
  // read only once it exists.
  const versi = b.kind === "siap" ? b.versi : null;
  const putusan = versi ? await putusanVersi(db, orderId, versi.versi) : null;
  return {
    baca:
      b.kind === "ditahan" || b.kind === "siap"
        ? await bacaKartu(db, orderId, b, langkah)
        : null,
    tidakCocok: b.kind === "tidak_cocok" ? b.alasan : null,
    langkah,
    biaya,
    putusan: putusan
      ? {
          sekarang: putusanTampil(putusan.sekarang),
          pertama: putusan.jumlah > 1 ? putusanTampil(putusan.pertama) : null,
        }
      : null,
    ...(putusan
      ? {
          perluDilihat: perluDilihatDari(
            await getRecord<unknown>(db, orderId, JENIS_EMAS.cek),
          ),
        }
      : {}),
  };
}
