/**
 * The gold recipe ("emas"), PR 6a-2 of its port to the engine: READY.
 * What an assembled report still lacks (`belumSiap`), and how the run
 * ends (`statusLaporan`). The fact checker's flags (`cek.ts`) never enter
 * READY.
 *
 * `belumSiap` is taken whole from the local runner
 * (`scripts/clinic-replay/resep-emas.ts` at 31c9d99, step 6 and the end of
 * `jalan`). The function body is the runner's, byte for byte; it reads the
 * body and the appendix joined, as the runner read the one text.
 *
 * The founder, 14 December 2026: format problems are warnings. What
 * `belumSiap` finds no longer holds a report, with one exception: a
 * missing appendix. A report is held only when the writer's own text is
 * truly empty (`naskahKosong`, read on the edited draft before code puts
 * in its tables, date line, box and appendix) or the appendix is missing
 * (`tahanLaporan`). Everything else `belumSiap` finds stays SIAP DIBACA and
 * goes to the review card as a warning, shown before the verdict.
 */
import {
  BARIS_TANGGAL,
  JUDUL_KOTAK,
  JUDUL_LAMPIRAN,
  judulKotakPenulis,
  LAMPIRAN_MIRIP,
} from "../fakta-rakit";
import type { KasusEmas } from "./kasus";
import { laporanUtuh, type IsiDanLampiran } from "./lampiran";
import { TANDA_DALAM } from "./lembar";
import { KEPALA, tabelPenulis } from "./rakit";
import { ditutupTigaHal, masalahTigaHal } from "./tiga-hal";

/**
 * What a finished report still lacks, in the runner's words: the seven
 * sections, every question in the question table, the three
 * code tables, the box "Cara kerja audit ini" once and before section 1,
 * section 1 still closed with the three jobs, no writer's box that took
 * more than a box holds (review 108 B1), no writer's box heading left
 * inside a numbered section (review 111 K1: only its heading goes, its
 * text stays), the one appendix, and no leftover marker, stand-in or
 * internal key. Style is never looked at here (the founder, 10 December
 * 2026: patterns, not rigid rules). Since 14 December 2026 only the
 * appendix line holds a report (`tahanLaporan`); the rest are warnings
 * (`peringatanBentuk`).
 */
