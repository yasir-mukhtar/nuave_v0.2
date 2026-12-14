// @vitest-environment node
/**
 * PR 6a-2 of the gold recipe port: every stage of a whole run, built by
 * the engine's module (`src/lib/clinic-report/emas/`, `urutanEmas`), is
 * byte for byte what the local runner (`resep-emas.ts` at 31c9d99) gives
 * on the same saved inputs, on the exported orders in `.clinic-fixtures/`
 * (never in Git). Each stage is compared on its own file:
 *
 * - the 15 or 16 prompts, the plan and the mock-up's pick;
 * - the sheet before the correction, the code checker's flags on it, the
 *   correction's result, the sheet after it, and the sheet the writer
 *   reads;
 * - the draft, the edited draft and the editor's result;
 * - the report as one text, and as its body and its appendix (the
 *   appendix is a separate file: the runner's one text, cut where the
 *   appendix starts), and what the assembly did;
 * - READY (status, reason, what is missing) and the fact checker's flags.
 *
 * The inputs, and the runner's references (made with no model; see
 * `acuan-rakit.ts.txt` beside them, run against a worktree at 31c9d99):
 *
 * - Nirmala 70bd8f53, the paid run of 8 December: its saved answers
 *   (`resep-emas/jawaban/05cd90a…/`) fed to every call, a real request
 *   line and a flagged sheet included (`rakit-31c9d99/jawaban-8-des/`);
 *   and its saved draft with the saved editor pairs, assembled as the
 *   model-free render of 10 December does (`rakit-31c9d99/draf-8-des/`,
 *   whose report is that render's `rakit-pola-baru.md`).
 * - Orange 849d94f1, which has no saved answers: the made-up answers of
 *   `jawaban-tiruan.test-helper.ts` with its own name put in
 *   (`rakit-31c9d99/jawaban-tiruan/`).
 *
 * One deliberate difference since 31c9d99: the founder's words of 11
 * December 2026 for the label sentence in the box "Cara kerja audit ini"
 * ("sesudah kalimat selesai" in place of "di akhir kalimat",
 * `LABEL_11_DES`). The runner's references still hold the old words, so
 * the same replacement is applied to each reference before it is compared;
 * the reference files are not edited. Only the report as one text and its
 * body (`laporan.md`, `laporan-isi.md`) hold the box, and the spec checks
 * that those two, and only those, were changed by it.
 *
 * The case is built from the export folder and from the export's records
 * frozen in a fresh local D1, and must give the same files both ways. An
 * order with no name forms record (Orange) is refused in D1 (review 121,
 * 287-N8), so it is compared from its export only. The
 * synthetic order's files are pinned in `src` (`rakit-pelari.test.ts`), so
 * CI runs that part.
 *
 *   CLINIC_REPLAY=1 npx vitest run --config vitest.live-provider.config.ts \
 *     scripts/clinic-replay/emas-rakit.spec.ts
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

import { cekLaporan } from "../../src/lib/clinic-report/emas/cek";
import { jawabanTiruan } from "../../src/lib/clinic-report/emas/jawaban-tiruan.test-helper";
import {
  berkasAkhir,
  berkasJalur,
  denganLabel11Des,
  jalurBayar,
} from "../../src/lib/clinic-report/emas/jalur.test-helper";
import {
  TanpaBentukNamaError,
  type KasusEmas,
} from "../../src/lib/clinic-report/emas/kasus";
import { terapkanSuntingan } from "../../src/lib/clinic-report/emas/naskah";
import { rakitLaporan } from "../../src/lib/clinic-report/emas/rakit";
import {
  belumSiap,
  statusLaporan,
  tahanLaporan,
} from "../../src/lib/clinic-report/emas/siap";
import { kasusEksporBeku } from "./kasus-beku";
import { muatKasus } from "./kasus-ekspor";
import { FIXTURES } from "./load";

const NIRMALA = "70bd8f53feca367a204fbf4fa5c35ef9";
const ORANGE = "849d94f1f2c5860f402aeaaf3abad841";
/** The paid run of 8 December: its answers, its draft. */
const JAWABAN_8_DES = "05cd90a8179df71afb6c50709563098c5af844b7";
const BAYAR_8_DES = "2026-12-08T09-53-03-839Z-bayar";
/** The mock-up's answer of that run (the render of 10 December uses it). */
const GAMBAR_8_DES = "G-N2-1";

const run = process.env.CLINIC_REPLAY === "1" ? describe : describe.skip;

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
/** The stage files that hold the box, so the sentence of 11 December. */
const BERKAS_KOTAK = ["laporan-isi.md", "laporan.md"];
const semua = (d: string): string[] =>
  readdirSync(d).flatMap((f) =>
    statSync(join(d, f)).isDirectory() ? semua(join(d, f)) : [join(d, f)],
  );

/** The saved answers of the paid run of 8 December, by step. */
function jawaban8Des(dir: string): Record<string, string> {
  const at = join(dir, "resep-emas", "jawaban", JAWABAN_8_DES);
  const out: Record<string, string> = {};
  for (const f of readdirSync(at)
    .filter((x) => x.endsWith("-coba-1.json"))
    .sort()) {
    const s = JSON.parse(readFileSync(join(at, f), "utf8")) as {
      langkah: string;
      text: string;
      cut: boolean;
    };
    if (s.cut) throw new Error(`${f} terpotong`);
    out[s.langkah] = s.text;
  }
  return out;
}

