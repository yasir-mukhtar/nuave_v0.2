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
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { FAKTA_CALL_MS } from "../call-table";
import type { Tanda } from "../cek-fakta";
import {
  harapKeluar,
  jatahKeluar,
  perkiraanUsd,
  terburukUsd,
  UKUR,
  type Jenis,
} from "./biaya";
import type { KasusEmas } from "./kasus";
import type { Panggilan } from "./panggilan";
import {
  BAGIAN_NASKAH,
  bagianLembar,
  MAKS_TEMUAN,
  teksPrompt,
  type IsiPanggilan,
} from "./prompt";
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

/** The dry plan: a stand-in sized for the most findings a plan may hold,
 * asking for no full text. */
const RENCANA_GLADI = `${pengganti("rencana", 2_300)}\nKerangka temuan: ${Array.from({ length: MAKS_TEMUAN }, (_, i) => `Temuan ${i + 1}`).join(", ")}\nMINTA: (pengganti)`;

/** The writer's sheet of the runner's rehearsal of the synthetic order
 * (`kasus-sintetis.test-helper.ts`), with each dry stand-in written as
 * `{{pengganti:<label>:<n>}}`; no flags. */
export function lembarSintetis(): MasukanLembar {
  return {
    lembarPenulis: readFileSync(
      join(__dirname, "__fixtures__", "lembar-penulis-sintetis.md"),
      "utf8",
    ).replace(/\{\{pengganti:([^:}]+):(\d+)\}\}/g, (_m, label: string, n) =>
      pengganti(label, Number(n)),
    ),
    tanda: [],
  };
}

/** The dry rehearsal of one case, as far as it goes. */
function gladi(k: KasusEmas) {
  const h = urutanEmas({ kasus: k, kering: true, jawab: (l) => l.pengganti });
  if (h.menunggu || h.berhenti || h.lembarPenulis === null || !h.suntingan)
    throw new Error("Gladi tidak sampai penyunting.");
  return h;
}

/** The sheet inputs of a dry rehearsal. */
const masukanDari = (h: ReturnType<typeof gladi>): MasukanLembar => ({
  lembarPenulis: h.lembarPenulis!,
  tanda: (h.tandaLembar ?? []).map((t) => ({
    kalimat: t.kalimat,
    alasan: t.alasan,
  })),
});

/** The 16 calls of a dry rehearsal, in the runner's order. `masukan`:
 * the sheet inputs the runner's prompts hold, when known; the module's own
 * must be the same, or this throws. */
export function panggilanGladi(
  k: KasusEmas,
  masukan?: MasukanLembar,
): IsiPanggilan[] {
  const h = gladi(k);
  if (masukan && JSON.stringify(masukanDari(h)) !== JSON.stringify(masukan))
    throw new Error(
      "Lembar atau tanda gladi modul berbeda dari masukan yang diberikan.",
    );
  return h.panggilan.map((l) => l.panggilan);
}

/** The sheet inputs of the dry rehearsal, as the module builds them. */
export function masukanGladi(k: KasusEmas): MasukanLembar {
  return masukanDari(gladi(k));
}

/**
 * The allowance, expected output and costs of each call, as the runner's
 * dry rehearsal writes them to `biaya.json` (`panggil` in `resep-emas.ts`
 * at 31c9d99): a call that reads the cache reads it warm once an earlier
 * call wrote it; the expected output is the step's (`harapKeluar`; the
 * editor's whole output shared by its halves).
 */
export function biayaGladi(calls: IsiPanggilan[]) {
  const kira = new Map(
    [...bagianLembar(RENCANA_GLADI), ...BAGIAN_NASKAH].map((b) => [
      b.langkah,
      b.kira,
    ]),
  );
  const paruh = calls.filter((c) => c.peran === "penyunting").length;
  let hangat = false;
  return calls.map((c) => {
    const jenis: Jenis =
      c.langkah === "rencana"
        ? "rencana"
        : c.langkah === "koreksi-lembar"
          ? "koreksi"
          : c.peran === "penyelidik"
            ? "lembar"
            : c.peran;
    const harap =
      jenis === "rencana"
        ? harapKeluar("penyelidik", 2_600)
        : jenis === "koreksi"
          ? harapKeluar("penyelidik", 2_000)
          : jenis === "penyunting"
            ? Math.round(UKUR.pikirTetap + UKUR.penyuntingSeluruh / paruh)
            : harapKeluar(c.peran, kira.get(c.langkah)!);
    const sized = { ...c, cacheWarm: !!c.cached && hangat };
    if (c.cached) hangat = true;
    const call: Panggilan = {
      ...sized,
      timeoutMs: FAKTA_CALL_MS,
      maxTokens: jatahKeluar(jenis, sized),
    };
    return {
      langkah: c.langkah,
      maxTokens: call.maxTokens,
      harap,
      perkiraanUsd: perkiraanUsd(call, harap),
      terburukUsd: terburukUsd(call),
    };
  });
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