export function belumSiap(
  kasus: KasusEmas,
  /** The report's body and appendix, and what the assembly took out with
   * a writer's own box (`rakitLaporan`). */
  laporan: IsiDanLampiran & {
    kotakDibuang?: number;
    kotakDiBagian?: string[];
  },
): string[] {
  // Read as one text, as the runner read `laporan.md`.
  const markdown = laporanUtuh(laporan);
  const rakit = laporan;
  const out: string[] = [];
  const lampiran = markdown.indexOf(`\n${JUDUL_LAMPIRAN}\n`);
  const body = lampiran >= 0 ? markdown.slice(0, lampiran) : markdown;
  if (!/^#\s+\S/m.test(markdown)) out.push("judul laporan tidak ada");
  for (let n = 1; n <= 7; n++)
    if (!new RegExp(`^##\\s+${n}\\.\\s+\\S`, "m").test(body))
      out.push(`bagian ${n} tidak ada`);
  for (const [nama, kepala] of Object.entries(KEPALA)) {
    const n = body.split("\n").filter((l) => l.trim() === kepala).length;
    if (n === 0) out.push(`tabel ${nama} dari kode tidak ada`);
    // The question table has one head per group of questions.
    const boleh =
      nama === "pertanyaan"
        ? new Set(kasus.questions.map((q) => !!q.named)).size
        : 1;
    if (n > boleh) out.push(`tabel ${nama} dari kode ada ${n} kali`);
  }
  for (const t of tabelPenulis(body, kasus))
    out.push(`tabel ${t.nama} ganda: tabel buatan penulis masih ada`);
  const tableLines = body.split("\n").filter((l) => l.startsWith("| "));
  const missing = kasus.questions.filter(
    (q) =>
      !tableLines.some((l) =>
        l.startsWith(`| ${q.text.replace(/\|/g, "/")} |`),
      ),
  );
  if (missing.length)
    out.push(
      `${missing.length} pertanyaan tidak ada di tabel pertanyaan (${missing
        .slice(0, 3)
        .map((q) => q.code)
        .join(", ")}${missing.length > 3 ? ", …" : ""})`,
    );
  out.push(...masalahTigaHal(body));
  const baris = body.split("\n");
  const kotak = baris.filter((l) => l.trim() === JUDUL_KOTAK).length;
  if (kotak === 0) out.push('kotak "Cara kerja audit ini" tidak ada');
  if (kotak > 1) out.push(`kotak "Cara kerja audit ini" ada ${kotak} kali`);
  const satu = baris.findIndex((l) => /^##\s+1\.\s/.test(l));
  if (
    kotak &&
    satu >= 0 &&
    baris.findIndex((l) => l.trim() === JUDUL_KOTAK) > satu
  )
    out.push('kotak "Cara kerja audit ini" tidak sebelum bagian 1');
  // One date line before section 1 (review 108 N2).
  const satuAt = body.search(/^##\s+1\.\s/m);
  const tanggal = [
    ...(satuAt >= 0 ? body.slice(0, satuAt) : body).matchAll(BARIS_TANGGAL),
  ].length;
  if (tanggal !== 1)
    out.push(
      `baris "Audit <tanggal>" sebelum bagian 1 ${tanggal ? `ada ${tanggal} kali` : "tidak ada"}`,
    );
  if (!ditutupTigaHal(body))
    out.push(
      "bagian 1 tidak lagi ditutup dengan tiga hal yang perlu dikerjakan",
    );
  // A writer's box longer than code's own took something else with it.
  const dariKotak = body.indexOf(`\n${JUDUL_KOTAK}\n`);
  if (dariKotak >= 0 && (rakit.kotakDibuang ?? 0) > 0) {
    const isi = body.slice(dariKotak + 1);
    const ujung = isi.slice(JUDUL_KOTAK.length).search(/^##[ \t]/m);
    const panjang = (
      ujung >= 0 ? isi.slice(0, JUDUL_KOTAK.length + ujung) : isi
    ).trim().length;
    if (rakit.kotakDibuang! > panjang)
      out.push(
        `teks yang dibuang bersama kotak "Cara kerja" buatan penulis (${rakit.kotakDibuang} karakter) lebih panjang dari kotak kode (${panjang} karakter)`,
      );
  }
  // A box heading inside a numbered section lost its heading only: the
  // text under it may be an old way of working or a list of failed
  // fetches (review 111 K1). The operator looks and renames.
  const diBagian = [...new Set(rakit.kotakDiBagian ?? [])];
  if (diBagian.length)
    out.push(
      `judul kotak "Cara kerja" buatan penulis di dalam bagian ${diBagian.join(" dan ")} dibuang kode, teks di bawahnya masih ada: periksa`,
    );
  if (lampiran < 0) out.push("lampiran pertanyaan dan jawaban tidak ada");
  // A writer's box or appendix in a form the assembly did not take out
  // (review 108 N3, second review of PR #280, finding 6), an appendix
  // under another name or level, and a second "Batasan laporan ini" next
  // to the one in code's box (review 111 K7).
  for (const l of baris) {
    if (l.trim() !== JUDUL_KOTAK && judulKotakPenulis(l))
      out.push(`kotak "Cara kerja" buatan penulis masih ada ("${l.trim()}")`);
    if (l.trim() !== JUDUL_LAMPIRAN && LAMPIRAN_MIRIP.test(l))
      out.push(`lampiran buatan penulis masih ada ("${l.trim()}")`);
  }
  const batasan = baris.filter((l) =>
    /^(?:#{1,6}[ \t]+|[ \t]*\*\*)[*_ \t]*(?:\d+\.[ \t]*)?Batasan laporan ini\b[*_ \t.:]*$/i.test(
      l,
    ),
  ).length;
  if (batasan > 1)
    out.push(
      `bagian "Batasan laporan ini" ada ${batasan} kali, padahal kotak kode hanya punya satu`,
    );
  const sisa: Array<[string, RegExp]> = [
    ["penanda [[…]]", /\[\[[^\]\n]*\]\]/],
    ["rujukan {{…}}", /\{\{[^}\n]*\}\}/],
    [
      "kunci buku fakta",
      /\b(?:chatgpt|google)\.(?:[A-Z]\d+|tanpa_nama|bernama)\.[a-z_]+/,
    ],
    ["tanda dalam kurung siku", new RegExp(TANDA_DALAM.source, "i")],
    ["teks pengganti mode kering", /pengganti mode kering/],
    ["sisa catatan sumber", /CATATAN SUMBER|\|\|\s*(?:chatgpt|google)\./],
  ];
  for (const [nama, re] of sisa)
    if (re.test(body)) out.push(`ada ${nama} yang tertinggal`);
  return out;
}

/** The one line of `belumSiap` that still holds a report (the founder, 14
 * December 2026): the appendix is missing. Every other line is a warning. */
export const KURANG_MENAHAN: readonly string[] = [
  "lampiran pertanyaan dan jawaban tidak ada",
];

/** The writer's own text is truly empty: with code's markers ("[[…]]")
 * taken out, not one letter or digit is left. Read on the edited draft,
 * before the assembly puts in code's tables, the date line, the box "Cara
 * kerja audit ini" and the appendix, which would make any draft look
 * full. */
export function naskahKosong(naskah: string): boolean {
  return !/[\p{L}\p{N}]/u.test(naskah.replace(/\[\[[^\]\n]*\]\]/g, ""));
}

/** What holds a finished report, in the runner's words; empty when nothing
 * does. Only an empty writer's text (`naskahKosong`) or a missing appendix
 * (`KURANG_MENAHAN`). */
export function tahanLaporan(input: {
  /** The edited draft, before the assembly (`terapkanSuntingan`). */
  naskah: string;
  /** What `belumSiap` found. */
  kurang: string[];
}): string[] {
  return [
    ...(naskahKosong(input.naskah) ? ["naskah penulis kosong"] : []),
    ...input.kurang.filter((k) => KURANG_MENAHAN.includes(k)),
  ];
}

/** What `belumSiap` found that does not hold the report: the warnings the
 * review card shows before the verdict. */
export function peringatanBentuk(kurang: string[]): string[] {
  return kurang.filter((k) => !KURANG_MENAHAN.includes(k));
}

/** How a run of the recipe ends, as the runner names it. */
export type StatusLaporan =
  | "SIAP DIBACA"
  /** Ready, but no editor pair was applied: the founder reads the
   * writer's draft as it came. */
  | "SIAP DIBACA (TANPA PENYUNTING)"
  | "TERHENTI";

/** The verdict on an assembled report: TERHENTI with the reason only when
 * something holds it (`tahanLaporan`); otherwise SIAP DIBACA, "TANPA
 * PENYUNTING" when no editor pair was applied. Format problems never make
 * it TERHENTI (the founder, 14 December 2026). */
export function statusLaporan(input: {
  /** What holds the report (`tahanLaporan`). */
  tahan: string[];
  /** Editor pairs applied to the draft (`terapkanSuntingan`). */
  pasanganDiterapkan: number;
}): { status: StatusLaporan; alasan: string[] } {
  if (input.tahan.length)
    return {
      status: "TERHENTI",
      alasan: [`laporan ditahan: ${input.tahan.join("; ")}`],
    };
  return {
    status:
      input.pasanganDiterapkan > 0
        ? "SIAP DIBACA"
        : "SIAP DIBACA (TANPA PENYUNTING)",
    alasan: [],
  };
}