const dari = (jawab: Record<string, string>) => (langkah: string) => {
  const t = jawab[langkah];
  if (t === undefined) throw new Error(`tidak ada jawaban untuk ${langkah}`);
  return t;
};

/** The saved draft and editor answers, assembled as the render does. */
function dariDraf(k: KasusEmas, dir: string) {
  const at = join(dir, "resep-emas", "jawaban", JAWABAN_8_DES);
  const sunting = readdirSync(at)
    .filter((f) => /sunting-\d-coba-1\.json$/.test(f))
    .sort()
    .map(
      (f) =>
        (JSON.parse(readFileSync(join(at, f), "utf8")) as { text: string })
          .text,
    );
  const suntingan = terapkanSuntingan(
    readFileSync(join(dir, "resep-emas", BAYAR_8_DES, "draf.md"), "utf8"),
    sunting,
  );
  const laporan = rakitLaporan(k, suntingan.teks, GAMBAR_8_DES);
  const kurang = belumSiap(k, laporan);
  return berkasAkhir({
    suntingan,
    laporan,
    kurang,
    ...statusLaporan({
      tahan: tahanLaporan({ naskah: suntingan.teks, kurang }),
      pasanganDiterapkan: suntingan.pasangan.diterapkan,
    }),
    cek: cekLaporan(k, laporan),
  });
}

const KASUS: Array<{
  id: string;
  sumber: string;
  perlu: string;
  berkas: (k: KasusEmas, dir: string) => Array<{ nama: string; teks: string }>;
}> = [
  {
    id: NIRMALA,
    sumber: "jawaban-8-des",
    perlu: join("resep-emas", "jawaban", JAWABAN_8_DES),
    berkas: (k, dir) => berkasJalur(jalurBayar(k, dari(jawaban8Des(dir)))),
  },
  {
    id: NIRMALA,
    sumber: "draf-8-des",
    perlu: join("resep-emas", BAYAR_8_DES, "draf.md"),
    berkas: dariDraf,
  },
  {
    id: ORANGE,
    sumber: "jawaban-tiruan",
    perlu: "order.json",
    berkas: (k) => berkasJalur(jalurBayar(k, dari(jawabanTiruan(k)))),
  },
];

run("PR 6a-2: every stage of the module equals the runner's at 31c9d99", () => {
  for (const c of KASUS) {
    const dir = join(FIXTURES, c.id);
    describe.runIf(existsSync(join(dir, c.perlu)))(
      `${c.id.slice(0, 8)} ${c.sumber}`,
      () => {
        it("every file, from the export folder and from the frozen case in D1", async () => {
          const acuan = join(dir, "resep-emas", "rakit-31c9d99", c.sumber);
          expect(
            existsSync(acuan),
            `tidak ada acuan pelari pada 31c9d99 di ${acuan}`,
          ).toBe(true);
          const ref = semua(acuan)
            .map((f) => relative(acuan, f))
            .filter((f) => f !== "ACUAN.txt")
            .sort();
          const ekspor = muatKasus(dir, c.id);
          const kasusList: Array<[string, KasusEmas]> = [["ekspor", ekspor]];
          if (ekspor.nameForms === null)
            // The engine refuses a case with no name forms record (review
            // 121, 287-N8): such an order (Orange) is compared from its
            // export only.
            await expect(kasusEksporBeku(dir, c.id)).rejects.toThrow(
              TanpaBentukNamaError,
            );
          else kasusList.push(["beku", await kasusEksporBeku(dir, c.id)]);
          for (const [asal, kasus] of kasusList) {
            const built = c.berkas(kasus, dir);
            expect(built.map((b) => b.nama).sort()).toEqual(ref);
            const rows = built.map((b) => {
              const asli = readFileSync(join(acuan, b.nama), "utf8");
              // The runner's text with the founder's words of 11 December
              // put in (the one deliberate difference; the file is not
              // edited).
              const r = denganLabel11Des(asli);
              return {
                nama: b.nama,
                sama: r === b.teks,
                diganti: r !== asli,
                bita: Buffer.byteLength(b.teks),
                sha256: sha(b.teks).slice(0, 16),
                acuan: sha(r).slice(0, 16),
              };
            });
            console.log(
              `${c.id.slice(0, 8)} ${c.sumber} ${asal}:\n${rows
                .map(
                  (r) =>
                    `  ${r.nama.padEnd(30)} ${r.sama ? "SAMA " : "BEDA "} ${String(r.bita).padStart(7)} bita  ${r.sha256}${r.sama ? "" : ` (acuan ${r.acuan})`}${r.diganti ? " (kalimat 11 Des)" : ""}`,
                )
                .join("\n")}`,
            );
            for (const r of rows)
              expect(r.sama, `${asal} ${r.nama} berbeda dari acuan`).toBe(true);
            expect(
              rows
                .filter((r) => r.diganti)
                .map((r) => r.nama)
                .sort(),
              `${asal}: kalimat 11 Desember hanya di berkas laporan`,
            ).toEqual(BERKAS_KOTAK);
          }
        }, 180_000);
      },
    );
  }
});
