/**
 * Test-only: the prompts of the local runner's dry rehearsal
 * (`scripts/clinic-replay/resep-emas.ts` at 31c9d99, `jalan` in dry mode),
 * built by this module's own sequence (`urutanEmas` with `kering`), in the
 * same order and under the same step names as the runner writes them to
 * `<export>/resep-emas/<time>-kering/prompt/NN-<langkah>.txt`.
 *
 * In dry mode each answer is a stand-in of the expected size
 * (`pengganti`). Since PR 6a-2 the sheet the writer reads and the code
 * checker's flags on the sheet are the module's own too (`masukanGladi`);
 * `masukanDariPrompt` reads them back from the runner's prompts, so the
 * two can be compared.
 */
import type { Tanda } from "../cek-fakta";
import type { KasusEmas } from "./kasus";
import { teksPrompt, type IsiPanggilan } from "./prompt";
import { pengganti, urutanEmas } from "./urutan";

export { pengganti };

/** What the writer's and the correction's prompts take from the sheet's
 * assembly. */
export type MasukanLembar = {
  /** The sheet as the writer reads it (`lembarUntukPenulis`). */
  lembarPenulis: string;
  /** The code checker's count flags on the sheet. */
  tanda: Array<Pick<Tanda, "kalimat" | "alasan">>;
};

/** The dry rehearsal of one case, as far as it goes. */
function gladi(k: KasusEmas) {
  const h = urutanEmas({ kasus: k, kering: true, jawab: (l) => l.pengganti });
  if (h.menunggu || h.berhenti || h.lembarPenulis === null || !h.suntingan)
    throw new Error("Gladi tidak sampai penyunting.");
  return h;
}

/** The 16 calls of a dry rehearsal, in the runner's order. */
export function panggilanGladi(k: KasusEmas): IsiPanggilan[] {
  return gladi(k).panggilan.map((l) => l.panggilan);
}

/** The sheet inputs of the dry rehearsal, as the module builds them. */
export function masukanGladi(k: KasusEmas): MasukanLembar {
  const h = gladi(k);
  return {
    lembarPenulis: h.lembarPenulis!,
    tanda: (h.tandaLembar ?? []).map((t) => ({
      kalimat: t.kalimat,
      alasan: t.alasan,
    })),
  };
}

/** The file names and texts the runner writes for these calls. */
export function berkasPrompt(calls: IsiPanggilan[]) {
  return calls.map((p, i) => ({
    nama: `${String(i + 1).padStart(2, "0")}-${p.langkah}.txt`,
    teks: teksPrompt(p),
  }));
}

/** The sheet inputs, read back from the runner's own prompts: the writer's
 * sheet from the first writer call, the flags from the correction call. */
export function masukanDariPrompt(files: {
  koreksi: string;
  naskahPertama: string;
}): MasukanLembar {
  const a = "\n\n=== lembar-temuan.md ===\n\n";
  const b = "\n\n=== contoh-emas.md ===\n\n";
  const from = files.naskahPertama.indexOf(a);
  const to = files.naskahPertama.indexOf(b, from);
  if (from < 0 || to < 0)
    throw new Error("Prompt penulis tidak memuat lembar temuan.");
  const head = "menandai kalimat berikut:\n";
  const tail = "\n\nPeriksa tiap tanda";
  const at = files.koreksi.indexOf(head);
  const end = files.koreksi.indexOf(tail, at);
  if (at < 0 || end < 0)
    throw new Error("Prompt koreksi tidak memuat daftar tanda.");
  return {
    lembarPenulis: files.naskahPertama.slice(from + a.length, to),
    tanda: JSON.parse(files.koreksi.slice(at + head.length, end)) as Array<
      Pick<Tanda, "kalimat" | "alasan">
    >,
  };
}
