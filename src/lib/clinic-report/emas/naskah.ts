/**
 * The gold recipe ("emas"), PR 6a-2 of its port to the engine: the one
 * draft (naskah) and its editing.
 *
 * - The writer (penulis) writes the draft in five parts (`BAGIAN_NASKAH`).
 *   Each part is trimmed and joined after the ones before it; a part that
 *   only says "(tidak ada temuan lagi)" is left out. Each part's
 *   footnotes are bound inside that part before the parts are joined
 *   (`satukanKakiBagian`; second review of PR #280, finding 2).
 * - The editor (penyunting) answers each half of the draft (`paruhDraf`)
 *   with replacement pairs, which code applies to the whole draft in turn
 *   (`terapkanPasangan`). A half whose call failed ends the editing: the
 *   report is still assembled, from the draft with the pairs that did
 *   apply, and says the editor did not finish.
 *
 * Taken whole from the local runner (`scripts/clinic-replay/resep-emas.ts`
 * at 31c9d99, `jalan`, steps 4 and 5).
 */
import { satukanKakiBagian } from "../fakta-rakit";
import { bacaPasangan, terapkanPasangan } from "./pasangan";
import { paruhDraf } from "./prompt";

/** A writer's part that says there is nothing more to write. */
export const TIDAK_ADA_TEMUAN = /^\s*\(tidak ada temuan lagi\)\s*$/i;

/** The writer's parts as the draft takes them: each trimmed, the ones
 * that say "(tidak ada temuan lagi)" left out. Joined by a blank line,
 * the parts before a call are what that call is told is already written
 * (`panggilanPenulis`, `sudah`). */
export function tulisanPenulis(jawaban: string[]): string[] {
  const tulisan: string[] = [];
  for (const answer of jawaban)
    if (!TIDAK_ADA_TEMUAN.test(answer)) tulisan.push(answer.trim());
  return tulisan;
}

/** The draft from the writer's five answers, in order, and what code did
 * to their footnotes (notes for the assembly's list, never a hold). */
export function susunNaskah(jawaban: string[]): {
  draf: string;
  catatan: string[];
} {
  const kakiNaskah = satukanKakiBagian(tulisanPenulis(jawaban));
  return { draf: `${kakiNaskah.teks}\n`, catatan: kakiNaskah.catatan };
}

/** The halves of the draft the editor is given, one call each. A draft
 * with no section 4 heading is one half; in dry mode (the rehearsal) it
 * is cut in the middle, so both calls are sized. */
export function paruhSunting(draf: string, kering = false): string[] {
  const nyata = paruhDraf(draf);
  return kering && nyata.length === 1
    ? [draf.slice(0, draf.length / 2), draf.slice(draf.length / 2)]
    : nyata;
}

/** An answer of the correction or of the editor can be used when it can
 * be read as replacement pairs; one that cannot is a technical failure of
 * that call (the same single retry). */
export function jawabanPasanganSah(text: string): boolean {
  return bacaPasangan(text) !== null;
}

/** Whether the editor finished both halves. */
export type Penyunting = "selesai" | "separuh" | "tidak jalan";

/** What applying the editor's pairs did. */
export type HasilSuntingan = {
  /** The edited draft: what the assembly takes. */
  teks: string;
  pasangan: { diterapkan: number; longgar: number; gagal: string[] };
  penyunting: Penyunting;
};

/**
 * The editor's pairs applied to the draft, half by half. `jawaban` holds
 * the answer of each half's call in order, or null for a call that failed
 * (after its one technical retry): the editing stops there, "tidak jalan"
 * when the first half failed and "separuh" when the second did.
 */
export function terapkanSuntingan(
  draf: string,
  jawaban: Array<string | null>,
): HasilSuntingan {
  let finalText = draf;
  const pasangan = { diterapkan: 0, longgar: 0, gagal: [] as string[] };
  let penyunting: Penyunting = "selesai";
  for (let i = 0; i < jawaban.length; i++) {
    const answer = jawaban[i];
    if (answer === null) {
      penyunting = i === 0 ? "tidak jalan" : "separuh";
      break;
    }
    const applied = terapkanPasangan(finalText, bacaPasangan(answer) ?? []);
    finalText = applied.text;
    pasangan.diterapkan += applied.diterapkan;
    pasangan.longgar += applied.longgar;
    pasangan.gagal.push(...applied.gagal);
  }
  return { teks: finalText, pasangan, penyunting };
}
