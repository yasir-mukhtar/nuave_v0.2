/**
 * Test-only: the prompts of the local runner's dry rehearsal
 * (`scripts/clinic-replay/resep-emas.ts` at 31c9d99, `jalan` in dry mode),
 * built with this module from the same inputs, in the same order and
 * under the same step names as the runner writes them to
 * `<export>/resep-emas/<time>-kering/prompt/NN-<langkah>.txt`.
 *
 * In dry mode each answer is a stand-in of the expected size
 * (`pengganti`). The sheet the writer reads and the code checker's flags
 * on the sheet come from the sheet's assembly, which is PR 6a-2's: here
 * they are inputs, read from the runner's own prompts (the identical saved
 * inputs the plan asks for), never rebuilt.
 */
import type { Tanda } from "../cek-fakta";
import { satukanKakiBagian } from "../fakta-rakit";
import { bahanPenyelidik } from "./bahan";
import type { KasusEmas } from "./kasus";
import {
  BAGIAN_NASKAH,
  bagianLembar,
  MAKS_TEMUAN,
  panggilanPenulis,
  panggilanPenyelidik,
  panggilanPenyunting,
  paruhDraf,
  PROMPT_RENCANA,
  promptKoreksi,
  promptLembar,
  teksDiminta,
  teksPrompt,
  type IsiPanggilan,
} from "./prompt";

/** The runner's stand-in answer of dry mode, of the expected size. */
export const pengganti = (label: string, chars: number) =>
  `(${label}: pengganti mode kering, kira-kira ${chars} karakter) `.padEnd(
    chars,
    "·",
  );

/** What dry mode takes from the sheet's assembly. */
export type MasukanLembar = {
  /** The sheet as the writer reads it (`lembarUntukPenulis`). */
  lembarPenulis: string;
  /** The code checker's count flags on the sheet. */
  tanda: Array<Pick<Tanda, "kalimat" | "alasan">>;
};

/** The 16 calls of a dry rehearsal, in the runner's order. */
export function panggilanGladi(
  k: KasusEmas,
  lembar: MasukanLembar,
): IsiPanggilan[] {
  const bahan = bahanPenyelidik(k);
  const out: IsiPanggilan[] = [];
  out.push(panggilanPenyelidik("rencana", bahan.cached, PROMPT_RENCANA));
  const plan = `${pengganti("rencana", 2_300)}\nKerangka temuan: ${Array.from({ length: MAKS_TEMUAN }, (_, i) => `Temuan ${i + 1}`).join(", ")}\nMINTA: (pengganti)`;
  const diminta = !/MINTA:\s*[CGH]-/.test(plan)
    ? pengganti("teks utuh yang diminta", 24_000)
    : teksDiminta(plan, bahan.pack.full);
  const parts: string[] = [];
  for (const b of bagianLembar(plan)) {
    out.push(
      panggilanPenyelidik(
        b.langkah,
        bahan.cached,
        promptLembar({
          plan,
          diminta: b.teksUtuh ? diminta : null,
          sebelumnya: parts,
          tugas: b.tugas,
        }),
      ),
    );
    const answer =
      b.langkah === "cerita"
        ? `Judul laporan: ${pengganti("judul", 120)}\n\n## 2. Cerita utama\n\n${pengganti(b.langkah, b.kira)}`
        : pengganti(b.langkah, b.kira);
    parts.push(answer.trim());
  }
  out.push(
    panggilanPenyelidik(
      "koreksi-lembar",
      bahan.cached,
      promptKoreksi({
        bagian: parts.join("\n\n"),
        tanda: lembar.tanda as Tanda[],
      }),
    ),
  );
  const tulisan: string[] = [];
  for (const b of BAGIAN_NASKAH) {
    out.push(
      panggilanPenulis(
        b.langkah,
        lembar.lembarPenulis,
        b.tugas,
        tulisan.join("\n\n"),
      ),
    );
    const answer = pengganti(b.langkah, b.kira);
    if (!/^\s*\(tidak ada temuan lagi\)\s*$/i.test(answer))
      tulisan.push(answer.trim());
  }
  const draf = `${satukanKakiBagian(tulisan).teks}\n`;
  const nyata = paruhDraf(draf);
  const halves =
    nyata.length === 1
      ? [draf.slice(0, draf.length / 2), draf.slice(draf.length / 2)]
      : nyata;
  halves.forEach((bagian, i) =>
    out.push(
      panggilanPenyunting({
        writerSheet: lembar.lembarPenulis,
        draft: draf,
        bagian,
        ke: i + 1,
        dari: halves.length,
        hasDecision: !!k.intake.answers?.decision,
      }),
    ),
  );
  return out;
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
