/**
 * Test-only: one whole run of the gold recipe's sequence (`urutanEmas`)
 * with every model answer given (a saved answer, or a made-up one), and
 * its stages as files, so each stage can be compared on its own with the
 * local runner's paid run on the same answers (`jalan` in
 * `scripts/clinic-replay/resep-emas.ts` at 31c9d99, every call finished
 * at its first try). No model is called and nothing is saved.
 */
import type { HasilCek, Tanda } from "../cek-fakta";
import { perluDilihat } from "../cek-fakta";
import type { KasusEmas } from "./kasus";
import { laporanUtuh } from "./lampiran";
import type { Gambar, KoreksiLembar } from "./lembar";
import type { HasilSuntingan } from "./naskah";
import { teksPrompt } from "./prompt";
import type { LaporanEmas } from "./rakit";
import type { StatusLaporan } from "./siap";
import { urutanEmas } from "./urutan";

/** Every stage of one finished run. */
export type HasilJalur = {
  /** Every prompt as sent, in call order. */
  prompts: Array<{ langkah: string; teks: string }>;
  rencana: string;
  gambar: Gambar;
  /** The sheet as code assembled it, before the correction. */
  lembarAwal: string;
  /** The code checker's count flags on that sheet. */
  tandaLembar: Tanda[];
  /** Null: no flag, so no correction call. */
  koreksi: KoreksiLembar | null;
  lembar: string;
  /** The sheet as the writer reads it. */
  lembarPenulis: string;
  draf: string;
  catatanNaskah: string[];
  suntingan: HasilSuntingan;
  laporan: LaporanEmas;
  /** What READY found missing (warnings since 14 December 2026). */
  kurang: string[];
  /** What holds the report: an empty writer's text, a missing appendix. */
  tahan: string[];
  status: StatusLaporan;
  alasan: string[];
  /** The fact checker's flags (never applied, never a hold). */
  cek: HasilCek;
};

/** A whole run with the given answers (`jawab(langkah)`: the answer of
 * that step's call); every call must be answered. */
export function jalurBayar(
  kasus: KasusEmas,
  jawab: (langkah: string) => string,
): HasilJalur {
  const h = urutanEmas({
    kasus,
    jawab: (l) => jawab(l.panggilan.langkah),
  });
  if (
    h.menunggu ||
    h.berhenti ||
    h.rencana === null ||
    h.gambar === null ||
    h.lembarAwal === null ||
    h.tandaLembar === null ||
    h.lembar === null ||
    h.lembarPenulis === null ||
    h.draf === null ||
    h.suntingan === null ||
    h.laporan === null ||
    h.kurang === null ||
    h.tahan === null ||
    h.status === null ||
    h.cek === null
  )
    throw new Error("Jalan tidak sampai laporan.");
  return {
    prompts: h.panggilan.map((l) => ({
      langkah: l.panggilan.langkah,
      teks: teksPrompt(l.panggilan),
    })),
    rencana: h.rencana,
    gambar: h.gambar,
    lembarAwal: h.lembarAwal,
    tandaLembar: h.tandaLembar,
    koreksi: h.koreksi,
    lembar: h.lembar,
    lembarPenulis: h.lembarPenulis,
    draf: h.draf,
    catatanNaskah: h.catatanNaskah,
    suntingan: h.suntingan,
    laporan: h.laporan,
    kurang: h.kurang,
    tahan: h.tahan,
    status: h.status,
    alasan: h.alasan,
    cek: h.cek,
  };
}

const json = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`;

/**
 * The one deliberate difference from the runner at 31c9d99: the founder's
 * words of 11 December 2026 for the label sentence in the box "Cara kerja
 * audit ini" (`kotakCaraKerja`), "sesudah kalimat selesai" in place of "di
 * akhir kalimat". Under the counting rule a link at the end of a sentence
 * counts; only a label after the sentence has ended does not. The runner
 * at 31c9d99, and the references made with it, still print the old words.
 * Of the stage files only the report holds the box (`laporan.md` and
 * `laporan-isi.md`).
 */
export const LABEL_31C9D99 =
  '- Label sumber yang berdiri sendiri, misalnya di baris "Sumber" atau di akhir kalimat, tidak dihitung. Alamat situs juga tidak dihitung.';
export const LABEL_11_DES =
  '- Label sumber yang berdiri sendiri, misalnya di baris "Sumber" atau sesudah kalimat selesai, tidak dihitung. Alamat situs juga tidak dihitung.';

/** A text of the runner at 31c9d99 with the words of 11 December put in. */
export const denganLabel11Des = (teks: string): string =>
  teks.split(LABEL_31C9D99).join(LABEL_11_DES);

/** A text of this module with the runner's old words put back. */
export const denganLabel31c9d99 = (teks: string): string =>
  teks.split(LABEL_11_DES).join(LABEL_31C9D99);

/**
 * The stages of a run as files, under the names the reference made with
 * the runner at 31c9d99 uses (`acuan-rakit.ts` in the PR's notes): one
 * file per stage, so each is compared on its own.
 */
export function berkasJalur(h: HasilJalur): Array<{
  nama: string;
  teks: string;
}> {
  return [
    ...h.prompts.map((p, i) => ({
      nama: `prompt/${String(i + 1).padStart(2, "0")}-${p.langkah}.txt`,
      teks: p.teks,
    })),
    { nama: "rencana.md", teks: h.rencana },
    { nama: "gambar.json", teks: json(h.gambar) },
    { nama: "lembar-awal.md", teks: h.lembarAwal },
    { nama: "tanda-lembar.json", teks: json(h.tandaLembar) },
    { nama: "koreksi.json", teks: json(h.koreksi) },
    { nama: "lembar-temuan.md", teks: h.lembar },
    { nama: "lembar-penulis.md", teks: h.lembarPenulis },
    { nama: "draf.md", teks: h.draf },
    ...berkasAkhir(h),
  ];
}

/** The stages from the edited draft on (also for a draft given whole). */
export function berkasAkhir(
  h: Pick<
    HasilJalur,
    "suntingan" | "laporan" | "kurang" | "status" | "alasan" | "cek"
  >,
): Array<{ nama: string; teks: string }> {
  return [
    { nama: "draf-disunting.md", teks: h.suntingan.teks },
    {
      nama: "suntingan.json",
      teks: json({
        pasangan: h.suntingan.pasangan,
        penyunting: h.suntingan.penyunting,
      }),
    },
    { nama: "laporan.md", teks: laporanUtuh(h.laporan) },
    { nama: "laporan-isi.md", teks: h.laporan.isi },
    { nama: "lampiran.md", teks: h.laporan.lampiran },
    {
      nama: "laporan.json",
      teks: json({
        title: h.laporan.title,
        catatanRakit: h.laporan.catatanRakit,
        tutupDitambah: h.laporan.tutupDitambah,
        kotakDibuang: h.laporan.kotakDibuang,
        kotakDiBagian: h.laporan.kotakDiBagian,
      }),
    },
    {
      nama: "siap.json",
      teks: json({ status: h.status, alasan: h.alasan, kurang: h.kurang }),
    },
    { nama: "perlu-dilihat.json", teks: json(h.cek) },
    {
      nama: "perlu-dilihat.md",
      teks: perluDilihat(h.cek, h.laporan.title),
    },
  ];
}
